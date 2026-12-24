"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import { MeasurementSheetPrintModal } from "@/components/measurement/MeasurementSheetDocument";
import {
  MeasurementSheetPayload,
  formatSheetNumber,
  exportMeasurementSheetToPDF,
  exportMeasurementSheetToExcel,
} from "@/lib/measurement-sheet";
import { formatDate } from "@/lib/format";
import {
  Ruler,
  Plus,
  Search,
  Printer,
  Download,
  FileSpreadsheet,
  Edit,
  Copy,
  Archive,
  ArchiveRestore,
  RefreshCw,
} from "lucide-react";

export default function MeasurementSheetsListPage() {
  const [sheets, setSheets] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [customerId, setCustomerId] = useState("ALL");
  const [archived, setArchived] = useState("false");

  const [previewSheet, setPreviewSheet] = useState<MeasurementSheetPayload | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (search.trim()) q.set("search", search.trim());
      if (customerId !== "ALL") q.set("customerId", customerId);
      q.set("archived", archived);

      const [res, custRes] = await Promise.all([
        fetch(`/api/measurement-sheets?${q.toString()}`),
        fetch("/api/customers"),
      ]);
      const json = await res.json();
      const custJson = await custRes.json();
      if (json.success) setSheets(json.data || []);
      if (custJson.success) setCustomers(custJson.data || []);
    } catch (err) {
      console.error("Failed loading measurement sheets:", err);
    } finally {
      setLoading(false);
    }
  }, [search, customerId, archived]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleArchive = async (sheet: any) => {
    try {
      const res = await fetch(`/api/measurement-sheets/${sheet.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: !sheet.isArchived }),
      });
      if (res.ok) {
        loadData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const totals = sheets.reduce(
    (acc, s) => ({
      totalAmount: acc.totalAmount + (Number(s.totalAmount) || 0),
      totalDeductions: acc.totalDeductions + (Number(s.totalDeductions) || 0),
      restAmount: acc.restAmount + (Number(s.restAmount) || 0),
    }),
    { totalAmount: 0, totalDeductions: 0, restAmount: 0 }
  );

  return (
    <AppLayout>
      <div className="no-print space-y-5">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#0f172a] flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-[#2563eb]">
                <Ruler className="h-5 w-5" />
              </div>
              <span>Client Measurement Sheets</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Create, edit, print, and export exact-format site measurement sheets with dimensions, less/add subtotals, rates & advances.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <Link
              href="/measurement-sheets/new"
              className="flex items-center gap-1.5 rounded-xl bg-[#2563eb] px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-[#1d4ed8]"
            >
              <Plus className="h-4 w-4" />
              <span>New Measurement Sheet</span>
            </Link>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Sheets
            </p>
            <p className="text-2xl font-black text-[#0f172a] mt-1">{sheets.length}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Work Value (RS)
            </p>
            <p className="text-xl font-black text-[#0f172a] mt-1 tabular-nums">
              ₹ {formatSheetNumber(totals.totalAmount, 2) || "0"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Advance / Kharcha
            </p>
            <p className="text-xl font-black text-amber-600 mt-1 tabular-nums">
              ₹ {formatSheetNumber(totals.totalDeductions, 2) || "0"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Total Rest Amount
            </p>
            <p className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
              ₹ {formatSheetNumber(totals.restAmount, 2) || "0"}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by client name, sheet number, or site..."
              className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
            />
          </div>

          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 bg-white"
          >
            <option value="ALL">All Clients</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={archived}
            onChange={(e) => setArchived(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 bg-white"
          >
            <option value="false">Active Sheets</option>
            <option value="true">Archived Sheets</option>
          </select>
        </div>

        {/* Sheets Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Loading client measurement sheets...
            </div>
          ) : sheets.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Ruler className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No measurement sheets found</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Click &quot;New Measurement Sheet&quot; to create a client measurement sheet with L, B/H, NO., Qty, Units, Rates, and Advance/Kharcha.
              </p>
              <Link
                href="/measurement-sheets/new"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563eb] px-4 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8]"
              >
                <Plus className="h-4 w-4" />
                <span>Create First Measurement Sheet</span>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3 text-left">Sheet No.</th>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Client / Party</th>
                    <th className="px-4 py-3 text-left">Site</th>
                    <th className="px-4 py-3 text-center">Items</th>
                    <th className="px-4 py-3 text-right">Total RS</th>
                    <th className="px-4 py-3 text-right">Advance/Kharcha</th>
                    <th className="px-4 py-3 text-right">Rest Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sheets.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-[#2563eb]">
                        <Link href={`/measurement-sheets/${s.id}`} className="hover:underline">
                          {s.sheetNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {formatDate(s.sheetDate)}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {s.customer?.name || "-"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {s.site ? (
                          <span>
                            {s.site.siteName}{" "}
                            <span className="font-mono text-[10px] text-slate-400">
                              ({s.site.siteCode})
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-700">
                        {s.items?.length || 0}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatSheetNumber(s.totalAmount, 2)}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-700 font-semibold tabular-nums">
                        {formatSheetNumber(s.totalDeductions, 2)}
                      </td>
                      <td className="px-4 py-3 text-right font-black text-slate-900 tabular-nums">
                        {formatSheetNumber(s.restAmount, 2)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewSheet(s)}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                            title="Print / Preview Exact Format"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportMeasurementSheetToPDF(s)}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                            title="Download PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportMeasurementSheetToExcel(s)}
                            className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            title="Download Excel"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                          </button>
                          <Link
                            href={`/measurement-sheets/${s.id}`}
                            className="rounded-lg p-1.5 text-[#2563eb] hover:bg-blue-50"
                            title="Edit Sheet"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            href={`/measurement-sheets/new?copyFrom=${s.id}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                            title="Duplicate Sheet"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(s)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            title={s.isArchived ? "Restore Sheet" : "Archive Sheet"}
                          >
                            {s.isArchived ? (
                              <ArchiveRestore className="h-3.5 w-3.5" />
                            ) : (
                              <Archive className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <MeasurementSheetPrintModal
        sheet={previewSheet}
        onClose={() => setPreviewSheet(null)}
      />
    </AppLayout>
  );
}
