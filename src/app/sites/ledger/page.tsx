"use client";

import React, { useState, useEffect, useCallback } from "react";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import DateFilterBar, { DatePreset } from "@/components/sites/DateFilterBar";
import PrintableChallan from "@/components/sites/PrintableChallan";
import StatusBadge from "@/components/ui/StatusBadge";
import Modal from "@/components/ui/Modal";
import { formatINR, formatDate } from "@/lib/format";
import { exportToExcel, exportToPDF } from "@/lib/export";
import {
  BookOpen,
  Search,
  Printer,
  Download,
  FileSpreadsheet,
  Eye,
  RefreshCw,
} from "lucide-react";

export default function SiteMaterialLedgerPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [company, setCompany] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [siteId, setSiteId] = useState("ALL");
  const [search, setSearch] = useState("");
  const [transactionType, setTransactionType] = useState("ALL");
  const [preset, setPreset] = useState<DatePreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [detailDispatch, setDetailDispatch] = useState<any>(null);
  const [printDispatch, setPrintDispatch] = useState<any>(null);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        siteId,
        transactionType,
        preset,
      });
      if (search.trim()) q.set("search", search.trim());
      if (preset === "custom" && startDate) q.set("startDate", startDate);
      if (preset === "custom" && endDate) q.set("endDate", endDate);

      const [ledRes, metaRes] = await Promise.all([
        fetch(`/api/sites/ledger?${q.toString()}`),
        fetch("/api/sites/meta"),
      ]);
      const ledJson = await ledRes.json();
      const metaJson = await metaRes.json();

      if (ledJson.success) setRows(ledJson.data || []);
      if (metaJson.success) {
        setSites(metaJson.data.sites || []);
        setCompany(metaJson.data.company || null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [siteId, search, transactionType, preset, startDate, endDate]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const handleExportExcel = () => {
    const headers = [
      "Date",
      "Type",
      "Dispatch / Ref Number",
      "Site",
      "Material",
      "Quantity",
      "Unit",
      "Rate (INR)",
      "Tax (INR)",
      "Total Amount (INR)",
      "Status",
    ];
    const dataRows = rows.map((r) => [
      formatDate(r.date),
      r.rowType,
      r.dispatchNumber,
      r.siteName,
      r.materialName,
      r.quantity,
      r.unit,
      r.rate,
      r.tax,
      r.totalAmount,
      r.status,
    ]);
    exportToExcel(`Site_Material_Ledger_${new Date().toISOString().slice(0, 10)}`, "Material Ledger", headers, dataRows);
  };

  const handleExportPDF = () => {
    const headers = [
      "Date",
      "Dispatch #",
      "Site",
      "Material",
      "Qty",
      "Unit",
      "Rate",
      "Tax",
      "Total",
      "Status",
    ];
    const dataRows = rows.map((r) => [
      formatDate(r.date),
      r.dispatchNumber,
      r.siteName,
      r.materialName,
      r.quantity,
      r.unit,
      formatINR(r.rate),
      formatINR(r.tax),
      formatINR(r.totalAmount),
      r.status,
    ]);
    exportToPDF({
      filename: `Site_Material_Ledger_${new Date().toISOString().slice(0, 10)}`,
      title: "Site-wise Material Ledger",
      subtitle: siteId === "ALL" ? "All Construction Sites" : sites.find((s) => s.id === siteId)?.siteName,
      headers,
      rows: dataRows,
    });
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <SiteSubNav />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <BookOpen className="h-6 w-6 text-[#2563eb]" />
              <span>Site Material Ledger</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete itemized history of site material dispatches, returns, and site transfers
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportExcel}
              disabled={rows.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Export Excel</span>
            </button>
            <button
              onClick={handleExportPDF}
              disabled={rows.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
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
              onClick={loadLedger}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#2563eb]" : ""}`} />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="space-y-3 no-print">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <div className="sm:col-span-5 relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by material name, SKU, dispatch # or challan #..."
                className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-4">
              <select
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs bg-white text-slate-700"
              >
                <option value="ALL">All Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.siteName} ({s.siteCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={transactionType}
                onChange={(e) => setTransactionType(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs bg-white text-slate-700"
              >
                <option value="ALL">All Transaction Types</option>
                <option value="DISPATCH">Material Dispatch</option>
                <option value="RETURN">Material Return</option>
                <option value="TRANSFER_OUT">Site Transfer Out</option>
                <option value="TRANSFER_IN">Site Transfer In</option>
              </select>
            </div>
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

        {/* Ledger Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs printable-area">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Dispatch Number</th>
                  <th className="px-3 py-3">Material</th>
                  <th className="px-3 py-3 text-right">Quantity</th>
                  <th className="px-3 py-3 text-center">Unit</th>
                  <th className="px-3 py-3 text-right">Rate</th>
                  <th className="px-3 py-3 text-right">Tax</th>
                  <th className="px-3 py-3 text-right">Total Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-center no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-400">
                      Loading site material ledger...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-400">
                      No ledger records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(row.date)}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono font-bold text-slate-900 block">
                          {row.dispatchNumber}
                        </span>
                        <span className="text-[10px] text-slate-500">{row.siteName}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-bold text-slate-900 block">{row.materialName}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {row.sku} • {row.rowType}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-bold ${
                          row.quantity < 0 ? "text-rose-600" : "text-slate-900"
                        }`}
                      >
                        {row.quantity}
                      </td>
                      <td className="px-3 py-2.5 text-center uppercase">{row.unit}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{formatINR(row.rate)}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-[#2563eb]">
                        {formatINR(row.tax)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                        {row.rowType.startsWith("TRANSFER") ? (
                          <span className="text-purple-600 text-[10px]">Non-Sale</span>
                        ) : (
                          formatINR(row.totalAmount)
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={row.status} size="sm" />
                      </td>
                      <td className="px-3 py-2.5 text-center no-print">
                        {row.dispatch ? (
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => setDetailDispatch(row.dispatch)}
                              className="rounded bg-slate-100 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                              title="View Dispatch Details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setPrintDispatch(row.dispatch)}
                              className="rounded bg-slate-100 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-[#2563eb] cursor-pointer"
                              title="Print Challan"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Dispatch Details Modal */}
      <Modal
        isOpen={Boolean(detailDispatch)}
        onClose={() => setDetailDispatch(null)}
        title={`Dispatch Details: ${detailDispatch?.dispatchNumber || ""}`}
        subtitle={`${detailDispatch?.site?.siteName || ""} • ${formatDate(detailDispatch?.dispatchDate)}`}
        maxWidth="2xl"
      >
        {detailDispatch && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[10px]">Client</span>
                <strong>{detailDispatch.customer?.name}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Challan / Vehicle</span>
                <strong>
                  {detailDispatch.challanNumber || "-"} / {detailDispatch.vehicleNumber || "-"}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Driver</span>
                <strong>{detailDispatch.driverName || "-"}</strong>
              </div>
            </div>

            <table className="w-full text-left border border-slate-200">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Material</th>
                  <th className="px-2 py-2">Godown</th>
                  <th className="px-2 py-2 text-right">Qty</th>
                  <th className="px-2 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detailDispatch.items?.map((i: any) => (
                  <tr key={i.id}>
                    <td className="px-3 py-2 font-semibold">{i.description || i.product?.name}</td>
                    <td className="px-2 py-2">{i.warehouse?.name}</td>
                    <td className="px-2 py-2 text-right font-mono">
                      {i.quantity} {i.unit}
                    </td>
                    <td className="px-2 py-2 text-right font-mono">{formatINR(i.rate)}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold">
                      {formatINR(i.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between items-center pt-2">
              {detailDispatch.attachmentUrl ? (
                <a
                  href={detailDispatch.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 font-bold hover:underline"
                >
                  View Attached File ({detailDispatch.attachmentName || "Document"})
                </a>
              ) : (
                <span />
              )}
              <button
                onClick={() => {
                  const d = detailDispatch;
                  setDetailDispatch(null);
                  setPrintDispatch(d);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-4 py-2 font-bold text-white cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Challan</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {printDispatch && (
        <PrintableChallan
          dispatch={printDispatch}
          company={company}
          onClose={() => setPrintDispatch(null)}
        />
      )}
    </AppLayout>
  );
}
