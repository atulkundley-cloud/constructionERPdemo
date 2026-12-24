import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { recalculateSiteSummary, round2, TX_OPTIONS } from "@/lib/sites";

/**
 * Allocate an existing unallocated/advance payment to open dispatches on the same site.
 * Does NOT duplicate customer payments or alter total cash received.
 */
export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_payments", "edit");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to allocate payments" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { paymentId, allocations } = body;

    if (!paymentId || !Array.isArray(allocations) || allocations.length === 0) {
      return NextResponse.json(
        { error: "Payment ID and at least one dispatch allocation are required" },
        { status: 400 }
      );
    }

    const updatedPayment = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { site: true },
      });

      if (!payment || !payment.siteId) {
        throw new Error("NOT_FOUND:Site payment receipt not found");
      }
      if (payment.unallocatedAmount <= 0) {
        throw new Error("BAD_REQUEST:This receipt has no remaining unallocated advance balance");
      }

      let newlyAllocated = 0;

      for (const alloc of allocations) {
        const amt = round2(alloc.amount);
        if (!alloc.dispatchId || amt <= 0) continue;

        const dispatch = await tx.siteDispatch.findUnique({
          where: { id: alloc.dispatchId },
        });
        if (!dispatch || dispatch.siteId !== payment.siteId || dispatch.status === "CANCELLED") {
          throw new Error("BAD_REQUEST:Invalid dispatch for allocation on this site");
        }
        if (amt > round2(dispatch.balanceAmount + 0.01)) {
          throw new Error(
            `BAD_REQUEST:Allocation ₹${amt} exceeds balance due (₹${dispatch.balanceAmount}) on ${dispatch.dispatchNumber}`
          );
        }

        const existingAlloc = await tx.sitePaymentAllocation.findUnique({
          where: {
            paymentId_dispatchId: {
              paymentId: payment.id,
              dispatchId: dispatch.id,
            },
          },
        });

        const apply = Math.min(amt, dispatch.balanceAmount);
        if (existingAlloc) {
          await tx.sitePaymentAllocation.update({
            where: { id: existingAlloc.id },
            data: { amount: round2(existingAlloc.amount + apply) },
          });
        } else {
          await tx.sitePaymentAllocation.create({
            data: {
              paymentId: payment.id,
              siteId: payment.siteId,
              dispatchId: dispatch.id,
              amount: apply,
              notes: `Advance allocation from ${payment.paymentNumber}`,
            },
          });
        }

        const newPaid = round2(dispatch.paidAmount + apply);
        const newBal = Math.max(0, round2(dispatch.grandTotal - dispatch.creditNoteAmount - newPaid));
        await tx.siteDispatch.update({
          where: { id: dispatch.id },
          data: {
            paidAmount: newPaid,
            balanceAmount: newBal,
            paymentStatus: newBal === 0 ? "PAID" : "PARTIAL",
          },
        });

        newlyAllocated = round2(newlyAllocated + apply);
      }

      if (newlyAllocated <= 0) {
        throw new Error("BAD_REQUEST:No valid positive allocation amount provided");
      }
      if (newlyAllocated > round2(payment.unallocatedAmount + 0.01)) {
        throw new Error(
          `BAD_REQUEST:Total newly allocated (₹${newlyAllocated}) exceeds unallocated advance (₹${payment.unallocatedAmount})`
        );
      }

      const nextAllocated = round2(payment.allocatedAmount + newlyAllocated);
      const nextUnallocated = Math.max(0, round2(payment.amount - nextAllocated));

      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          allocatedAmount: nextAllocated,
          unallocatedAmount: nextUnallocated,
        },
        include: {
          site: true,
          customer: true,
          siteAllocations: { include: { dispatch: true } },
        },
      });

      await recalculateSiteSummary(tx, payment.siteId);
      return updated;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "ALLOCATE",
      module: "SITE_PAYMENT",
      recordId: updatedPayment.id,
      recordTitle: updatedPayment.paymentNumber,
      details: `Allocated advance payment ${updatedPayment.paymentNumber} (Allocated: ₹${updatedPayment.allocatedAmount}, Remaining Advance: ₹${updatedPayment.unallocatedAmount})`,
    });

    return NextResponse.json({ success: true, data: updatedPayment });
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
