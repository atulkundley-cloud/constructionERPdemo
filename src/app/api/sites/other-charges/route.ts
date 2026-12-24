import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { calculateGSTBreakdown } from "@/lib/format";
import { generateUniqueSequence, recalculateSiteSummary, round2, TX_OPTIONS } from "@/lib/sites";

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

    const charges = await prisma.siteOtherCharge.findMany({
      where,
      include: {
        site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: { date: "desc" },
    });

    return NextResponse.json({ success: true, data: charges });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_payments", "create");
    if (!authorized || !user) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { siteId, date, category, description, amount, gstRate = 0 } = body;

    const baseAmount = round2(amount);
    if (!siteId || !category?.trim() || !description?.trim() || baseAmount <= 0) {
      return NextResponse.json(
        { error: "Site, category, description, and positive amount are required" },
        { status: 400 }
      );
    }

    const parsedDate = date ? new Date(date) : new Date();
    const breakdown = calculateGSTBreakdown({
      rate: baseAmount,
      quantity: 1,
      gstRate: round2(gstRate),
      isInterState: false,
    });

    const charge = await prisma.$transaction(async (tx) => {
      const site = await tx.site.findUnique({ where: { id: siteId } });
      if (!site) throw new Error("NOT_FOUND:Site not found");
      if (site.isArchived) throw new Error("BAD_REQUEST:Cannot post charges to archived site");

      const chargeNumber = await generateUniqueSequence(
        tx,
        "siteOtherCharge",
        "chargeNumber",
        "CHG-26/",
        4
      );

      const created = await tx.siteOtherCharge.create({
        data: {
          chargeNumber,
          siteId: site.id,
          date: parsedDate,
          category: category.trim(),
          description: description.trim(),
          amount: breakdown.taxableAmount,
          gstRate: breakdown.gstRate,
          taxAmount: breakdown.taxAmount,
          totalAmount: breakdown.totalAmount,
          isLocked: true,
          createdById: user.id,
        },
        include: { site: true },
      });

      const newSiteBal = round2(site.outstandingBalance + breakdown.totalAmount);
      await tx.siteLedgerEntry.create({
        data: {
          siteId: site.id,
          date: parsedDate,
          transactionType: "OTHER_CHARGE",
          referenceNo: chargeNumber,
          otherChargeId: created.id,
          debit: breakdown.totalAmount,
          credit: 0,
          runningBalance: newSiteBal,
          notes: `Other Charge (${category.trim()}): ${description.trim()}`,
          createdById: user.id,
        },
      });

      await recalculateSiteSummary(tx, site.id);

      const cust = await tx.customer.findUnique({ where: { id: site.customerId } });
      if (cust) {
        const newCustBal = round2(cust.currentBalance + breakdown.totalAmount);
        await tx.customer.update({
          where: { id: cust.id },
          data: {
            totalSales: round2(cust.totalSales + breakdown.totalAmount),
            currentBalance: newCustBal,
          },
        });

        await tx.ledgerEntry.create({
          data: {
            entityType: "CUSTOMER",
            customerId: cust.id,
            siteId: site.id,
            date: parsedDate,
            transactionType: "OTHER_CHARGE",
            referenceNo: chargeNumber,
            debit: breakdown.totalAmount,
            credit: 0,
            runningBalance: newCustBal,
            notes: `Site Other Charge ${chargeNumber} (${site.siteName}) — ${category.trim()}`,
            createdById: user.id,
          },
        });
      }

      return created;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "CREATE",
      module: "SITE_PAYMENT",
      recordId: charge.id,
      recordTitle: charge.chargeNumber,
      details: `Added site other charge ${charge.chargeNumber} (₹${charge.totalAmount}) on ${charge.site.siteName}`,
    });

    return NextResponse.json({ success: true, data: charge }, { status: 201 });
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
