"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import SearchableSelect from "@/components/ui/SearchableSelect";
import NewCustomerModal from "@/components/customers/NewCustomerModal";
import {
  MeasurementSheetDocument,
  MeasurementSheetPrintModal,
} from "@/components/measurement/MeasurementSheetDocument";
import {
  SheetItemInput,
  SheetRowInput,
  SheetDeductionInput,
  MeasurementSheetPayload,
  computeRowQty,
  recalculateSheetData,
  formatSheetNumber,
  exportMeasurementSheetToPDF,
  exportMeasurementSheetToExcel,
} from "@/lib/measurement-sheet";
import {
  Save,
  Plus,
  Minus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Printer,
  Download,
  FileSpreadsheet,
  Eye,
  LayoutPanelLeft,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import Link from "next/link";

interface MeasurementSheetEditorProps {
  initialSheet?: MeasurementSheetPayload | null;
  mode: "create" | "edit";
}

function createEmptyRow(unit = "SQFT", operation: "ADD" | "LESS" = "ADD"): SheetRowInput {
  return {
    operation,
    particular: operation === "LESS" ? "LESS ( - )" : "",
    length: "",
    breadth: "",
    number: "",
    manualQty: "",
    unit,
    rate: "",
  };
}

function createEmptyItem(serialNo: string, unit = "SQFT"): SheetItemInput {
  return {
    serialNumber: serialNo,
    title: "",
    mode: "DIRECT",
    totalLabel: "",
    unit,
    rate: "",
    addSpacerAfter: false,
    rows: [createEmptyRow(unit, "ADD")],
  };
}

export default function MeasurementSheetEditor({
  initialSheet,
  mode,
}: MeasurementSheetEditorProps) {
  const router = useRouter();

  const [customers, setCustomers] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);

  const [customerId, setCustomerId] = useState(initialSheet?.customerId || "");
  const [siteId, setSiteId] = useState(initialSheet?.siteId || "");
  const [sheetNumber, setSheetNumber] = useState(initialSheet?.sheetNumber || "");
  const [sheetDate, setSheetDate] = useState(() => {
    if (initialSheet?.sheetDate) {
      return new Date(initialSheet.sheetDate).toISOString().split("T")[0];
    }
    return new Date().toISOString().split("T")[0];
  });
  const [companyTitle, setCompanyTitle] = useState(
    initialSheet?.companyTitle || ""
  );
  const [companySubtitle, setCompanySubtitle] = useState(
    initialSheet?.companySubtitle || ""
  );
  const [sheetTitle, setSheetTitle] = useState(
    initialSheet?.sheetTitle || ""
  );
  const [notes, setNotes] = useState(initialSheet?.notes || "");

  const [items, setItems] = useState<SheetItemInput[]>(() => {
    if (initialSheet?.items && initialSheet.items.length > 0) {
      return initialSheet.items.map((item) => ({
        ...item,
        rate: item.rate ?? "",
        totalLabel: item.totalLabel ?? "",
        rows: item.rows.map((r) => ({
          ...r,
          length: r.length ?? "",
          breadth: r.breadth ?? "",
          number: r.number ?? "",
          manualQty: r.manualQty ?? "",
          rate: r.rate ?? "",
        })),
      }));
    }
    return [];
  });

  const [deductions, setDeductions] = useState<SheetDeductionInput[]>(() => {
    if (initialSheet?.deductions && initialSheet.deductions.length > 0) {
      return initialSheet.deductions.map((d) => ({
        ...d,
        operator: d.operator || "",
        amount: d.amount ?? "",
      }));
    }
    return [];
  });

  const [viewMode, setViewMode] = useState<"split" | "edit" | "preview">("edit");
  const [printModalSheet, setPrintModalSheet] = useState<MeasurementSheetPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [custRes, sitesRes, sheetsMetaRes] = await Promise.all([
          fetch("/api/customers"),
          fetch("/api/sites"),
          mode === "create" ? fetch("/api/measurement-sheets") : Promise.resolve(null),
        ]);
        const custJson = await custRes.json();
        const sitesJson = await sitesRes.json();
        if (!active) return;
        if (custJson.success) setCustomers(custJson.data || []);
        if (sitesJson.success) setSites(sitesJson.data || []);
        if (sheetsMetaRes) {
          const metaJson = await sheetsMetaRes.json();
          if (metaJson.success && metaJson.meta?.nextSheetNumber && !sheetNumber) {
            setSheetNumber(metaJson.meta.nextSheetNumber);
          }
        }
      } catch (err) {
        console.error("Failed loading reference data:", err);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const filteredSites = useMemo(() => {
    if (!customerId) return sites;
    return sites.filter((s) => s.customerId === customerId);
  }, [sites, customerId]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || initialSheet?.customer || null,
    [customers, customerId, initialSheet]
  );

  const selectedSite = useMemo(
    () => sites.find((s) => s.id === siteId) || initialSheet?.site || null,
    [sites, siteId, initialSheet]
  );

  const calculated = useMemo(
    () => recalculateSheetData({ items, deductions }),
    [items, deductions]
  );

  const livePayload: MeasurementSheetPayload = useMemo(
    () => ({
      id: initialSheet?.id,
      sheetNumber,
      sheetDate,
      customerId,
      siteId: siteId || null,
      companyTitle,
      companySubtitle,
      sheetTitle,
      notes,
      items,
      deductions,
      totalAmount: calculated.totalAmount,
      totalDeductions: calculated.totalDeductions,
      restAmount: calculated.restAmount,
      customer: selectedCustomer
        ? {
            id: selectedCustomer.id,
            name: selectedCustomer.name,
            mobile: selectedCustomer.mobile,
            address: selectedCustomer.address,
          }
        : null,
      site: selectedSite || null,
    }),
    [
      initialSheet?.id,
      sheetNumber,
      sheetDate,
      customerId,
      siteId,
      companyTitle,
      companySubtitle,
      sheetTitle,
      notes,
      items,
      deductions,
      calculated,
      selectedCustomer,
      selectedSite,
    ]
  );

  // Item manipulation handlers
  const updateItem = (idx: number, patch: Partial<SheetItemInput>) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        // Keep single row particular synced with title if user hasn't customized row particular
        if (
          patch.title !== undefined &&
          next.mode === "DIRECT" &&
          next.rows.length === 1 &&
          (!item.rows[0].particular || item.rows[0].particular === item.title)
        ) {
          next.rows = [{ ...next.rows[0], particular: patch.title }];
        }
        return next;
      })
    );
  };

  const addItem = () => {
    setItems((prev) => [...prev, createEmptyItem(String(prev.length + 1))]);
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const addSubRow = (itemIdx: number, op: "ADD" | "LESS") => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== itemIdx) return item;
        const unit = item.unit || "SQFT";
        const newRow = createEmptyRow(unit, op);
        if (op === "ADD" && item.mode === "GROUPED") {
          newRow.particular = "-";
        }
        // Auto switch to GROUPED if user adds LESS row to a multi-row item
        const nextMode = op === "LESS" ? "GROUPED" : item.mode;
        const firstTitle = item.title || item.rows[0]?.particular || "";
        return {
          ...item,
          mode: nextMode,
          totalLabel:
            nextMode === "GROUPED"
              ? item.totalLabel || (firstTitle ? `TOTAL ${firstTitle}` : "TOTAL")
              : item.totalLabel,
          rows: [...item.rows, newRow],
        };
      })
    );
  };

  const updateSubRow = (itemIdx: number, rowIdx: number, patch: Partial<SheetRowInput>) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== itemIdx) return item;
        const nextRows = item.rows.map((r, rI) => (rI === rowIdx ? { ...r, ...patch } : r));
        let nextTitle = item.title;
        if (rowIdx === 0 && patch.particular !== undefined && (!item.title || item.title === item.rows[0]?.particular)) {
          nextTitle = patch.particular;
        }
        return { ...item, title: nextTitle, rows: nextRows };
      })
    );
  };

  const removeSubRow = (itemIdx: number, rowIdx: number) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== itemIdx) return item;
        if (item.rows.length <= 1) return item;
        return { ...item, rows: item.rows.filter((_, rI) => rI !== rowIdx) };
      })
    );
  };

  // Deduction handlers
  const addDeduction = (presetLabel = "", presetOp: "" | "+" | "-" = "+") => {
    setDeductions((prev) => [
      ...prev,
      { label: presetLabel, operator: prev.length === 0 ? "" : presetOp, amount: "" },
    ]);
  };

  const updateDeduction = (idx: number, patch: Partial<SheetDeductionInput>) => {
    setDeductions((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const removeDeduction = (idx: number) => {
    setDeductions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!customerId) {
      setError("Please select a Client / Customer before saving.");
      return;
    }

    const hasValidRow = items.some((item) =>
      item.rows.some((r) => String(r.particular || "").trim() !== "" || computeRowQty(r) > 0)
    );
    if (!hasValidRow) {
      setError("Please fill at least one item particular and dimension.");
      return;
    }

    setSaving(true);
    try {
      const endpoint =
        mode === "edit" && initialSheet?.id
          ? `/api/measurement-sheets/${initialSheet.id}`
          : "/api/measurement-sheets";
      const method = mode === "edit" && initialSheet?.id ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(livePayload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to save measurement sheet.");
        return;
      }

      setSuccessMsg(
        mode === "create"
          ? `Measurement Sheet ${json.data.sheetNumber} saved successfully!`
          : `Measurement Sheet ${json.data.sheetNumber} updated successfully!`
      );

      if (mode === "create") {
        router.push(`/measurement-sheets/${json.data.id}`);
      } else {
        router.refresh();
      }
    } catch (err: any) {
      setError(err.message || "Unexpected error while saving.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="no-print space-y-5">
        {/* Top Action Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/measurement-sheets"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-[#0f172a] tracking-tight">
                {mode === "create"
                  ? "Create Client Measurement Sheet"
                  : `Edit Measurement Sheet (${sheetNumber})`}
              </h1>
              <p className="text-xs text-slate-500">
                Fill items, L / B/H / NO. dimensions, units, rates, and advance/kharcha to generate exact format output.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode("edit")}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  viewMode === "edit" ? "bg-[#0f172a] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Form Only
              </button>
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={`hidden xl:inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer ${
                  viewMode === "split" ? "bg-[#0f172a] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutPanelLeft className="h-3 w-3" />
                <span>Split</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer ${
                  viewMode === "preview" ? "bg-[#0f172a] text-white" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Sheet Output</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => exportMeasurementSheetToExcel(livePayload)}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportMeasurementSheetToPDF(livePayload)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintModalSheet(livePayload)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0f172a] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Preview</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div
          className={`grid gap-5 ${
            viewMode === "split" ? "grid-cols-1 xl:grid-cols-12 items-start" : "grid-cols-1"
          }`}
        >
          {/* Left / Main Editor Form */}
          {viewMode !== "preview" && (
            <form
              onSubmit={handleSave}
              className={`${viewMode === "split" ? "xl:col-span-6" : ""} space-y-4`}
            >
              {/* Client & Header Metadata */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
                    1. Client & Sheet Header Details
                  </h2>
                  <button
                    type="button"
                    onClick={() => setNewCustomerOpen(true)}
                    className="flex items-center gap-1 text-xs font-bold text-[#2563eb] hover:underline cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>+ New Client</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <SearchableSelect
                      label="Client / Party"
                      required
                      value={customerId}
                      onChange={(val) => {
                        setCustomerId(val);
                        setSiteId("");
                      }}
                      placeholder="Select client..."
                      options={customers.map((c) => ({
                        value: c.id,
                        label: c.name,
                        sublabel: c.mobile,
                      }))}
                    />
                  </div>
                  <div>
                    <SearchableSelect
                      label="Construction Site (Optional)"
                      value={siteId}
                      onChange={(val) => setSiteId(val)}
                      placeholder="All / No specific site"
                      options={filteredSites.map((s) => ({
                        value: s.id,
                        label: s.siteName,
                        sublabel: s.siteCode,
                      }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sheet Number
                    </label>
                    <input
                      type="text"
                      value={sheetNumber}
                      onChange={(e) => setSheetNumber(e.target.value)}
                      placeholder="MS-26/0001"
                      className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono font-bold text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sheet Date
                    </label>
                    <input
                      type="date"
                      value={sheetDate}
                      onChange={(e) => setSheetDate(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Top Heading (Company)
                    </label>
                    <input
                      type="text"
                      value={companyTitle}
                      onChange={(e) => setCompanyTitle(e.target.value)}
                      placeholder="Enter company / contractor name"
                      className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-bold uppercase text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Address & Phone Subtitle
                    </label>
                    <input
                      type="text"
                      value={companySubtitle}
                      onChange={(e) => setCompanySubtitle(e.target.value)}
                      placeholder="Enter address and contact number"
                      className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs uppercase text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Sheet Title Row
                    </label>
                    <input
                      type="text"
                      value={sheetTitle}
                      onChange={(e) => setSheetTitle(e.target.value)}
                      placeholder="MEASUREMENT SHEET"
                      className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-bold uppercase text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Internal Notes (Optional, not printed on sheet)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Site measurement ref / remarks"
                      className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Work Items & Dimensions Builder */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div>
                    <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
                      2. Measurement Items (Size, Qty, Unit, Rate)
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      QTY auto-calculates as L × B/H × NO. (Use Grouped mode for items with LESS (-) or TOTAL subtotals).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addItem}
                    className="flex items-center gap-1 rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1d4ed8] cursor-pointer shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {items.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                      No measurement items added yet. Click <strong>+ Add Item</strong> above to enter work details.
                    </div>
                  ) : (
                  items.map((item, itemIdx) => {
                    const itemCalc = calculated.items[itemIdx];
                    return (
                      <div
                        key={`edit-item-${itemIdx}`}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5"
                      >
                        {/* Item Block Controls */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="grid grid-cols-12 sm:flex sm:flex-wrap items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={item.serialNumber}
                              onChange={(e) => updateItem(itemIdx, { serialNumber: e.target.value })}
                              placeholder="S.No"
                              title="Serial Number"
                              className="col-span-3 sm:w-16 h-10 rounded-lg border border-slate-300 bg-white px-2 text-center text-sm sm:text-xs font-bold text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                            />
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) => updateItem(itemIdx, { title: e.target.value })}
                              placeholder="Item Name (e.g. SLAB, PLASTER, TOWER)"
                              className="col-span-9 sm:w-64 h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:text-xs font-bold uppercase text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                            />
                            <select
                              value={item.mode}
                              onChange={(e) => {
                                const nextMode = e.target.value as "DIRECT" | "GROUPED";
                                updateItem(itemIdx, {
                                  mode: nextMode,
                                  totalLabel:
                                    nextMode === "GROUPED"
                                      ? item.totalLabel ||
                                        (item.title ? `TOTAL ${item.title}` : "TOTAL")
                                      : item.totalLabel,
                                });
                              }}
                              className="col-span-8 sm:w-auto h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm sm:text-xs font-semibold text-slate-700 focus:border-[#2563eb] focus:outline-hidden"
                            >
                              <option value="DIRECT">Direct Row Rate(s)</option>
                              <option value="GROUPED">Grouped (+ / LESS → TOTAL)</option>
                            </select>

                            <label className="col-span-4 sm:w-auto inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer sm:ml-1">
                              <input
                                type="checkbox"
                                checked={Boolean(item.addSpacerAfter)}
                                onChange={(e) =>
                                  updateItem(itemIdx, { addSpacerAfter: e.target.checked })
                                }
                                className="h-4 w-4 rounded border-slate-300 text-[#2563eb]"
                              />
                              <span className="truncate">Gap after</span>
                            </label>
                          </div>

                          <div className="flex items-center justify-end gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveItem(itemIdx, -1)}
                              disabled={itemIdx === 0}
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                              title="Move Up"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem(itemIdx, 1)}
                              disabled={itemIdx === items.length - 1}
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                              title="Move Down"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(itemIdx)}
                              className="rounded-lg p-2 text-rose-500 hover:bg-rose-100 cursor-pointer"
                              title="Remove Item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {/* Mobile Card Layout for Easy Typing */}
                        <div className="md:hidden space-y-2.5">
                          {item.rows.map((row, rowIdx) => {
                            const calcRow = itemCalc?.rows[rowIdx];
                            const hasDims =
                              (row.length !== "" && row.length !== null && row.length !== undefined) ||
                              (row.breadth !== "" && row.breadth !== null && row.breadth !== undefined);
                            return (
                              <div
                                key={`mobrow-${itemIdx}-${rowIdx}`}
                                className={`rounded-xl border p-3 space-y-2.5 ${
                                  row.operation === "LESS"
                                    ? "border-rose-200 bg-rose-50/40"
                                    : "border-slate-200 bg-white"
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <select
                                    value={row.operation}
                                    onChange={(e) => {
                                      const op = e.target.value as "ADD" | "LESS";
                                      updateSubRow(itemIdx, rowIdx, {
                                        operation: op,
                                        particular:
                                          op === "LESS" && !row.particular
                                            ? "LESS ( - )"
                                            : row.particular,
                                      });
                                    }}
                                    className={`h-10 w-18 shrink-0 rounded-lg border px-2 text-sm font-bold ${
                                      row.operation === "LESS"
                                        ? "border-rose-300 bg-rose-50 text-rose-700"
                                        : "border-emerald-300 bg-emerald-50 text-emerald-700"
                                    }`}
                                  >
                                    <option value="ADD">+ ADD</option>
                                    <option value="LESS">- LESS</option>
                                  </select>
                                  <input
                                    type="text"
                                    value={row.particular}
                                    onChange={(e) =>
                                      updateSubRow(itemIdx, rowIdx, { particular: e.target.value })
                                    }
                                    placeholder={row.operation === "LESS" ? "LESS ( - )" : "Description / Particular"}
                                    className="h-10 flex-1 min-w-0 rounded-lg border border-slate-200 px-3 text-sm uppercase text-slate-900 focus:border-[#2563eb] focus:outline-hidden"
                                  />
                                  {item.rows.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removeSubRow(itemIdx, rowIdx)}
                                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-100 shrink-0"
                                      title="Remove Row"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Length (L)</label>
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      step="any"
                                      value={row.length ?? ""}
                                      onChange={(e) => updateSubRow(itemIdx, rowIdx, { length: e.target.value })}
                                      placeholder="0"
                                      className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-center text-sm tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">B / H</label>
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      step="any"
                                      value={row.breadth ?? ""}
                                      onChange={(e) => updateSubRow(itemIdx, rowIdx, { breadth: e.target.value })}
                                      placeholder="0"
                                      className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-center text-sm tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">No.</label>
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      step="any"
                                      value={row.number ?? ""}
                                      onChange={(e) => updateSubRow(itemIdx, rowIdx, { number: e.target.value })}
                                      placeholder="1"
                                      className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-center text-sm tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Qty</label>
                                    {hasDims ? (
                                      <div className="h-10 flex items-center justify-center rounded-lg bg-slate-100 px-2 text-sm font-bold text-slate-800 tabular-nums">
                                        {formatSheetNumber(calcRow?.qty, 5)}
                                      </div>
                                    ) : (
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        step="any"
                                        value={row.manualQty ?? ""}
                                        onChange={(e) => updateSubRow(itemIdx, rowIdx, { manualQty: e.target.value })}
                                        placeholder="Qty"
                                        className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-center text-sm font-bold tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                      />
                                    )}
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Unit</label>
                                    <input
                                      type="text"
                                      list="measurement-units"
                                      value={row.unit ?? item.unit ?? "SQFT"}
                                      onChange={(e) => updateSubRow(itemIdx, rowIdx, { unit: e.target.value })}
                                      className="h-10 w-full rounded-lg border border-slate-200 px-2 text-center text-sm font-semibold uppercase focus:border-[#2563eb] focus:outline-hidden"
                                    />
                                  </div>
                                  {item.mode === "DIRECT" && (
                                    <div>
                                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Rate (₹)</label>
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        step="any"
                                        value={row.rate ?? ""}
                                        onChange={(e) => updateSubRow(itemIdx, rowIdx, { rate: e.target.value })}
                                        placeholder="0"
                                        className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-center text-sm font-semibold tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                      />
                                    </div>
                                  )}
                                </div>

                                {item.mode === "DIRECT" && (
                                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                                    <span className="font-semibold text-slate-500">Row Amount</span>
                                    <span className="text-sm font-black text-slate-900 tabular-nums">
                                      ₹{formatSheetNumber(calcRow?.amount, 2)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop Spacious Sub-rows Table */}
                        <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200 bg-white">
                          <table className="w-full text-xs">
                            <thead className="bg-slate-100 text-[10px] font-bold uppercase text-slate-600">
                              <tr>
                                <th className="px-2 py-2.5 text-center w-16">Op</th>
                                <th className="px-2 py-2.5 text-left min-w-[180px]">Particular / Description</th>
                                <th className="px-2 py-2.5 text-center w-24">Length (L)</th>
                                <th className="px-2 py-2.5 text-center w-24">B / H</th>
                                <th className="px-2 py-2.5 text-center w-20">NO.</th>
                                <th className="px-2 py-2.5 text-center w-24">QTY.</th>
                                <th className="px-2 py-2.5 text-center w-20">UNIT</th>
                                {item.mode === "DIRECT" && (
                                  <>
                                    <th className="px-2 py-2.5 text-center w-24">RATE (₹)</th>
                                    <th className="px-2 py-2.5 text-right w-28">AMOUNT</th>
                                  </>
                                )}
                                <th className="px-1.5 py-2.5 w-10"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {item.rows.map((row, rowIdx) => {
                                const calcRow = itemCalc?.rows[rowIdx];
                                const hasDims =
                                  (row.length !== "" && row.length !== null && row.length !== undefined) ||
                                  (row.breadth !== "" && row.breadth !== null && row.breadth !== undefined);
                                return (
                                  <tr
                                    key={`subrow-${itemIdx}-${rowIdx}`}
                                    className={row.operation === "LESS" ? "bg-rose-50/40" : ""}
                                  >
                                    <td className="px-1.5 py-1.5">
                                      <select
                                        value={row.operation}
                                        onChange={(e) => {
                                          const op = e.target.value as "ADD" | "LESS";
                                          updateSubRow(itemIdx, rowIdx, {
                                            operation: op,
                                            particular:
                                              op === "LESS" && !row.particular
                                                ? "LESS ( - )"
                                                : row.particular,
                                          });
                                        }}
                                        className={`h-9 w-full rounded-md border px-1.5 text-xs font-bold ${
                                          row.operation === "LESS"
                                            ? "border-rose-300 bg-rose-50 text-rose-700"
                                            : "border-slate-200 bg-white text-emerald-700"
                                        }`}
                                      >
                                        <option value="ADD">+</option>
                                        <option value="LESS">-</option>
                                      </select>
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                      <input
                                        type="text"
                                        value={row.particular}
                                        onChange={(e) =>
                                          updateSubRow(itemIdx, rowIdx, { particular: e.target.value })
                                        }
                                        placeholder={row.operation === "LESS" ? "LESS ( - )" : "Enter work / location"}
                                        className="h-9 w-full rounded-md border border-slate-200 px-2.5 text-xs uppercase text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                                      />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                      <input
                                        type="number"
                                        step="any"
                                        value={row.length ?? ""}
                                        onChange={(e) =>
                                          updateSubRow(itemIdx, rowIdx, { length: e.target.value })
                                        }
                                        placeholder="L"
                                        className="h-9 w-full rounded-md border border-slate-200 px-2 text-center text-xs tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                      />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                      <input
                                        type="number"
                                        step="any"
                                        value={row.breadth ?? ""}
                                        onChange={(e) =>
                                          updateSubRow(itemIdx, rowIdx, { breadth: e.target.value })
                                        }
                                        placeholder="B/H"
                                        className="h-9 w-full rounded-md border border-slate-200 px-2 text-center text-xs tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                      />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                      <input
                                        type="number"
                                        step="any"
                                        value={row.number ?? ""}
                                        onChange={(e) =>
                                          updateSubRow(itemIdx, rowIdx, { number: e.target.value })
                                        }
                                        placeholder="1"
                                        className="h-9 w-full rounded-md border border-slate-200 px-1.5 text-center text-xs tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                      />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                      {hasDims ? (
                                        <div className="h-9 flex items-center justify-center rounded-md bg-slate-100 px-2 text-xs font-bold text-slate-800 tabular-nums">
                                          {formatSheetNumber(calcRow?.qty, 5)}
                                        </div>
                                      ) : (
                                        <input
                                          type="number"
                                          step="any"
                                          value={row.manualQty ?? ""}
                                          onChange={(e) =>
                                            updateSubRow(itemIdx, rowIdx, {
                                              manualQty: e.target.value,
                                            })
                                          }
                                          placeholder="Qty"
                                          className="h-9 w-full rounded-md border border-slate-200 px-2 text-center text-xs font-bold tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                        />
                                      )}
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                      <input
                                        type="text"
                                        list="measurement-units"
                                        value={row.unit ?? item.unit ?? "SQFT"}
                                        onChange={(e) =>
                                          updateSubRow(itemIdx, rowIdx, { unit: e.target.value })
                                        }
                                        className="h-9 w-full rounded-md border border-slate-200 px-1.5 text-center text-xs font-semibold uppercase focus:border-[#2563eb] focus:outline-hidden"
                                      />
                                    </td>
                                    {item.mode === "DIRECT" && (
                                      <>
                                        <td className="px-1.5 py-1.5">
                                          <input
                                            type="number"
                                            step="any"
                                            value={row.rate ?? ""}
                                            onChange={(e) =>
                                              updateSubRow(itemIdx, rowIdx, { rate: e.target.value })
                                            }
                                            placeholder="Rate"
                                            className="h-9 w-full rounded-md border border-slate-200 px-2 text-center text-xs tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                                          />
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right text-xs font-bold text-slate-900 tabular-nums">
                                          {formatSheetNumber(calcRow?.amount, 2)}
                                        </td>
                                      </>
                                    )}
                                    <td className="px-1.5 py-1.5 text-center">
                                      {item.rows.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => removeSubRow(itemIdx, rowIdx)}
                                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                          title="Remove Row"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Grouped Summary Row Inputs OR Add Row controls */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => addSubRow(itemIdx, "ADD")}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="h-3 w-3 text-emerald-600" />
                              <span>Add Size Row</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => addSubRow(itemIdx, "LESS")}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                              <span>Add LESS ( - )</span>
                            </button>
                          </div>

                          {item.mode === "GROUPED" && (
                            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5">
                              <input
                                type="text"
                                value={item.totalLabel ?? ""}
                                onChange={(e) =>
                                  updateItem(itemIdx, { totalLabel: e.target.value })
                                }
                                placeholder={`TOTAL ${item.title || "ITEM"}`}
                                className="h-7 w-32 rounded border border-blue-200 bg-white px-2 text-xs font-bold uppercase text-slate-800"
                              />
                              <span className="text-[11px] font-bold text-slate-600">
                                Net Qty: {formatSheetNumber(itemCalc?.netQty, 5)}
                              </span>
                              <input
                                type="text"
                                list="measurement-units"
                                value={item.unit}
                                onChange={(e) => updateItem(itemIdx, { unit: e.target.value })}
                                className="h-7 w-16 rounded border border-blue-200 bg-white px-1 text-center text-[11px] font-bold uppercase"
                              />
                              <input
                                type="number"
                                step="any"
                                value={item.rate ?? ""}
                                onChange={(e) => updateItem(itemIdx, { rate: e.target.value })}
                                placeholder="Rate"
                                className="h-7 w-20 rounded border border-blue-200 bg-white px-1.5 text-center text-xs font-bold tabular-nums"
                              />
                              <span className="text-xs font-black text-slate-900 tabular-nums">
                                Amt: {formatSheetNumber(itemCalc?.amount, 2)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                  )}
                </div>
              </div>

              {/* Deductions / Advance / Kharcha Summary */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
                    3. Advance / Expenses (Kharcha) & Rest Amount
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => addDeduction("ADVANCE", "")}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      + ADVANCE
                    </button>
                    <button
                      type="button"
                      onClick={() => addDeduction("TOTAL KHARCHA AYEGA", "+")}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      + KHARCHA
                    </button>
                    <button
                      type="button"
                      onClick={() => addDeduction("", "+")}
                      className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-700 cursor-pointer"
                    >
                      + Custom Row
                    </button>
                  </div>
                </div>

                {deductions.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    No Advance or Expense rows added. Sheet will display TOTAL RS ={" "}
                    <strong className="text-slate-700">
                      {formatSheetNumber(calculated.totalAmount, 2)}
                    </strong>
                    .
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {deductions.map((d, idx) => (
                      <div key={`ded-edit-${idx}`} className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-2 sm:p-0 sm:bg-transparent sm:border-0">
                        <input
                          type="text"
                          value={d.label}
                          onChange={(e) => updateDeduction(idx, { label: e.target.value })}
                          placeholder="e.g. ADVANCE or TOTAL KHARCHA AYEGA"
                          className="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm sm:text-xs uppercase font-semibold text-slate-800 focus:border-[#2563eb] focus:outline-hidden"
                        />
                        <div className="flex items-center gap-2">
                          <select
                            value={d.operator}
                            onChange={(e) =>
                              updateDeduction(idx, {
                                operator: e.target.value as "" | "+" | "-",
                              })
                            }
                            className="h-10 w-20 rounded-lg border border-slate-200 bg-white px-2 text-center text-sm sm:text-xs font-bold"
                          >
                            <option value="">(none)</option>
                            <option value="+">+</option>
                            <option value="-">-</option>
                          </select>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            value={d.amount}
                            onChange={(e) => updateDeduction(idx, { amount: e.target.value })}
                            placeholder="Amount"
                            className="h-10 flex-1 sm:w-36 rounded-lg border border-slate-200 bg-white px-3 text-right text-sm sm:text-xs font-bold tabular-nums focus:border-[#2563eb] focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => removeDeduction(idx)}
                            className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Computed Totals Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-slate-900 p-4 text-white">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">TOTAL RS</p>
                    <p className="text-base sm:text-sm font-black tabular-nums">
                      ₹{formatSheetNumber(calculated.totalAmount, 2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      TOTAL ADVANCE / KHARCHA
                    </p>
                    <p className="text-base sm:text-sm font-black text-amber-400 tabular-nums">
                      ₹{formatSheetNumber(calculated.totalDeductions, 2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      REST AMOUNT
                    </p>
                    <p className="text-base sm:text-sm font-black text-emerald-400 tabular-nums">
                      ₹{formatSheetNumber(calculated.restAmount, 2)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Save Footer */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
                <Link
                  href="/measurement-sheets"
                  className="w-full sm:w-auto text-center rounded-xl border border-slate-200 bg-white px-4 py-3 sm:py-2.5 text-sm sm:text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-[#2563eb] px-6 py-3 sm:py-2.5 text-sm sm:text-xs font-bold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {saving
                      ? "Saving..."
                      : mode === "create"
                        ? "Save Measurement Sheet"
                        : "Save Changes"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Right / Full Live Format Output Preview */}
          {viewMode !== "edit" && (
            <div className={`${viewMode === "split" ? "xl:col-span-6 sticky top-4" : ""} space-y-2`}>
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Exact Measurement Sheet Output Preview
                </span>
                {selectedCustomer && (
                  <span className="text-xs font-semibold text-slate-700">
                    Client: <strong>{selectedCustomer.name}</strong>
                  </span>
                )}
              </div>
              <div className="rounded-xl border border-slate-300 bg-white p-3 sm:p-5 shadow-sm overflow-x-auto">
                <MeasurementSheetDocument sheet={livePayload} />
              </div>
            </div>
          )}
        </div>

        <datalist id="measurement-units">
          <option value="SQFT" />
          <option value="RFT" />
          <option value="CUFT" />
          <option value="SQM" />
          <option value="CUM" />
          <option value="NOS" />
          <option value="KG" />
          <option value="LS" />
        </datalist>
      </div>

      <NewCustomerModal
        isOpen={newCustomerOpen}
        onClose={() => setNewCustomerOpen(false)}
        existingCustomers={customers}
        onCustomerCreated={(created) => {
          setCustomers((prev) => [created, ...prev]);
          setCustomerId(created.id);
          setSiteId("");
        }}
      />

      <MeasurementSheetPrintModal
        sheet={printModalSheet}
        onClose={() => setPrintModalSheet(null)}
      />
    </>
  );
}
