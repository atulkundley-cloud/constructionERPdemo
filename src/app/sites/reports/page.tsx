"use client";

import React, { useState, useEffect, useCallback } from "react";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import DateFilterBar, { DatePreset } from "@/components/sites/DateFilterBar";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatINR, formatDate } from "@/lib/format";
import { exportToExcel, exportToPDF, pdfINR } from "@/lib/export";
import {
  ClipboardCheck,
  FileSpreadsheet,
  Download,
  Printer,
  RefreshCw,
  Lock,
} from "lucide-react";

type ReportTab =
  | "material_supply"
  | "payment_collection"
  | "outstanding"
  | "client_summary"
  | "material_consumption"
  | "date_dispatch"
  | "pending_payments"
  | "profitability";

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: "material_supply", label: "1. Material Supply" },
  { id: "payment_collection", label: "2. Payment Collection" },
  { id: "outstanding", label: "3. Site Outstanding" },
  { id: "client_summary", label: "4. Client-wise Sites" },
  { id: "material_consumption", label: "5. Material Consumption" },
  { id: "date_dispatch", label: "6. Date-wise Dispatches" },
  { id: "pending_payments", label: "7. Pending Payments" },
  { id: "profitability", label: "8. Site Profitability" },
];

export default function ConsolidatedSiteReportsPage() {
  const [activeReport, setActiveReport] = useState<ReportTab>("material_supply");
  const [data, setData] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [sites, setSites] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [siteId, setSiteId] = useState("ALL");
  const [customerId, setCustomerId] = useState("ALL");
  const [preset, setPreset] = useState<DatePreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ siteId, customerId, preset });
      if (preset === "custom" && startDate) q.set("startDate", startDate);
      if (preset === "custom" && endDate) q.set("endDate", endDate);

      const [repRes, metaRes, custRes, compRes] = await Promise.all([
        fetch(`/api/sites/reports?${q.toString()}`),
        fetch("/api/sites/meta"),
        fetch("/api/customers"),
        fetch("/api/company"),
      ]);
      const repJson = await repRes.json();
      const metaJson = await metaRes.json();
      const custJson = await custRes.json();
      const compJson = await compRes.json();

      if (repJson.success) setData(repJson.data);
      if (metaJson.success) setSites(metaJson.data.sites || []);
      if (custJson.success) setCustomers(custJson.data || []);
      if (compJson.success) setCompany(compJson.data);
    } finally {
      setLoading(false);
    }
  }, [siteId, customerId, preset, startDate, endDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const getExportTable = (): { title: string; headers: string[]; rows: any[][] } => {
    if (!data) return { title: "Site Report", headers: [], rows: [] };
    switch (activeReport) {
      case "material_supply":
        return {
          title: "Site-wise Material Supply Report",
          headers: ["Site Code", "Site Name", "Client", "Dispatches", "Qty Supplied", "Returned Qty", "Net Qty", "Taxable (INR)", "Tax (INR)", "Net Value (INR)"],
          rows: data.materialSupplyReport.map((r: any) => [
            r.siteCode, r.siteName, r.customerName, r.dispatchCount, r.totalQtySupplied, r.returnedQty, r.netQtySupplied, r.taxableValue, r.taxAmount, r.netSupplyValue,
          ]),
        };
      case "payment_collection":
        return {
          title: "Site-wise Payment Collection Report",
          headers: ["Site Code", "Site Name", "Client", "Receipts", "Cash", "UPI", "Bank Transfer", "Cheque", "Allocated", "Advance", "Total Collected"],
          rows: data.paymentCollectionReport.map((r: any) => [
            r.siteCode, r.siteName, r.customerName, r.receiptCount, r.cashAmount, r.upiAmount, r.bankAmount, r.chequeAmount, r.allocatedAmount, r.advanceAmount, r.totalCollected,
          ]),
        };
      case "outstanding":
        return {
          title: "Site-wise Outstanding Report",
          headers: ["Site Code", "Site Name", "Client", "Opening", "Material Sales", "Other Charges", "Credit Notes", "Total Debit", "Payments", "Net Outstanding"],
          rows: data.outstandingReport.map((r: any) => [
            r.siteCode, r.siteName, r.customerName, r.openingBalance, r.materialSales, r.otherCharges, r.creditNotes, r.totalSiteDebit, r.paymentsReceived, r.netOutstanding,
          ]),
        };
      case "client_summary":
        return {
          title: "Client-wise All Sites Summary",
          headers: ["Client Name", "Mobile", "Total Sites", "Active Sites", "Total Material Sales", "Other Charges", "Credit Notes", "Total Site Debit", "Site Payments", "Site Outstanding", "Client Master Bal"],
          rows: data.clientSummaryReport.map((r: any) => [
            r.customerName, r.mobile, r.totalSites, r.activeSites, r.totalMaterialSales, r.totalOtherCharges, r.totalCreditNotes, r.totalSiteDebit, r.totalSitePayments, r.totalSiteOutstanding, r.customerLedgerBalance,
          ]),
        };
      case "material_consumption":
        return {
          title: "Material Consumption by Site",
          headers: ["Site Code", "Site Name", "Material", "SKU", "Unit", "Dispatched", "Returned", "Trans Out", "Trans In", "Net Consumed", "Est. Cost"],
          rows: data.materialConsumptionReport.map((r: any) => [
            r.siteCode, r.siteName, r.productName, r.sku, r.unit, r.quantityDispatched, r.quantityReturned, r.quantityTransferredOut, r.quantityTransferredIn, r.netConsumedQty, r.estimatedConsumptionCost,
          ]),
        };
      case "date_dispatch":
        return {
          title: "Date-wise Dispatch Report",
          headers: ["Date", "Dispatch #", "Challan #", "Site", "Client", "Vehicle", "Qty", "Taxable", "Tax", "Grand Total", "Balance", "Status"],
          rows: data.dateDispatchReport.map((r: any) => [
            formatDate(r.dispatchDate), r.dispatchNumber, r.challanNumber, r.siteName, r.customerName, r.vehicleNumber, r.totalQty, r.taxableAmount, r.taxAmount, r.grandTotal, r.balanceAmount, r.status,
          ]),
        };
      case "pending_payments":
        return {
          title: "Pending Payment Report",
          headers: ["Dispatch Date", "Dispatch #", "Site", "Client", "Mobile", "Total", "Credited", "Paid", "Pending", "Days Elapsed"],
          rows: data.pendingPaymentReport.map((r: any) => [
            formatDate(r.dispatchDate), r.dispatchNumber, r.siteName, r.customerName, r.mobile, r.grandTotal, r.creditNoteAmount, r.paidAmount, r.pendingAmount, r.daysOverdue,
          ]),
        };
      case "profitability":
        return {
          title: "Site Profitability Report",
          headers: ["Site Code", "Site Name", "Client", "Net Revenue (Ex GST)", "Material Cost", "Gross Profit", "Margin %", "Data Status"],
          rows: (data.profitabilityReport || []).map((r: any) => [
            r.siteCode, r.siteName, r.customerName, r.netRevenueExGst, r.netMaterialCost ?? "N/A", r.grossProfit ?? "N/A", r.marginPercent !== null ? `${r.marginPercent}%` : "N/A", r.note,
          ]),
        };
    }
  };

  const handleExportExcel = () => {
    const { title, headers, rows } = getExportTable();
    exportToExcel(`${title.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}`, title, headers, rows);
  };

  const handleExportPDF = () => {
    const { title, headers, rows } = getExportTable();
    const formattedRows = rows.map((row) =>
      row.map((val, idx) =>
        typeof val === "number" && /INR|Sales|Value|Tax|Amount|Cash|UPI|Bank|Cheque|Allocated|Advance|Collected|Opening|Charges|Notes|Debit|Payments|Outstanding|Bal|Cost/i.test(headers[idx] || "")
          ? pdfINR(val)
          : val
      )
    );
    exportToPDF({
      filename: `${title.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}`,
      title,
      subtitle: "Consolidated Construction Site Management Statement",
      company,
      periodLabel: `Period: ${preset.toUpperCase()}`,
      summaryPairs: [
        { label: "Total Records", value: String(rows.length) },
        { label: "Selected Site", value: siteId === "ALL" ? "All Sites" : siteId },
        { label: "Date Filter", value: preset.toUpperCase() },
      ],
      headers,
      rows: formattedRows,
      showSignatory: true,
    });
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <SiteSubNav />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <ClipboardCheck className="h-6 w-6 text-[#2563eb]" />
              <span>Consolidated Site Reports</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Supply, collections, site-wise & client-wise outstanding, consumption, pending dues and profitability
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportExcel}
              disabled={loading || !data}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Export Excel</span>
            </button>
            <button
              onClick={handleExportPDF}
              disabled={loading || !data}
              className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Export PDF</span>
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>
            <button
              onClick={loadReports}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#2563eb]" : ""}`} />
            </button>
          </div>
        </div>

        {/* Report Selector Tabs */}
        <div className="flex flex-wrap gap-1.5 no-print">
          {REPORT_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveReport(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                activeReport === t.id
                  ? "bg-[#0f172a] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="space-y-3 no-print">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <select
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs bg-white text-slate-700"
            >
              <option value="ALL">Filter by Site: All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.siteName} ({s.siteCode})
                </option>
              ))}
            </select>

            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs bg-white text-slate-700"
            >
              <option value="ALL">Filter by Client / Party: All Clients</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <DateFilterBar
            preset={preset}
            startDate={startDate}
            endDate={endDate}
            onPresetChange={setPreset}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
          />
        </div>

        {/* Report Table Body */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs printable-area">
          <h2 className="text-sm font-black text-slate-900 mb-3">
            {REPORT_TABS.find((t) => t.id === activeReport)?.label}
          </h2>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading report...</div>
          ) : !data ? (
            <div className="py-10 text-center text-xs text-slate-400">No data available.</div>
          ) : (
            <div className="overflow-x-auto">
              {activeReport === "material_supply" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Site</th>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2 text-right">Dispatches</th>
                      <th className="px-3 py-2 text-right">Qty Supplied</th>
                      <th className="px-3 py-2 text-right">Returned</th>
                      <th className="px-3 py-2 text-right">Taxable</th>
                      <th className="px-3 py-2 text-right">GST</th>
                      <th className="px-3 py-2 text-right">Net Supply Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.materialSupplyReport.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-bold">{r.siteName} ({r.siteCode})</td>
                        <td className="px-3 py-2">{r.customerName}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.dispatchCount}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.totalQtySupplied}</td>
                        <td className="px-3 py-2 text-right font-mono text-amber-600">{r.returnedQty}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.taxableValue)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.taxAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                          {formatINR(r.netSupplyValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReport === "payment_collection" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Site</th>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2 text-right">Receipts</th>
                      <th className="px-3 py-2 text-right">Cash</th>
                      <th className="px-3 py-2 text-right">UPI</th>
                      <th className="px-3 py-2 text-right">Bank / NEFT</th>
                      <th className="px-3 py-2 text-right">Cheque</th>
                      <th className="px-3 py-2 text-right">Advance</th>
                      <th className="px-3 py-2 text-right">Total Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.paymentCollectionReport.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-bold">{r.siteName} ({r.siteCode})</td>
                        <td className="px-3 py-2">{r.customerName}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.receiptCount}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.cashAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.upiAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.bankAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.chequeAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono text-blue-600">{formatINR(r.advanceAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono font-black text-emerald-700">
                          {formatINR(r.totalCollected)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReport === "outstanding" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Site</th>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2 text-right">Opening</th>
                      <th className="px-3 py-2 text-right">Material Sales</th>
                      <th className="px-3 py-2 text-right">Other Chg</th>
                      <th className="px-3 py-2 text-right">Credit Notes</th>
                      <th className="px-3 py-2 text-right">Total Debit</th>
                      <th className="px-3 py-2 text-right">Received</th>
                      <th className="px-3 py-2 text-right">Net Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.outstandingReport.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-bold">{r.siteName} ({r.siteCode})</td>
                        <td className="px-3 py-2">{r.customerName}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.openingBalance)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.materialSales)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.otherCharges)}</td>
                        <td className="px-3 py-2 text-right font-mono text-amber-600">{formatINR(r.creditNotes)}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">{formatINR(r.totalSiteDebit)}</td>
                        <td className="px-3 py-2 text-right font-mono text-emerald-600">{formatINR(r.paymentsReceived)}</td>
                        <td className={`px-3 py-2 text-right font-mono font-black ${r.netOutstanding > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                          {formatINR(r.netOutstanding)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReport === "client_summary" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Client / Party</th>
                      <th className="px-3 py-2 text-center">Sites (Active)</th>
                      <th className="px-3 py-2 text-right">Material Sales</th>
                      <th className="px-3 py-2 text-right">Other Chg</th>
                      <th className="px-3 py-2 text-right">Credit Notes</th>
                      <th className="px-3 py-2 text-right">Site Payments</th>
                      <th className="px-3 py-2 text-right">Sites Outstanding</th>
                      <th className="px-3 py-2 text-right">Client Total Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.clientSummaryReport.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-bold">
                          {r.customerName}
                          <span className="block text-[10px] font-mono text-slate-400">{r.mobile}</span>
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {r.totalSites} ({r.activeSites})
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.totalMaterialSales)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.totalOtherCharges)}</td>
                        <td className="px-3 py-2 text-right font-mono text-amber-600">{formatINR(r.totalCreditNotes)}</td>
                        <td className="px-3 py-2 text-right font-mono text-emerald-600">{formatINR(r.totalSitePayments)}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-rose-600">
                          {formatINR(r.totalSiteOutstanding)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-black text-slate-900">
                          {formatINR(r.customerLedgerBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReport === "material_consumption" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Site</th>
                      <th className="px-3 py-2">Material</th>
                      <th className="px-3 py-2 text-center">Unit</th>
                      <th className="px-3 py-2 text-right">Dispatched</th>
                      <th className="px-3 py-2 text-right">Returned</th>
                      <th className="px-3 py-2 text-right">Trans Out</th>
                      <th className="px-3 py-2 text-right">Trans In</th>
                      <th className="px-3 py-2 text-right">Net Consumed</th>
                      <th className="px-3 py-2 text-right">Est. Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.materialConsumptionReport.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-bold">{r.siteName}</td>
                        <td className="px-3 py-2">
                          {r.productName}
                          <span className="block text-[10px] font-mono text-slate-400">{r.sku}</span>
                        </td>
                        <td className="px-3 py-2 text-center">{r.unit}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.quantityDispatched}</td>
                        <td className="px-3 py-2 text-right font-mono text-amber-600">{r.quantityReturned}</td>
                        <td className="px-3 py-2 text-right font-mono text-purple-600">{r.quantityTransferredOut}</td>
                        <td className="px-3 py-2 text-right font-mono text-blue-600">{r.quantityTransferredIn}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">{r.netConsumedQty}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.estimatedConsumptionCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReport === "date_dispatch" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Dispatch #</th>
                      <th className="px-3 py-2">Challan #</th>
                      <th className="px-3 py-2">Site & Client</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Taxable</th>
                      <th className="px-3 py-2 text-right">Tax</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.dateDispatchReport.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">{formatDate(r.dispatchDate)}</td>
                        <td className="px-3 py-2 font-mono font-bold">{r.dispatchNumber}</td>
                        <td className="px-3 py-2 font-mono">{r.challanNumber}</td>
                        <td className="px-3 py-2">
                          <span className="font-bold block">{r.siteName}</span>
                          <span className="text-[10px] text-slate-500">{r.customerName}</span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{r.totalQty}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.taxableAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.taxAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">{formatINR(r.grandTotal)}</td>
                        <td className="px-3 py-2"><StatusBadge status={r.status} size="sm" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReport === "pending_payments" && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Dispatch Date</th>
                      <th className="px-3 py-2">Dispatch #</th>
                      <th className="px-3 py-2">Site & Client</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2 text-right">Credited</th>
                      <th className="px-3 py-2 text-right">Paid</th>
                      <th className="px-3 py-2 text-right">Pending</th>
                      <th className="px-3 py-2 text-right">Age (Days)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.pendingPaymentReport.map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">{formatDate(r.dispatchDate)}</td>
                        <td className="px-3 py-2 font-mono font-bold">{r.dispatchNumber}</td>
                        <td className="px-3 py-2">
                          <span className="font-bold block">{r.siteName}</span>
                          <span className="text-[10px] text-slate-500">{r.customerName} • {r.mobile}</span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono">{formatINR(r.grandTotal)}</td>
                        <td className="px-3 py-2 text-right font-mono text-amber-600">{formatINR(r.creditNoteAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono text-emerald-600">{formatINR(r.paidAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono font-black text-rose-600">{formatINR(r.pendingAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.daysOverdue}d</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeReport === "profitability" && (
                !data.canViewProfit ? (
                  <div className="py-10 text-center space-y-2">
                    <Lock className="h-8 w-8 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">
                      Site Profitability Report is restricted to Owner / Admin accounts.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Site</th>
                        <th className="px-3 py-2">Client</th>
                        <th className="px-3 py-2 text-right">Net Revenue (Ex GST)</th>
                        <th className="px-3 py-2 text-right">Net Material Cost</th>
                        <th className="px-3 py-2 text-right">Gross Profit</th>
                        <th className="px-3 py-2 text-right">Margin %</th>
                        <th className="px-3 py-2">Cost Data Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.profitabilityReport.map((r: any) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-bold">{r.siteName} ({r.siteCode})</td>
                          <td className="px-3 py-2">{r.customerName}</td>
                          <td className="px-3 py-2 text-right font-mono">{formatINR(r.netRevenueExGst)}</td>
                          <td className="px-3 py-2 text-right font-mono">
                            {r.netMaterialCost !== null ? formatINR(r.netMaterialCost) : "Unavailable"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                            {r.grossProfit !== null ? formatINR(r.grossProfit) : "Unavailable"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold">
                            {r.marginPercent !== null ? `${r.marginPercent}%` : "-"}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-500">{r.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
