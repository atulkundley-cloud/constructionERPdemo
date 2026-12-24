"use client";

import React, { useState, useEffect, useCallback } from "react";
import * as XLSX from "xlsx";
import AppLayout from "@/components/layout/AppLayout";
import { formatINR, formatDate } from "@/lib/format";
import { exportToCSV, exportMultiSectionPDF, pdfINR } from "@/lib/export";
import {
  FileText,
  Printer,
  Download,
  RefreshCw,
  FileSpreadsheet,
  FileJson,
  Calendar,
  Building2,
} from "lucide-react";

type TabId = "gstr3b" | "b2b" | "b2c" | "hsn" | "docs" | "itc";

function getMonthBounds(offsetMonths = 0) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const fmt = (d: Date) => d.toISOString().split("T")[0];
  return { startDate: fmt(start), endDate: fmt(end) };
}

export default function GSTReportPage() {
  const defaultBounds = getMonthBounds(0);
  const [startDate, setStartDate] = useState(defaultBounds.startDate);
  const [endDate, setEndDate] = useState(defaultBounds.endDate);
  const [activeTab, setActiveTab] = useState<TabId>("gstr3b");
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchGST = useCallback(async (sDate = startDate, eDate = endDate) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (sDate) qs.set("startDate", sDate);
      if (eDate) qs.set("endDate", eDate);
      const res = await fetch(`/api/reports/gst?${qs.toString()}`);
      const json = await res.json();
      if (json.success) setReport(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchGST(startDate, endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyPreset = (preset: "thisMonth" | "lastMonth" | "quarter") => {
    let bounds = getMonthBounds(0);
    if (preset === "lastMonth") bounds = getMonthBounds(-1);
    if (preset === "quarter") {
      const now = new Date();
      const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
      const start = new Date(now.getFullYear(), qStartMonth, 1);
      const end = new Date(now.getFullYear(), qStartMonth + 3, 0);
      bounds = {
        startDate: start.toISOString().split("T")[0],
        endDate: end.toISOString().split("T")[0],
      };
    }
    setStartDate(bounds.startDate);
    setEndDate(bounds.endDate);
    fetchGST(bounds.startDate, bounds.endDate);
  };

  const s = report?.salesGST || { taxable: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0, exempt: 0 };
  const p = report?.purchaseGST || { taxable: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0 };
  const g1 = report?.gstr1 || { b2b: [], b2cl: [], b2cs: [], cdnr: [], exempt: [], docSummary: [] };
  const g3b = report?.gstr3b || { table31: [], table4: [], table61: [] };
  const hsnRows: any[] = report?.hsnSummary || [];
  const rateRows: any[] = report?.rateSummary || [];
  const purchaseRows: any[] = report?.purchases || [];

  const handleExportMultiSheetExcel = () => {
    if (!report) return;
    const wb = XLSX.utils.book_new();

    const s3b = [
      ["GSTR-3B SUMMARY REPORT"],
      ["Legal Name", report.company?.legalName || "", "GSTIN", report.company?.gstin || ""],
      ["Return Period", report.period?.label || "", "Filing Period (FP)", report.period?.fp || ""],
      [],
      ["TABLE 3.1 — OUTWARD SUPPLIES & LIABILITY"],
      ["Section", "Nature of Supply", "Taxable Value (₹)", "IGST (₹)", "CGST (₹)", "SGST (₹)", "Cess (₹)"],
      ...g3b.table31.map((r: any) => [r.code, r.label, r.taxable, r.igst, r.cgst, r.sgst, r.cess]),
      [],
      ["TABLE 4 — ELIGIBLE ITC"],
      ["Section", "Details", "IGST (₹)", "CGST (₹)", "SGST (₹)", "Cess (₹)"],
      ...g3b.table4.map((r: any) => [r.code, r.label, r.igst, r.cgst, r.sgst, r.cess]),
      [],
      ["TABLE 6.1 — PAYMENT OF TAX"],
      ["Tax Head", "Output Tax (₹)", "ITC Utilized (₹)", "Net Cash Payable (₹)", "Closing ITC Carry-Fwd (₹)"],
      ...g3b.table61.map((r: any) => [r.head, r.outputTax, r.itcUtilized, r.cashPayable, r.closingItc]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s3b), "GSTR-3B Summary");

    const sb2b = [
      ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice Date", "Invoice Value", "Place Of Supply", "Reverse Charge", "Invoice Type", "Rate (%)", "Taxable Value", "IGST", "CGST", "SGST"],
      ...g1.b2b.map((r: any) => [r.gstin, r.customerName, r.invoiceNumber, r.date, r.invoiceValue, r.placeOfSupply, r.reverseCharge, r.invoiceType, r.gstRate, r.taxable, r.igst, r.cgst, r.sgst]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sb2b), "b2b (Table 4)");

    const sb2cs = [
      ["Type", "Place Of Supply", "Rate (%)", "Taxable Value", "IGST", "CGST", "SGST", "Total Tax", "Total Value"],
      ...g1.b2cs.map((r: any) => [r.supplyType, r.placeOfSupply, r.gstRate, r.taxable, r.igst, r.cgst, r.sgst, r.totalTax, r.totalValue]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sb2cs), "b2cs (Table 7)");

    const shsn = [
      ["HSN", "Description", "UQC", "Total Quantity", "Total Value", "Rate (%)", "Taxable Value", "IGST", "CGST", "SGST", "Cess"],
      ...hsnRows.map((h: any) => [h.hsn, h.description, h.uqc, h.qty, h.totalValue, h.gstRate, h.taxable, h.igst, h.cgst, h.sgst, h.cess || 0]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(shsn), "hsn (Table 12)");

    const sdocs = [
      ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled", "Net Issued"],
      ...g1.docSummary.map((d: any) => [d.docType, d.fromSerial, d.toSerial, d.totalNumber, d.cancelled, d.netIssued]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sdocs), "docs (Table 13)");

    const sitc = [
      ["Supplier GSTIN", "Supplier Name", "PO Number", "Supplier Invoice No", "Date", "Place Of Supply", "Taxable Value", "IGST", "CGST", "SGST", "Total Tax", "Invoice Value"],
      ...purchaseRows.map((r: any) => [r.gstin, r.supplierName, r.purchaseNumber, r.supplierInvoiceNo, r.date, r.placeOfSupply, r.taxable, r.igst, r.cgst, r.sgst, r.totalTax, r.totalValue]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sitc), "Purchase ITC");

    XLSX.writeFile(wb, `GSTR1_GSTR3B_${report.period?.fp || "report"}.xlsx`);
  };

  const handleExportGstr1JSON = () => {
    if (!report) return;
    // Structured in official GSTN GSTR-1 offline tool JSON layout
    const b2bByGstin: Record<string, any> = {};
    for (const row of g1.b2b) {
      if (!b2bByGstin[row.gstin]) b2bByGstin[row.gstin] = { ctin: row.gstin, inv: [] };
      let inv = b2bByGstin[row.gstin].inv.find((i: any) => i.inum === row.invoiceNumber);
      if (!inv) {
        inv = {
          inum: row.invoiceNumber,
          idt: row.date.split("-").reverse().join("-"),
          val: row.invoiceValue,
          pos: String(row.placeOfSupply).split("-")[0] || "27",
          rchrg: row.reverseCharge || "N",
          inv_typ: "R",
          itms: [],
        };
        b2bByGstin[row.gstin].inv.push(inv);
      }
      inv.itms.push({
        num: inv.itms.length + 1,
        itm_det: {
          txval: row.taxable,
          rt: row.gstRate,
          iamt: row.igst,
          camt: row.cgst,
          samt: row.sgst,
          csamt: 0,
        },
      });
    }

    const payload = {
      gstin: report.company?.gstin || "",
      fp: report.period?.fp || "",
      b2b: Object.values(b2bByGstin),
      b2cs: g1.b2cs.map((r: any) => ({
        sply_ty: r.supplyType,
        pos: String(r.placeOfSupply).split("-")[0] || "27",
        typ: "OE",
        txval: r.taxable,
        rt: r.gstRate,
        iamt: r.igst,
        camt: r.cgst,
        samt: r.sgst,
        csamt: 0,
      })),
      hsn: {
        data: hsnRows.map((h: any, idx: number) => ({
          num: idx + 1,
          hsn_sc: h.hsn,
          desc: h.description,
          uqc: h.uqc,
          qty: h.qty,
          val: h.totalValue,
          txval: h.taxable,
          rt: h.gstRate,
          iamt: h.igst,
          camt: h.cgst,
          samt: h.sgst,
          csamt: 0,
        })),
      },
      doc_issue: {
        doc_det: g1.docSummary.map((d: any, i: number) => ({
          doc_num: i + 1,
          docs: [{ num: 1, from: d.fromSerial, to: d.toSerial, totnum: d.totalNumber, cancel: d.cancelled, net_issue: d.netIssued }],
        })),
      },
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GSTR1_${report.company?.gstin || "DEMO"}_${report.period?.fp || "period"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    if (!report) return;
    const sumField = (arr: any[], k: string) => arr.reduce((a, r) => a + Number(r[k] || 0), 0);
    exportMultiSectionPDF({
      filename: `GSTR1_GSTR3B_${report.company?.gstin || "DEMO"}_${report.period?.fp || "report"}`,
      title: "GSTR-1 & GSTR-3B Tax Filing Report",
      subtitle: "CA-Ready Consolidated Outward Supplies, Eligible ITC Set-off, HSN & Document Summary",
      company: report.company,
      periodLabel: `Return Period: ${report.period?.label || ""} (${report.period?.fp || ""})`,
      orientation: "landscape",
      summaryPairs: [
        { label: "Outward Taxable Value", value: pdfINR(s.taxable) },
        { label: "Output GST Liability", value: pdfINR(s.totalTax) },
        { label: "Eligible Purchase ITC", value: pdfINR(p.totalTax) },
        { label: "Net Cash Tax Payable", value: pdfINR(report.netTaxPayable || 0) },
      ],
      sections: [
        {
          title: "GSTR-3B Table 3.1 — Outward Supplies & Liability",
          headers: ["Section", "Nature of Supply", "Taxable Value", "IGST", "CGST", "SGST", "Cess"],
          rows: g3b.table31.map((r: any) => [r.code, r.label, pdfINR(r.taxable), pdfINR(r.igst), pdfINR(r.cgst), pdfINR(r.sgst), pdfINR(r.cess)]),
          rightAlignCols: [2, 3, 4, 5, 6],
        },
        {
          title: "GSTR-3B Table 4 — Eligible ITC (Input Tax Credit)",
          headers: ["Code", "Details", "IGST", "CGST", "SGST", "Cess"],
          rows: g3b.table4.map((r: any) => [r.code, r.label, pdfINR(r.igst), pdfINR(r.cgst), pdfINR(r.sgst), pdfINR(r.cess)]),
          rightAlignCols: [2, 3, 4, 5],
        },
        {
          title: "GSTR-3B Table 6.1 — Head-Wise Tax Set-off & Net Cash Payable",
          headers: ["Tax Head", "Output Tax", "ITC Utilized", "Net Cash Payable", "Closing ITC Carry-Fwd"],
          rows: g3b.table61.map((r: any) => [r.head, pdfINR(r.outputTax), pdfINR(r.itcUtilized), pdfINR(r.cashPayable), pdfINR(r.closingItc)]),
          footerRow: ["TOTAL", pdfINR(s.totalTax), pdfINR(sumField(g3b.table61, "itcUtilized")), pdfINR(report.netTaxPayable), pdfINR(report.excessItcCarryForward)],
          rightAlignCols: [1, 2, 3, 4],
        },
        {
          title: "GST Rate-Wise Slab Summary",
          headers: ["GST Rate", "Taxable Value", "IGST", "CGST", "SGST", "Total Tax"],
          rows: rateRows.map((r: any) => [`${r.rate}%`, pdfINR(r.taxable), pdfINR(r.igst), pdfINR(r.cgst), pdfINR(r.sgst), pdfINR(r.totalTax)]),
          rightAlignCols: [1, 2, 3, 4, 5],
        },
        {
          title: "GSTR-1 Table 4 — B2B Invoices (Registered Parties)",
          pageBreakBefore: true,
          headers: ["Invoice No", "Date", "GSTIN", "Receiver Name", "Place of Supply", "Rate", "Taxable", "IGST", "CGST", "SGST", "Inv. Value"],
          rows: g1.b2b.map((r: any) => [r.invoiceNumber, formatDate(r.date), r.gstin, r.customerName, r.placeOfSupply, `${r.gstRate}%`, pdfINR(r.taxable), pdfINR(r.igst), pdfINR(r.cgst), pdfINR(r.sgst), pdfINR(r.invoiceValue)]),
          footerRow: ["TOTAL", "", "", `${g1.b2b.length} entries`, "", "", pdfINR(sumField(g1.b2b, "taxable")), pdfINR(sumField(g1.b2b, "igst")), pdfINR(sumField(g1.b2b, "cgst")), pdfINR(sumField(g1.b2b, "sgst")), pdfINR(sumField(g1.b2b, "invoiceValue"))],
          rightAlignCols: [5, 6, 7, 8, 9, 10],
        },
        {
          title: "GSTR-1 Table 7 — B2C (Small) Summary",
          headers: ["Supply Type", "Place of Supply", "Rate", "Taxable Value", "IGST", "CGST", "SGST", "Total Value"],
          rows: g1.b2cs.map((r: any) => [r.supplyType, r.placeOfSupply, `${r.gstRate}%`, pdfINR(r.taxable), pdfINR(r.igst), pdfINR(r.cgst), pdfINR(r.sgst), pdfINR(r.totalValue)]),
          rightAlignCols: [2, 3, 4, 5, 6, 7],
        },
        {
          title: "GSTR-1 Table 12 — HSN-Wise Summary of Outward Supplies",
          headers: ["HSN", "Description", "UQC", "Qty", "Rate", "Total Value", "Taxable", "IGST", "CGST", "SGST"],
          rows: hsnRows.map((h: any) => [h.hsn, h.description, h.uqc, h.qty, `${h.gstRate}%`, pdfINR(h.totalValue), pdfINR(h.taxable), pdfINR(h.igst), pdfINR(h.cgst), pdfINR(h.sgst)]),
          footerRow: ["TOTAL", "", "", sumField(hsnRows, "qty"), "", pdfINR(sumField(hsnRows, "totalValue")), pdfINR(sumField(hsnRows, "taxable")), pdfINR(sumField(hsnRows, "igst")), pdfINR(sumField(hsnRows, "cgst")), pdfINR(sumField(hsnRows, "sgst"))],
          rightAlignCols: [3, 4, 5, 6, 7, 8, 9],
        },
        {
          title: "GSTR-1 Table 9B — Credit / Debit Notes (Sales Returns)",
          headers: ["Note No", "Date", "Orig. Invoice", "GSTIN", "Party Name", "Taxable", "Total Tax", "Note Value"],
          rows: g1.cdnr.map((r: any) => [r.noteNumber, formatDate(r.date), r.originalInvoice, r.gstin, r.customerName, pdfINR(r.taxable), pdfINR(r.totalTax), pdfINR(r.noteValue)]),
          rightAlignCols: [5, 6, 7],
        },
        {
          title: "GSTR-1 Table 13 — Documents Issued Summary",
          headers: ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Issued", "Cancelled", "Net Issued"],
          rows: g1.docSummary.map((d: any) => [d.docType, d.fromSerial, d.toSerial, d.totalNumber, d.cancelled, d.netIssued]),
          rightAlignCols: [3, 4, 5],
        },
        {
          title: "Inward Supplies — Eligible Purchase ITC Register (GSTR-2B Match)",
          headers: ["PO / Bill", "Supp. Invoice", "Date", "Supplier GSTIN", "Supplier Name", "Taxable", "IGST", "CGST", "SGST", "Total Value"],
          rows: purchaseRows.map((r: any) => [r.purchaseNumber, r.supplierInvoiceNo, formatDate(r.date), r.gstin, r.supplierName, pdfINR(r.taxable), pdfINR(r.igst), pdfINR(r.cgst), pdfINR(r.sgst), pdfINR(r.totalValue)]),
          footerRow: ["TOTAL", "", "", `${purchaseRows.length} bills`, "", pdfINR(sumField(purchaseRows, "taxable")), pdfINR(sumField(purchaseRows, "igst")), pdfINR(sumField(purchaseRows, "cgst")), pdfINR(sumField(purchaseRows, "sgst")), pdfINR(sumField(purchaseRows, "totalValue"))],
          rightAlignCols: [5, 6, 7, 8, 9],
        },
      ],
      footerNote: `GSTR-1 & GSTR-3B Working Statement | GSTIN: ${report.company?.gstin || "-"} | Subject to CA verification before portal filing.`,
    });
  };

  const handleExportCSV = () => {
    const headers = ["Section", "Code / HSN", "Description", "Taxable (₹)", "IGST (₹)", "CGST (₹)", "SGST (₹)", "Total Tax (₹)"];
    const rows: (string | number)[][] = [
      ...g3b.table31.map((r: any) => ["GSTR-3B", r.code, r.label, r.taxable, r.igst, r.cgst, r.sgst, r.igst + r.cgst + r.sgst]),
      ...g3b.table4.map((r: any) => ["ITC (3B)", r.code, r.label, "", r.igst, r.cgst, r.sgst, r.igst + r.cgst + r.sgst]),
      ...hsnRows.map((h: any) => ["HSN (GSTR-1)", h.hsn, h.description, h.taxable, h.igst, h.cgst, h.sgst, h.tax]),
    ];
    exportToCSV(`GST_Filing_${report?.period?.fp || "report"}`, headers, rows);
  };

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "gstr3b", label: "GSTR-3B Summary" },
    { id: "b2b", label: "B2B (Table 4)", count: g1.b2b.length },
    { id: "b2c", label: "B2C & Exempt (5/7/8)", count: g1.b2cs.length + g1.exempt.length },
    { id: "hsn", label: "HSN Summary (12)", count: hsnRows.length },
    { id: "docs", label: "CDNR & Docs (9/13)", count: g1.cdnr.length + g1.docSummary.length },
    { id: "itc", label: "Purchase ITC", count: purchaseRows.length },
  ];

  return (
    <AppLayout>
      <div className="space-y-5">
        {/* Header & Exports */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between no-print">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
              <FileText className="h-6 w-6 text-blue-600 shrink-0" />
              <span>GST &amp; Tax Filing Report (GSTR-1 &amp; 3B)</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              CA-ready GSTR-1 outward tables, GSTR-3B ITC set-off, HSN summary, Document summary &amp; GSTN JSON export
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handleExportMultiSheetExcel} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel (.xlsx)</span>
            </button>
            <button onClick={handleExportGstr1JSON} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer">
              <FileJson className="h-3.5 w-3.5" />
              <span>GSTR-1 JSON</span>
            </button>
            <button onClick={handleExportPDF} className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Download className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
            <button onClick={handleExportCSV} className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <span>CSV</span>
            </button>
            <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Return Period Filter Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-800"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-800"
            />
            <button
              onClick={() => fetchGST(startDate, endDate)}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Apply</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button onClick={() => applyPreset("thisMonth")} className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
              This Month
            </button>
            <button onClick={() => applyPreset("lastMonth")} className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
              Last Month
            </button>
            <button onClick={() => applyPreset("quarter")} className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
              This Quarter
            </button>
          </div>
        </div>

        {/* Legal Filing Header Strip (Visible in Print too) */}
        <div className="rounded-xl border border-slate-200 bg-slate-900 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-white/10 p-2">
              <Building2 className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-bold">{report?.company?.legalName || "Loading..."}</p>
              <p className="text-[11px] text-slate-300 font-mono">
                GSTIN: <strong className="text-white">{report?.company?.gstin || "-"}</strong> &bull; State: {report?.company?.stateCode}-{report?.company?.state}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:text-right">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Return Period</p>
              <p className="text-xs font-bold text-white">{report?.period?.label || "-"} <span className="font-mono text-blue-300">({report?.period?.fp})</span></p>
            </div>
            {report?.demoFallback && (
              <span className="rounded-full bg-blue-500/20 border border-blue-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase text-blue-200">
                Sample Data
              </span>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Outward Taxable Value</span>
            <h3 className="text-xl font-black text-slate-900 mt-1.5 font-mono">{formatINR(s.taxable)}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Exempt / Non-GST: {formatINR(s.exempt || 0)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Output Tax (GSTR-1)</span>
            <h3 className="text-xl font-black text-blue-600 mt-1.5 font-mono">{formatINR(s.totalTax)}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">CGST + SGST + IGST</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Eligible ITC (Table 4)</span>
            <h3 className="text-xl font-black text-emerald-600 mt-1.5 font-mono">{formatINR(p.totalTax)}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">On Purchases: {formatINR(p.taxable)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Net Tax Cash Payable</span>
            <h3 className="text-xl font-black text-slate-900 mt-1.5 font-mono">{formatINR(report?.netTaxPayable || 0)}</h3>
            <p className="text-[11px] text-blue-600 font-semibold mt-0.5">
              {report?.excessItcCarryForward > 0
                ? `ITC Carry-Fwd: ${formatINR(report.excessItcCarryForward)}`
                : "After head-wise ITC set-off"}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-0 no-print">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "border-blue-600 text-blue-700 bg-blue-50/50 rounded-t-lg"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* TAB 1: GSTR-3B SUMMARY */}
        {activeTab === "gstr3b" && (
          <div className="space-y-4">
            {/* Table 3.1 */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">GSTR-3B Table 3.1 — Details of Outward Supplies &amp; Inward Supplies Liable to Reverse Charge</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[700px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5 w-20">Section</th>
                      <th className="px-3 py-2.5">Nature of Supplies</th>
                      <th className="px-3 py-2.5 text-right">Taxable Value</th>
                      <th className="px-3 py-2.5 text-right">IGST</th>
                      <th className="px-3 py-2.5 text-right">CGST</th>
                      <th className="px-3 py-2.5 text-right">SGST/UTGST</th>
                      <th className="px-3 py-2.5 text-right">Cess</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {g3b.table31.map((r: any) => (
                      <tr key={r.code} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-bold text-slate-900">{r.code}</td>
                        <td className="px-3 py-2.5 font-sans text-slate-700">{r.label}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.taxable)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.igst)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.cgst)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.sgst)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.cess)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table 4 & 6.1 */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Table 4 — Eligible ITC (Input Tax Credit)</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[460px]">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">Details</th>
                        <th className="px-3 py-2 text-right">IGST</th>
                        <th className="px-3 py-2 text-right">CGST</th>
                        <th className="px-3 py-2 text-right">SGST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {g3b.table4.map((r: any) => (
                        <tr key={r.code} className={r.code === "4(C)" ? "bg-emerald-50/60 font-bold" : ""}>
                          <td className="px-3 py-2.5 text-slate-900">{r.code}</td>
                          <td className="px-3 py-2.5 font-sans text-slate-700">{r.label}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.igst)}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.cgst)}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.sgst)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Table 6.1 — Tax Set-off &amp; Net Cash Payable</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[460px]">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Tax Head</th>
                        <th className="px-3 py-2 text-right">Output Tax</th>
                        <th className="px-3 py-2 text-right">ITC Used</th>
                        <th className="px-3 py-2 text-right">Cash Payable</th>
                        <th className="px-3 py-2 text-right">Closing ITC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {g3b.table61.map((r: any) => (
                        <tr key={r.head}>
                          <td className="px-3 py-2.5 font-sans font-semibold text-slate-900">{r.head}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.outputTax)}</td>
                          <td className="px-3 py-2.5 text-right text-emerald-700">{formatINR(r.itcUtilized)}</td>
                          <td className="px-3 py-2.5 text-right font-bold text-slate-900">{formatINR(r.cashPayable)}</td>
                          <td className="px-3 py-2.5 text-right text-blue-600">{formatINR(r.closingItc)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Rate-wise Summary */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">GST Rate-Wise Slab Summary</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[560px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">GST Rate</th>
                      <th className="px-3 py-2 text-right">Taxable Value</th>
                      <th className="px-3 py-2 text-right">IGST</th>
                      <th className="px-3 py-2 text-right">CGST</th>
                      <th className="px-3 py-2 text-right">SGST</th>
                      <th className="px-3 py-2 text-right">Total Tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {rateRows.map((r: any) => (
                      <tr key={r.rate}>
                        <td className="px-3 py-2.5 font-bold text-slate-900">{r.rate}%</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.taxable)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.igst)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.cgst)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.sgst)}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-blue-700">{formatINR(r.totalTax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: GSTR-1 B2B (Table 4) */}
        {activeTab === "b2b" && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">GSTR-1 Table 4 — B2B Invoices (Registered Parties)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[920px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Invoice No</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">GSTIN</th>
                    <th className="px-3 py-2.5">Receiver Name</th>
                    <th className="px-3 py-2.5">Place of Supply</th>
                    <th className="px-3 py-2.5 text-center">Rate</th>
                    <th className="px-3 py-2.5 text-right">Taxable</th>
                    <th className="px-3 py-2.5 text-right">IGST</th>
                    <th className="px-3 py-2.5 text-right">CGST</th>
                    <th className="px-3 py-2.5 text-right">SGST</th>
                    <th className="px-3 py-2.5 text-right">Invoice Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {g1.b2b.length === 0 ? (
                    <tr><td colSpan={11} className="py-8 text-center text-slate-400">No B2B invoices found for this period.</td></tr>
                  ) : (
                    g1.b2b.map((r: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-900">{r.invoiceNumber}</td>
                        <td className="px-3 py-2.5 text-slate-600">{formatDate(r.date)}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-800">{r.gstin}</td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">{r.customerName}</td>
                        <td className="px-3 py-2.5 text-slate-600">{r.placeOfSupply}</td>
                        <td className="px-3 py-2.5 text-center font-mono">{r.gstRate}%</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.taxable)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.igst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.cgst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.sgst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">{formatINR(r.invoiceValue)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: GSTR-1 B2C & EXEMPT */}
        {activeTab === "b2c" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">GSTR-1 Table 7 — B2C (Small) Summary</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Supply Type</th>
                      <th className="px-3 py-2.5">Place of Supply</th>
                      <th className="px-3 py-2.5 text-center">Rate</th>
                      <th className="px-3 py-2.5 text-right">Taxable Value</th>
                      <th className="px-3 py-2.5 text-right">IGST</th>
                      <th className="px-3 py-2.5 text-right">CGST</th>
                      <th className="px-3 py-2.5 text-right">SGST</th>
                      <th className="px-3 py-2.5 text-right">Total Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {g1.b2cs.length === 0 ? (
                      <tr><td colSpan={8} className="py-6 text-center font-sans text-slate-400">No B2CS records found.</td></tr>
                    ) : (
                      g1.b2cs.map((r: any, idx: number) => (
                        <tr key={idx}>
                          <td className="px-3 py-2.5 font-sans font-semibold">{r.supplyType}</td>
                          <td className="px-3 py-2.5 font-sans">{r.placeOfSupply}</td>
                          <td className="px-3 py-2.5 text-center">{r.gstRate}%</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.taxable)}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.igst)}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.cgst)}</td>
                          <td className="px-3 py-2.5 text-right">{formatINR(r.sgst)}</td>
                          <td className="px-3 py-2.5 text-right font-bold">{formatINR(r.totalValue)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">GSTR-1 Table 8 — Nil-Rated, Exempt &amp; Non-GST Supplies</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[540px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Invoice No</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Customer</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {g1.exempt.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-slate-400">No exempt/Non-GST supplies in this period.</td></tr>
                    ) : (
                      g1.exempt.map((r: any, idx: number) => (
                        <tr key={idx}>
                          <td className="px-3 py-2.5 font-mono font-bold">{r.invoiceNumber}</td>
                          <td className="px-3 py-2.5">{formatDate(r.date)}</td>
                          <td className="px-3 py-2.5">{r.customerName}</td>
                          <td className="px-3 py-2.5 text-slate-600">{r.supplyType}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold">{formatINR(r.taxable)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: HSN SUMMARY (Table 12) */}
        {activeTab === "hsn" && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">GSTR-1 Table 12 — HSN-Wise Summary of Outward Supplies</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[860px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">HSN</th>
                    <th className="px-3 py-2.5">Description</th>
                    <th className="px-3 py-2.5">UQC</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-center">Rate</th>
                    <th className="px-3 py-2.5 text-right">Total Value</th>
                    <th className="px-3 py-2.5 text-right">Taxable Value</th>
                    <th className="px-3 py-2.5 text-right">IGST</th>
                    <th className="px-3 py-2.5 text-right">CGST</th>
                    <th className="px-3 py-2.5 text-right">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {hsnRows.length === 0 ? (
                    <tr><td colSpan={10} className="py-8 text-center text-slate-400">No HSN records found for this period.</td></tr>
                  ) : (
                    hsnRows.map((h: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-900">{h.hsn}</td>
                        <td className="px-3 py-2.5 text-slate-700">{h.description}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">{h.uqc}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold">{h.qty}</td>
                        <td className="px-3 py-2.5 text-center font-mono">{h.gstRate}%</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(h.totalValue)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(h.taxable)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(h.igst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(h.cgst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(h.sgst)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: CDNR & DOCS */}
        {activeTab === "docs" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">GSTR-1 Table 9B — Credit / Debit Notes (Sales Returns)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[780px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Note No</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Orig. Invoice</th>
                      <th className="px-3 py-2.5">GSTIN</th>
                      <th className="px-3 py-2.5">Party Name</th>
                      <th className="px-3 py-2.5 text-right">Taxable</th>
                      <th className="px-3 py-2.5 text-right">Total Tax</th>
                      <th className="px-3 py-2.5 text-right">Note Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {g1.cdnr.length === 0 ? (
                      <tr><td colSpan={8} className="py-6 text-center text-slate-400">No credit/debit notes issued in this period.</td></tr>
                    ) : (
                      g1.cdnr.map((r: any, idx: number) => (
                        <tr key={idx}>
                          <td className="px-3 py-2.5 font-mono font-bold text-rose-700">{r.noteNumber}</td>
                          <td className="px-3 py-2.5">{formatDate(r.date)}</td>
                          <td className="px-3 py-2.5 font-mono">{r.originalInvoice}</td>
                          <td className="px-3 py-2.5 font-mono">{r.gstin}</td>
                          <td className="px-3 py-2.5">{r.customerName}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.taxable)}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.totalTax)}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold">{formatINR(r.noteValue)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">GSTR-1 Table 13 — Documents Issued Summary</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[640px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Nature of Document</th>
                      <th className="px-3 py-2.5">Sr. No. From</th>
                      <th className="px-3 py-2.5">Sr. No. To</th>
                      <th className="px-3 py-2.5 text-right">Total Number</th>
                      <th className="px-3 py-2.5 text-right">Cancelled</th>
                      <th className="px-3 py-2.5 text-right">Net Issued</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {g1.docSummary.map((d: any, idx: number) => (
                      <tr key={idx}>
                        <td className="px-3 py-2.5 font-sans font-semibold text-slate-900">{d.docType}</td>
                        <td className="px-3 py-2.5">{d.fromSerial}</td>
                        <td className="px-3 py-2.5">{d.toSerial}</td>
                        <td className="px-3 py-2.5 text-right">{d.totalNumber}</td>
                        <td className="px-3 py-2.5 text-right text-rose-600">{d.cancelled}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-emerald-700">{d.netIssued}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: PURCHASE ITC REGISTER */}
        {activeTab === "itc" && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Inward Supplies — Eligible Purchase ITC Register (GSTR-2B Match)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[860px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">PO / Bill</th>
                    <th className="px-3 py-2.5">Supp. Invoice</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Supplier GSTIN</th>
                    <th className="px-3 py-2.5">Supplier Name</th>
                    <th className="px-3 py-2.5 text-right">Taxable</th>
                    <th className="px-3 py-2.5 text-right">IGST</th>
                    <th className="px-3 py-2.5 text-right">CGST</th>
                    <th className="px-3 py-2.5 text-right">SGST</th>
                    <th className="px-3 py-2.5 text-right">Total Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseRows.length === 0 ? (
                    <tr><td colSpan={10} className="py-8 text-center text-slate-400">No purchase invoices found for this period.</td></tr>
                  ) : (
                    purchaseRows.map((r: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono font-bold text-slate-900">{r.purchaseNumber}</td>
                        <td className="px-3 py-2.5 font-mono">{r.supplierInvoiceNo}</td>
                        <td className="px-3 py-2.5">{formatDate(r.date)}</td>
                        <td className="px-3 py-2.5 font-mono">{r.gstin}</td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">{r.supplierName}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.taxable)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.igst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.cgst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatINR(r.sgst)}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">{formatINR(r.totalValue)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
