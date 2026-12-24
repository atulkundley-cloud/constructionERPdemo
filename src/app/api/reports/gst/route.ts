import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { BRAND, DEFAULT_COMPANY_PROFILE, isDemoModeEnabled, hasConfiguredDatabase } from "@/lib/brand";

const r2 = (n: number) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

function formatFp(dateStr?: string | null): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${mm}${d.getFullYear()}`;
}

function buildDemoGstReport(startDate?: string | null, endDate?: string | null) {
  const now = new Date();
  const monthLabel = startDate
    ? new Date(startDate).toLocaleString("en-IN", { month: "long", year: "numeric" })
    : now.toLocaleString("en-IN", { month: "long", year: "numeric" });
  const fp = formatFp(startDate);
  const d1 = new Date(now.getFullYear(), now.getMonth(), 4).toISOString().split("T")[0];
  const d2 = new Date(now.getFullYear(), now.getMonth(), 9).toISOString().split("T")[0];
  const d3 = new Date(now.getFullYear(), now.getMonth(), 15).toISOString().split("T")[0];
  const d4 = new Date(now.getFullYear(), now.getMonth(), 19).toISOString().split("T")[0];
  const d5 = new Date(now.getFullYear(), now.getMonth(), 22).toISOString().split("T")[0];

  const b2b = [
    {
      invoiceNumber: "INV-26/0001",
      date: d1,
      gstin: "27AABCA1234K1Z2",
      customerName: "ABC Infrastructure Pvt. Ltd.",
      placeOfSupply: "27-Maharashtra",
      reverseCharge: "N",
      invoiceType: "Regular",
      invoiceValue: 84016,
      gstRate: 28,
      taxable: 39500,
      cgst: 5530,
      sgst: 5530,
      igst: 0,
      totalTax: 11060,
    },
    {
      invoiceNumber: "INV-26/0001",
      date: d1,
      gstin: "27AABCA1234K1Z2",
      customerName: "ABC Infrastructure Pvt. Ltd.",
      placeOfSupply: "27-Maharashtra",
      reverseCharge: "N",
      invoiceType: "Regular",
      invoiceValue: 84016,
      gstRate: 18,
      taxable: 28400,
      cgst: 2556,
      sgst: 2556,
      igst: 0,
      totalTax: 5112,
    },
    {
      invoiceNumber: "INV-26/0002",
      date: d2,
      gstin: "27AADCS5566M1Z8",
      customerName: "Sunrise Developers",
      placeOfSupply: "27-Maharashtra",
      reverseCharge: "N",
      invoiceType: "Regular",
      invoiceValue: 125080,
      gstRate: 18,
      taxable: 106000,
      cgst: 9540,
      sgst: 9540,
      igst: 0,
      totalTax: 19080,
    },
    {
      invoiceNumber: "INV-26/0003",
      date: d3,
      gstin: "27AAEFG9988N1Z4",
      customerName: "Green Valley Residency LLP",
      placeOfSupply: "27-Maharashtra",
      reverseCharge: "N",
      invoiceType: "Regular",
      invoiceValue: 101120,
      gstRate: 28,
      taxable: 79000,
      cgst: 11060,
      sgst: 11060,
      igst: 0,
      totalTax: 22120,
    },
    {
      invoiceNumber: "INV-26/0004",
      date: d4,
      gstin: "24AAECM4410P1Z9",
      customerName: "Western Infra Projects",
      placeOfSupply: "24-Gujarat",
      reverseCharge: "N",
      invoiceType: "Regular",
      invoiceValue: 82600,
      gstRate: 18,
      taxable: 70000,
      cgst: 0,
      sgst: 0,
      igst: 12600,
      totalTax: 12600,
    },
  ];

  const b2cs = [
    {
      supplyType: "INTRA",
      placeOfSupply: "27-Maharashtra",
      gstRate: 18,
      taxable: 24500,
      cgst: 2205,
      sgst: 2205,
      igst: 0,
      totalTax: 4410,
      totalValue: 28910,
    },
    {
      supplyType: "INTRA",
      placeOfSupply: "27-Maharashtra",
      gstRate: 28,
      taxable: 15800,
      cgst: 2212,
      sgst: 2212,
      igst: 0,
      totalTax: 4424,
      totalValue: 20224,
    },
  ];

  const exemptSales = [
    {
      invoiceNumber: "INV-26/0006",
      date: d5,
      customerName: "Walk-in / Cash Counter",
      placeOfSupply: "27-Maharashtra",
      supplyType: "Non-GST / Exempt",
      taxable: 8500,
    },
  ];

  const cdnr = [
    {
      noteNumber: "CN-26/0001",
      date: d5,
      originalInvoice: "INV-26/0002",
      gstin: "27AADCS5566M1Z8",
      customerName: "Sunrise Developers",
      noteType: "C (Credit Note)",
      reason: "Damaged / Returned Material",
      gstRate: 18,
      taxable: 7100,
      cgst: 639,
      sgst: 639,
      igst: 0,
      totalTax: 1278,
      noteValue: 8378,
    },
  ];

  const hsnSummary = [
    { hsn: "2523", description: "OPC 53 Grade Cement 50kg", uqc: "BAG-BAGS", qty: 340, gstRate: 28, totalValue: 171904, taxable: 134300, cgst: 18802, sgst: 18802, igst: 0, cess: 0, tax: 37604 },
    { hsn: "7214", description: "Fe-550D TMT Steel Bar 12mm/16mm", uqc: "KGS-KILOGRAMS", qty: 2450, gstRate: 18, totalValue: 204612, taxable: 173400, cgst: 10944, sgst: 10944, igst: 9324, cess: 0, tax: 31212 },
    { hsn: "3917", description: "CPVC Pro Pipe 1\" (3m)", uqc: "PCS-PIECES", qty: 100, gstRate: 18, totalValue: 42480, taxable: 36000, cgst: 3240, sgst: 3240, igst: 0, cess: 0, tax: 6480 },
    { hsn: "8544", description: "FR Copper Wire 2.5 sq mm", uqc: "BOX-BOX", qty: 10, gstRate: 18, totalValue: 23010, taxable: 19500, cgst: 117, sgst: 117, igst: 3276, cess: 0, tax: 3510 },
  ];

  const purchases = [
    { purchaseNumber: "PO-26/0001", supplierInvoiceNo: "APX-8841", date: d1, gstin: "27AAHCA9014L1ZM", supplierName: "Apex Cement & Aggregates", placeOfSupply: "27-Maharashtra", taxable: 118500, cgst: 16590, sgst: 16590, igst: 0, totalTax: 33180, totalValue: 151680 },
    { purchaseNumber: "PO-26/0002", supplierInvoiceNo: "NSS-3092", date: d3, gstin: "27AALPN7810J1ZP", supplierName: "National Steel Syndicate", placeOfSupply: "27-Maharashtra", taxable: 152000, cgst: 13680, sgst: 13680, igst: 0, totalTax: 27360, totalValue: 179360 },
  ];

  const salesTaxable = r2(b2b.reduce((a, b) => a + b.taxable, 0) + b2cs.reduce((a, b) => a + b.taxable, 0));
  const salesCGST = r2(b2b.reduce((a, b) => a + b.cgst, 0) + b2cs.reduce((a, b) => a + b.cgst, 0) - 639);
  const salesSGST = r2(b2b.reduce((a, b) => a + b.sgst, 0) + b2cs.reduce((a, b) => a + b.sgst, 0) - 639);
  const salesIGST = r2(b2b.reduce((a, b) => a + b.igst, 0) + b2cs.reduce((a, b) => a + b.igst, 0));
  const netSalesTaxable = r2(salesTaxable - 7100);
  const salesTotalTax = r2(salesCGST + salesSGST + salesIGST);

  const purTaxable = r2(purchases.reduce((a, b) => a + b.taxable, 0));
  const purCGST = r2(purchases.reduce((a, b) => a + b.cgst, 0));
  const purSGST = r2(purchases.reduce((a, b) => a + b.sgst, 0));
  const purIGST = r2(purchases.reduce((a, b) => a + b.igst, 0));
  const purTotalTax = r2(purCGST + purSGST + purIGST);

  const igstPayable = r2(Math.max(0, salesIGST - purIGST));
  const cgstPayable = r2(Math.max(0, salesCGST - purCGST));
  const sgstPayable = r2(Math.max(0, salesSGST - purSGST));
  const totalNetPayable = r2(igstPayable + cgstPayable + sgstPayable);
  const excessItcCarryForward = r2(
    Math.max(0, purIGST - salesIGST) +
      Math.max(0, purCGST - salesCGST) +
      Math.max(0, purSGST - salesSGST)
  );

  const rateSummary = [
    { rate: 0, taxable: 8500, cgst: 0, sgst: 0, igst: 0, totalTax: 0 },
    { rate: 18, taxable: r2(28400 + 106000 + 70000 + 24500 - 7100), cgst: r2(2556 + 9540 + 2205 - 639), sgst: r2(2556 + 9540 + 2205 - 639), igst: 12600, totalTax: r2(2 * (2556 + 9540 + 2205 - 639) + 12600) },
    { rate: 28, taxable: r2(39500 + 79000 + 15800), cgst: r2(5530 + 11060 + 2212), sgst: r2(5530 + 11060 + 2212), igst: 0, totalTax: r2(2 * (5530 + 11060 + 2212)) },
  ];

  const docSummary = [
    { docType: "Invoices for outward supply", prefix: "INV-26/", fromSerial: "INV-26/0001", toSerial: "INV-26/0006", totalNumber: 6, cancelled: 0, netIssued: 6 },
    { docType: "Credit Note", prefix: "CN-26/", fromSerial: "CN-26/0001", toSerial: "CN-26/0001", totalNumber: 1, cancelled: 0, netIssued: 1 },
  ];

  return {
    demoFallback: true,
    company: {
      name: BRAND.name,
      legalName: DEFAULT_COMPANY_PROFILE.legalName,
      gstin: DEFAULT_COMPANY_PROFILE.gstin,
      state: DEFAULT_COMPANY_PROFILE.state,
      stateCode: DEFAULT_COMPANY_PROFILE.stateCode,
      address: `${DEFAULT_COMPANY_PROFILE.address}, ${DEFAULT_COMPANY_PROFILE.city} - ${DEFAULT_COMPANY_PROFILE.pincode}`,
    },
    period: {
      fp,
      label: monthLabel,
      startDate: startDate || new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0],
      endDate: endDate || new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split("T")[0],
    },
    salesGST: { taxable: netSalesTaxable, cgst: salesCGST, sgst: salesSGST, igst: salesIGST, totalTax: salesTotalTax, exempt: 8500 },
    purchaseGST: { taxable: purTaxable, cgst: purCGST, sgst: purSGST, igst: purIGST, totalTax: purTotalTax },
    netTaxPayable: totalNetPayable,
    excessItcCarryForward,
    gstr1: { b2b, b2cl: [], b2cs, cdnr, exempt: exemptSales, docSummary },
    gstr3b: {
      table31: [
        { code: "3.1(a)", label: "Outward taxable supplies (other than zero rated, nil rated and exempted)", taxable: netSalesTaxable, igst: salesIGST, cgst: salesCGST, sgst: salesSGST, cess: 0 },
        { code: "3.1(b)", label: "Outward taxable supplies (zero rated)", taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 },
        { code: "3.1(c)", label: "Other outward supplies (Nil rated, exempted & Non-GST)", taxable: 8500, igst: 0, cgst: 0, sgst: 0, cess: 0 },
        { code: "3.1(d)", label: "Inward supplies (liable to reverse charge)", taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 },
      ],
      table4: [
        { code: "4(A)(5)", label: "All other ITC (Eligible Inward Purchases)", igst: purIGST, cgst: purCGST, sgst: purSGST, cess: 0 },
        { code: "4(B)(2)", label: "ITC Reversed (Others)", igst: 0, cgst: 0, sgst: 0, cess: 0 },
        { code: "4(C)", label: "Net ITC Available [4(A) - 4(B)]", igst: purIGST, cgst: purCGST, sgst: purSGST, cess: 0 },
      ],
      table61: [
        { head: "Integrated Tax (IGST)", outputTax: salesIGST, itcUtilized: r2(Math.min(salesIGST, purIGST)), cashPayable: igstPayable, closingItc: r2(Math.max(0, purIGST - salesIGST)) },
        { head: "Central Tax (CGST)", outputTax: salesCGST, itcUtilized: r2(Math.min(salesCGST, purCGST)), cashPayable: cgstPayable, closingItc: r2(Math.max(0, purCGST - salesCGST)) },
        { head: "State/UT Tax (SGST)", outputTax: salesSGST, itcUtilized: r2(Math.min(salesSGST, purSGST)), cashPayable: sgstPayable, closingItc: r2(Math.max(0, purSGST - salesSGST)) },
      ],
    },
    rateSummary,
    hsnSummary,
    purchases,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  if (!hasConfiguredDatabase() && isDemoModeEnabled()) {
    return NextResponse.json({ success: true, data: buildDemoGstReport(startDate, endDate) });
  }

  try {
    const dateFilter: any = {};
    if (startDate) dateFilter.gte = new Date(`${startDate}T00:00:00.000Z`);
    if (endDate) dateFilter.lte = new Date(`${endDate}T23:59:59.999Z`);
    const hasDates = Object.keys(dateFilter).length > 0;

    const [company, sales, saleReturns, purchases] = await Promise.all([
      prisma.company.findFirst(),
      prisma.sale.findMany({
        where: {
          ...(hasDates ? { date: dateFilter } : {}),
          status: { notIn: ["CANCELLED", "VOID"] },
        },
        include: { customer: true, items: { include: { product: { include: { unit: true } } } } },
        orderBy: { date: "asc" },
      }),
      prisma.saleReturn.findMany({
        where: hasDates ? { date: dateFilter } : {},
        include: { sale: { include: { customer: true } }, items: true },
        orderBy: { date: "asc" },
      }),
      prisma.purchase.findMany({
        where: {
          ...(hasDates ? { date: dateFilter } : {}),
          status: { notIn: ["CANCELLED", "VOID"] },
        },
        include: { supplier: true, items: true },
        orderBy: { date: "asc" },
      }),
    ]);

    const cancelledCount = await prisma.sale.count({
      where: {
        ...(hasDates ? { date: dateFilter } : {}),
        status: { in: ["CANCELLED", "VOID"] },
      },
    });

    const b2b: any[] = [];
    const b2cl: any[] = [];
    const b2csMap: Record<string, any> = {};
    const exempt: any[] = [];
    const hsnMap: Record<string, any> = {};
    const rateMap: Record<number, any> = {};

    let salesTaxable = 0;
    let salesCGST = 0;
    let salesSGST = 0;
    let salesIGST = 0;
    let exemptTotal = 0;

    for (const sale of sales) {
      const custGstin = sale.customer?.gstin?.trim().toUpperCase() || "";
      const posCode = sale.customer?.stateCode || company?.stateCode || "27";
      const posName = sale.customer?.state || company?.state || "Maharashtra";
      const pos = `${posCode}-${posName}`;
      const isRegistered = custGstin.length === 15;
      const isInter = Boolean(sale.isInterState);
      const dateStr = new Date(sale.date).toISOString().split("T")[0];

      // Group items by GST rate within invoice for official GSTR-1 structure
      const invRateMap: Record<number, { taxable: number; cgst: number; sgst: number; igst: number }> = {};

      for (const item of sale.items) {
        const rate = Number(item.gstRate || 0);
        const tax = r2(item.cgstAmount + item.sgstAmount + item.igstAmount);

        if (!invRateMap[rate]) invRateMap[rate] = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
        invRateMap[rate].taxable += item.taxableAmount;
        invRateMap[rate].cgst += item.cgstAmount;
        invRateMap[rate].sgst += item.sgstAmount;
        invRateMap[rate].igst += item.igstAmount;

        if (rate === 0) {
          exemptTotal += item.taxableAmount;
        } else {
          salesTaxable += item.taxableAmount;
          salesCGST += item.cgstAmount;
          salesSGST += item.sgstAmount;
          salesIGST += item.igstAmount;
        }

        if (!rateMap[rate]) rateMap[rate] = { rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0 };
        rateMap[rate].taxable = r2(rateMap[rate].taxable + item.taxableAmount);
        rateMap[rate].cgst = r2(rateMap[rate].cgst + item.cgstAmount);
        rateMap[rate].sgst = r2(rateMap[rate].sgst + item.sgstAmount);
        rateMap[rate].igst = r2(rateMap[rate].igst + item.igstAmount);
        rateMap[rate].totalTax = r2(rateMap[rate].totalTax + tax);

        const hsn = (item.hsnCode || item.product?.hsnCode || "9999").trim();
        const hsnKey = `${hsn}__${rate}`;
        const uqcCode = item.unit || item.product?.unit?.code || "PCS";
        if (!hsnMap[hsnKey]) {
          hsnMap[hsnKey] = {
            hsn,
            description: item.description || item.product?.name || "",
            uqc: uqcCode,
            qty: 0,
            gstRate: rate,
            totalValue: 0,
            taxable: 0,
            cgst: 0,
            sgst: 0,
            igst: 0,
            cess: 0,
            tax: 0,
          };
        }
        hsnMap[hsnKey].qty = r2(hsnMap[hsnKey].qty + item.quantity);
        hsnMap[hsnKey].totalValue = r2(hsnMap[hsnKey].totalValue + item.totalAmount);
        hsnMap[hsnKey].taxable = r2(hsnMap[hsnKey].taxable + item.taxableAmount);
        hsnMap[hsnKey].cgst = r2(hsnMap[hsnKey].cgst + item.cgstAmount);
        hsnMap[hsnKey].sgst = r2(hsnMap[hsnKey].sgst + item.sgstAmount);
        hsnMap[hsnKey].igst = r2(hsnMap[hsnKey].igst + item.igstAmount);
        hsnMap[hsnKey].tax = r2(hsnMap[hsnKey].tax + tax);
      }

      if (sale.taxAmount === 0) {
        exempt.push({
          invoiceNumber: sale.invoiceNumber,
          date: dateStr,
          customerName: sale.customer?.name || "Customer",
          placeOfSupply: pos,
          supplyType: "Non-GST / Exempt",
          taxable: r2(sale.taxableAmount),
        });
        continue;
      }

      for (const [rateStr, vals] of Object.entries(invRateMap)) {
        const rate = Number(rateStr);
        if (rate === 0) continue;
        if (isRegistered) {
          b2b.push({
            invoiceNumber: sale.invoiceNumber,
            date: dateStr,
            gstin: custGstin,
            customerName: sale.customer?.name || "",
            placeOfSupply: pos,
            reverseCharge: "N",
            invoiceType: "Regular",
            invoiceValue: r2(sale.grandTotal),
            gstRate: rate,
            taxable: r2(vals.taxable),
            cgst: r2(vals.cgst),
            sgst: r2(vals.sgst),
            igst: r2(vals.igst),
            totalTax: r2(vals.cgst + vals.sgst + vals.igst),
          });
        } else if (isInter && sale.grandTotal > 250000) {
          b2cl.push({
            invoiceNumber: sale.invoiceNumber,
            date: dateStr,
            placeOfSupply: pos,
            invoiceValue: r2(sale.grandTotal),
            gstRate: rate,
            taxable: r2(vals.taxable),
            igst: r2(vals.igst),
          });
        } else {
          const key = `${isInter ? "INTER" : "INTRA"}__${pos}__${rate}`;
          if (!b2csMap[key]) {
            b2csMap[key] = {
              supplyType: isInter ? "INTER" : "INTRA",
              placeOfSupply: pos,
              gstRate: rate,
              taxable: 0,
              cgst: 0,
              sgst: 0,
              igst: 0,
              totalTax: 0,
              totalValue: 0,
            };
          }
          const tTax = vals.cgst + vals.sgst + vals.igst;
          b2csMap[key].taxable = r2(b2csMap[key].taxable + vals.taxable);
          b2csMap[key].cgst = r2(b2csMap[key].cgst + vals.cgst);
          b2csMap[key].sgst = r2(b2csMap[key].sgst + vals.sgst);
          b2csMap[key].igst = r2(b2csMap[key].igst + vals.igst);
          b2csMap[key].totalTax = r2(b2csMap[key].totalTax + tTax);
          b2csMap[key].totalValue = r2(b2csMap[key].totalValue + vals.taxable + tTax);
        }
      }
    }

    const cdnr = saleReturns.map((ret) => {
      const half = r2(ret.taxAmount / 2);
      const isInter = Boolean(ret.sale?.isInterState);
      salesTaxable -= ret.subtotal;
      if (isInter) salesIGST -= ret.taxAmount;
      else {
        salesCGST -= half;
        salesSGST -= r2(ret.taxAmount - half);
      }
      return {
        noteNumber: ret.returnNumber,
        date: new Date(ret.date).toISOString().split("T")[0],
        originalInvoice: ret.sale?.invoiceNumber || "-",
        gstin: ret.sale?.customer?.gstin || "URP",
        customerName: ret.sale?.customer?.name || "-",
        noteType: "C (Credit Note)",
        reason: ret.reason || "Sales Return",
        gstRate: ret.subtotal > 0 ? r2((ret.taxAmount / ret.subtotal) * 100) : 0,
        taxable: r2(ret.subtotal),
        cgst: isInter ? 0 : half,
        sgst: isInter ? 0 : r2(ret.taxAmount - half),
        igst: isInter ? r2(ret.taxAmount) : 0,
        totalTax: r2(ret.taxAmount),
        noteValue: r2(ret.grandTotal),
      };
    });

    const purchaseRows = purchases.map((p) => ({
      purchaseNumber: p.purchaseNumber,
      supplierInvoiceNo: p.supplierInvoiceNo || "-",
      date: new Date(p.date).toISOString().split("T")[0],
      gstin: p.supplier?.gstin || "URP",
      supplierName: p.supplier?.name || "",
      placeOfSupply: `${p.supplier?.stateCode || "27"}-${p.supplier?.state || "Maharashtra"}`,
      taxable: r2(p.taxableAmount),
      cgst: r2(p.cgstAmount),
      sgst: r2(p.sgstAmount),
      igst: r2(p.igstAmount),
      totalTax: r2(p.taxAmount),
      totalValue: r2(p.grandTotal),
    }));

    const purTaxable = r2(purchaseRows.reduce((a, p) => a + p.taxable, 0));
    const purCGST = r2(purchaseRows.reduce((a, p) => a + p.cgst, 0));
    const purSGST = r2(purchaseRows.reduce((a, p) => a + p.sgst, 0));
    const purIGST = r2(purchaseRows.reduce((a, p) => a + p.igst, 0));
    const purTotalTax = r2(purCGST + purSGST + purIGST);

    salesTaxable = r2(Math.max(0, salesTaxable));
    salesCGST = r2(Math.max(0, salesCGST));
    salesSGST = r2(Math.max(0, salesSGST));
    salesIGST = r2(Math.max(0, salesIGST));
    const salesTotalTax = r2(salesCGST + salesSGST + salesIGST);

    const igstPayable = r2(Math.max(0, salesIGST - purIGST));
    const cgstPayable = r2(Math.max(0, salesCGST - purCGST));
    const sgstPayable = r2(Math.max(0, salesSGST - purSGST));
    const netTaxPayable = r2(igstPayable + cgstPayable + sgstPayable);
    const excessItcCarryForward = r2(
      Math.max(0, purIGST - salesIGST) +
        Math.max(0, purCGST - salesCGST) +
        Math.max(0, purSGST - salesSGST)
    );

    const docSummary = [
      {
        docType: "Invoices for outward supply",
        prefix: company?.invoicePrefix || "INV-26/",
        fromSerial: sales[0]?.invoiceNumber || "-",
        toSerial: sales[sales.length - 1]?.invoiceNumber || "-",
        totalNumber: sales.length + cancelledCount,
        cancelled: cancelledCount,
        netIssued: sales.length,
      },
      ...(cdnr.length > 0
        ? [
            {
              docType: "Credit Note (Sales Return)",
              prefix: company?.creditNotePrefix || "CN-26/",
              fromSerial: cdnr[0]?.noteNumber || "-",
              toSerial: cdnr[cdnr.length - 1]?.noteNumber || "-",
              totalNumber: cdnr.length,
              cancelled: 0,
              netIssued: cdnr.length,
            },
          ]
        : []),
    ];

    const periodLabel =
      startDate && endDate
        ? `${startDate} to ${endDate}`
        : new Date().toLocaleString("en-IN", { month: "long", year: "numeric" });

    return NextResponse.json({
      success: true,
      data: {
        company: {
          name: company?.name || BRAND.name,
          legalName: company?.legalName || DEFAULT_COMPANY_PROFILE.legalName,
          gstin: company?.gstin || DEFAULT_COMPANY_PROFILE.gstin,
          state: company?.state || DEFAULT_COMPANY_PROFILE.state,
          stateCode: company?.stateCode || DEFAULT_COMPANY_PROFILE.stateCode,
          address: [company?.address, company?.city, company?.pincode].filter(Boolean).join(", "),
        },
        period: {
          fp: formatFp(startDate),
          label: periodLabel,
          startDate: startDate || "",
          endDate: endDate || "",
        },
        salesGST: { taxable: salesTaxable, cgst: salesCGST, sgst: salesSGST, igst: salesIGST, totalTax: salesTotalTax, exempt: r2(exemptTotal) },
        purchaseGST: { taxable: purTaxable, cgst: purCGST, sgst: purSGST, igst: purIGST, totalTax: purTotalTax },
        netTaxPayable,
        excessItcCarryForward,
        gstr1: {
          b2b,
          b2cl,
          b2cs: Object.values(b2csMap),
          cdnr,
          exempt,
          docSummary,
        },
        gstr3b: {
          table31: [
            { code: "3.1(a)", label: "Outward taxable supplies (other than zero rated, nil rated and exempted)", taxable: salesTaxable, igst: salesIGST, cgst: salesCGST, sgst: salesSGST, cess: 0 },
            { code: "3.1(b)", label: "Outward taxable supplies (zero rated)", taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 },
            { code: "3.1(c)", label: "Other outward supplies (Nil rated, exempted & Non-GST)", taxable: r2(exemptTotal), igst: 0, cgst: 0, sgst: 0, cess: 0 },
            { code: "3.1(d)", label: "Inward supplies (liable to reverse charge)", taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 },
          ],
          table4: [
            { code: "4(A)(5)", label: "All other ITC (Eligible Inward Purchases)", igst: purIGST, cgst: purCGST, sgst: purSGST, cess: 0 },
            { code: "4(B)(2)", label: "ITC Reversed (Others)", igst: 0, cgst: 0, sgst: 0, cess: 0 },
            { code: "4(C)", label: "Net ITC Available [4(A) - 4(B)]", igst: purIGST, cgst: purCGST, sgst: purSGST, cess: 0 },
          ],
          table61: [
            { head: "Integrated Tax (IGST)", outputTax: salesIGST, itcUtilized: r2(Math.min(salesIGST, purIGST)), cashPayable: igstPayable, closingItc: r2(Math.max(0, purIGST - salesIGST)) },
            { head: "Central Tax (CGST)", outputTax: salesCGST, itcUtilized: r2(Math.min(salesCGST, purCGST)), cashPayable: cgstPayable, closingItc: r2(Math.max(0, purCGST - salesCGST)) },
            { head: "State/UT Tax (SGST)", outputTax: salesSGST, itcUtilized: r2(Math.min(salesSGST, purSGST)), cashPayable: sgstPayable, closingItc: r2(Math.max(0, purSGST - salesSGST)) },
          ],
        },
        rateSummary: Object.values(rateMap).sort((a: any, b: any) => a.rate - b.rate),
        hsnSummary: Object.values(hsnMap),
        purchases: purchaseRows,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
