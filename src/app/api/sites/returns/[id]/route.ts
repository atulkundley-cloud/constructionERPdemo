import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import {
  generateUniqueSequence,
  recalculateSiteSummary,
  round2,
  syncSiteMaterialStock,
  TX_OPTIONS,
} from "@/lib/sites";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("site_dispatch", "approve");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to approve or reject material returns" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const { action, approvedByName, rejectionReason } = body;

    if (!["APPROVE", "REJECT"].includes(String(action).toUpperCase())) {
      return NextResponse.json(
        { error: "Action must be APPROVE or REJECT" },
        { status: 400 }
      );
    }

    const company = await prisma.company.findFirst();
    const creditNotePrefix = company?.creditNotePrefix || "CN-26/";

    const result = await prisma.$transaction(async (tx) => {
      const ret = await tx.siteMaterialReturn.findUnique({
        where: { id },
        include: {
          site: true,
          dispatch: true,
          dispatchItem: true,
          product: true,
        },
      });

      if (!ret) throw new Error("NOT_FOUND:Material return request not found");
      if (ret.status !== "PENDING") {
        throw new Error(`BAD_REQUEST:Return ${ret.returnNumber} is already ${ret.status}`);
      }

      if (String(action).toUpperCase() === "REJECT") {
        return await tx.siteMaterialReturn.update({
          where: { id },
          data: {
            status: "REJECTED",
            approvedById: user.id,
            approvedByName: approvedByName?.trim() || user.name,
            approvedAt: new Date(),
            rejectionReason: rejectionReason?.trim() || "Rejected by approver",
          },
          include: { site: true, product: true, creditNote: true },
        });
      }

      // APPROVE: Validate remaining returnable quantity again inside transaction
      const maxReturnable = round2(
        ret.dispatchItem.quantity - ret.dispatchItem.returnedQuantity
      );
      if (ret.returnQuantity > maxReturnable) {
        throw new Error(
          `BAD_REQUEST:Return quantity (${ret.returnQuantity}) exceeds remaining returnable quantity (${maxReturnable})`
        );
      }

      const siteStock = await tx.siteMaterialStock.findUnique({
        where: {
          siteId_productId: { siteId: ret.siteId, productId: ret.productId },
        },
      });
      if (siteStock && siteStock.netQuantity < ret.returnQuantity) {
        throw new Error(
          `BAD_REQUEST:Insufficient physical stock at site (${siteStock.netQuantity}) for approval`
        );
      }

      // 1. Mark return APPROVED
      const approved = await tx.siteMaterialReturn.update({
        where: { id },
        data: {
          status: "APPROVED",
          approvedById: user.id,
          approvedByName: approvedByName?.trim() || user.name,
          approvedAt: new Date(),
        },
      });

      // 2. Update dispatch item returnedQuantity
      await tx.siteDispatchItem.update({
        where: { id: ret.dispatchItemId },
        data: {
          returnedQuantity: round2(ret.dispatchItem.returnedQuantity + ret.returnQuantity),
        },
      });

      // 3. Restore warehouse & product stock
      const product = await tx.product.findUnique({ where: { id: ret.productId } });
      if (product) {
        const newStock = round2(product.currentStock + ret.returnQuantity);
        await tx.product.update({
          where: { id: product.id },
          data: { currentStock: newStock },
        });

        await tx.stock.upsert({
          where: {
            productId_warehouseId: {
              productId: product.id,
              warehouseId: ret.warehouseId,
            },
          },
          update: { quantity: { increment: ret.returnQuantity } },
          create: {
            productId: product.id,
            warehouseId: ret.warehouseId,
            quantity: ret.returnQuantity,
            minStock: product.minStockLevel,
          },
        });

        await tx.stockMovement.create({
          data: {
            productId: product.id,
            warehouseId: ret.warehouseId,
            type: "SITE_RETURN",
            quantity: ret.returnQuantity,
            balanceAfter: newStock,
            referenceType: "SITE_RETURN",
            referenceId: ret.returnNumber,
            reason: `Approved Site Return (${ret.condition}) from ${ret.site.siteName}: ${ret.reason}`,
            createdById: user.id,
          },
        });
      }

      // 4. Issue Credit Note
      const creditNoteNumber = await generateUniqueSequence(
        tx,
        "siteCreditNote",
        "creditNoteNumber",
        creditNotePrefix,
        4
      );

      const cn = await tx.siteCreditNote.create({
        data: {
          creditNoteNumber,
          siteId: ret.siteId,
          customerId: ret.dispatch.customerId,
          dispatchId: ret.dispatchId,
          returnId: ret.id,
          date: ret.returnDate,
          taxableAmount: ret.taxableAmount,
          cgstAmount: ret.cgstAmount,
          sgstAmount: ret.sgstAmount,
          igstAmount: ret.igstAmount,
          taxAmount: ret.taxAmount,
          totalAmount: ret.totalAmount,
          reason: `Material Return ${ret.returnNumber} (${ret.condition}): ${ret.reason}`,
          isLocked: true,
          createdById: user.id,
        },
      });

      // 5. Update Dispatch status & balance
      const freshItems = await tx.siteDispatchItem.findMany({
        where: { dispatchId: ret.dispatchId },
      });
      const allReturned = freshItems.every(
        (i) => round2(i.returnedQuantity) >= round2(i.quantity)
      );
      const newCreditAmt = round2(ret.dispatch.creditNoteAmount + ret.totalAmount);
      const newBal = Math.max(
        0,
        round2(ret.dispatch.grandTotal - newCreditAmt - ret.dispatch.paidAmount)
      );

      await tx.siteDispatch.update({
        where: { id: ret.dispatchId },
        data: {
          creditNoteAmount: newCreditAmt,
          balanceAmount: newBal,
          status: allReturned ? "RETURNED" : "PARTIAL_RETURN",
          paymentStatus:
            newBal === 0 ? "PAID" : ret.dispatch.paidAmount > 0 ? "PARTIAL" : "UNPAID",
        },
      });

      await syncSiteMaterialStock(tx, ret.siteId, ret.productId);

      // 6. Site Ledger entry
      const newSiteBal = round2(ret.site.outstandingBalance - ret.totalAmount);
      await tx.siteLedgerEntry.create({
        data: {
          siteId: ret.siteId,
          date: ret.returnDate,
          transactionType: "CREDIT_NOTE",
          referenceNo: creditNoteNumber,
          dispatchId: ret.dispatchId,
          returnId: ret.id,
          creditNoteId: cn.id,
          debit: 0,
          credit: ret.totalAmount,
          runningBalance: newSiteBal,
          notes: `Credit Note ${creditNoteNumber} for Return ${ret.returnNumber} (${ret.product.name} x ${ret.returnQuantity})`,
          createdById: user.id,
        },
      });

      await recalculateSiteSummary(tx, ret.siteId);

      // 7. Customer accounting ONCE
      const cust = await tx.customer.findUnique({ where: { id: ret.dispatch.customerId } });
      if (cust) {
        const newCustBal = round2(cust.currentBalance - ret.totalAmount);
        await tx.customer.update({
          where: { id: cust.id },
          data: { currentBalance: newCustBal },
        });

        await tx.ledgerEntry.create({
          data: {
            entityType: "CUSTOMER",
            customerId: cust.id,
            siteId: ret.siteId,
            siteDispatchId: ret.dispatchId,
            date: ret.returnDate,
            transactionType: "CREDIT_NOTE",
            referenceNo: creditNoteNumber,
            debit: 0,
            credit: ret.totalAmount,
            runningBalance: newCustBal,
            notes: `Site Return Credit Note ${creditNoteNumber} (${ret.site.siteName})`,
            createdById: user.id,
          },
        });
      }

      return await tx.siteMaterialReturn.findUnique({
        where: { id: approved.id },
        include: { site: true, product: true, creditNote: true, warehouse: true },
      });
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: String(action).toUpperCase(),
      module: "SITE_RETURN",
      recordId: result!.id,
      recordTitle: result!.returnNumber,
      details: `${String(action).toUpperCase()} material return ${result!.returnNumber}`,
    });

    return NextResponse.json({ success: true, data: result });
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
