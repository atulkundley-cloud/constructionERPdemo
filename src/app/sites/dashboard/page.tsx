"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import DateFilterBar, { DatePreset } from "@/components/sites/DateFilterBar";
import SearchableSelect, { Option } from "@/components/ui/SearchableSelect";
import StatusBadge from "@/components/ui/StatusBadge";
import KpiCard from "@/components/ui/KpiCard";
import { formatINR, formatDate, formatDateTime } from "@/lib/format";
import {
  HardHat,
  Package,
  IndianRupee,
  ArrowDownLeft,
  AlertCircle,
  RotateCcw,
  Clock,
  Truck,
  CalendarClock,
  RefreshCw,
  ArrowRight,
} from "lucide-react";

export default function SiteDashboardHubPage() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSiteId, setSelectedSiteId] = useState("ALL");
  const [preset, setPreset] = useState<DatePreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("preset", preset);
      if (preset === "custom" && startDate) params.set("startDate", startDate);
      if (preset === "custom" && endDate) params.set("endDate", endDate);
      if (selectedSiteId !== "ALL") params.set("siteId", selectedSiteId);

      const res = await fetch(`/api/sites/dashboard?${params.toString()}`);
      const json = await res.json();
      if (json.success) setData(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate, selectedSiteId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const kpis = data?.kpis || {
    activeSitesCount: 0,
    totalSitesCount: 0,
    totalMaterialSuppliedQty: 0,
    totalSalesValue: 0,
    totalAmountReceived: 0,
    totalOutstanding: 0,
    totalMaterialReturns: 0,
    totalMaterialReturnsQty: 0,
    totalPendingPayments: 0,
    totalOtherCharges: 0,
    totalDispatchesCount: 0,
    lastTransactionDate: null,
  };

  const sites = data?.sites || [];
  const siteOptions: Option[] = [
    { value: "ALL", label: "All Active Sites (Consolidated Overview)" },
    ...sites.map((s: any) => ({
      value: s.id,
      label: `${s.siteName} (${s.siteCode})`,
      sublabel: `${s.customer?.name} • Outst: ${formatINR(s.outstandingBalance)}`,
    })),
  ];

  return (
    <AppLayout>
      <div className="space-y-5">
        <SiteSubNav />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <HardHat className="h-6 w-6 text-[#2563eb]" />
              <span>Site Dashboard & Analytics</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time site supply, sales realization, collections, returns and outstanding exposure
            </p>
          </div>

          <div className="flex items-center gap-2">
            {selectedSiteId !== "ALL" && (
              <button
                onClick={() => router.push(`/sites/${selectedSiteId}`)}
                className="flex items-center gap-1.5 rounded-lg bg-[#0f172a] px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <span>Open Full Site Workspace</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={fetchDashboard}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#2563eb]" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Site Selector & Date Filters */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
            <SearchableSelect
              options={siteOptions}
              value={selectedSiteId}
              onChange={(val) => setSelectedSiteId(val || "ALL")}
              placeholder="Filter or jump to a site..."
            />
          </div>
          <div className="lg:col-span-8">
            <DateFilterBar
              preset={preset}
              startDate={startDate}
              endDate={endDate}
              onPresetChange={setPreset}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
            />
          </div>
        </div>

        {/* 8 Required Dashboard KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title="Total Material Supplied"
            value={`${kpis.totalMaterialSuppliedQty.toLocaleString("en-IN")} units`}
            subtitle={`Across ${kpis.totalDispatchesCount} dispatch(es)`}
            icon={Package}
            color="blue"
          />
          <KpiCard
            title="Total Sales Value"
            value={formatINR(kpis.totalSalesValue)}
            subtitle={`Incl. GST • Other Charges: ${formatINR(kpis.totalOtherCharges)}`}
            icon={IndianRupee}
            color="orange"
          />
          <KpiCard
            title="Total Amount Received"
            value={formatINR(kpis.totalAmountReceived)}
            subtitle="Site collections & advances"
            icon={ArrowDownLeft}
            color="emerald"
          />
          <KpiCard
            title="Total Outstanding"
            value={formatINR(kpis.totalOutstanding)}
            subtitle="Net balance across selected site(s)"
            icon={AlertCircle}
            color={kpis.totalOutstanding > 0 ? "rose" : "emerald"}
          />
          <KpiCard
            title="Total Material Returns"
            value={formatINR(kpis.totalMaterialReturns)}
            subtitle={`${kpis.totalMaterialReturnsQty} unit(s) returned & credited`}
            icon={RotateCcw}
            color="amber"
          />
          <KpiCard
            title="Total Pending Payments"
            value={formatINR(kpis.totalPendingPayments)}
            subtitle="Open unpaid dispatch challans"
            icon={Clock}
            color="rose"
          />
          <KpiCard
            title="Total Number of Dispatches"
            value={String(kpis.totalDispatchesCount)}
            subtitle={`${kpis.activeSitesCount} active site(s)`}
            icon={Truck}
            color="purple"
          />
          <KpiCard
            title="Last Transaction Date"
            value={kpis.lastTransactionDate ? formatDate(kpis.lastTransactionDate) : "No Activity"}
            subtitle={kpis.lastTransactionDate ? formatDateTime(kpis.lastTransactionDate) : "No entries in period"}
            icon={CalendarClock}
            color="blue"
          />
        </div>

        {/* Sites Summary Table & Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Site-wise Financial Summary</h2>
                <p className="text-xs text-slate-500">Click any site to open its dedicated dashboard</p>
              </div>
              <Link href="/sites" className="text-xs font-bold text-[#2563eb] hover:underline">
                View All &rarr;
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Site</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Supplied</th>
                    <th className="px-3 py-2 text-right">Received</th>
                    <th className="px-3 py-2 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sites.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No sites created yet.
                      </td>
                    </tr>
                  ) : (
                    sites.map((s: any) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <Link
                            href={`/sites/${s.id}`}
                            className="font-bold text-slate-900 hover:text-[#2563eb] block"
                          >
                            {s.siteName}
                          </Link>
                          <span className="text-[10px] text-slate-500">
                            {s.siteCode} • {s.customer?.name}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge status={s.status} size="sm" />
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {formatINR(s.totalMaterialSupplied)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-emerald-600 font-semibold">
                          {formatINR(s.totalPaymentsReceived)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold">
                          <span className={s.outstandingBalance > 0 ? "text-rose-600" : "text-emerald-600"}>
                            {formatINR(s.outstandingBalance)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Site Transaction Timeline</h2>
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {(data?.recentLedger || []).length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No site transactions recorded in this period.
                </p>
              ) : (
                data.recentLedger.map((entry: any) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 text-xs flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                          {entry.transactionType}
                        </span>
                        <span className="font-mono font-bold text-slate-700">
                          {entry.referenceNo || "-"}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 mt-1 truncate">
                        {entry.site?.siteName}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{entry.notes}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(entry.date)}</p>
                    </div>
                    <div className="text-right shrink-0 font-mono font-bold">
                      {entry.debit > 0 && (
                        <span className="text-rose-600">+{formatINR(entry.debit)}</span>
                      )}
                      {entry.credit > 0 && (
                        <span className="text-emerald-600">-{formatINR(entry.credit)}</span>
                      )}
                      {entry.debit === 0 && entry.credit === 0 && (
                        <span className="text-purple-600 text-[10px]">Non-Sale</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
