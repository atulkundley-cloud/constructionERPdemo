import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { generateUniqueSequence, recalculateSiteSummary, round2, TX_OPTIONS } from "@/lib/sites";
import { calculateGSTBreakdown } from "@/lib/format";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("site_payments", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get("siteId");

    const where: any = {};
    if (siteId && siteId !== "ALL") where.siteId = siteId;

    const creditNotes = await prisma.siteCreditNote.findMany({
      where,
      include: {
        site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
        customer: { select: { id: true, name: true } },
        dispatch: { select: { id: true, dispatchNumber: true } },
        materialReturn: { select: { id: true, returnNumber: true } },
      },
      orderBy: { date: "desc" },
    });

    return NextResponse.json({ success: true, data: creditNotes });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_payments", "approve");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to issue credit notes" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { siteId, dispatchId, date, amount, gstRate = 0, reason } = body;

    const baseAmt = round2(amount);
    if (!siteId || baseAmt <= 0 || !reason?.trim()) {
      return NextResponse.json(
        { error: "Site, positive amount, and reason are required" },
        { status: 400 }
      );
    }

    const parsedDate = date ? new Date(date) : new Date();
    const company = await prisma.company.findFirst();
    const prefix = company?.creditNotePrefix || "CN-26/";

    const created = await prisma.$transaction(async (tx) => {
      const site = await tx.site.findUnique({ where: { id: siteId } });
      if (!site) throw new Error("NOT_FOUND:Site not found");

      const breakdown = calculateGSTBreakdown({
        rate: baseAmt,
        quantity: 1,
        gstRate: round2(gstRate),
        isInterState: false,
      });

      const creditNoteNumber = await generateUniqueSequence(
        tx,
        "siteCreditNote",
        "creditNoteNumber",
        prefix,
        4
      );

      const cn = await tx.siteCreditNote.create({
        data: {
          creditNoteNumber,
          siteId,
          customerId: site.customerId,
          dispatchId: dispatchId || null,
          date: parsedDate,
          taxableAmount: breakdown.taxableAmount,
          cgstAmount: breakdown.cgstAmount,
          sgstAmount: breakdown.sgstAmount,
          igstAmount: breakdown.igstAmount,
          taxAmount: breakdown.taxAmount,
          totalAmount: breakdown.totalAmount,
          reason: reason.trim(),
          isLocked: true,
          createdById: user.id,
        },
        include: { site: true },
      });

      if (dispatchId) {
        const dispatch = await tx.siteDispatch.findUnique({ where: { id: dispatchId } });
        if (dispatch && dispatch.siteId === siteId) {
          const newCreditAmt = round2(dispatch.creditNoteAmount + breakdown.totalAmount);
          const newBal = Math.max(0, round2(dispatch.grandTotal - newCreditAmt - dispatch.paidAmount));
          await tx.siteDispatch.update({
            where: { id: dispatch.id },
            data: {
              creditNoteAmount: newCreditAmt,
              balanceAmount: newBal,
              paymentStatus: newBal === 0 ? "PAID" : dispatch.paidAmount > 0 ? "PARTIAL" : "UNPAID",
            },
          });
        }
      }

      const newSiteBal = round2(site.outstandingBalance - breakdown.totalAmount);
      await tx.siteLedgerEntry.create({
        data: {
          siteId,
          date: parsedDate,
          transactionType: "CREDIT_NOTE",
          referenceNo: creditNoteNumber,
          dispatchId: dispatchId || null,
          creditNoteId: cn.id,
          debit: 0,
          credit: breakdown.totalAmount,
          runningBalance: newSiteBal,
          notes: `Credit Note ${creditNoteNumber}: ${reason.trim()}`,
          createdById: user.id,
        },
      });

      await recalculateSiteSummary(tx, siteId);

      const cust = await tx.customer.findUnique({ where: { id: site.customerId } });
      if (cust) {
        const newCustBal = round2(cust.currentBalance - breakdown.totalAmount);
        await tx.customer.update({
          where: { id: cust.id },
          data: { currentBalance: newCustBal },
        });
        await tx.ledgerEntry.create({
          data: {
            entityType: "CUSTOMER",
            customerId: cust.id,
            siteId,
            siteDispatchId: dispatchId || null,
            date: parsedDate,
            transactionType: "CREDIT_NOTE",
            referenceNo: creditNoteNumber,
            debit: 0,
            credit: breakdown.totalAmount,
            runningBalance: newCustBal,
            notes: `Site Credit Note ${creditNoteNumber} (${site.siteName}): ${reason.trim()}`,
            createdById: user.id,
          },
        });
      }

      return cn;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "CREATE",
      module: "SITE_PAYMENT",
      recordId: created.id,
      recordTitle: created.creditNoteNumber,
      details: `Issued Credit Note ${created.creditNoteNumber} of ₹${created.totalAmount} for ${created.site.siteName}`,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: any) {
    const msg = String(error.message || "");
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
