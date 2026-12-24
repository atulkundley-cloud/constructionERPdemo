import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { calculateGSTBreakdown } from "@/lib/format";
import {
  generateUniqueSequence,
  recalculateSiteSummary,
  round2,
  syncSiteMaterialStock,
  TX_OPTIONS,
} from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("site_dispatch", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get("siteId");
    const status = searchParams.get("status");

    const where: any = {};
    if (siteId && siteId !== "ALL") where.siteId = siteId;
    if (status && status !== "ALL") where.status = status;

    const returns = await prisma.siteMaterialReturn.findMany({
      where,
      include: {
        site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
        dispatch: { select: { id: true, dispatchNumber: true, dispatchDate: true } },
        product: { include: { unit: true } },
        warehouse: { select: { id: true, name: true, code: true } },
        creditNote: true,
        requestedBy: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ returnDate: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ success: true, data: returns });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_dispatch", "create");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to create material return" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      siteId,
      dispatchId,
      dispatchItemId,
      returnQuantity,
      returnDate,
      reason,
      condition = "GOOD",
      approvedByName,
      autoApprove = false,
    } = body;

    const qty = round2(returnQuantity);
    if (!siteId || !dispatchId || !dispatchItemId || qty <= 0 || !reason?.trim()) {
      return NextResponse.json(
        { error: "Site, original dispatch, material item, positive quantity, and reason are required" },
        { status: 400 }
      );
    }

    const parsedDate = returnDate ? new Date(returnDate) : new Date();
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "Invalid return date" }, { status: 400 });
    }

    const validConditions = ["GOOD", "DAMAGED", "PARTIAL_DAMAGED", "OPENED_PACK"];
    const cleanCondition = validConditions.includes(String(condition).toUpperCase())
      ? String(condition).toUpperCase()
      : "GOOD";

    let canApproveNow = false;
    if (autoApprove) {
      const approveCheck = await checkServerPermission("site_dispatch", "approve");
      if (!approveCheck.authorized) {
        return NextResponse.json(
          { error: "Forbidden: You do not have permission to approve material returns immediately" },
          { status: 403 }
        );
      }
      canApproveNow = true;
    }

    const company = await prisma.company.findFirst();
    const creditNotePrefix = company?.creditNotePrefix || "CN-26/";

    const createdReturn = await prisma.$transaction(async (tx) => {
      const dispatch = await tx.siteDispatch.findUnique({
        where: { id: dispatchId },
        include: { site: true },
      });
      if (!dispatch || dispatch.siteId !== siteId) {
        throw new Error("NOT_FOUND:Original dispatch not found for selected site");
      }
      if (dispatch.status === "CANCELLED") {
        throw new Error("BAD_REQUEST:Cannot return material against a cancelled dispatch");
      }

      const item = await tx.siteDispatchItem.findUnique({
        where: { id: dispatchItemId },
        include: { product: true, warehouse: true },
      });
      if (!item || item.dispatchId !== dispatchId) {
        throw new Error("NOT_FOUND:Selected material item does not belong to this dispatch");
      }

      const pendingReturns = await tx.siteMaterialReturn.aggregate({
        where: {
          dispatchItemId: item.id,
          status: "PENDING",
        },
        _sum: { returnQuantity: true },
      });
      const pendingQty = round2(pendingReturns._sum.returnQuantity || 0);
      const maxReturnable = round2(item.quantity - item.returnedQuantity - pendingQty);

      if (qty > maxReturnable) {
        throw new Error(
          `BAD_REQUEST:Return quantity (${qty}) exceeds remaining returnable quantity (${maxReturnable}) from dispatch ${dispatch.dispatchNumber}`
        );
      }

      const siteStock = await tx.siteMaterialStock.findUnique({
        where: {
          siteId_productId: { siteId, productId: item.productId },
        },
      });
      if (siteStock && round2(siteStock.netQuantity - pendingQty) < qty) {
        throw new Error(
          `BAD_REQUEST:Available physical stock at site for "${item.product.name}" is ${round2(siteStock.netQuantity - pendingQty)} (remaining may have been transferred to another site).`
        );
      }

      let taxableAmount = 0;
      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;
      let taxAmount = 0;
      let totalAmount = 0;

      if (qty === item.quantity && item.returnedQuantity === 0) {
        taxableAmount = item.taxableAmount;
        cgstAmount = item.cgstAmount;
        sgstAmount = item.sgstAmount;
        igstAmount = item.igstAmount;
        taxAmount = round2(item.cgstAmount + item.sgstAmount + item.igstAmount);
        totalAmount = item.totalAmount;
      } else {
        const b = calculateGSTBreakdown({
          rate: item.rate,
          quantity: qty,
          discountPercent: item.discountPercent,
          gstRate: item.gstRate,
          isInterState: dispatch.isInterState,
        });
        taxableAmount = b.taxableAmount;
        cgstAmount = b.cgstAmount;
        sgstAmount = b.sgstAmount;
        igstAmount = b.igstAmount;
        taxAmount = b.taxAmount;
        totalAmount = b.totalAmount;
      }

      const returnNumber = await generateUniqueSequence(
        tx,
        "siteMaterialReturn",
        "returnNumber",
        "RET-26/",
        4
      );

      const ret = await tx.siteMaterialReturn.create({
        data: {
          returnNumber,
          siteId,
          dispatchId,
          dispatchItemId: item.id,
          productId: item.productId,
          warehouseId: item.warehouseId,
          returnDate: parsedDate,
          returnQuantity: qty,
          unit: item.unit,
          rate: item.rate,
          gstRate: item.gstRate,
          taxableAmount,
          cgstAmount,
          sgstAmount,
          igstAmount,
          taxAmount,
          totalAmount,
          reason: reason.trim(),
          condition: cleanCondition as any,
          status: canApproveNow ? "APPROVED" : "PENDING",
          requestedById: user.id,
          approvedById: canApproveNow ? user.id : null,
          approvedByName: canApproveNow ? approvedByName?.trim() || user.name : null,
          approvedAt: canApproveNow ? new Date() : null,
        },
        include: {
          site: true,
          dispatch: true,
          product: true,
          warehouse: true,
        },
      });

      if (canApproveNow) {
        // 1. Update dispatch item returnedQuantity
        await tx.siteDispatchItem.update({
          where: { id: item.id },
          data: { returnedQuantity: round2(item.returnedQuantity + qty) },
        });

        // 2. Increase warehouse stock & master product stock
        const product = await tx.product.findUnique({ where: { id: item.productId } });
        if (product) {
          const newProductStock = round2(product.currentStock + qty);
          await tx.product.update({
            where: { id: product.id },
            data: { currentStock: newProductStock },
          });

          await tx.stock.upsert({
            where: {
              productId_warehouseId: {
                productId: product.id,
                warehouseId: item.warehouseId,
              },
            },
            update: { quantity: { increment: qty } },
            create: {
              productId: product.id,
              warehouseId: item.warehouseId,
              quantity: qty,
              minStock: product.minStockLevel,
            },
          });

          await tx.stockMovement.create({
            data: {
              productId: product.id,
              warehouseId: item.warehouseId,
              type: "SITE_RETURN",
              quantity: qty,
              balanceAfter: newProductStock,
              referenceType: "SITE_RETURN",
              referenceId: returnNumber,
              reason: `Site Material Return (${cleanCondition}) from ${dispatch.site.siteName}: ${reason.trim()}`,
              createdById: user.id,
            },
          });
        }

        // 3. Generate Credit Note & adjust dispatch + site + customer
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
            siteId,
            customerId: dispatch.customerId,
            dispatchId: dispatch.id,
            returnId: ret.id,
            date: parsedDate,
            taxableAmount,
            cgstAmount,
            sgstAmount,
            igstAmount,
            taxAmount,
            totalAmount,
            reason: `Material Return ${returnNumber} (${cleanCondition}): ${reason.trim()}`,
            isLocked: true,
            createdById: user.id,
          },
        });

        const freshItems = await tx.siteDispatchItem.findMany({
          where: { dispatchId: dispatch.id },
        });
        const allReturned = freshItems.every(
          (i) => round2(i.returnedQuantity) >= round2(i.quantity)
        );
        const newCreditAmt = round2(dispatch.creditNoteAmount + totalAmount);
        const newBal = Math.max(
          0,
          round2(dispatch.grandTotal - newCreditAmt - dispatch.paidAmount)
        );

        await tx.siteDispatch.update({
          where: { id: dispatch.id },
          data: {
            creditNoteAmount: newCreditAmt,
            balanceAmount: newBal,
            status: allReturned ? "RETURNED" : "PARTIAL_RETURN",
            paymentStatus: newBal === 0 ? "PAID" : dispatch.paidAmount > 0 ? "PARTIAL" : "UNPAID",
          },
        });

        await syncSiteMaterialStock(tx, siteId, item.productId);

        const newSiteBal = round2(dispatch.site.outstandingBalance - totalAmount);
        await tx.siteLedgerEntry.create({
          data: {
            siteId,
            date: parsedDate,
            transactionType: "CREDIT_NOTE",
            referenceNo: creditNoteNumber,
            dispatchId: dispatch.id,
            returnId: ret.id,
            creditNoteId: cn.id,
            debit: 0,
            credit: totalAmount,
            runningBalance: newSiteBal,
            notes: `Credit Note ${creditNoteNumber} for Return ${returnNumber} (${item.product.name} x ${qty})`,
            createdById: user.id,
          },
        });

        await recalculateSiteSummary(tx, siteId);

        // Update customer account ONCE
        const cust = await tx.customer.findUnique({ where: { id: dispatch.customerId } });
        if (cust) {
          const newCustBal = round2(cust.currentBalance - totalAmount);
          await tx.customer.update({
            where: { id: cust.id },
            data: { currentBalance: newCustBal },
          });

          await tx.ledgerEntry.create({
            data: {
              entityType: "CUSTOMER",
              customerId: cust.id,
              siteId,
              siteDispatchId: dispatch.id,
              date: parsedDate,
              transactionType: "CREDIT_NOTE",
              referenceNo: creditNoteNumber,
              debit: 0,
              credit: totalAmount,
              runningBalance: newCustBal,
              notes: `Site Return Credit Note ${creditNoteNumber} (${dispatch.site.siteName})`,
              createdById: user.id,
            },
          });
        }
      }

      return ret;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: canApproveNow ? "APPROVE" : "CREATE",
      module: "SITE_RETURN",
      recordId: createdReturn.id,
      recordTitle: createdReturn.returnNumber,
      details: {
        siteName: createdReturn.site.siteName,
        product: createdReturn.product.name,
        quantity: createdReturn.returnQuantity,
        totalAmount: createdReturn.totalAmount,
        condition: createdReturn.condition,
        status: createdReturn.status,
      },
    });

    return NextResponse.json({ success: true, data: createdReturn }, { status: 201 });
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
