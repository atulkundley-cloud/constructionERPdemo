import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { getDateRangeFromPreset, round2 } from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("site_dispatch", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get("siteId");
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const txType = searchParams.get("transactionType") || "ALL"; // ALL, DISPATCH, RETURN, TRANSFER_IN, TRANSFER_OUT
    const preset = searchParams.get("preset") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const dateRange = getDateRangeFromPreset(preset, startDate, endDate);
    const rows: any[] = [];

    // 1. Dispatches (Material Supply)
    if (txType === "ALL" || txType === "DISPATCH") {
      const dispatchWhere: any = {};
      if (siteId && siteId !== "ALL") dispatchWhere.siteId = siteId;
      if (dateRange) dispatchWhere.dispatchDate = dateRange;

      const dispatches = await prisma.siteDispatch.findMany({
        where: dispatchWhere,
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          customer: { select: { id: true, name: true, mobile: true, gstin: true, address: true, city: true, state: true, stateCode: true } },
          items: {
            include: {
              product: { include: { unit: true } },
              warehouse: { select: { id: true, name: true, code: true } },
            },
          },
        },
        orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
      });

      for (const d of dispatches) {
        for (const item of d.items) {
          const matName = item.description || item.product.name;
          const sku = item.product.sku;
          if (
            search &&
            !matName.toLowerCase().includes(search) &&
            !sku.toLowerCase().includes(search) &&
            !d.dispatchNumber.toLowerCase().includes(search) &&
            !(d.challanNumber || "").toLowerCase().includes(search)
          ) {
            continue;
          }

          const tax = round2(item.cgstAmount + item.sgstAmount + item.igstAmount);
          rows.push({
            id: `disp-${item.id}`,
            rowType: "DISPATCH",
            date: d.dispatchDate,
            dispatchNumber: d.dispatchNumber,
            challanNumber: d.challanNumber,
            siteId: d.siteId,
            siteName: d.site.siteName,
            siteCode: d.site.siteCode,
            customerName: d.customer.name,
            materialName: matName,
            sku,
            warehouseName: item.warehouse.name,
            quantity: item.quantity,
            unit: item.unit || item.product.unit?.code || "PCS",
            rate: item.rate,
            tax,
            gstRate: item.gstRate,
            totalAmount: item.totalAmount,
            status: d.status,
            paymentStatus: d.paymentStatus,
            dispatch: d,
          });
        }
      }
    }

    // 2. Material Returns
    if (txType === "ALL" || txType === "RETURN") {
      const returnWhere: any = {};
      if (siteId && siteId !== "ALL") returnWhere.siteId = siteId;
      if (dateRange) returnWhere.returnDate = dateRange;

      const returns = await prisma.siteMaterialReturn.findMany({
        where: returnWhere,
        include: {
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          dispatch: {
            include: {
              site: true,
              customer: true,
              items: { include: { product: { include: { unit: true } }, warehouse: true } },
            },
          },
          product: { include: { unit: true } },
          warehouse: { select: { id: true, name: true } },
        },
        orderBy: [{ returnDate: "desc" }, { createdAt: "desc" }],
      });

      for (const r of returns) {
        const matName = r.product.name;
        const sku = r.product.sku;
        if (
          search &&
          !matName.toLowerCase().includes(search) &&
          !sku.toLowerCase().includes(search) &&
          !r.returnNumber.toLowerCase().includes(search) &&
          !r.dispatch.dispatchNumber.toLowerCase().includes(search)
        ) {
          continue;
        }

        rows.push({
          id: `ret-${r.id}`,
          rowType: "RETURN",
          date: r.returnDate,
          dispatchNumber: `${r.returnNumber} (Ref: ${r.dispatch.dispatchNumber})`,
          challanNumber: null,
          siteId: r.siteId,
          siteName: r.site.siteName,
          siteCode: r.site.siteCode,
          customerName: r.dispatch.customer?.name || "",
          materialName: matName,
          sku,
          warehouseName: r.warehouse.name,
          quantity: -r.returnQuantity,
          unit: r.unit || r.product.unit?.code || "PCS",
          rate: r.rate,
          tax: -r.taxAmount,
          gstRate: r.gstRate,
          totalAmount: -r.totalAmount,
          status: r.status,
          paymentStatus: r.condition,
          dispatch: r.dispatch,
          returnRecord: r,
        });
      }
    }

    // 3. Site Transfers (Out & In)
    if (txType === "ALL" || txType === "TRANSFER_OUT" || txType === "TRANSFER_IN") {
      const trfWhere: any = {};
      if (siteId && siteId !== "ALL") {
        if (txType === "TRANSFER_OUT") trfWhere.fromSiteId = siteId;
        else if (txType === "TRANSFER_IN") trfWhere.toSiteId = siteId;
        else trfWhere.OR = [{ fromSiteId: siteId }, { toSiteId: siteId }];
      }
      if (dateRange) trfWhere.transferDate = dateRange;

      const transfers = await prisma.siteTransfer.findMany({
        where: trfWhere,
        include: {
          fromSite: { select: { id: true, siteCode: true, siteName: true } },
          toSite: { select: { id: true, siteCode: true, siteName: true } },
          items: { include: { product: { include: { unit: true } } } },
        },
        orderBy: [{ transferDate: "desc" }, { createdAt: "desc" }],
      });

      for (const t of transfers) {
        const showOut =
          (txType === "ALL" || txType === "TRANSFER_OUT") &&
          (!siteId || siteId === "ALL" || t.fromSiteId === siteId);
        const showIn =
          (txType === "ALL" || txType === "TRANSFER_IN") &&
          (!siteId || siteId === "ALL" || t.toSiteId === siteId);

        for (const item of t.items) {
          const matName = item.product.name;
          const sku = item.product.sku;
          if (
            search &&
            !matName.toLowerCase().includes(search) &&
            !sku.toLowerCase().includes(search) &&
            !t.transferNumber.toLowerCase().includes(search)
          ) {
            continue;
          }

          if (showOut) {
            rows.push({
              id: `trfout-${item.id}`,
              rowType: "TRANSFER_OUT",
              date: t.transferDate,
              dispatchNumber: `${t.transferNumber} (→ ${t.toSite.siteCode})`,
              challanNumber: t.challanNumber,
              siteId: t.fromSiteId,
              siteName: t.fromSite.siteName,
              siteCode: t.fromSite.siteCode,
              customerName: `To: ${t.toSite.siteName}`,
              materialName: matName,
              sku,
              warehouseName: "Site Transfer Out",
              quantity: -item.dispatchedQty,
              unit: item.unit || item.product.unit?.code || "PCS",
              rate: item.unitCost,
              tax: 0,
              gstRate: 0,
              totalAmount: 0, // Internal transfer is not a sale
              estimatedValue: item.totalValue,
              status: t.status,
              paymentStatus: "NON_SALE",
              transferRecord: t,
            });
          }

          if (showIn) {
            rows.push({
              id: `trfin-${item.id}`,
              rowType: "TRANSFER_IN",
              date: t.receivedAt || t.transferDate,
              dispatchNumber: `${t.transferNumber} (← ${t.fromSite.siteCode})`,
              challanNumber: t.challanNumber,
              siteId: t.toSiteId,
              siteName: t.toSite.siteName,
              siteCode: t.toSite.siteCode,
              customerName: `From: ${t.fromSite.siteName}`,
              materialName: matName,
              sku,
              warehouseName: "Site Transfer In",
              quantity: t.status === "RECEIVED" ? item.receivedQty : item.dispatchedQty,
              unit: item.unit || item.product.unit?.code || "PCS",
              rate: item.unitCost,
              tax: 0,
              gstRate: 0,
              totalAmount: 0,
              estimatedValue: item.totalValue,
              status: t.status,
              paymentStatus: "NON_SALE",
              transferRecord: t,
            });
          }
        }
      }
    }

    rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return NextResponse.json({ success: true, data: rows });
  } catch (error: any) {
    console.error("GET /api/sites/ledger error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
