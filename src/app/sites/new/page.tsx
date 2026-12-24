"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import SearchableSelect, { Option } from "@/components/ui/SearchableSelect";
import NewCustomerModal from "@/components/customers/NewCustomerModal";
import { formatINR } from "@/lib/format";
import {
  PlusCircle,
  ArrowLeft,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Hash,
} from "lucide-react";

export default function CreateNewSitePage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<any[]>([]);
  const [nextSiteNumber, setNextSiteNumber] = useState("SITE-0001");
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);

  const [formData, setFormData] = useState({
    siteCode: "",
    siteName: "",
    customerId: "",
    address: "",
    city: "",
    state: "Maharashtra",
    stateCode: "27",
    contactPerson: "",
    mobile: "",
    startDate: new Date().toISOString().split("T")[0],
    openingBalance: 0,
    syncOpeningToCustomer: false,
    description: "",
    status: "ACTIVE",
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    async function loadInit() {
      try {
        const [custRes, metaRes] = await Promise.all([
          fetch("/api/customers"),
          fetch("/api/sites/meta"),
        ]);
        const custJson = await custRes.json();
        const metaJson = await metaRes.json();

        if (custJson.success) setCustomers(custJson.data);
        if (metaJson.success && metaJson.data?.previews?.nextSiteNumber) {
          setNextSiteNumber(metaJson.data.previews.nextSiteNumber);
        }
      } catch (e) {
        console.error(e);
      }
    }
    loadInit();
  }, []);

  const handleSelectCustomer = (custId: string) => {
    const c = customers.find((x) => x.id === custId);
    setFormData((prev) => ({
      ...prev,
      customerId: custId,
      contactPerson: prev.contactPerson || c?.contactPerson || "",
      mobile: prev.mobile || c?.mobile || "",
      city: c?.city || prev.city,
      state: c?.state || prev.state,
      stateCode: c?.stateCode || prev.stateCode,
    }));
  };

  const suggestSiteCode = () => {
    const cleanName = formData.siteName
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.slice(0, 3))
      .join("-");
    const suffix = nextSiteNumber.replace(/\D/g, "").slice(-2) || "01";
    const generated = cleanName ? `${cleanName}-${suffix}` : `SITE-${suffix}`;
    setFormData((prev) => ({ ...prev, siteCode: generated }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error || "Failed to create site");
        setSubmitting(false);
        return;
      }
      router.push(`/sites/${json.data.id}`);
    } catch {
      setErrorMessage("Network error creating site");
      setSubmitting(false);
    }
  };

  const customerOptions: Option[] = customers.map((c) => ({
    value: c.id,
    label: c.name,
    sublabel: `Mob: ${c.mobile} | Ledger Bal: ${formatINR(c.currentBalance)}`,
  }));

  return (
    <AppLayout>
      <div className="space-y-5">
        <SiteSubNav />

        <div className="flex items-center gap-3">
          <Link
            href="/sites"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <PlusCircle className="h-6 w-6 text-[#2563eb]" />
              <span>Create New Construction Site</span>
            </h1>
            <p className="text-xs text-slate-500">
              Register a project site linked to an existing client account with independent site-wise ledger
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5 max-w-4xl"
        >
          {/* Identifiers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-100 pb-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site ID (Auto-Generated)
              </label>
              <input
                type="text"
                readOnly
                value={nextSiteNumber}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 text-xs font-mono font-bold text-slate-700"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Site Code (Unique) <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={suggestSiteCode}
                  className="text-[10px] font-bold text-[#2563eb] hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Hash className="h-3 w-3" />
                  <span>Auto-suggest</span>
                </button>
              </div>
              <input
                type="text"
                required
                value={formData.siteCode}
                onChange={(e) =>
                  setFormData({ ...formData, siteCode: e.target.value.toUpperCase() })
                }
                placeholder="e.g. SHV-BANER-01"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold bg-white focus:border-[#2563eb] focus:outline-hidden"
              >
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          {/* Site Name & Client */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.siteName}
                onChange={(e) => setFormData({ ...formData, siteName: e.target.value })}
                placeholder="e.g. Royal Commercial Tower - Phase 2 (Baner)"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1">
                <SearchableSelect
                  label="Client / Party (Linked to Existing Customer Database)"
                  placeholder="Search existing builder or contractor..."
                  options={customerOptions}
                  value={formData.customerId}
                  onChange={handleSelectCustomer}
                  required
                />
              </div>
              <button
                type="button"
                onClick={() => setShowNewCustomerModal(true)}
                className="flex items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-[#2563eb] bg-blue-50/70 hover:bg-blue-100/70 px-4 py-2 text-xs font-bold text-[#2563eb] h-10 shrink-0 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>+ New Client</span>
              </button>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Address
              </label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Plot / Survey No., Landmark, Area"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                <input
                  type="text"
                  value={formData.state}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">State Code</label>
                <input
                  type="text"
                  value={formData.stateCode}
                  onChange={(e) => setFormData({ ...formData, stateCode: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-200 px-2 text-xs font-mono text-center focus:border-[#2563eb] focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Contact Person / Supervisor
              </label>
              <input
                type="text"
                value={formData.contactPerson}
                onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                placeholder="Site Engineer / Supervisor Name"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={formData.mobile}
                onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                placeholder="10-digit Indian mobile"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Start Date
              </label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Opening Balance (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formData.openingBalance}
                onChange={(e) =>
                  setFormData({ ...formData, openingBalance: Number(e.target.value) })
                }
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono font-bold focus:border-[#2563eb] focus:outline-hidden"
              />
              {Number(formData.openingBalance) > 0 && (
                <label className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.syncOpeningToCustomer}
                    onChange={(e) =>
                      setFormData({ ...formData, syncOpeningToCustomer: e.target.checked })
                    }
                    className="rounded border-slate-300 text-[#2563eb]"
                  />
                  <span>
                    Also post this opening balance to Client Master Ledger (leave unchecked if already included in client opening balance)
                  </span>
                </label>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Description / Project Scope
              </label>
              <textarea
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Project details, delivery instructions, crane availability, etc."
                className="w-full rounded-lg border border-slate-200 p-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
            <Link
              href="/sites"
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-[#1d4ed8] disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{submitting ? "Creating Site..." : "Create Site & Open Dashboard"}</span>
            </button>
          </div>
        </form>
      </div>

      <NewCustomerModal
        isOpen={showNewCustomerModal}
        onClose={() => setShowNewCustomerModal(false)}
        existingCustomers={customers}
        onCustomerCreated={(newCustomer) => {
          setCustomers((prev) => [newCustomer, ...prev]);
          handleSelectCustomer(newCustomer.id);
        }}
      />
    </AppLayout>
  );
}
