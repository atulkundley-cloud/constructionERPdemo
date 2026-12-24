import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { getDateRangeFromPreset, round2 } from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_reports", "view");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to view site reports" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get("siteId");
    const customerId = searchParams.get("customerId");
    const preset = searchParams.get("preset") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const dateRange = getDateRangeFromPreset(preset, startDate, endDate);

    const siteWhere: any = { isArchived: false };
    if (siteId && siteId !== "ALL") siteWhere.id = siteId;
    if (customerId && customerId !== "ALL") siteWhere.customerId = customerId;

    const sites = await prisma.site.findMany({
      where: siteWhere,
      include: {
        customer: { select: { id: true, name: true, mobile: true, currentBalance: true } },
      },
      orderBy: { siteName: "asc" },
    });

    const siteIds = sites.map((s) => s.id);
    const dispatchDateWhere = dateRange ? { dispatchDate: dateRange } : {};
    const dateWhere = dateRange ? { date: dateRange } : {};
    const returnDateWhere = dateRange ? { returnDate: dateRange } : {};

    const [
      dispatches,
      payments,
      approvedReturns,
      otherCharges,
      materialStocks,
      receivedTransfers,
      outTransfers,
    ] = await Promise.all([
      prisma.siteDispatch.findMany({
        where: { siteId: { in: siteIds }, status: { not: "CANCELLED" }, ...dispatchDateWhere },
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          customer: { select: { id: true, name: true, mobile: true } },
          items: { include: { product: { include: { unit: true } } } },
        },
        orderBy: { dispatchDate: "desc" },
      }),
      prisma.payment.findMany({
        where: { siteId: { in: siteIds }, type: "CUSTOMER", ...dateWhere },
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          customer: { select: { id: true, name: true } },
        },
        orderBy: { date: "desc" },
      }),
      prisma.siteMaterialReturn.findMany({
        where: { siteId: { in: siteIds }, status: "APPROVED", ...returnDateWhere },
        include: { product: true },
      }),
      prisma.siteOtherCharge.findMany({
        where: { siteId: { in: siteIds }, ...dateWhere },
      }),
      prisma.siteMaterialStock.findMany({
        where: { siteId: { in: siteIds } },
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          product: { include: { unit: true, category: true } },
        },
      }),
      prisma.siteTransfer.findMany({
        where: { toSiteId: { in: siteIds }, status: "RECEIVED" },
        include: { items: true },
      }),
      prisma.siteTransfer.findMany({
        where: { fromSiteId: { in: siteIds }, status: { in: ["IN_TRANSIT", "RECEIVED"] } },
        include: { items: true },
      }),
    ]);

    // 1. Site-wise Material Supply Report
    const materialSupplyReport = sites.map((s) => {
      const siteDispatches = dispatches.filter((d) => d.siteId === s.id);
      const siteReturns = approvedReturns.filter((r) => r.siteId === s.id);
      const totalQty = round2(
        siteDispatches.reduce(
          (sum, d) => sum + d.items.reduce((s2, i) => s2 + i.quantity, 0),
          0
        )
      );
      const taxableValue = round2(siteDispatches.reduce((sum, d) => sum + d.taxableAmount, 0));
      const taxAmount = round2(siteDispatches.reduce((sum, d) => sum + d.taxAmount, 0));
      const grossSupplied = round2(siteDispatches.reduce((sum, d) => sum + d.grandTotal, 0));
      const returnsVal = round2(siteReturns.reduce((sum, r) => sum + r.totalAmount, 0));
      const returnedQty = round2(siteReturns.reduce((sum, r) => sum + r.returnQuantity, 0));

      return {
        id: s.id,
        siteNumber: s.siteNumber,
        siteCode: s.siteCode,
        siteName: s.siteName,
        customerName: s.customer.name,
        dispatchCount: siteDispatches.length,
        totalQtySupplied: totalQty,
        returnedQty,
        netQtySupplied: round2(totalQty - returnedQty),
        taxableValue,
        taxAmount,
        grossSuppliedValue: grossSupplied,
        returnsValue: returnsVal,
        netSupplyValue: round2(grossSupplied - returnsVal),
      };
    });

    // 2. Site-wise Payment Collection Report
    const paymentCollectionReport = sites.map((s) => {
      const sitePays = payments.filter((p) => p.siteId === s.id);
      const byMode = (mode: string) =>
        round2(sitePays.filter((p) => p.paymentMode === mode).reduce((a, b) => a + b.amount, 0));
      return {
        id: s.id,
        siteNumber: s.siteNumber,
        siteCode: s.siteCode,
        siteName: s.siteName,
        customerName: s.customer.name,
        receiptCount: sitePays.length,
        cashAmount: byMode("CASH"),
        upiAmount: byMode("UPI"),
        bankAmount: round2(byMode("BANK_TRANSFER") + byMode("NEFT_RTGS")),
        chequeAmount: byMode("CHEQUE"),
        allocatedAmount: round2(sitePays.reduce((a, b) => a + (b.allocatedAmount || 0), 0)),
        advanceAmount: round2(sitePays.reduce((a, b) => a + (b.unallocatedAmount || 0), 0)),
        totalCollected: round2(sitePays.reduce((a, b) => a + b.amount, 0)),
      };
    });

    // 3. Site-wise Outstanding Report
    const outstandingReport = sites.map((s) => {
      const totalSiteDebit = round2(
        s.openingBalance + s.totalMaterialSupplied + s.totalOtherCharges - s.totalCreditNotes
      );
      return {
        id: s.id,
        siteNumber: s.siteNumber,
        siteCode: s.siteCode,
        siteName: s.siteName,
        customerName: s.customer.name,
        mobile: s.mobile,
        status: s.status,
        openingBalance: s.openingBalance,
        materialSales: s.totalMaterialSupplied,
        otherCharges: s.totalOtherCharges,
        creditNotes: s.totalCreditNotes,
        totalSiteDebit,
        paymentsReceived: s.totalPaymentsReceived,
        allocatedPayments: s.totalAllocatedPayments,
        advanceCredits: s.totalAdvanceBalance,
        netOutstanding: s.outstandingBalance,
      };
    });

    // 4. Client-wise All Sites Summary
    const clientMap = new Map<string, any>();
    for (const s of sites) {
      const cid = s.customerId;
      if (!clientMap.has(cid)) {
        clientMap.set(cid, {
          id: cid,
          customerName: s.customer.name,
          mobile: s.customer.mobile,
          totalSites: 0,
          activeSites: 0,
          openingBalance: 0,
          totalMaterialSales: 0,
          totalOtherCharges: 0,
          totalCreditNotes: 0,
          totalSiteDebit: 0,
          totalSitePayments: 0,
          totalSiteOutstanding: 0,
          customerLedgerBalance: s.customer.currentBalance,
        });
      }
      const c = clientMap.get(cid);
      c.totalSites += 1;
      if (s.status === "ACTIVE") c.activeSites += 1;
      c.openingBalance = round2(c.openingBalance + s.openingBalance);
      c.totalMaterialSales = round2(c.totalMaterialSales + s.totalMaterialSupplied);
      c.totalOtherCharges = round2(c.totalOtherCharges + s.totalOtherCharges);
      c.totalCreditNotes = round2(c.totalCreditNotes + s.totalCreditNotes);
      c.totalSiteDebit = round2(
        c.totalSiteDebit +
          (s.openingBalance + s.totalMaterialSupplied + s.totalOtherCharges - s.totalCreditNotes)
      );
      c.totalSitePayments = round2(c.totalSitePayments + s.totalPaymentsReceived);
      c.totalSiteOutstanding = round2(c.totalSiteOutstanding + s.outstandingBalance);
    }
    const clientSummaryReport = Array.from(clientMap.values());

    // 5. Material Consumption by Site
    const materialConsumptionReport = materialStocks.map((ms) => ({
      id: ms.id,
      siteId: ms.siteId,
      siteCode: ms.site.siteCode,
      siteName: ms.site.siteName,
      productName: ms.product.name,
      sku: ms.product.sku,
      category: ms.product.category?.name || "General",
      unit: ms.product.unit?.code || "PCS",
      quantityDispatched: ms.quantityDispatched,
      quantityReturned: ms.quantityReturned,
      quantityTransferredOut: ms.quantityTransferredOut,
      quantityTransferredIn: ms.quantityTransferredIn,
      netConsumedQty: ms.netQuantity,
      avgUnitCost: ms.avgUnitCost,
      estimatedConsumptionCost: round2(ms.netQuantity * (ms.avgUnitCost || ms.product.purchasePrice || 0)),
    }));

    // 6. Date-wise Dispatch Report
    const dateDispatchReport = dispatches.map((d) => ({
      id: d.id,
      dispatchDate: d.dispatchDate,
      dispatchNumber: d.dispatchNumber,
      challanNumber: d.challanNumber || "-",
      siteCode: d.site.siteCode,
      siteName: d.site.siteName,
      customerName: d.customer.name,
      vehicleNumber: d.vehicleNumber || "-",
      itemCount: d.items.length,
      totalQty: round2(d.items.reduce((s, i) => s + i.quantity, 0)),
      taxableAmount: d.taxableAmount,
      taxAmount: d.taxAmount,
      grandTotal: d.grandTotal,
      paidAmount: d.paidAmount,
      balanceAmount: d.balanceAmount,
      status: d.status,
      paymentStatus: d.paymentStatus,
    }));

    // 7. Pending Payment Report
    const openDispatches = await prisma.siteDispatch.findMany({
      where: {
        siteId: { in: siteIds },
        status: { not: "CANCELLED" },
        balanceAmount: { gt: 0 },
      },
      include: {
        site: { select: { id: true, siteCode: true, siteName: true, mobile: true } },
        customer: { select: { id: true, name: true, mobile: true } },
      },
      orderBy: { dispatchDate: "asc" },
    });

    const nowMs = Date.now();
    const pendingPaymentReport = openDispatches.map((d) => ({
      id: d.id,
      dispatchDate: d.dispatchDate,
      dispatchNumber: d.dispatchNumber,
      challanNumber: d.challanNumber || "-",
      siteCode: d.site.siteCode,
      siteName: d.site.siteName,
      customerName: d.customer.name,
      mobile: d.site.mobile || d.customer.mobile,
      grandTotal: d.grandTotal,
      creditNoteAmount: d.creditNoteAmount,
      paidAmount: d.paidAmount,
      pendingAmount: d.balanceAmount,
      daysOverdue: Math.max(
        0,
        Math.floor((nowMs - new Date(d.dispatchDate).getTime()) / (1000 * 60 * 60 * 24))
      ),
      paymentStatus: d.paymentStatus,
    }));

    // 8. Site Profitability Report (Admin only, and only where cost & revenue data exist)
    const canViewProfit = user.role === "ADMIN";
    let profitabilityReport: any[] = [];
    if (canViewProfit) {
      profitabilityReport = sites.map((s) => {
        const sDispatches = dispatches.filter((d) => d.siteId === s.id);
        const sReturns = approvedReturns.filter((r) => r.siteId === s.id);
        const sCharges = otherCharges.filter((c) => c.siteId === s.id);
        const sTrfIn = receivedTransfers.filter((t) => t.toSiteId === s.id);
        const sTrfOut = outTransfers.filter((t) => t.fromSiteId === s.id);

        let materialRevenueExGst = 0;
        let materialCost = 0;
        let hasMissingCost = false;
        let hasRevenue = false;

        for (const d of sDispatches) {
          if (d.taxableAmount > 0) hasRevenue = true;
          materialRevenueExGst = round2(materialRevenueExGst + d.taxableAmount);
          for (const item of d.items) {
            const unitCost = item.costPrice > 0 ? item.costPrice : item.product?.purchasePrice || 0;
            if (unitCost <= 0) hasMissingCost = true;
            materialCost = round2(materialCost + unitCost * item.quantity);
          }
        }

        let returnsRevenueExGst = 0;
        let returnsCostRestored = 0;
        for (const r of sReturns) {
          returnsRevenueExGst = round2(returnsRevenueExGst + r.taxableAmount);
          const unitCost = r.product?.purchasePrice || 0;
          returnsCostRestored = round2(returnsCostRestored + unitCost * r.returnQuantity);
        }

        const otherChargesExGst = round2(sCharges.reduce((sum, c) => sum + c.amount, 0));
        const netRevenue = round2(materialRevenueExGst - returnsRevenueExGst + otherChargesExGst);

        const transferInCost = round2(
          sTrfIn.reduce(
            (sum, t) => sum + t.items.reduce((s2, i) => s2 + i.unitCost * i.receivedQty, 0),
            0
          )
        );
        const transferOutCost = round2(
          sTrfOut.reduce(
            (sum, t) => sum + t.items.reduce((s2, i) => s2 + i.unitCost * i.dispatchedQty, 0),
            0
          )
        );

        const netMaterialCost = round2(
          Math.max(0, materialCost - returnsCostRestored + transferInCost - transferOutCost)
        );
        const hasValidData = hasRevenue && !hasMissingCost && netMaterialCost > 0;
        const grossProfit = hasValidData ? round2(netRevenue - netMaterialCost) : null;
        const marginPercent =
          hasValidData && netRevenue > 0
            ? round2((grossProfit! / netRevenue) * 100)
            : null;

        return {
          id: s.id,
          siteCode: s.siteCode,
          siteName: s.siteName,
          customerName: s.customer.name,
          netRevenueExGst: netRevenue,
          netMaterialCost: hasValidData ? netMaterialCost : null,
          transferCostAdjustment: round2(transferInCost - transferOutCost),
          grossProfit,
          marginPercent,
          costDataAvailable: hasValidData,
          note: !hasRevenue
            ? "No revenue dispatches in period"
            : hasMissingCost || netMaterialCost <= 0
            ? "Missing product purchase cost"
            : "Verified cost & revenue",
        };
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        canViewProfit,
        materialSupplyReport,
        paymentCollectionReport,
        outstandingReport,
        clientSummaryReport,
        materialConsumptionReport,
        dateDispatchReport,
        pendingPaymentReport,
        profitabilityReport,
      },
    });
  } catch (error: any) {
    console.error("GET /api/sites/reports error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
