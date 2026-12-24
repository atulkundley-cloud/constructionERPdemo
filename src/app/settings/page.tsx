"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import Link from "next/link";
import {
  Settings,
  Building2,
  FileText,
  FileSpreadsheet,
  Users,
  SlidersHorizontal,
  Layers,
  Save,
  CheckCircle2,
  Download,
  ArrowRight,
  ShieldCheck,
  UserPlus,
  RotateCcw,
} from "lucide-react";
import { BRAND, DEFAULT_COMPANY_PROFILE } from "@/lib/brand";

function SettingsContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") || "profile";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [demoFeedback, setDemoFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [company, setCompany] = useState<Record<string, string>>({ ...DEFAULT_COMPANY_PROFILE });

  useEffect(() => {
    async function loadCompany() {
      setLoading(true);
      try {
        const res = await fetch("/api/company");
        const json = await res.json();
        if (json.success && json.data) {
          setCompany((prev) => ({ ...prev, ...json.data }));
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    loadCompany();
  }, []);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/company", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(company),
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      } else {
        alert("Failed to save settings");
      }
    } catch {
      alert("Error saving settings");
    }
  };

  const handleDownloadBackup = () => {
    const backupData = {
      exportDate: new Date().toISOString(),
      company,
      version: "1.0",
      notes: `${BRAND.name} ${BRAND.tagline} complete profile & configuration backup`,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `demo_erp_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const handleResetDemoData = async () => {
    const confirmed = window.confirm(
      "Reset all demo records back to the original sample dataset (ABC Infrastructure, Sunrise Developers, Green Valley Residency)? This only applies in Demo Mode."
    );
    if (!confirmed) return;

    setResettingDemo(true);
    setDemoFeedback(null);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        setDemoFeedback({
          type: "success",
          text: data.message || "Demo data restored successfully. Refreshing...",
        });
        setTimeout(() => window.location.reload(), 1200);
      } else {
        setDemoFeedback({
          type: "error",
          text: data.error || "Failed to reset demo data.",
        });
      }
    } catch {
      setDemoFeedback({
        type: "error",
        text: "Network error while resetting demo data.",
      });
    } finally {
      setResettingDemo(false);
    }
  };

  const tabs = [
    { id: "profile", label: "Company Profile", icon: Building2 },
    { id: "invoice", label: "Invoice & Bank Details", icon: FileText },
    { id: "gst", label: "GST & Tax Settings", icon: FileSpreadsheet },
    { id: "users", label: "Users & Roles", icon: Users },
    { id: "numbering", label: "Document Prefixes", icon: SlidersHorizontal },
    { id: "backup", label: "Backup & Data", icon: Layers },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Settings className="h-6 w-6 text-blue-600" />
            <span>System Settings & Configuration</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure company branding, GSTIN, bank details, invoice terms and permissions
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {savedSuccess && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Settings successfully saved and synchronized across the ERP!</span>
          </div>
        )}

        {/* Tab 1: Company Profile */}
        {activeTab === "profile" && (
          <form onSubmit={handleSaveCompany} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 max-w-3xl">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Company Branding & Registration Details
            </h3>

            {/* Logo Display */}
            <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-white p-2 border border-slate-200 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/blank-logo.svg"
                  alt="DEMO Official Logo"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">Company Brand Logo</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Supplied high-resolution identity logo located at <code className="font-mono text-slate-700 bg-white px-1.5 py-0.5 rounded border border-slate-200">public/images/blank-logo.svg</code>. Displayed on sidebar, login screen, and tax invoices.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Brand Name (Display Name) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={company.name}
                  onChange={(e) => setCompany({ ...company, name: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Legal Registered Entity Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={company.legalName}
                  onChange={(e) => setCompany({ ...company, legalName: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  GSTIN Number
                </label>
                <input
                  type="text"
                  value={company.gstin}
                  onChange={(e) => setCompany({ ...company, gstin: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  PAN Number
                </label>
                <input
                  type="text"
                  value={company.pan}
                  onChange={(e) => setCompany({ ...company, pan: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Phone
                </label>
                <input
                  type="text"
                  value={company.phone}
                  onChange={(e) => setCompany({ ...company, phone: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Email
                </label>
                <input
                  type="email"
                  value={company.email}
                  onChange={(e) => setCompany({ ...company, email: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Registered Address
                </label>
                <input
                  type="text"
                  value={company.address}
                  onChange={(e) => setCompany({ ...company, address: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={company.city}
                  onChange={(e) => setCompany({ ...company, city: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  State & Code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={company.state}
                    onChange={(e) => setCompany({ ...company, state: e.target.value })}
                    className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                  />
                  <input
                    type="text"
                    value={company.stateCode}
                    onChange={(e) => setCompany({ ...company, stateCode: e.target.value })}
                    placeholder="Code"
                    className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-xs font-mono text-center focus:border-blue-500 focus:outline-hidden"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 shadow-sm disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>Save Profile Changes</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Invoice & Bank Details */}
        {activeTab === "invoice" && (
          <form onSubmit={handleSaveCompany} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 max-w-3xl">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Invoice Terms & Bank Settlement Account
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={company.bankName}
                  onChange={(e) => setCompany({ ...company, bankName: e.target.value })}
                  placeholder="e.g. HDFC Bank"
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Branch
                </label>
                <input
                  type="text"
                  value={company.bankBranch}
                  onChange={(e) => setCompany({ ...company, bankBranch: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Account Number
                </label>
                <input
                  type="text"
                  value={company.bankAccountNo}
                  onChange={(e) => setCompany({ ...company, bankAccountNo: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank IFSC Code
                </label>
                <input
                  type="text"
                  value={company.bankIfsc}
                  onChange={(e) => setCompany({ ...company, bankIfsc: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  UPI ID (Printed on invoice for QR / Mobile payment)
                </label>
                <input
                  type="text"
                  value={company.upiId}
                  onChange={(e) => setCompany({ ...company, upiId: e.target.value })}
                  placeholder="e.g. blank@hdfcbank"
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Standard Invoice Terms & Conditions
                </label>
                <textarea
                  rows={4}
                  value={company.invoiceTerms}
                  onChange={(e) => setCompany({ ...company, invoiceTerms: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 p-3 text-xs font-mono focus:border-blue-500 focus:outline-hidden leading-relaxed"
                />
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button
                type="submit"
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 shadow-sm"
              >
                <Save className="h-4 w-4" />
                <span>Save Invoice Settings</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: Users & Roles */}
        {/* Tab 3: Users & Roles */}
        {activeTab === "users" && (
          <div className="space-y-6 max-w-3xl">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#2563eb]" />
                    <span>Owner & Admin User Management</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Configure staff accounts, allocate granular module action rights, and view audit trails.
                  </p>
                </div>
                <Link
                  href="/settings/users"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563eb] px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-[#1d4ed8] transition-colors"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Manage Users & Permissions</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                  <div className="text-[11px] font-bold text-[#2563eb] uppercase tracking-wider mb-1">
                    Owner / Admin
                  </div>
                  <div className="text-xs font-bold text-slate-900">Unrestricted Control</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Complete access to billing, inventory, settings, users, and profit reports.
                  </p>
                </div>

                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                  <div className="text-[11px] font-bold text-blue-700 uppercase tracking-wider mb-1">
                    Sales / Billing
                  </div>
                  <div className="text-xs font-bold text-slate-900">Counter Sales & POS</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Invoicing, quotations, customer directory, and payment collection receipts.
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                  <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider mb-1">
                    Store / Purchase
                  </div>
                  <div className="text-xs font-bold text-slate-900">Procurement & Stock</div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Goods inward, purchase orders, godown management, and inventory adjustments.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">14-Module Granular Permission Matrix</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Customize View, Create, Edit, Approve, Cancel, Delete, and Export rights for any team member.
                  </p>
                </div>
                <Link
                  href="/settings/users"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-xs"
                >
                  Open Matrix →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Numbering */}
        {activeTab === "numbering" && (
          <form onSubmit={handleSaveCompany} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 max-w-xl">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Document Sequence Prefixes
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sales Invoice Prefix
                </label>
                <input
                  type="text"
                  value={company.invoicePrefix}
                  onChange={(e) => setCompany({ ...company, invoicePrefix: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-blue-500 focus:outline-hidden"
                />
                <span className="text-[10px] text-slate-400">Sample: {company.invoicePrefix}0042</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Purchase Order Prefix
                </label>
                <input
                  type="text"
                  value={company.purchasePrefix}
                  onChange={(e) => setCompany({ ...company, purchasePrefix: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quotation Prefix
                </label>
                <input
                  type="text"
                  value={company.quotationPrefix}
                  onChange={(e) => setCompany({ ...company, quotationPrefix: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-blue-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Receipt Prefix
                </label>
                <input
                  type="text"
                  value={company.paymentPrefix}
                  onChange={(e) => setCompany({ ...company, paymentPrefix: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-blue-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100">
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 shadow-sm"
              >
                Save Prefixes
              </button>
            </div>
          </form>
        )}

        {/* Tab 5: Backup & Data */}
        {activeTab === "backup" && (
          <div className="space-y-4 max-w-xl">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                Data Management & Backup
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Export your complete company profile, operational parameters, and configuration as a JSON backup file.
              </p>

              <button
                onClick={handleDownloadBackup}
                className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download System Configuration Backup (.JSON)</span>
              </button>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-6 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Demo Environment Reset
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed mt-1">
                  Restore all sample customers, suppliers, inventory items, sites, invoices, and settings to the default {BRAND.name} demo state. This action is restricted to Demo Mode and never affects production databases.
                </p>
              </div>

              {demoFeedback && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    demoFeedback.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {demoFeedback.text}
                </div>
              )}

              <button
                type="button"
                onClick={handleResetDemoData}
                disabled={resettingDemo}
                className="flex items-center gap-2 rounded-lg bg-[#2563eb] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1d4ed8] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className={`h-4 w-4 ${resettingDemo ? "animate-spin" : ""}`} />
                <span>{resettingDemo ? "Restoring Sample Data..." : "Reset Demo Data to Default"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <AppLayout>
          <div className="p-8 text-center text-xs text-slate-500">Loading settings...</div>
        </AppLayout>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
