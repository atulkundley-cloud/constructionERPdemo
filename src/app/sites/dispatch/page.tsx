"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import PrintableChallan from "@/components/sites/PrintableChallan";
import SearchableSelect, { Option } from "@/components/ui/SearchableSelect";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatINR, formatDate, calculateGSTBreakdown } from "@/lib/format";
import {
  Send,
  Plus,
  Trash2,
  Truck,
  CheckCircle2,
  AlertCircle,
  Upload,
  Printer,
  FileText,
  Warehouse as WarehouseIcon,
} from "lucide-react";

interface DispatchLineItem {
  productId: string;
  warehouseId: string;
  name: string;
  sku: string;
  unit: string;
  hsnCode?: string | null;
  availableWarehouseStock: number;
  totalStock: number;
  quantity: number;
  rate: number;
  discountPercent: number;
  gstRate: number;
}

function MaterialDispatchContent() {
  const searchParams = useSearchParams();
  const initialSiteId = searchParams.get("siteId") || "";

  const [sites, setSites] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [company, setCompany] = useState<any>(null);
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [nextDispatchNumber, setNextDispatchNumber] = useState("DSP-26/0001");
  const [recentDispatches, setRecentDispatches] = useState<any[]>([]);

  // Form State
  const [selectedSiteId, setSelectedSiteId] = useState(initialSiteId);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");
  const [dispatchDate, setDispatchDate] = useState(new Date().toISOString().split("T")[0]);
  const [isGst, setIsGst] = useState(false);
  const [docGstRate, setDocGstRate] = useState<number>(0);
  const [isInterState, setIsInterState] = useState(false);
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [driverName, setDriverName] = useState("");
  const [challanNumber, setChallanNumber] = useState("");
  const [remarks, setRemarks] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [cart, setCart] = useState<DispatchLineItem[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [createdDispatch, setCreatedDispatch] = useState<any>(null);

  const loadData = useCallback(async () => {
    try {
      const [metaRes, prodRes, whRes, dispRes] = await Promise.all([
        fetch("/api/sites/meta"),
        fetch("/api/products"),
        fetch("/api/inventory/godowns"),
        fetch("/api/sites/dispatches"),
      ]);
      const metaJson = await metaRes.json();
      const prodJson = await prodRes.json();
      const whJson = await whRes.json();
      const dispJson = await dispRes.json();

      if (metaJson.success) {
        setSites(metaJson.data.sites || []);
        setCompany(metaJson.data.company || null);
        setAllowNegativeStock(Boolean(metaJson.data.allowNegativeStock));
        setNextDispatchNumber(metaJson.data.previews?.nextDispatchNumber || "DSP-26/0001");
      }
      if (prodJson.success) setProducts(prodJson.data || []);
      if (whJson.success) {
        const whs = whJson.data || [];
        setWarehouses(whs);
        const def = whs.find((w: any) => w.isDefault) || whs[0];
        if (def && !selectedWarehouseId) setSelectedWarehouseId(def.id);
      }
      if (dispJson.success) setRecentDispatches(dispJson.data || []);
    } catch (e) {
      console.error(e);
    }
  }, [selectedWarehouseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedSite = sites.find((s) => s.id === selectedSiteId);

  const handleSiteChange = (siteId: string) => {
    setSelectedSiteId(siteId);
    const site = sites.find((s) => s.id === siteId);
    if (isGst && site && company?.stateCode) {
      setIsInterState(Boolean(site.stateCode && site.stateCode !== company.stateCode));
    }
  };

  const getProductStockInWarehouse = (product: any, whId: string): number => {
    if (!product || !whId) return 0;
    const stockRec = product.stocks?.find((s: any) => s.warehouseId === whId);
    return stockRec ? Number(stockRec.quantity || 0) : 0;
  };

  const handleAddProduct = (productId: string) => {
    if (!productId) return;
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const whId = selectedWarehouseId || warehouses[0]?.id || "";
    const whStock = getProductStockInWarehouse(prod, whId);

    const existingIdx = cart.findIndex(
      (item) => item.productId === productId && item.warehouseId === whId
    );
    if (existingIdx > -1) {
      const next = [...cart];
      next[existingIdx].quantity += 1;
      setCart(next);
    } else {
      setCart([
        ...cart,
        {
          productId: prod.id,
          warehouseId: whId,
          name: prod.name,
          sku: prod.sku,
          unit: prod.unit?.code || "PCS",
          hsnCode: prod.hsnCode,
          availableWarehouseStock: whStock,
          totalStock: prod.currentStock,
          quantity: 1,
          rate: prod.salePrice,
          discountPercent: 0,
          gstRate: isGst ? (docGstRate > 0 ? docGstRate : prod.gstRate || 0) : 0,
        },
      ]);
    }
  };

  const handleToggleTaxMode = (enableGst: boolean) => {
    setIsGst(enableGst);
    if (!enableGst) {
      setDocGstRate(0);
      setIsInterState(false);
      setCart((prev) => prev.map((item) => ({ ...item, gstRate: 0 })));
    } else {
      const site = sites.find((s) => s.id === selectedSiteId);
      if (site && company?.stateCode) {
        setIsInterState(Boolean(site.stateCode && site.stateCode !== company.stateCode));
      }
      if (docGstRate > 0) {
        setCart((prev) => prev.map((item) => ({ ...item, gstRate: docGstRate })));
      }
    }
  };

  const handleDocGstRateChange = (rate: number) => {
    setDocGstRate(rate);
    setCart((prev) => prev.map((item) => ({ ...item, gstRate: rate })));
  };

  const updateCartItem = (index: number, field: keyof DispatchLineItem, val: any) => {
    const next = [...cart];
    if (field === "warehouseId") {
      const prod = products.find((p) => p.id === next[index].productId);
      next[index] = {
        ...next[index],
        warehouseId: val,
        availableWarehouseStock: getProductStockInWarehouse(prod, val),
      };
    } else {
      next[index] = { ...next[index], [field]: val };
    }
    setCart(next);
  };

  const removeCartItem = (index: number) => {
    setCart(cart.filter((_, i) => i !== index));
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMessage("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/sites/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error || "File upload failed");
      } else {
        setAttachmentUrl(json.data.url);
        setAttachmentName(json.data.name);
      }
    } catch {
      setErrorMessage("Error uploading attachment");
    } finally {
      setUploading(false);
    }
  };

  // Totals
  let subtotal = 0;
  let totalDiscount = 0;
  let taxableAmount = 0;
  let totalTax = 0;
  let grandTotal = 0;

  cart.forEach((item) => {
    const b = calculateGSTBreakdown({
      rate: item.rate,
      quantity: item.quantity,
      discountPercent: item.discountPercent,
      gstRate: isGst ? item.gstRate : 0,
      isInterState: isGst ? isInterState : false,
    });
    subtotal += b.lineSubtotal;
    totalDiscount += b.discountAmount;
    taxableAmount += b.taxableAmount;
    totalTax += b.taxAmount;
    grandTotal += b.totalAmount;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!selectedSiteId) {
      setErrorMessage("Please select a destination construction site.");
      return;
    }
    if (cart.length === 0) {
      setErrorMessage("Please add at least one material line item to dispatch.");
      return;
    }

    // Validate quantities & negative stock upfront
    for (const item of cart) {
      if (!item.quantity || item.quantity <= 0) {
        setErrorMessage(`Quantity for "${item.name}" must be greater than 0.`);
        return;
      }
      if (!allowNegativeStock && item.quantity > item.availableWarehouseStock) {
        const whName = warehouses.find((w) => w.id === item.warehouseId)?.name || "Selected Godown";
        setErrorMessage(
          `Insufficient stock for "${item.name}" in ${whName}. Available: ${item.availableWarehouseStock} ${item.unit}, Requested: ${item.quantity}`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sites/dispatches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteId: selectedSiteId,
          dispatchDate,
          warehouseId: selectedWarehouseId,
          isGst,
          taxMode: isGst ? "GST" : "NON_GST",
          isInterState: isGst ? isInterState : false,
          vehicleNumber,
          driverName,
          challanNumber,
          remarks,
          attachmentUrl,
          attachmentName,
          idempotencyKey: `disp_${selectedSiteId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          items: cart.map((item) => ({
            productId: item.productId,
            warehouseId: item.warehouseId,
            quantity: Number(item.quantity),
            rate: Number(item.rate),
            discountPercent: Number(item.discountPercent) || 0,
            gstRate: isGst ? Number(item.gstRate) : 0,
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error || "Failed to save material dispatch.");
        setSubmitting(false);
        return;
      }

      setCreatedDispatch(json.data);
      setSelectedSiteId("");
      setIsGst(false);
      setDocGstRate(0);
      setIsInterState(false);
      setCart([]);
      setVehicleNumber("");
      setDriverName("");
      setChallanNumber("");
      setRemarks("");
      setAttachmentUrl("");
      setAttachmentName("");
      await loadData();
    } catch {
      setErrorMessage("Network error saving dispatch.");
    } finally {
      setSubmitting(false);
    }
  };

  const siteOptions: Option[] = sites.map((s) => ({
    value: s.id,
    label: `${s.siteName} (${s.siteCode})`,
    sublabel: `${s.customer?.name} • Bal: ${formatINR(s.outstandingBalance)}`,
  }));

  const productOptions: Option[] = products.map((p) => {
    const whAvail = getProductStockInWarehouse(p, selectedWarehouseId);
    return {
      value: p.id,
      label: p.name,
      sublabel: `SKU: ${p.sku} | Rate: ${formatINR(p.salePrice)} | Godown Stock: ${whAvail} ${p.unit?.code || ""} (Total: ${p.currentStock})`,
      badge: `${whAvail} ${p.unit?.code || ""}`,
    };
  });

  return (
    <AppLayout>
      <div className="space-y-6">
        <SiteSubNav />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <Send className="h-6 w-6 text-[#2563eb]" />
              <span>Site Material Dispatch & Delivery Challan</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Dispatch materials from warehouse inventory with real-time stock deduction & site debit posting
            </p>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs">
            <span className="text-slate-500">Next Dispatch #: </span>
            <strong className="font-mono text-[#2563eb]">{nextDispatchNumber}</strong>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Site, Warehouse, Material Items */}
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                1. Destination Site & Source Warehouse
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <SearchableSelect
                    label="Select Construction Site"
                    placeholder="Search site by name, code or client..."
                    options={siteOptions}
                    value={selectedSiteId}
                    onChange={handleSiteChange}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Dispatch Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dispatchDate}
                    onChange={(e) => setDispatchDate(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <WarehouseIcon className="h-3.5 w-3.5 text-[#2563eb]" />
                    <span>Default Source Godown / Warehouse</span>
                  </label>
                  <select
                    value={selectedWarehouseId}
                    onChange={(e) => setSelectedWarehouseId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold bg-white focus:border-[#2563eb] focus:outline-hidden"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code}) {w.isDefault ? "• Default" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tax Mode
                  </label>
                  <div className="inline-flex h-10 w-full rounded-lg border border-slate-200 bg-slate-50 p-1">
                    <button
                      type="button"
                      onClick={() => handleToggleTaxMode(false)}
                      className={`flex-1 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                        !isGst ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      NON-GST (Default)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTaxMode(true)}
                      className={`flex-1 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                        isGst ? "bg-[#2563eb] text-white" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      GST
                    </button>
                  </div>
                </div>
              </div>

              {isGst && (
                <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-slate-700">Default GST %:</label>
                    <select
                      value={docGstRate}
                      onChange={(e) => handleDocGstRateChange(Number(e.target.value))}
                      className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold focus:border-[#2563eb] focus:outline-hidden"
                    >
                      {[0, 5, 12, 18, 28].map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}%
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={isInterState}
                      onChange={(e) => setIsInterState(e.target.checked)}
                      className="rounded border-slate-300 text-[#2563eb] h-4 w-4"
                    />
                    <span>Inter-State Supply (Apply IGST instead of CGST + SGST)</span>
                  </label>
                </div>
              )}

              {selectedSite && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-slate-900">{selectedSite.siteName}</strong>{" "}
                    <span className="text-slate-500">• Client: {selectedSite.customer?.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Current Site Outstanding: </span>
                    <strong
                      className={`font-mono ${
                        selectedSite.outstandingBalance > 0 ? "text-rose-600" : "text-emerald-600"
                      }`}
                    >
                      {formatINR(selectedSite.outstandingBalance)}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* Materials Picker & Cart */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Plus className="h-4 w-4 text-[#2563eb]" />
                  <span>2. Select Materials to Dispatch</span>
                </h3>
                <span className="text-xs text-slate-500">{cart.length} line item(s)</span>
              </div>

              <SearchableSelect
                placeholder="Search and add material / product (shows live godown stock)..."
                options={productOptions}
                value=""
                onChange={handleAddProduct}
              />

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                    <tr>
                      <th className="px-2.5 py-2">Material</th>
                      <th className="px-2 py-2">Godown</th>
                      <th className="px-2 py-2 text-right">Avail</th>
                      <th className="px-2 py-2 text-center w-20">Qty</th>
                      <th className="px-2 py-2 text-right w-24">Rate</th>
                      <th className="px-2 py-2 text-center w-16">Disc%</th>
                      {isGst && <th className="px-2 py-2 text-center w-20">GST %</th>}
                      <th className="px-2.5 py-2 text-right">Total</th>
                      <th className="px-2 py-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cart.length === 0 ? (
                      <tr>
                        <td colSpan={isGst ? 9 : 8} className="py-8 text-center text-slate-400">
                          No materials added yet. Search and select materials above.
                        </td>
                      </tr>
                    ) : (
                      cart.map((item, idx) => {
                        const b = calculateGSTBreakdown({
                          rate: item.rate,
                          quantity: item.quantity,
                          discountPercent: item.discountPercent,
                          gstRate: isGst ? item.gstRate : 0,
                          isInterState: isGst ? isInterState : false,
                        });
                        const overStock = !allowNegativeStock && item.quantity > item.availableWarehouseStock;

                        return (
                          <tr key={`${item.productId}-${idx}`} className={overStock ? "bg-rose-50/50" : ""}>
                            <td className="px-2.5 py-2">
                              <span className="font-bold text-slate-900 block">{item.name}</span>
                              <span className="text-[10px] font-mono text-slate-400">
                                {item.sku} • {item.unit}
                              </span>
                            </td>
                            <td className="px-2 py-2">
                              <select
                                value={item.warehouseId}
                                onChange={(e) => updateCartItem(idx, "warehouseId", e.target.value)}
                                className="h-8 rounded border border-slate-200 px-1.5 text-[11px] bg-white max-w-[125px]"
                              >
                                {warehouses.map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.code}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-2 text-right font-mono">
                              <span className={overStock ? "text-rose-600 font-bold" : "text-slate-600"}>
                                {item.availableWarehouseStock} {item.unit}
                              </span>
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min="0.01"
                                step="any"
                                value={item.quantity}
                                onChange={(e) => updateCartItem(idx, "quantity", Number(e.target.value))}
                                className={`h-8 w-full rounded border px-1.5 text-center font-mono font-bold ${
                                  overStock ? "border-rose-400 text-rose-700" : "border-slate-200"
                                }`}
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.rate}
                                onChange={(e) => updateCartItem(idx, "rate", Number(e.target.value))}
                                className="h-8 w-full rounded border border-slate-200 px-1.5 text-right font-mono"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.5"
                                value={item.discountPercent}
                                onChange={(e) =>
                                  updateCartItem(idx, "discountPercent", Number(e.target.value))
                                }
                                className="h-8 w-full rounded border border-slate-200 px-1.5 text-center font-mono"
                              />
                            </td>
                            {isGst && (
                              <td className="px-2 py-2 text-center">
                                <select
                                  value={item.gstRate}
                                  onChange={(e) =>
                                    updateCartItem(idx, "gstRate", Number(e.target.value))
                                  }
                                  className="h-8 rounded border border-slate-200 bg-white px-1 text-xs font-semibold focus:border-[#2563eb] focus:outline-hidden"
                                >
                                  {[0, 5, 12, 18, 28].map((rate) => (
                                    <option key={rate} value={rate}>
                                      {rate}%
                                    </option>
                                  ))}
                                </select>
                              </td>
                            )}
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-900">
                              {formatINR(b.totalAmount)}
                            </td>
                            <td className="px-2 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeCartItem(idx)}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Col: Logistics, Attachment & Summary */}
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2 flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-[#2563eb]" />
                <span>3. Logistics & Summary</span>
              </h3>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Challan Number
                  </label>
                  <input
                    type="text"
                    value={challanNumber}
                    onChange={(e) => setChallanNumber(e.target.value)}
                    placeholder="e.g. CH-2026-104"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono focus:border-[#2563eb] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vehicle Number
                  </label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. MH-12-AB-1234"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono uppercase focus:border-[#2563eb] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Driver Name
                  </label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Driver full name"
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Unloading instructions or gate pass notes..."
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs focus:border-[#2563eb] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Attachment Upload (Signed Slip / Weighbridge)
                  </label>
                  <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#2563eb]" />
                    <span>
                      {uploading
                        ? "Uploading..."
                        : attachmentName
                        ? `Uploaded: ${attachmentName}`
                        : "Upload Image or PDF (max 5MB)"}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleAttachmentUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-200 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal:</span>
                  <span className="font-mono">{formatINR(subtotal)}</span>
                </div>
                {totalDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount:</span>
                    <span className="font-mono">-{formatINR(totalDiscount)}</span>
                  </div>
                )}
                {isGst && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Taxable Value:</span>
                      <span className="font-mono">{formatINR(taxableAmount)}</span>
                    </div>
                    <div className="flex justify-between text-[#2563eb]">
                      <span>GST ({isInterState ? "IGST" : "CGST + SGST"}):</span>
                      <span className="font-mono font-semibold">+{formatINR(totalTax)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between items-center p-3 rounded-xl bg-blue-50 border border-blue-200 mt-2">
                  <span className="font-bold text-slate-900">Total Dispatch Value:</span>
                  <span className="text-lg font-black font-mono text-[#2563eb]">
                    {formatINR(grandTotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || cart.length === 0}
                className="flex items-center justify-center gap-2 w-full rounded-lg bg-[#2563eb] p-3 text-sm font-bold text-white hover:bg-[#1d4ed8] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>{submitting ? "Dispatching..." : "Confirm Dispatch & Print Challan"}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Recent Dispatches Register */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Recent Material Dispatches</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Dispatch #</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Site & Client</th>
                  <th className="px-3 py-2">Challan / Vehicle</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentDispatches.slice(0, 12).map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono font-bold text-slate-900">
                      {d.dispatchNumber}
                    </td>
                    <td className="px-3 py-2">{formatDate(d.dispatchDate)}</td>
                    <td className="px-3 py-2">
                      <span className="font-bold text-slate-800 block">{d.site?.siteName}</span>
                      <span className="text-[10px] text-slate-500">{d.customer?.name}</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {d.challanNumber || "-"} {d.vehicleNumber ? `• ${d.vehicleNumber}` : ""}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-bold">
                      {formatINR(d.grandTotal)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-bold text-rose-600">
                      {formatINR(d.balanceAmount)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={d.status} size="sm" />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="flex justify-center gap-1">
                        <button
                          onClick={() => setCreatedDispatch(d)}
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
                            className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700"
                          >
                            <FileText className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {createdDispatch && (
        <PrintableChallan
          dispatch={createdDispatch}
          company={company}
          onClose={() => setCreatedDispatch(null)}
        />
      )}
    </AppLayout>
  );
}

export default function MaterialDispatchPage() {
  return (
    <Suspense
      fallback={
        <AppLayout>
          <div className="p-8 text-center text-xs text-slate-500">Loading material dispatch...</div>
        </AppLayout>
      }
    >
      <MaterialDispatchContent />
    </Suspense>
  );
}
