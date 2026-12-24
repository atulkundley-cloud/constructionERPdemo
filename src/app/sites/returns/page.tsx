"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import SearchableSelect, { Option } from "@/components/ui/SearchableSelect";
import StatusBadge from "@/components/ui/StatusBadge";
import { useAuth } from "@/lib/AuthContext";
import { formatINR, formatDate } from "@/lib/format";
import {
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

function SiteReturnsContent() {
  const searchParams = useSearchParams();
  const initialSiteId = searchParams.get("siteId") || "";
  const { hasAccess, user } = useAuth();

  const [sites, setSites] = useState<any[]>([]);
  const [siteDispatches, setSiteDispatches] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [siteId, setSiteId] = useState(initialSiteId);
  const [dispatchId, setDispatchId] = useState("");
  const [dispatchItemId, setDispatchItemId] = useState("");
  const [returnQuantity, setReturnQuantity] = useState<number>(0);
  const [returnDate, setReturnDate] = useState(new Date().toISOString().split("T")[0]);
  const [reason, setReason] = useState("");
  const [condition, setCondition] = useState("GOOD");
  const [approvedByName, setApprovedByName] = useState("");
  const [autoApprove, setAutoApprove] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const canApprove = hasAccess("site_dispatch", "approve");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [metaRes, retRes] = await Promise.all([
        fetch("/api/sites/meta"),
        fetch("/api/sites/returns"),
      ]);
      const metaJson = await metaRes.json();
      const retJson = await retRes.json();
      if (metaJson.success) setSites(metaJson.data.sites || []);
      if (retJson.success) setReturns(retJson.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (user?.name && !approvedByName) {
      setApprovedByName(user.name);
    }
  }, [user, approvedByName]);

  useEffect(() => {
    async function loadDispatchesForSite() {
      if (!siteId) {
        setSiteDispatches([]);
        return;
      }
      const res = await fetch(`/api/sites/dispatches?siteId=${siteId}`);
      const json = await res.json();
      if (json.success) {
        setSiteDispatches(
          (json.data || []).filter((d: any) => d.status !== "CANCELLED" && d.status !== "RETURNED")
        );
      }
    }
    loadDispatchesForSite();
  }, [siteId]);

  const selectedDispatch = siteDispatches.find((d) => d.id === dispatchId);
  const dispatchItems = (selectedDispatch?.items || []).filter(
    (i: any) => i.quantity - i.returnedQuantity > 0
  );
  const selectedItem = dispatchItems.find((i: any) => i.id === dispatchItemId);
  const maxReturnable = selectedItem
    ? Math.max(0, selectedItem.quantity - selectedItem.returnedQuantity)
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!siteId || !dispatchId || !dispatchItemId || returnQuantity <= 0 || !reason.trim()) {
      setErrorMessage("Please fill all required material return fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sites/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteId,
          dispatchId,
          dispatchItemId,
          returnQuantity: Number(returnQuantity),
          returnDate,
          reason,
          condition,
          approvedByName,
          autoApprove: canApprove && autoApprove,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error || "Failed to record material return");
        return;
      }

      setSuccessMessage(
        json.data.status === "APPROVED"
          ? `Material return ${json.data.returnNumber} approved, stock restored & Credit Note issued.`
          : `Material return ${json.data.returnNumber} submitted for approval.`
      );
      setDispatchItemId("");
      setReturnQuantity(0);
      setReason("");
      await loadData();
      if (siteId) {
        const dRes = await fetch(`/api/sites/dispatches?siteId=${siteId}`);
        const dJson = await dRes.json();
        if (dJson.success) {
          setSiteDispatches(
            (dJson.data || []).filter((d: any) => d.status !== "CANCELLED" && d.status !== "RETURNED")
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveReject = async (id: string, action: "APPROVE" | "REJECT") => {
    setErrorMessage("");
    setSuccessMessage("");
    const res = await fetch(`/api/sites/returns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        approvedByName: user?.name || "Approver",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMessage(json.error || `Failed to ${action.toLowerCase()} return`);
      return;
    }
    setSuccessMessage(
      action === "APPROVE"
        ? `Return ${json.data.returnNumber} approved! Warehouse stock replenished & Credit Note ${json.data.creditNote?.creditNoteNumber} issued.`
        : `Return ${json.data.returnNumber} rejected.`
    );
    loadData();
  };

  const siteOptions: Option[] = sites.map((s) => ({
    value: s.id,
    label: `${s.siteName} (${s.siteCode})`,
    sublabel: s.customer?.name,
  }));

  const dispatchOptions: Option[] = siteDispatches.map((d) => ({
    value: d.id,
    label: `${d.dispatchNumber} (${formatDate(d.dispatchDate)})`,
    sublabel: `Total: ${formatINR(d.grandTotal)} • Items: ${d.items?.length || 0}`,
  }));

  return (
    <AppLayout>
      <div className="space-y-6">
        <SiteSubNav />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <RotateCcw className="h-6 w-6 text-amber-600" />
              <span>Site Material Returns & Credit Notes</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Return surplus or damaged material from sites; approval automatically replenishes warehouse stock and issues a Credit Note
            </p>
          </div>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer self-start"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#2563eb]" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 max-w-4xl"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
            Raise Material Return Entry
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SearchableSelect
              label="Select Site"
              placeholder="Choose construction site..."
              options={siteOptions}
              value={siteId}
              onChange={(val) => {
                setSiteId(val);
                setDispatchId("");
                setDispatchItemId("");
              }}
              required
            />

            <SearchableSelect
              label="Select Original Dispatch"
              placeholder={siteId ? "Choose dispatch..." : "Select site first"}
              options={dispatchOptions}
              value={dispatchId}
              onChange={(val) => {
                setDispatchId(val);
                setDispatchItemId("");
              }}
              disabled={!siteId}
              required
            />

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Material <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={dispatchItemId}
                onChange={(e) => setDispatchItemId(e.target.value)}
                disabled={!dispatchId}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs bg-white disabled:bg-slate-50"
              >
                <option value="">-- Choose Dispatched Material --</option>
                {dispatchItems.map((i: any) => (
                  <option key={i.id} value={i.id}>
                    {i.description || i.product?.name} (Returnable:{" "}
                    {i.quantity - i.returnedQuantity} {i.unit} @ {formatINR(i.rate)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Return Quantity <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={maxReturnable || undefined}
                  step="any"
                  required
                  value={returnQuantity || ""}
                  onChange={(e) => setReturnQuantity(Number(e.target.value))}
                  placeholder={maxReturnable ? `Max ${maxReturnable}` : "0"}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Return Date
                </label>
                <input
                  type="date"
                  required
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Return Condition
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs bg-white"
              >
                <option value="GOOD">Good / Sealed Condition</option>
                <option value="OPENED_PACK">Opened Pack / Partial Lot</option>
                <option value="PARTIAL_DAMAGED">Partially Damaged</option>
                <option value="DAMAGED">Damaged</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Approved By / Inspector Name
              </label>
              <input
                type="text"
                value={approvedByName}
                onChange={(e) => setApprovedByName(e.target.value)}
                placeholder="Supervisor / Store Manager"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Return Reason <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Excess cement bags remaining after slab casting"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              />
            </div>

            {canApprove && (
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    onChange={(e) => setAutoApprove(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 h-4 w-4"
                  />
                  <span>
                    Approve Immediately (Increases warehouse stock & issues Credit Note now)
                  </span>
                </label>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1d4ed8] disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {submitting
                  ? "Processing..."
                  : canApprove && autoApprove
                  ? "Submit & Approve Return"
                  : "Submit Return for Approval"}
              </span>
            </button>
          </div>
        </form>

        {/* Returns Register */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Material Returns & Credit Notes History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Return #</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Site & Dispatch</th>
                  <th className="px-3 py-2">Material & Godown</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2">Condition</th>
                  <th className="px-3 py-2 text-right">Credit Value</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-center">Credit Note / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returns.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      No site material returns recorded yet.
                    </td>
                  </tr>
                ) : (
                  returns.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-bold">{r.returnNumber}</td>
                      <td className="px-3 py-2">{formatDate(r.returnDate)}</td>
                      <td className="px-3 py-2">
                        <span className="font-bold text-slate-800 block">{r.site?.siteName}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {r.dispatch?.dispatchNumber}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-semibold text-slate-800 block">{r.product?.name}</span>
                        <span className="text-[10px] text-slate-500">{r.warehouse?.name}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold">
                        {r.returnQuantity} {r.unit}
                      </td>
                      <td className="px-3 py-2">{r.condition}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-amber-700">
                        {formatINR(r.totalAmount)}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} size="sm" />
                      </td>
                      <td className="px-3 py-2 text-center">
                        {r.status === "PENDING" && canApprove ? (
                          <div className="flex justify-center gap-1">
                            <button
                              onClick={() => handleApproveReject(r.id, "APPROVE")}
                              className="rounded bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-500 cursor-pointer flex items-center gap-0.5"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              onClick={() => handleApproveReject(r.id, "REJECT")}
                              className="rounded bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-500 cursor-pointer flex items-center gap-0.5"
                            >
                              <XCircle className="h-3 w-3" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : r.creditNote ? (
                          <span className="font-mono font-bold text-emerald-700 text-[11px]">
                            {r.creditNote.creditNoteNumber}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">{r.approvedByName || "Pending"}</span>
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
    </AppLayout>
  );
}

export default function SiteReturnsPage() {
  return (
    <Suspense
      fallback={
        <AppLayout>
          <div className="p-8 text-center text-xs text-slate-500">Loading material returns...</div>
        </AppLayout>
      }
    >
      <SiteReturnsContent />
    </Suspense>
  );
}
