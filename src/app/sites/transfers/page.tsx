"use client";

import React, { useState, useEffect, useCallback } from "react";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import SearchableSelect, { Option } from "@/components/ui/SearchableSelect";
import StatusBadge from "@/components/ui/StatusBadge";
import { useAuth } from "@/lib/AuthContext";
import { formatINR, formatDate } from "@/lib/format";
import {
  ArrowLeftRight,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Info,
  RefreshCw,
} from "lucide-react";

export default function SiteTransfersPage() {
  const { hasAccess, user } = useAuth();
  const [sites, setSites] = useState<any[]>([]);
  const [fromSiteStocks, setFromSiteStocks] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [nextTransferNumber, setNextTransferNumber] = useState("TRF-26/0001");
  const [loading, setLoading] = useState(true);

  const [fromSiteId, setFromSiteId] = useState("");
  const [toSiteId, setToSiteId] = useState("");
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split("T")[0]);
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [driverName, setDriverName] = useState("");
  const [challanNumber, setChallanNumber] = useState("");
  const [remarks, setRemarks] = useState("");
  const [receiveImmediately, setReceiveImmediately] = useState(false);
  const [items, setItems] = useState<
    { productId: string; name: string; unit: string; available: number; dispatchedQty: number; unitCost: number }[]
  >([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [metaRes, trfRes] = await Promise.all([
        fetch("/api/sites/meta"),
        fetch("/api/sites/transfers"),
      ]);
      const metaJson = await metaRes.json();
      const trfJson = await trfRes.json();
      if (metaJson.success) {
        setSites(metaJson.data.sites || []);
        setNextTransferNumber(metaJson.data.previews?.nextTransferNumber || "TRF-26/0001");
      }
      if (trfJson.success) setTransfers(trfJson.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    async function loadFromSiteStock() {
      if (!fromSiteId) {
        setFromSiteStocks([]);
        return;
      }
      const res = await fetch(`/api/sites/${fromSiteId}`);
      const json = await res.json();
      if (json.success) {
        setFromSiteStocks((json.data.materialStocks || []).filter((s: any) => s.netQuantity > 0));
      }
    }
    loadFromSiteStock();
  }, [fromSiteId]);

  const handleAddMaterial = (productId: string) => {
    if (!productId) return;
    const stock = fromSiteStocks.find((s) => s.productId === productId);
    if (!stock) return;
    if (items.some((i) => i.productId === productId)) return;

    setItems([
      ...items,
      {
        productId: stock.productId,
        name: stock.product?.name || "",
        unit: stock.product?.unit?.code || "PCS",
        available: stock.netQuantity,
        dispatchedQty: Math.min(1, stock.netQuantity),
        unitCost: stock.avgUnitCost || stock.product?.purchasePrice || 0,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!fromSiteId || !toSiteId || items.length === 0) {
      setErrorMessage("Please select source site, destination site, and at least one material.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sites/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromSiteId,
          toSiteId,
          transferDate,
          vehicleNumber,
          driverName,
          challanNumber,
          remarks,
          receiveImmediately,
          items: items.map((i) => ({
            productId: i.productId,
            dispatchedQty: Number(i.dispatchedQty),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error || "Failed to create site transfer");
        return;
      }

      setSuccessMessage(
        `Site transfer ${json.data.transferNumber} recorded (${json.data.status}). Internal transfers are tracked separately and never counted as sales.`
      );
      setItems([]);
      setVehicleNumber("");
      setDriverName("");
      setChallanNumber("");
      setRemarks("");
      await loadData();
      if (fromSiteId) {
        const sRes = await fetch(`/api/sites/${fromSiteId}`);
        const sJson = await sRes.json();
        if (sJson.success) {
          setFromSiteStocks(
            (sJson.data.materialStocks || []).filter((s: any) => s.netQuantity > 0)
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReceipt = async (transferId: string) => {
    setErrorMessage("");
    setSuccessMessage("");
    const res = await fetch(`/api/sites/transfers/${transferId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECEIVE",
        receivedByName: user?.name || "Site Supervisor",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMessage(json.error || "Failed to confirm transfer receipt");
      return;
    }
    setSuccessMessage(`Transfer ${json.data.transferNumber} marked RECEIVED at destination site.`);
    loadData();
  };

  const siteOptions: Option[] = sites.map((s) => ({
    value: s.id,
    label: `${s.siteName} (${s.siteCode})`,
    sublabel: s.customer?.name,
  }));

  const stockOptions: Option[] = fromSiteStocks.map((s) => ({
    value: s.productId,
    label: s.product?.name || "",
    sublabel: `Available at Site: ${s.netQuantity} ${s.product?.unit?.code || ""}`,
    badge: `${s.netQuantity} ${s.product?.unit?.code || ""}`,
  }));

  return (
    <AppLayout>
      <div className="space-y-6">
        <SiteSubNav />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <ArrowLeftRight className="h-6 w-6 text-purple-600" />
              <span>Inter-Site Material Transfers</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Move materials between active construction sites with full dispatch & receipt tracking
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs">
              <span className="text-slate-500">Next Transfer #: </span>
              <strong className="font-mono text-purple-700">{nextTransferNumber}</strong>
            </div>
            <button
              onClick={loadData}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#2563eb]" : ""}`} />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3 text-xs text-purple-900 flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-purple-600" />
          <span>
            <strong>Accounting Protection:</strong> Internal site transfers move physical quantities from Source Site to Destination Site and are <strong>never</strong> counted as sales or billed twice to clients.
          </span>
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
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
            Create Site-to-Site Transfer
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SearchableSelect
              label="From Site (Source)"
              placeholder="Select source site..."
              options={siteOptions}
              value={fromSiteId}
              onChange={(val) => {
                setFromSiteId(val);
                setItems([]);
              }}
              required
            />

            <SearchableSelect
              label="To Site (Destination)"
              placeholder="Select destination site..."
              options={siteOptions.filter((s) => s.value !== fromSiteId)}
              value={toSiteId}
              onChange={setToSiteId}
              required
            />

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Transfer Date
              </label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
              />
            </div>
          </div>

          <div>
            <SearchableSelect
              label="Add Material from Source Site Inventory"
              placeholder={
                fromSiteId
                  ? "Search materials currently available at source site..."
                  : "Select From Site first"
              }
              options={stockOptions}
              value=""
              onChange={handleAddMaterial}
              disabled={!fromSiteId}
            />
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Material</th>
                  <th className="px-3 py-2 text-right">Available at Source Site</th>
                  <th className="px-3 py-2 text-center w-32">Transfer Qty</th>
                  <th className="px-3 py-2 text-right">Est. Cost Value</th>
                  <th className="px-3 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No transfer items added yet.
                    </td>
                  </tr>
                ) : (
                  items.map((item, idx) => (
                    <tr key={item.productId}>
                      <td className="px-3 py-2 font-bold text-slate-900">
                        {item.name} <span className="text-slate-400 font-normal">({item.unit})</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">
                        {item.available} {item.unit}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0.01"
                          max={item.available}
                          step="any"
                          value={item.dispatchedQty}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx].dispatchedQty = Number(e.target.value);
                            setItems(next);
                          }}
                          className="h-8 w-full rounded border border-slate-200 px-2 text-center font-mono font-bold"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatINR(item.dispatchedQty * item.unitCost)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={challanNumber}
              onChange={(e) => setChallanNumber(e.target.value)}
              placeholder="Transfer Challan #"
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-mono"
            />
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="Vehicle Number"
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase"
            />
            <input
              type="text"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Driver Name"
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
            />
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Transfer Remarks"
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={receiveImmediately}
                onChange={(e) => setReceiveImmediately(e.target.checked)}
                className="rounded border-slate-300 text-purple-600 h-4 w-4"
              />
              <span>Mark as Received at Destination immediately (otherwise In Transit)</span>
            </label>

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-purple-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{submitting ? "Transferring..." : "Create Site Transfer"}</span>
            </button>
          </div>
        </form>

        {/* Transfers List */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Site Transfers History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Transfer #</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">From Site</th>
                  <th className="px-3 py-2">To Site</th>
                  <th className="px-3 py-2">Materials & Qty</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No inter-site transfers recorded yet.
                    </td>
                  </tr>
                ) : (
                  transfers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-bold">{t.transferNumber}</td>
                      <td className="px-3 py-2">{formatDate(t.transferDate)}</td>
                      <td className="px-3 py-2 font-semibold">{t.fromSite?.siteName}</td>
                      <td className="px-3 py-2 font-semibold">{t.toSite?.siteName}</td>
                      <td className="px-3 py-2">
                        {t.items.map((i: any) => (
                          <div key={i.id}>
                            {i.product?.name}: <strong>{i.dispatchedQty}</strong> {i.unit}
                            {t.status === "RECEIVED" && ` (Recd: ${i.receivedQty})`}
                          </div>
                        ))}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={t.status} size="sm" />
                      </td>
                      <td className="px-3 py-2 text-center">
                        {t.status === "IN_TRANSIT" && hasAccess("site_dispatch", "edit") ? (
                          <button
                            onClick={() => handleConfirmReceipt(t.id)}
                            className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            Confirm Receipt
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {t.receivedByName ? `Recd by ${t.receivedByName}` : "-"}
                          </span>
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
