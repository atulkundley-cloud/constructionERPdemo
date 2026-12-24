"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import DataTable, { Column } from "@/components/ui/DataTable";
import Modal from "@/components/ui/Modal";
import StatusBadge from "@/components/ui/StatusBadge";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useAuth } from "@/lib/AuthContext";
import { formatINR, formatDate } from "@/lib/format";
import {
  MapPin,
  Plus,
  RefreshCw,
  Edit,
  Archive,
  ArchiveRestore,
  BarChart3,
  Send,
  Wallet,
  Building2,
  Phone,
  Search,
} from "lucide-react";

export default function AllSitesPage() {
  const { hasAccess } = useAuth();
  const [sites, setSites] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [customerFilter, setCustomerFilter] = useState("ALL");
  const [archivedFilter, setArchivedFilter] = useState("false");

  // Edit Modal
  const [editingSite, setEditingSite] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Archive confirm
  const [archiveTarget, setArchiveTarget] = useState<any>(null);
  const [archiving, setArchiving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (customerFilter !== "ALL") params.set("customerId", customerFilter);
      params.set("archived", archivedFilter);

      const [sitesRes, custRes] = await Promise.all([
        fetch(`/api/sites?${params.toString()}`),
        fetch("/api/customers"),
      ]);
      const sitesJson = await sitesRes.json();
      const custJson = await custRes.json();
      if (sitesJson.success) setSites(sitesJson.data);
      if (custJson.success) setCustomers(custJson.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, customerFilter, archivedFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenEdit = (site: any) => {
    setEditingSite(site);
    setEditError("");
    setEditForm({
      siteCode: site.siteCode,
      siteName: site.siteName,
      customerId: site.customerId,
      address: site.address || "",
      city: site.city || "",
      state: site.state || "Maharashtra",
      stateCode: site.stateCode || "27",
      contactPerson: site.contactPerson || "",
      mobile: site.mobile || "",
      startDate: site.startDate ? new Date(site.startDate).toISOString().split("T")[0] : "",
      openingBalance: site.openingBalance || 0,
      description: site.description || "",
      status: site.status || "ACTIVE",
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSite) return;
    setEditError("");
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/sites/${editingSite.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error || "Failed to update site");
        return;
      }
      setEditingSite(null);
      loadData();
    } catch {
      setEditError("Network error while updating site");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      const res = await fetch(`/api/sites/${archiveTarget.id}`, {
        method: archiveTarget.isArchived ? "PUT" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: archiveTarget.isArchived
          ? JSON.stringify({ isArchived: false, status: "ACTIVE" })
          : undefined,
      });
      if (res.ok) {
        setArchiveTarget(null);
        loadData();
      } else {
        const json = await res.json();
        alert(json.error || "Action failed");
      }
    } finally {
      setArchiving(false);
    }
  };

  const activeCount = sites.filter((s) => s.status === "ACTIVE" && !s.isArchived).length;
  const totalSupplied = sites.reduce((s, x) => s + (x.totalMaterialSupplied || 0), 0);
  const totalCollected = sites.reduce((s, x) => s + (x.totalPaymentsReceived || 0), 0);
  const totalOutstanding = sites.reduce((s, x) => s + (x.outstandingBalance || 0), 0);

  const columns: Column<any>[] = [
    {
      header: "Site ID & Code",
      accessorKey: "siteNumber",
      sortable: true,
      cell: (row) => (
        <div>
          <Link
            href={`/sites/${row.id}`}
            className="font-mono font-bold text-xs text-[#2563eb] hover:underline block"
          >
            {row.siteNumber}
          </Link>
          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-700 mt-0.5">
            {row.siteCode}
          </span>
        </div>
      ),
    },
    {
      header: "Site Name & Location",
      accessorKey: "siteName",
      sortable: true,
      cell: (row) => (
        <div>
          <Link
            href={`/sites/${row.id}`}
            className="font-bold text-slate-900 hover:text-[#2563eb] text-xs block"
          >
            {row.siteName}
          </Link>
          <span className="text-[11px] text-slate-500 block truncate max-w-[230px]">
            {row.address || row.city || "-"}
          </span>
          <span className="text-[10px] text-slate-400">Started: {formatDate(row.startDate)}</span>
        </div>
      ),
    },
    {
      header: "Client / Party",
      cell: (row) => (
        <div>
          <span className="font-semibold text-slate-800 text-xs flex items-center gap-1">
            <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
            <span className="truncate max-w-[180px]">{row.customer?.name}</span>
          </span>
          <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
            <Phone className="h-2.5 w-2.5 text-slate-400" />
            <span className="font-mono">{row.mobile}</span>
            {row.contactPerson && <span>• {row.contactPerson}</span>}
          </span>
        </div>
      ),
    },
    {
      header: "Status",
      accessorKey: "status",
      cell: (row) => (
        <div className="flex flex-col gap-1 items-start">
          <StatusBadge status={row.status.replace("_", " ")} size="sm" />
          {row.isArchived && <StatusBadge status="ARCHIVED" size="sm" />}
        </div>
      ),
    },
    {
      header: "Material Supplied",
      accessorKey: "totalMaterialSupplied",
      sortable: true,
      className: "text-right",
      cell: (row) => (
        <div className="text-right">
          <span className="font-mono text-xs font-bold text-slate-900 block">
            {formatINR(row.totalMaterialSupplied)}
          </span>
          <span className="text-[10px] text-slate-400">{row.dispatchCount || 0} dispatches</span>
        </div>
      ),
    },
    {
      header: "Received",
      accessorKey: "totalPaymentsReceived",
      sortable: true,
      className: "text-right",
      cell: (row) => (
        <span className="font-mono text-xs font-semibold text-emerald-600">
          {formatINR(row.totalPaymentsReceived)}
        </span>
      ),
    },
    {
      header: "Outstanding",
      accessorKey: "outstandingBalance",
      sortable: true,
      className: "text-right",
      cell: (row) => {
        const bal = Number(row.outstandingBalance || 0);
        return (
          <span
            className={`font-mono text-xs font-black px-2 py-0.5 rounded-md ${
              bal > 0
                ? "bg-rose-50 text-rose-700"
                : bal < 0
                ? "bg-blue-50 text-blue-700"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {formatINR(bal)}
          </span>
        );
      },
    },
    {
      header: "Actions",
      className: "text-center",
      cell: (row) => (
        <div className="flex items-center justify-center gap-1">
          <Link
            href={`/sites/${row.id}`}
            title="View Site Dashboard"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-blue-50 hover:text-[#2563eb]"
          >
            <BarChart3 className="h-3.5 w-3.5" />
          </Link>
          {hasAccess("site_dispatch", "create") && !row.isArchived && (
            <Link
              href={`/sites/dispatch?siteId=${row.id}`}
              title="Dispatch Material"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-600"
            >
              <Send className="h-3.5 w-3.5" />
            </Link>
          )}
          {hasAccess("site_payments", "create") && !row.isArchived && (
            <Link
              href={`/sites/payments?siteId=${row.id}`}
              title="Collect Payment"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-emerald-600"
            >
              <Wallet className="h-3.5 w-3.5" />
            </Link>
          )}
          {hasAccess("sites", "edit") && (
            <button
              onClick={() => handleOpenEdit(row)}
              title="Edit Site"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Edit className="h-3.5 w-3.5" />
            </button>
          )}
          {(hasAccess("sites", "delete") || hasAccess("sites", "edit")) && (
            <button
              onClick={() => setArchiveTarget(row)}
              title={row.isArchived ? "Restore Site" : "Archive Site"}
              className={`rounded-lg border border-slate-200 bg-white p-1.5 cursor-pointer ${
                row.isArchived
                  ? "text-emerald-600 hover:bg-emerald-50"
                  : "text-rose-600 hover:bg-rose-50"
              }`}
            >
              {row.isArchived ? (
                <ArchiveRestore className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <AppLayout>
      <div className="space-y-5">
        <SiteSubNav />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <MapPin className="h-6 w-6 text-[#2563eb]" />
              <span>All Construction Sites</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage active project sites, client linkages, material balances and site-wise dues
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#2563eb]" : ""}`} />
              <span>Refresh</span>
            </button>
            {hasAccess("sites", "create") && (
              <Link
                href="/sites/new"
                className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8] shadow-md shadow-blue-600/20"
              >
                <Plus className="h-4 w-4" />
                <span>Create New Site</span>
              </Link>
            )}
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400">Sites Listed</span>
            <p className="text-2xl font-black text-slate-900 mt-1">
              {sites.length}{" "}
              <span className="text-xs font-semibold text-emerald-600">({activeCount} Active)</span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400">Material Supplied</span>
            <p className="text-2xl font-black font-mono text-slate-900 mt-1">
              {formatINR(totalSupplied)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400">Payments Collected</span>
            <p className="text-2xl font-black font-mono text-emerald-600 mt-1">
              {formatINR(totalCollected)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400">Net Site Outstanding</span>
            <p
              className={`text-2xl font-black font-mono mt-1 ${
                totalOutstanding > 0 ? "text-rose-600" : "text-emerald-600"
              }`}
            >
              {formatINR(totalOutstanding)}
            </p>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="sm:col-span-4 relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search site name, code, ID, client or mobile..."
              className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs bg-white text-slate-700 focus:border-[#2563eb] focus:outline-hidden"
            >
              <option value="ALL">All Clients / Parties</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs bg-white text-slate-700 focus:border-[#2563eb] focus:outline-hidden"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              value={archivedFilter}
              onChange={(e) => setArchivedFilter(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs bg-white text-slate-700 focus:border-[#2563eb] focus:outline-hidden"
            >
              <option value="false">Active List</option>
              <option value="true">Archived Only</option>
              <option value="all">Include Archived</option>
            </select>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={sites}
          pageSize={12}
          emptyMessage="No construction sites match your filters. Create your first site!"
        />
      </div>

      {/* Edit Site Modal */}
      <Modal
        isOpen={Boolean(editingSite)}
        onClose={() => setEditingSite(null)}
        title={`Edit Site: ${editingSite?.siteName || ""}`}
        subtitle={`Site ID: ${editingSite?.siteNumber || ""}`}
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-semibold">
              {editError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editForm.siteCode || ""}
                onChange={(e) => setEditForm({ ...editForm, siteCode: e.target.value.toUpperCase() })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Status
              </label>
              <select
                value={editForm.status || "ACTIVE"}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs bg-white focus:border-[#2563eb] focus:outline-hidden"
              >
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editForm.siteName || ""}
                onChange={(e) => setEditForm({ ...editForm, siteName: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Person
              </label>
              <input
                type="text"
                value={editForm.contactPerson || ""}
                onChange={(e) => setEditForm({ ...editForm, contactPerson: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editForm.mobile || ""}
                onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Address
              </label>
              <input
                type="text"
                value={editForm.address || ""}
                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={editForm.city || ""}
                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Start Date
              </label>
              <input
                type="date"
                value={editForm.startDate || ""}
                onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Site Description
              </label>
              <textarea
                rows={2}
                value={editForm.description || ""}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-[#2563eb] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditingSite(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-lg bg-[#2563eb] px-5 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8] disabled:opacity-50"
            >
              {savingEdit ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
        isLoading={archiving}
        variant={archiveTarget?.isArchived ? "info" : "danger"}
        title={archiveTarget?.isArchived ? "Restore Site" : "Archive Construction Site"}
        message={
          archiveTarget?.isArchived
            ? `Restore "${archiveTarget?.siteName}" back to Active sites?`
            : `Archive "${archiveTarget?.siteName}" (${archiveTarget?.siteCode})? All financial records, dispatches, and ledgers will be preserved safely.`
        }
        confirmText={archiveTarget?.isArchived ? "Restore Site" : "Archive Site"}
      />
    </AppLayout>
  );
}
