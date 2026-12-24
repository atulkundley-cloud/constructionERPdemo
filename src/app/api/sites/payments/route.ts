import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import {
  generateUniqueSequence,
  getDateRangeFromPreset,
  recalculateSiteSummary,
  round2,
} from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("site_payments", "view");
    if (!authorized) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to view site payments" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get("siteId");
    const customerId = searchParams.get("customerId");
    const paymentMode = searchParams.get("paymentMode");
    const search = (searchParams.get("search") || "").trim();
    const preset = searchParams.get("preset") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const where: any = {
      type: "CUSTOMER",
      siteId: { not: null },
    };

    if (siteId && siteId !== "ALL") where.siteId = siteId;
    if (customerId && customerId !== "ALL") where.customerId = customerId;
    if (paymentMode && paymentMode !== "ALL") where.paymentMode = paymentMode;

    const dateRange = getDateRangeFromPreset(preset, startDate, endDate);
    if (dateRange) where.date = dateRange;

    if (search) {
      where.OR = [
        { paymentNumber: { contains: search, mode: "insensitive" } },
        { referenceNo: { contains: search, mode: "insensitive" } },
        { chequeNo: { contains: search, mode: "insensitive" } },
        { bankName: { contains: search, mode: "insensitive" } },
        { site: { siteName: { contains: search, mode: "insensitive" } } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
      ];
    }

    const payments = await prisma.payment.findMany({
      where,
      include: {
        site: {
          select: {
            id: true,
            siteNumber: true,
            siteCode: true,
            siteName: true,
            outstandingBalance: true,
          },
        },
        customer: {
          select: { id: true, name: true, mobile: true, gstin: true, address: true },
        },
        siteAllocations: {
          include: {
            dispatch: {
              select: {
                id: true,
                dispatchNumber: true,
                dispatchDate: true,
                grandTotal: true,
                balanceAmount: true,
              },
            },
          },
        },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });

    let openDispatches: any[] = [];
    let unallocatedAdvances: any[] = [];
    if (siteId && siteId !== "ALL") {
      [openDispatches, unallocatedAdvances] = await Promise.all([
        prisma.siteDispatch.findMany({
          where: {
            siteId,
            status: { not: "CANCELLED" },
            balanceAmount: { gt: 0 },
          },
          orderBy: { dispatchDate: "asc" },
          select: {
            id: true,
            dispatchNumber: true,
            dispatchDate: true,
            challanNumber: true,
            grandTotal: true,
            creditNoteAmount: true,
            paidAmount: true,
            balanceAmount: true,
            paymentStatus: true,
          },
        }),
        prisma.payment.findMany({
          where: {
            siteId,
            type: "CUSTOMER",
            unallocatedAmount: { gt: 0 },
          },
          orderBy: { date: "asc" },
        }),
      ]);
    }

    return NextResponse.json({
      success: true,
      data: payments,
      openDispatches,
      unallocatedAdvances,
    });
  } catch (error: any) {
    console.error("GET /api/sites/payments error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch site payments" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_payments", "create");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to record site payments" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      siteId,
      paymentDate,
      amount,
      paymentMode = "CASH",
      referenceNo,
      bankName,
      bankDetails,
      chequeNo,
      chequeDate,
      notes,
      proofUrl,
      isAdvance = false,
      autoAllocate = false,
      allocations = [], // [{ dispatchId, amount }]
    } = body;

    const paymentAmount = round2(amount);
    if (!siteId || !paymentAmount || paymentAmount <= 0) {
      return NextResponse.json(
        { error: "Site and positive payment amount are required" },
        { status: 400 }
      );
    }

    const parsedDate = paymentDate ? new Date(paymentDate) : new Date();
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "Invalid payment date" }, { status: 400 });
    }

    const validModes = ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "NEFT_RTGS"];
    const mode = validModes.includes(String(paymentMode).toUpperCase())
      ? String(paymentMode).toUpperCase()
      : "CASH";

    const cleanRef = referenceNo?.trim() || null;
    const cleanChequeNo = chequeNo?.trim() || null;

    if (cleanRef && mode !== "CASH") {
      const dupRef = await prisma.payment.findFirst({
        where: {
          referenceNo: cleanRef,
          type: "CUSTOMER",
        },
        select: { id: true, paymentNumber: true },
      });
      if (dupRef) {
        return NextResponse.json(
          {
            error: `Duplicate transaction reference "${cleanRef}" already recorded in receipt ${dupRef.paymentNumber}.`,
          },
          { status: 409 }
        );
      }
    }

    const company = await prisma.company.findFirst();
    const paymentPrefix = company?.paymentPrefix || "REC-26/";

    const result = await prisma.$transaction(
      async (tx) => {
        const site = await tx.site.findUnique({
          where: { id: siteId },
          include: { customer: true },
        });
        if (!site) throw new Error("NOT_FOUND:Site not found");
        if (site.isArchived) {
          throw new Error("BAD_REQUEST:Cannot record payments against an archived site");
        }

        // Guard against accidental double submit within 15 seconds
        const fifteenSecsAgo = new Date(Date.now() - 15000);
        const rapidDup = await tx.payment.findFirst({
          where: {
            siteId: site.id,
            amount: paymentAmount,
            paymentMode: mode as any,
            createdAt: { gte: fifteenSecsAgo },
          },
          select: { id: true, paymentNumber: true },
        });
        if (rapidDup) {
          throw new Error(
            `CONFLICT:Duplicate payment of ₹${paymentAmount} via ${mode} was just submitted (${rapidDup.paymentNumber}).`
          );
        }

        const paymentNumber = await generateUniqueSequence(
          tx,
          "payment",
          "paymentNumber",
          paymentPrefix,
          4
        );

        // Determine allocations
        const finalAllocations: { dispatchId: string; amount: number }[] = [];
        let totalAllocated = 0;

        if (!isAdvance && Array.isArray(allocations) && allocations.length > 0) {
          for (const alloc of allocations) {
            const allocAmt = round2(alloc.amount);
            if (!alloc.dispatchId || allocAmt <= 0) continue;

            const dispatch = await tx.siteDispatch.findUnique({
              where: { id: alloc.dispatchId },
            });
            if (!dispatch || dispatch.siteId !== site.id || dispatch.status === "CANCELLED") {
              throw new Error("BAD_REQUEST:Invalid dispatch selected for payment allocation");
            }
            if (allocAmt > round2(dispatch.balanceAmount + 0.01)) {
              throw new Error(
                `BAD_REQUEST:Allocation of ₹${allocAmt} exceeds pending balance (₹${dispatch.balanceAmount}) on dispatch ${dispatch.dispatchNumber}`
              );
            }

            finalAllocations.push({
              dispatchId: dispatch.id,
              amount: Math.min(allocAmt, dispatch.balanceAmount),
            });
            totalAllocated = round2(totalAllocated + Math.min(allocAmt, dispatch.balanceAmount));
          }
        } else if (!isAdvance && autoAllocate) {
          const openDispatches = await tx.siteDispatch.findMany({
            where: {
              siteId: site.id,
              status: { not: "CANCELLED" },
              balanceAmount: { gt: 0 },
            },
            orderBy: { dispatchDate: "asc" },
          });

          let remaining = paymentAmount;
          for (const d of openDispatches) {
            if (remaining <= 0) break;
            const apply = round2(Math.min(remaining, d.balanceAmount));
            if (apply > 0) {
              finalAllocations.push({ dispatchId: d.id, amount: apply });
              totalAllocated = round2(totalAllocated + apply);
              remaining = round2(remaining - apply);
            }
          }
        }

        if (totalAllocated > round2(paymentAmount + 0.01)) {
          throw new Error(
            `BAD_REQUEST:Total allocated amount (₹${totalAllocated}) cannot exceed payment amount (₹${paymentAmount})`
          );
        }

        const unallocatedAmount = Math.max(0, round2(paymentAmount - totalAllocated));
        const markAsAdvance = Boolean(isAdvance || unallocatedAmount > 0);

        const payment = await tx.payment.create({
          data: {
            paymentNumber,
            type: "CUSTOMER",
            customerId: site.customerId,
            siteId: site.id,
            date: parsedDate,
            amount: paymentAmount,
            allocatedAmount: totalAllocated,
            unallocatedAmount,
            isAdvance: markAsAdvance,
            paymentMode: mode as any,
            referenceNo: cleanRef,
            bankName: bankName?.trim() || null,
            bankDetails: bankDetails?.trim() || null,
            chequeNo: cleanChequeNo,
            chequeDate: chequeDate ? new Date(chequeDate) : null,
            proofUrl: proofUrl?.trim() || null,
            notes: notes?.trim() || null,
            isLocked: true,
            createdById: user.id,
          },
          include: {
            site: true,
            customer: true,
          },
        });

        // Apply dispatch allocations
        for (const alloc of finalAllocations) {
          await tx.sitePaymentAllocation.create({
            data: {
              paymentId: payment.id,
              siteId: site.id,
              dispatchId: alloc.dispatchId,
              amount: alloc.amount,
              notes: `Allocated from ${paymentNumber}`,
            },
          });

          const d = await tx.siteDispatch.findUnique({ where: { id: alloc.dispatchId } });
          if (d) {
            const newPaid = round2(d.paidAmount + alloc.amount);
            const newBal = Math.max(0, round2(d.grandTotal - d.creditNoteAmount - newPaid));
            await tx.siteDispatch.update({
              where: { id: d.id },
              data: {
                paidAmount: newPaid,
                balanceAmount: newBal,
                paymentStatus: newBal === 0 ? "PAID" : newPaid > 0 ? "PARTIAL" : "UNPAID",
              },
            });
          }
        }

        // Update Site Ledger once
        const newSiteOutstanding = round2(site.outstandingBalance - paymentAmount);
        await tx.siteLedgerEntry.create({
          data: {
            siteId: site.id,
            date: parsedDate,
            transactionType:
              totalAllocated === 0 ? "ADVANCE_PAYMENT" : "PAYMENT",
            referenceNo: paymentNumber,
            paymentId: payment.id,
            debit: 0,
            credit: paymentAmount,
            runningBalance: newSiteOutstanding,
            notes: `${totalAllocated === 0 ? "Advance " : ""}Payment Received (${mode})${cleanRef ? ` • Ref: ${cleanRef}` : ""}${notes ? ` • ${notes}` : ""}`,
            createdById: user.id,
          },
        });

        await recalculateSiteSummary(tx, site.id);

        // Update Customer Master & Customer Ledger ONCE (no duplicate posting)
        const freshCustomer = await tx.customer.findUnique({ where: { id: site.customerId } });
        if (freshCustomer) {
          const newCustBalance = round2(freshCustomer.currentBalance - paymentAmount);
          await tx.customer.update({
            where: { id: freshCustomer.id },
            data: {
              totalPaid: round2(freshCustomer.totalPaid + paymentAmount),
              currentBalance: newCustBalance,
            },
          });

          await tx.ledgerEntry.create({
            data: {
              entityType: "CUSTOMER",
              customerId: freshCustomer.id,
              siteId: site.id,
              paymentId: payment.id,
              date: parsedDate,
              transactionType: "PAYMENT",
              referenceNo: paymentNumber,
              debit: 0,
              credit: paymentAmount,
              runningBalance: newCustBalance,
              notes: `Site Payment ${paymentNumber} — ${site.siteName} (${mode})${cleanRef ? ` • Ref: ${cleanRef}` : ""}`,
              createdById: user.id,
            },
          });
        }

        const fullPayment = await tx.payment.findUnique({
          where: { id: payment.id },
          include: {
            site: true,
            customer: true,
            siteAllocations: {
              include: { dispatch: true },
            },
          },
        });

        return fullPayment!;
      },
      { maxWait: 15000, timeout: 30000 }
    );

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "CREATE",
      module: "SITE_PAYMENT",
      recordId: result.id,
      recordTitle: result.paymentNumber,
      details: {
        siteName: result.site?.siteName,
        customer: result.customer?.name,
        amount: result.amount,
        allocatedAmount: result.allocatedAmount,
        unallocatedAmount: result.unallocatedAmount,
        mode: result.paymentMode,
      },
    });

    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/sites/payments error:", error);
    const msg = String(error.message || "");
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
    }
    if (msg.startsWith("BAD_REQUEST:")) {
      return NextResponse.json({ error: msg.slice(12) }, { status: 400 });
    }
    if (msg.startsWith("CONFLICT:")) {
      return NextResponse.json({ error: msg.slice(9) }, { status: 409 });
    }
    return NextResponse.json(
      { error: error.message || "Failed to record site payment" },
      { status: 500 }
    );
  }
}

export async function PUT() {
  return NextResponse.json(
    { error: "Finalized payment receipts cannot be modified." },
    { status: 403 }
  );
}

export async function DELETE() {
  return NextResponse.json(
    { error: "Finalized payment receipts cannot be deleted." },
    { status: 403 }
  );
}
