import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { recalculateSiteSummary, round2, syncSiteMaterialStock, TX_OPTIONS } from "@/lib/sites";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized } = await checkServerPermission("site_dispatch", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const dispatch = await prisma.siteDispatch.findUnique({
      where: { id },
      include: {
        site: true,
        customer: true,
        items: {
          include: {
            product: { include: { unit: true } },
            warehouse: true,
          },
        },
        allocations: {
          include: { payment: true },
        },
        returns: {
          include: {
            product: { include: { unit: true } },
            creditNote: true,
          },
        },
        creditNotes: true,
        createdBy: { select: { id: true, name: true } },
      },
    });

    if (!dispatch) {
      return NextResponse.json({ error: "Dispatch not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: dispatch });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT() {
  return NextResponse.json(
    {
      error:
        "Modification blocked: Finalized dispatch financial and stock transactions are locked. Use Material Return for adjustments.",
    },
    { status: 403 }
  );
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("site_dispatch", "cancel");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Only authorized Admin can cancel a finalized dispatch" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    if (body.action !== "CANCEL") {
      return NextResponse.json(
        {
          error:
            "Unauthorized modification: Finalized dispatches cannot be edited. Only formal cancellation by Admin is permitted.",
        },
        { status: 403 }
      );
    }

    const cancelled = await prisma.$transaction(async (tx) => {
      const dispatch = await tx.siteDispatch.findUnique({
        where: { id },
        include: {
          site: true,
          customer: true,
          items: true,
          allocations: true,
          returns: true,
        },
      });

      if (!dispatch) throw new Error("NOT_FOUND:Dispatch not found");
      if (dispatch.status === "CANCELLED") {
        throw new Error("BAD_REQUEST:Dispatch is already cancelled");
      }
      if (dispatch.allocations.length > 0 || dispatch.paidAmount > 0) {
        throw new Error(
          "BAD_REQUEST:Cannot cancel a dispatch that has allocated payments"
        );
      }
      if (dispatch.returns.some((r) => r.status === "APPROVED")) {
        throw new Error(
          "BAD_REQUEST:Cannot cancel a dispatch that already has approved material returns"
        );
      }

      // Restore warehouse & product stock
      for (const item of dispatch.items) {
        const product = await tx.product.findUnique({ where: { id: item.productId } });
        if (product) {
          const newStock = round2(product.currentStock + item.quantity);
          await tx.product.update({
            where: { id: product.id },
            data: { currentStock: newStock },
          });

          await tx.stock.upsert({
            where: {
              productId_warehouseId: {
                productId: item.productId,
                warehouseId: item.warehouseId,
              },
            },
            update: { quantity: { increment: item.quantity } },
            create: {
              productId: item.productId,
              warehouseId: item.warehouseId,
              quantity: item.quantity,
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: item.warehouseId,
              type: "ADJUSTMENT_INCREASE",
              quantity: item.quantity,
              balanceAfter: newStock,
              referenceType: "SITE_DISPATCH_CANCEL",
              referenceId: dispatch.dispatchNumber,
              reason: `Reversal of cancelled dispatch ${dispatch.dispatchNumber}: ${body.reason || "Admin cancellation"}`,
              createdById: user.id,
            },
          });
        }
      }

      const updated = await tx.siteDispatch.update({
        where: { id },
        data: {
          status: "CANCELLED",
          balanceAmount: 0,
        },
      });

      for (const item of dispatch.items) {
        await syncSiteMaterialStock(tx, dispatch.siteId, item.productId);
      }

      // Reverse site ledger
      const newSiteBal = round2(dispatch.site.outstandingBalance - dispatch.grandTotal);
      await tx.siteLedgerEntry.create({
        data: {
          siteId: dispatch.siteId,
          transactionType: "ADJUSTMENT",
          referenceNo: dispatch.dispatchNumber,
          dispatchId: dispatch.id,
          debit: 0,
          credit: dispatch.grandTotal,
          runningBalance: newSiteBal,
          notes: `Cancelled Dispatch ${dispatch.dispatchNumber}: ${body.reason || "Cancelled by Admin"}`,
          createdById: user.id,
        },
      });

      await recalculateSiteSummary(tx, dispatch.siteId);

      // Reverse customer ledger once
      const cust = await tx.customer.findUnique({ where: { id: dispatch.customerId } });
      if (cust) {
        const newCustBal = round2(cust.currentBalance - dispatch.grandTotal);
        await tx.customer.update({
          where: { id: cust.id },
          data: {
            totalSales: Math.max(0, round2(cust.totalSales - dispatch.grandTotal)),
            currentBalance: newCustBal,
          },
        });

        await tx.ledgerEntry.create({
          data: {
            entityType: "CUSTOMER",
            customerId: cust.id,
            siteId: dispatch.siteId,
            siteDispatchId: dispatch.id,
            transactionType: "ADJUSTMENT",
            referenceNo: dispatch.dispatchNumber,
            debit: 0,
            credit: dispatch.grandTotal,
            runningBalance: newCustBal,
            notes: `Reversal of cancelled Site Dispatch ${dispatch.dispatchNumber}`,
            createdById: user.id,
          },
        });
      }

      return updated;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "CANCEL",
      module: "SITE_DISPATCH",
      recordId: cancelled.id,
      recordTitle: cancelled.dispatchNumber,
      details: `Cancelled site dispatch ${cancelled.dispatchNumber}`,
    });

    return NextResponse.json({ success: true, data: cancelled });
  } catch (error: any) {
    const msg = String(error.message || "");
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
    }
    if (msg.startsWith("BAD_REQUEST:")) {
      return NextResponse.json({ error: msg.slice(12) }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE() {
  return NextResponse.json(
    {
      error:
        "Deletion blocked: Finalized financial transactions cannot be deleted. Use Material Return or Admin Cancellation.",
    },
    { status: 403 }
  );
}
