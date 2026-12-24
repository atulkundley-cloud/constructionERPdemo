"use client";

import React, { useState, useEffect } from "react";
import AppLayout from "@/components/layout/AppLayout";
import DataTable, { Column } from "@/components/ui/DataTable";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatINR, getStockStatus } from "@/lib/format";
import { exportToPDF, exportToExcel, pdfINR } from "@/lib/export";
import { Boxes, RefreshCw, Download, FileSpreadsheet, Printer } from "lucide-react";

export default function StockPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [company, setCompany] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchStock = async () => {
    setLoading(true);
    try {
      const [prodRes, compRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/company"),
      ]);
      const json = await prodRes.json();
      const compJson = await compRes.json();
      if (json.success) setProducts(json.data);
      if (compJson.success) setCompany(compJson.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStock();
  }, []);

  const totalStockValuation = products.reduce(
    (acc, p) => acc + p.currentStock * p.purchasePrice,
    0
  );
  const lowStockCount = products.filter((p) => p.currentStock <= p.minStockLevel).length;
  const totalQty = products.reduce((acc, p) => acc + Number(p.currentStock || 0), 0);

  const handleExportPDF = () => {
    exportToPDF({
      filename: `Stock_Valuation_Report_${new Date().toISOString().slice(0, 10)}`,
      title: "Stock & Inventory Valuation Report",
      subtitle: "Current warehouse quantities, purchase cost rates, reorder thresholds & total valuation",
      company,
      periodLabel: `As of ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`,
      orientation: "landscape",
      summaryPairs: [
        { label: "Total Material SKUs", value: String(products.length) },
        { label: "Total Units In Hand", value: String(totalQty) },
        { label: "Low Stock Items", value: String(lowStockCount) },
        { label: "Total Valuation", value: pdfINR(totalStockValuation) },
      ],
      headers: ["SKU", "Product / Material", "Category", "Unit", "Purchase Cost", "Current Qty", "Min Alert", "Stock Value", "Status"],
      rows: products.map((p) => [
        p.sku,
        p.name,
        p.category?.name || "General",
        p.unit?.code || "PCS",
        pdfINR(p.purchasePrice),
        p.currentStock,
        p.minStockLevel,
        pdfINR(p.currentStock * p.purchasePrice),
        getStockStatus(p.currentStock, p.minStockLevel).label,
      ]),
      footerRow: ["TOTAL", `${products.length} Materials`, "", "", "", totalQty, "", pdfINR(totalStockValuation), ""],
      showSignatory: true,
    });
  };

  const handleExportExcel = () => {
    exportToExcel(
      `Stock_Valuation_${new Date().toISOString().slice(0, 10)}`,
      "Stock Valuation",
      ["SKU", "Material", "Category", "Unit", "Purchase Cost", "Current Qty", "Min Stock", "Total Value", "Status"],
      products.map((p) => [
        p.sku,
        p.name,
        p.category?.name || "General",
        p.unit?.code || "PCS",
        p.purchasePrice,
        p.currentStock,
        p.minStockLevel,
        p.currentStock * p.purchasePrice,
        getStockStatus(p.currentStock, p.minStockLevel).label,
      ])
    );
  };

  const columns: Column<any>[] = [
    {
      header: "Product / Material",
      accessorKey: "name",
      sortable: true,
      cell: (row) => (
        <div>
          <span className="font-bold text-slate-900 block">{row.name}</span>
          <span className="text-[10px] text-slate-400 font-mono">
            SKU: {row.sku} • {row.category?.name || "General"}
          </span>
        </div>
      ),
    },
    {
      header: "Unit",
      cell: (row) => (
        <span className="font-bold text-slate-700 uppercase text-xs">
          {row.unit?.code || "PCS"}
        </span>
      ),
    },
    {
      header: "Purchase Cost (₹)",
      accessorKey: "purchasePrice",
      sortable: true,
      className: "text-right",
      cell: (row) => (
        <span className="font-mono text-xs text-slate-600">
          {formatINR(row.purchasePrice)}
        </span>
      ),
    },
    {
      header: "Current Quantity",
      accessorKey: "currentStock",
      sortable: true,
      className: "text-right",
      cell: (row) => (
        <span className="font-bold font-mono text-slate-900 text-xs">
          {row.currentStock} {row.unit?.code}
        </span>
      ),
    },
    {
      header: "Min Stock Alert",
      accessorKey: "minStockLevel",
      className: "text-right",
      cell: (row) => (
        <span className="text-xs text-slate-500 font-mono">
          {row.minStockLevel} {row.unit?.code}
        </span>
      ),
    },
    {
      header: "Total Stock Value (₹)",
      className: "text-right",
      cell: (row) => (
        <span className="font-bold font-mono text-slate-900 text-xs">
          {formatINR(row.currentStock * row.purchasePrice)}
        </span>
      ),
    },
    {
      header: "Inventory Status",
      cell: (row) => {
        const s = getStockStatus(row.currentStock, row.minStockLevel);
        return <StatusBadge status={s.label} variant={s.variant} size="sm" />;
      },
    },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
              <Boxes className="h-6 w-6 text-purple-600" />
              <span>Current Stock & Valuation</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Live valuation and inventory count across all central yards and godowns
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-right">
              <p className="text-[10px] uppercase font-bold text-slate-400">Total Stock Value</p>
              <p className="text-sm font-black text-blue-700 font-mono">
                {formatINR(totalStockValuation)}
              </p>
            </div>
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel</span>
            </button>
            <button
              onClick={handleExportPDF}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              onClick={fetchStock}
              disabled={loading}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-blue-600" : ""}`} />
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={products}
          searchKey="name"
          searchPlaceholder="Search material stock..."
          pageSize={12}
        />
      </div>
    </AppLayout>
  );
}
