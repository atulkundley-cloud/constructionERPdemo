import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { getDateRangeFromPreset, round2 } from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("sites", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const preset = searchParams.get("preset") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const siteId = searchParams.get("siteId");
    const customerId = searchParams.get("customerId");

    const dateRange = getDateRangeFromPreset(preset, startDate, endDate);

    const siteWhere: any = { isArchived: false };
    if (siteId && siteId !== "ALL") siteWhere.id = siteId;
    if (customerId && customerId !== "ALL") siteWhere.customerId = customerId;

    const sites = await prisma.site.findMany({
      where: siteWhere,
      include: {
        customer: { select: { id: true, name: true, mobile: true } },
      },
      orderBy: { outstandingBalance: "desc" },
    });

    const siteIds = sites.map((s) => s.id);

    const dispatchWhere: any = {
      siteId: { in: siteIds },
      status: { not: "CANCELLED" },
    };
    if (dateRange) dispatchWhere.dispatchDate = dateRange;

    const paymentWhere: any = {
      siteId: { in: siteIds },
      type: "CUSTOMER",
    };
    if (dateRange) paymentWhere.date = dateRange;

    const returnWhere: any = {
      siteId: { in: siteIds },
      status: "APPROVED",
    };
    if (dateRange) returnWhere.returnDate = dateRange;

    const chargeWhere: any = {
      siteId: { in: siteIds },
    };
    if (dateRange) chargeWhere.date = dateRange;

    const [dispatches, payments, returns, charges, recentLedger] = await Promise.all([
      prisma.siteDispatch.findMany({
        where: dispatchWhere,
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          customer: { select: { id: true, name: true } },
          items: { select: { quantity: true, product: { select: { name: true } } } },
        },
        orderBy: { dispatchDate: "desc" },
      }),
      prisma.payment.findMany({
        where: paymentWhere,
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          customer: { select: { id: true, name: true } },
        },
        orderBy: { date: "desc" },
      }),
      prisma.siteMaterialReturn.findMany({
        where: returnWhere,
        select: { id: true, siteId: true, returnQuantity: true, totalAmount: true, returnDate: true },
      }),
      prisma.siteOtherCharge.findMany({
        where: chargeWhere,
        select: { id: true, siteId: true, totalAmount: true, date: true },
      }),
      prisma.siteLedgerEntry.findMany({
        where: { siteId: { in: siteIds }, ...(dateRange ? { date: dateRange } : {}) },
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 25,
      }),
    ]);

    const openDispatchesAll = await prisma.siteDispatch.findMany({
      where: { siteId: { in: siteIds }, status: { not: "CANCELLED" }, balanceAmount: { gt: 0 } },
      select: { siteId: true, balanceAmount: true },
    });

    const totalMaterialSuppliedQty = round2(
      dispatches.reduce(
        (sum, d) => sum + d.items.reduce((s2, i) => s2 + (i.quantity || 0), 0),
        0
      )
    );
    const totalSalesValue = round2(dispatches.reduce((sum, d) => sum + (d.grandTotal || 0), 0));
    const totalAmountReceived = round2(payments.reduce((sum, p) => sum + (p.amount || 0), 0));
    const totalMaterialReturns = round2(returns.reduce((sum, r) => sum + (r.totalAmount || 0), 0));
    const totalMaterialReturnsQty = round2(returns.reduce((sum, r) => sum + (r.returnQuantity || 0), 0));
    const totalOtherCharges = round2(charges.reduce((sum, c) => sum + (c.totalAmount || 0), 0));
    const totalOutstanding = round2(sites.reduce((sum, s) => sum + (s.outstandingBalance || 0), 0));
    const totalPendingPayments = round2(
      openDispatchesAll.reduce((sum, d) => sum + (d.balanceAmount || 0), 0)
    );

    const allDates: Date[] = [];
    dispatches.forEach((d) => allDates.push(new Date(d.dispatchDate)));
    payments.forEach((p) => allDates.push(new Date(p.date)));
    returns.forEach((r) => allDates.push(new Date(r.returnDate)));
    charges.forEach((c) => allDates.push(new Date(c.date)));

    const lastTransactionDate =
      allDates.length > 0 ? new Date(Math.max(...allDates.map((d) => d.getTime()))) : null;

    return NextResponse.json({
      success: true,
      data: {
        kpis: {
          activeSitesCount: sites.filter((s) => s.status === "ACTIVE").length,
          totalSitesCount: sites.length,
          totalMaterialSuppliedQty,
          totalSalesValue,
          totalAmountReceived,
          totalOutstanding,
          totalMaterialReturns,
          totalMaterialReturnsQty,
          totalPendingPayments,
          totalOtherCharges,
          totalDispatchesCount: dispatches.length,
          lastTransactionDate,
        },
        sites,
        recentDispatches: dispatches.slice(0, 10),
        recentPayments: payments.slice(0, 10),
        recentLedger,
      },
    });
  } catch (error: any) {
    console.error("GET /api/sites/dashboard error:", error);
    return NextResponse.json({ error: error.message || "Failed to load site dashboard" }, { status: 500 });
  }
}
