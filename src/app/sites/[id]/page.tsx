"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import DateFilterBar, { DatePreset } from "@/components/sites/DateFilterBar";
import PrintableChallan from "@/components/sites/PrintableChallan";
import PrintablePaymentReceipt from "@/components/sites/PrintablePaymentReceipt";
import StatusBadge from "@/components/ui/StatusBadge";
import KpiCard from "@/components/ui/KpiCard";
import Modal from "@/components/ui/Modal";
import { useAuth } from "@/lib/AuthContext";
import { formatINR, formatDate, formatDateTime } from "@/lib/format";
import {
  ArrowLeft,
  Package,
  IndianRupee,
  ArrowDownLeft,
  AlertCircle,
  RotateCcw,
  Clock,
  Truck,
  CalendarClock,
  Send,
  Wallet,
  Plus,
  Printer,
  FileText,
  ArrowLeftRight,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from "lucide-react";

type TabId = "timeline" | "dispatches" | "stock" | "payments" | "returns" | "transfers" | "charges";

export default function SingleSiteDashboardPage() {
  const params = useParams();
  const siteId = String(params?.id || "");
  const { hasAccess } = useAuth();

  const [data, setData] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("timeline");

  const [preset, setPreset] = useState<DatePreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Print modals
  const [printDispatch, setPrintDispatch] = useState<any>(null);
  const [printPayment, setPrintPayment] = useState<any>(null);

  // Other charge modal
  const [showChargeModal, setShowChargeModal] = useState(false);
  const [chargeForm, setChargeForm] = useState({
    category: "Freight / Transportation",
    description: "",
    amount: 0,
    gstRate: 0,
    date: new Date().toISOString().split("T")[0],
  });
  const [savingCharge, setSavingCharge] = useState(false);

  const loadSiteDashboard = useCallback(async () => {
    if (!siteId) return;
    setLoading(true);
    try {
      const q = new URLSearchParams({ preset });
      if (preset === "custom" && startDate) q.set("startDate", startDate);
      if (preset === "custom" && endDate) q.set("endDate", endDate);

      const [siteRes, compRes] = await Promise.all([
        fetch(`/api/sites/${siteId}?${q.toString()}`),
        fetch("/api/company"),
      ]);
      const siteJson = await siteRes.json();
      const compJson = await compRes.json();
      if (siteJson.success) setData(siteJson.data);
      if (compJson.success) setCompany(compJson.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [siteId, preset, startDate, endDate]);

  useEffect(() => {
    loadSiteDashboard();
  }, [loadSiteDashboard]);

  const handleAddCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCharge(true);
    try {
      const res = await fetch("/api/sites/other-charges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteId, ...chargeForm }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Failed to add other charge");
        return;
      }
      setShowChargeModal(false);
      setChargeForm({
        category: "Freight / Transportation",
        description: "",
        amount: 0,
        gstRate: 0,
        date: new Date().toISOString().split("T")[0],
      });
      loadSiteDashboard();
    } finally {
      setSavingCharge(false);
    }
  };

  const handleApproveReturn = async (returnId: string, action: "APPROVE" | "REJECT") => {
    const res = await fetch(`/api/sites/returns/${returnId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (res.ok) loadSiteDashboard();
    else alert(json.error || "Action failed");
  };

  const handleReceiveTransfer = async (transferId: string) => {
    const res = await fetch(`/api/sites/transfers/${transferId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RECEIVE" }),
    });
    const json = await res.json();
    if (res.ok) loadSiteDashboard();
    else alert(json.error || "Failed to confirm receipt");
  };

  if (loading && !data) {
    return (
      <AppLayout>
        <div className="p-12 text-center text-xs text-slate-500">
          Loading site dashboard...
        </div>
      </AppLayout>
    );
  }

  if (!data?.site) {
    return (
      <AppLayout>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-bold text-slate-800">Site not found</p>
          <Link href="/sites" className="text-xs font-bold text-[#2563eb] hover:underline mt-2 inline-block">
            Back to All Sites
          </Link>
        </div>
      </AppLayout>
    );
  }

  const { site, accounting, filteredKpis } = data;

  return (
    <AppLayout>
      <div className="space-y-5">
        <SiteSubNav />

        {/* Header */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-start gap-3">
              <Link
                href="/sites"
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100 mt-0.5"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#2563eb] bg-blue-50 px-2 py-0.5 rounded">
                    {site.siteNumber}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {site.siteCode}
                  </span>
                  <StatusBadge status={site.status} size="sm" />
                  {site.isArchived && <StatusBadge status="ARCHIVED" size="sm" />}
                </div>
                <h1 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                  {site.siteName}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Client: <strong>{site.customer?.name}</strong> • Contact:{" "}
                  {site.contactPerson || "-"} ({site.mobile}) • {site.address || site.city}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={loadSiteDashboard}
                className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
                title="Refresh"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#2563eb]" : ""}`} />
              </button>
              {hasAccess("site_dispatch", "create") && !site.isArchived && (
                <Link
                  href={`/sites/dispatch?siteId=${site.id}`}
                  className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8] shadow-sm"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Dispatch Material</span>
                </Link>
              )}
              {hasAccess("site_payments", "create") && !site.isArchived && (
                <Link
                  href={`/sites/payments?siteId=${site.id}`}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 shadow-sm"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span>Collect Payment</span>
                </Link>
              )}
              {hasAccess("site_payments", "create") && !site.isArchived && (
                <button
                  onClick={() => setShowChargeModal(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#2563eb]" />
                  <span>Other Charge</span>
                </button>
              )}
              {hasAccess("site_dispatch", "create") && !site.isArchived && (
                <Link
                  href={`/sites/returns?siteId=${site.id}`}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                  <span>Return</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Date Filters */}
        <DateFilterBar
          preset={preset}
          startDate={startDate}
          endDate={endDate}
          onPresetChange={setPreset}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
        />

        {/* 8 Required Site Dashboard KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title="Total Material Supplied"
            value={`${filteredKpis.totalMaterialSuppliedQty.toLocaleString("en-IN")} units`}
            subtitle={`All-time: ${accounting.allTimeMaterialQty.toLocaleString("en-IN")} units`}
            icon={Package}
            color="blue"
          />
          <KpiCard
            title="Total Sales Value"
            value={formatINR(filteredKpis.totalSalesValue)}
            subtitle={`All-time material sales: ${formatINR(accounting.materialSales)}`}
            icon={IndianRupee}
            color="orange"
          />
          <KpiCard
            title="Total Amount Received"
            value={formatINR(filteredKpis.totalAmountReceived)}
            subtitle={`All-time received: ${formatINR(accounting.paymentsReceived)}`}
            icon={ArrowDownLeft}
            color="emerald"
          />
          <KpiCard
            title="Total Outstanding"
            value={formatINR(accounting.netOutstanding)}
            subtitle={
              accounting.advancePayments > 0
                ? `Includes unallocated advance ${formatINR(accounting.advancePayments)}`
                : "Net Site Outstanding"
            }
            icon={AlertCircle}
            color={accounting.netOutstanding > 0 ? "rose" : "emerald"}
          />
          <KpiCard
            title="Total Material Returns"
            value={formatINR(filteredKpis.totalMaterialReturnsValue)}
            subtitle={`${filteredKpis.totalMaterialReturnsQty} unit(s) returned`}
            icon={RotateCcw}
            color="amber"
          />
          <KpiCard
            title="Total Pending Payments"
            value={formatINR(filteredKpis.totalPendingPayments)}
            subtitle={`${accounting.pendingDispatchCount} open dispatch bill(s)`}
            icon={Clock}
            color="rose"
          />
          <KpiCard
            title="Total Number of Dispatches"
            value={String(filteredKpis.totalDispatchesCount)}
            subtitle={`All-time dispatches: ${accounting.totalDispatchesCount}`}
            icon={Truck}
            color="purple"
          />
          <KpiCard
            title="Last Transaction Date"
            value={
              filteredKpis.lastTransactionDate
                ? formatDate(filteredKpis.lastTransactionDate)
                : "No Activity"
            }
            subtitle={
              filteredKpis.lastTransactionDate
                ? formatDateTime(filteredKpis.lastTransactionDate)
                : "-"
            }
            icon={CalendarClock}
            color="blue"
          />
        </div>

        {/* Module 6 Financial Accounting Formula Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
            Site Financial Accounting Summary (All-Time Verified Balances)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
            <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Opening Bal</span>
              <span className="font-mono font-bold text-slate-900 mt-1 block">
                {formatINR(accounting.openingBalance)}
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">+ Material Sales</span>
              <span className="font-mono font-bold text-slate-900 mt-1 block">
                {formatINR(accounting.materialSales)}
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">+ Other Charges</span>
              <span className="font-mono font-bold text-slate-900 mt-1 block">
                {formatINR(accounting.otherCharges)}
              </span>
            </div>
            <div className="rounded-lg bg-amber-50/70 p-3 border border-amber-100">
              <span className="text-[10px] font-bold uppercase text-amber-700 block">- Credit Notes</span>
              <span className="font-mono font-bold text-amber-700 mt-1 block">
                {formatINR(accounting.creditNotes)}
              </span>
            </div>
            <div className="rounded-lg bg-blue-50/70 p-3 border border-blue-200">
              <span className="text-[10px] font-bold uppercase text-[#2563eb] block">= Total Site Debit</span>
              <span className="font-mono font-black text-[#2563eb] mt-1 block">
                {formatINR(accounting.totalSiteDebit)}
              </span>
            </div>
            <div className="rounded-lg bg-emerald-50/70 p-3 border border-emerald-100">
              <span className="text-[10px] font-bold uppercase text-emerald-700 block">- Allocated Paid</span>
              <span className="font-mono font-bold text-emerald-700 mt-1 block">
                {formatINR(accounting.allocatedPayments)}
              </span>
            </div>
            <div className="rounded-lg bg-blue-50/70 p-3 border border-blue-100">
              <span className="text-[10px] font-bold uppercase text-blue-700 block">- Advance Credits</span>
              <span className="font-mono font-bold text-blue-700 mt-1 block">
                {formatINR(accounting.advancePayments)}
              </span>
            </div>
            <div
              className={`rounded-lg p-3 border ${
                accounting.netOutstanding > 0
                  ? "bg-rose-50 border-rose-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-slate-600 block">= Net Outstanding</span>
              <span
                className={`font-mono font-black mt-1 block ${
                  accounting.netOutstanding > 0 ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                {formatINR(accounting.netOutstanding)}
              </span>
            </div>
          </div>
        </div>

        {/* Workspace Tabs */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            {[
              { id: "timeline", label: `Transaction Timeline (${data.ledgerEntries.length})` },
              { id: "dispatches", label: `Dispatches (${data.dispatches.length})` },
              { id: "stock", label: `Site Materials (${data.materialStocks.length})` },
              { id: "payments", label: `Payments (${data.payments.length})` },
              { id: "returns", label: `Returns & Credit Notes (${data.returns.length})` },
              { id: "transfers", label: `Site Transfers (${data.transfersOut.length + data.transfersIn.length})` },
              { id: "charges", label: `Other Charges (${data.otherCharges.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as TabId)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? "bg-[#0f172a] text-white"
                    : "text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 overflow-x-auto">
            {activeTab === "timeline" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Reference #</th>
                    <th className="px-3 py-2">Particulars</th>
                    <th className="px-3 py-2 text-right">Debit (₹)</th>
                    <th className="px-3 py-2 text-right">Credit (₹)</th>
                    <th className="px-3 py-2 text-right">Running Bal (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.ledgerEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No ledger transactions in this period.
                      </td>
                    </tr>
                  ) : (
                    data.ledgerEntries.map((le: any) => (
                      <tr key={le.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 whitespace-nowrap">{formatDate(le.date)}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={le.transactionType} size="sm" />
                        </td>
                        <td className="px-3 py-2 font-mono font-bold">{le.referenceNo || "-"}</td>
                        <td className="px-3 py-2 text-slate-600">{le.notes || "-"}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                          {le.debit > 0 ? formatINR(le.debit) : "-"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-600">
                          {le.credit > 0 ? formatINR(le.credit) : "-"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold">
                          {formatINR(le.runningBalance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {activeTab === "dispatches" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Dispatch #</th>
                    <th className="px-3 py-2">Challan / Vehicle</th>
                    <th className="px-3 py-2">Items</th>
                    <th className="px-3 py-2 text-right">Grand Total</th>
                    <th className="px-3 py-2 text-right">Paid / Credited</th>
                    <th className="px-3 py-2 text-right">Balance</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.dispatches.map((d: any) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">{formatDate(d.dispatchDate)}</td>
                      <td className="px-3 py-2 font-mono font-bold text-slate-900">{d.dispatchNumber}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {d.challanNumber || "-"} {d.vehicleNumber ? `• ${d.vehicleNumber}` : ""}
                      </td>
                      <td className="px-3 py-2">{d.items.length} item(s)</td>
                      <td className="px-3 py-2 text-right font-mono font-bold">{formatINR(d.grandTotal)}</td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-600">
                        {formatINR((d.paidAmount || 0) + (d.creditNoteAmount || 0))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-rose-600">
                        {formatINR(d.balanceAmount)}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={d.status} size="sm" />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setPrintDispatch(d)}
                            className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#2563eb] cursor-pointer"
                          >
                            <Printer className="h-3 w-3" />
                            <span>Challan</span>
                          </button>
                          {d.attachmentUrl && (
                            <a
                              href={d.attachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <FileText className="h-3 w-3" />
                              <span>File</span>
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "stock" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2">Unit</th>
                    <th className="px-3 py-2 text-right">Dispatched</th>
                    <th className="px-3 py-2 text-right">Returned</th>
                    <th className="px-3 py-2 text-right">Transferred Out</th>
                    <th className="px-3 py-2 text-right">Transferred In</th>
                    <th className="px-3 py-2 text-right">Net at Site</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.materialStocks.map((ms: any) => (
                    <tr key={ms.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-bold text-slate-900">
                        {ms.product?.name}
                        <span className="block text-[10px] font-mono text-slate-400">{ms.product?.sku}</span>
                      </td>
                      <td className="px-3 py-2 uppercase">{ms.product?.unit?.code || "PCS"}</td>
                      <td className="px-3 py-2 text-right font-mono">{ms.quantityDispatched}</td>
                      <td className="px-3 py-2 text-right font-mono text-amber-600">{ms.quantityReturned}</td>
                      <td className="px-3 py-2 text-right font-mono text-purple-600">{ms.quantityTransferredOut}</td>
                      <td className="px-3 py-2 text-right font-mono text-blue-600">{ms.quantityTransferredIn}</td>
                      <td className="px-3 py-2 text-right font-mono font-black text-slate-900">
                        {ms.netQuantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "payments" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Receipt #</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Ref / Bank</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-right">Allocated</th>
                    <th className="px-3 py-2 text-right">Advance</th>
                    <th className="px-3 py-2 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.map((p: any) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">{formatDate(p.date)}</td>
                      <td className="px-3 py-2 font-mono font-bold">{p.paymentNumber}</td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                          {p.paymentMode}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {p.referenceNo || "-"} {p.bankName ? `• ${p.bankName}` : ""}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                        {formatINR(p.amount)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{formatINR(p.allocatedAmount)}</td>
                      <td className="px-3 py-2 text-right font-mono text-blue-600">
                        {formatINR(p.unallocatedAmount)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => setPrintPayment({ ...p, site, customer: site.customer })}
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          <span>Receipt</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "returns" && (
              <div className="space-y-4">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Return #</th>
                      <th className="px-3 py-2">Dispatch #</th>
                      <th className="px-3 py-2">Material</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2">Condition</th>
                      <th className="px-3 py-2 text-right">Credit Value</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-center">Approval</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.returns.map((r: any) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2">{formatDate(r.returnDate)}</td>
                        <td className="px-3 py-2 font-mono font-bold">{r.returnNumber}</td>
                        <td className="px-3 py-2 font-mono">{r.dispatch?.dispatchNumber}</td>
                        <td className="px-3 py-2 font-semibold">{r.product?.name}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">{r.returnQuantity}</td>
                        <td className="px-3 py-2">{r.condition}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-amber-700">
                          {formatINR(r.totalAmount)}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={r.status} size="sm" />
                        </td>
                        <td className="px-3 py-2 text-center">
                          {r.status === "PENDING" && hasAccess("site_dispatch", "approve") ? (
                            <div className="flex justify-center gap-1">
                              <button
                                onClick={() => handleApproveReturn(r.id, "APPROVE")}
                                className="rounded bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-500 cursor-pointer flex items-center gap-0.5"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Approve</span>
                              </button>
                              <button
                                onClick={() => handleApproveReturn(r.id, "REJECT")}
                                className="rounded bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-500 cursor-pointer flex items-center gap-0.5"
                              >
                                <XCircle className="h-3 w-3" />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-mono text-slate-500">
                              {r.creditNote?.creditNoteNumber || r.approvedByName || "-"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === "transfers" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Transfer #</th>
                    <th className="px-3 py-2">Direction</th>
                    <th className="px-3 py-2">Materials</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    ...data.transfersOut.map((t: any) => ({ ...t, dir: "OUT" })),
                    ...data.transfersIn.map((t: any) => ({ ...t, dir: "IN" })),
                  ].map((t: any) => (
                    <tr key={`${t.dir}-${t.id}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2">{formatDate(t.transferDate)}</td>
                      <td className="px-3 py-2 font-mono font-bold">{t.transferNumber}</td>
                      <td className="px-3 py-2">
                        {t.dir === "OUT" ? (
                          <span className="text-rose-700 font-semibold flex items-center gap-1">
                            <ArrowLeftRight className="h-3 w-3" />
                            To: {t.toSite?.siteName}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1">
                            <ArrowLeftRight className="h-3 w-3" />
                            From: {t.fromSite?.siteName}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {t.items.map((i: any) => `${i.product?.name} (${i.dispatchedQty})`).join(", ")}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={t.status} size="sm" />
                      </td>
                      <td className="px-3 py-2 text-center">
                        {t.dir === "IN" && t.status === "IN_TRANSIT" && hasAccess("site_dispatch", "edit") ? (
                          <button
                            onClick={() => handleReceiveTransfer(t.id)}
                            className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            Confirm Receipt
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Non-Sale Transfer</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "charges" && (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Charge #</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Base</th>
                    <th className="px-3 py-2 text-right">GST</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.otherCharges.map((c: any) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">{formatDate(c.date)}</td>
                      <td className="px-3 py-2 font-mono font-bold">{c.chargeNumber}</td>
                      <td className="px-3 py-2 font-semibold">{c.category}</td>
                      <td className="px-3 py-2 text-slate-600">{c.description}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatINR(c.amount)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatINR(c.taxAmount)}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-slate-900">
                        {formatINR(c.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Other Charge Modal */}
      <Modal
        isOpen={showChargeModal}
        onClose={() => setShowChargeModal(false)}
        title="Add Site Other Charge"
        subtitle={`Posts debit to ${site.siteName} and client ledger`}
        maxWidth="md"
      >
        <form onSubmit={handleAddCharge} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Charge Category</label>
            <select
              value={chargeForm.category}
              onChange={(e) => setChargeForm({ ...chargeForm, category: e.target.value })}
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs bg-white"
            >
              <option value="Freight / Transportation">Freight / Transportation</option>
              <option value="Crane / JCB Unloading">Crane / JCB Unloading</option>
              <option value="Labour Loading / Unloading">Labour Loading / Unloading</option>
              <option value="Testing & Lab Charges">Testing & Lab Charges</option>
              <option value="Site Miscellaneous Charge">Site Miscellaneous Charge</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={chargeForm.description}
              onChange={(e) => setChargeForm({ ...chargeForm, description: e.target.value })}
              placeholder="e.g. Hydra crane charges for steel unloading"
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={chargeForm.date}
                onChange={(e) => setChargeForm({ ...chargeForm, date: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Base Amount (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={chargeForm.amount || ""}
                onChange={(e) => setChargeForm({ ...chargeForm, amount: Number(e.target.value) })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
              <select
                value={chargeForm.gstRate}
                onChange={(e) => setChargeForm({ ...chargeForm, gstRate: Number(e.target.value) })}
                className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs bg-white"
              >
                <option value={0}>0%</option>
                <option value={5}>5%</option>
                <option value={12}>12%</option>
                <option value={18}>18%</option>
                <option value={28}>28%</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowChargeModal(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCharge}
              className="rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8] disabled:opacity-50"
            >
              {savingCharge ? "Saving..." : "Save Charge"}
            </button>
          </div>
        </form>
      </Modal>

      {printDispatch && (
        <PrintableChallan
          dispatch={printDispatch}
          company={company}
          onClose={() => setPrintDispatch(null)}
        />
      )}

      {printPayment && (
        <PrintablePaymentReceipt
          payment={printPayment}
          company={company}
          onClose={() => setPrintPayment(null)}
        />
      )}
    </AppLayout>
  );
}
