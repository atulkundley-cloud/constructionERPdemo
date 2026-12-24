"use client";

import React from "react";
import {
  MeasurementSheetPayload,
  recalculateSheetData,
  formatSheetNumber,
  exportMeasurementSheetToPDF,
  exportMeasurementSheetToExcel,
} from "@/lib/measurement-sheet";
import { Printer, Download, FileSpreadsheet, X, Ruler } from "lucide-react";

interface MeasurementSheetDocumentProps {
  sheet: MeasurementSheetPayload;
  className?: string;
}

/**
 * Exact 9-column black-bordered Measurement Sheet renderer matching the uploaded format.
 */
export function MeasurementSheetDocument({ sheet, className = "" }: MeasurementSheetDocumentProps) {
  const calc = recalculateSheetData({
    items: sheet.items || [],
    deductions: sheet.deductions || [],
  });

  return (
    <div className={`bg-white text-black ${className}`}>
      <table
        className="w-full border-collapse border-2 border-black text-[12px] sm:text-[13px] leading-snug text-black bg-white"
        style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
      >
        <colgroup>
          <col style={{ width: "6%" }} />
          <col style={{ width: "24%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "6%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "9%" }} />
          <col style={{ width: "14%" }} />
        </colgroup>

        <thead>
          {/* Header Row: Company Name + Address/Phone (shown when entered) */}
          {(sheet.companyTitle || sheet.companySubtitle) && (
            <tr>
              <th
                colSpan={9}
                className="border border-black px-3 py-2 text-center font-normal bg-white"
              >
                {sheet.companyTitle && (
                  <div className="text-[16px] sm:text-[18px] font-bold uppercase tracking-wide text-black">
                    {sheet.companyTitle}
                  </div>
                )}
                {sheet.companySubtitle && (
                  <div className="text-[11px] sm:text-[12px] font-normal uppercase text-black mt-0.5">
                    {sheet.companySubtitle}
                  </div>
                )}
              </th>
            </tr>
          )}

          {/* Sheet Title Row */}
          <tr>
            <th
              colSpan={9}
              className="border-t-2 border-b-2 border-x border-black px-2 py-1 text-center text-[13px] sm:text-[14px] font-bold uppercase tracking-wide text-black bg-white"
            >
              {sheet.sheetTitle || "MEASUREMENT SHEET"}
            </th>
          </tr>

          {/* Column Headers Row */}
          <tr className="font-bold text-black bg-white">
            <th className="border border-black px-1 py-1 text-center">S.NO.</th>
            <th className="border border-black px-1.5 py-1 text-center">PARTICULAR</th>
            <th className="border border-black px-1 py-1 text-center">L</th>
            <th className="border border-black px-1 py-1 text-center">B/H</th>
            <th className="border border-black px-1 py-1 text-center">NO.</th>
            <th className="border border-black px-1 py-1 text-center">QTY.</th>
            <th className="border border-black px-1 py-1 text-center">UNIT</th>
            <th className="border border-black px-1 py-1 text-center">RATE</th>
            <th className="border border-black px-1 py-1 text-center">AMOUNT</th>
          </tr>
        </thead>

        <tbody>
          {calc.items.map((item, itemIdx) => (
            <React.Fragment key={`item-${itemIdx}`}>
              {item.rows.map((row, rowIdx) => {
                const isDash = row.particular.trim() === "-";
                return (
                  <tr key={`row-${itemIdx}-${rowIdx}`} className="bg-white">
                    <td className="border border-black px-1 py-0.5 text-center align-middle">
                      {rowIdx === 0 ? item.serialNumber : ""}
                    </td>
                    <td
                      className={`border border-black px-1.5 py-0.5 align-middle ${isDash ? "text-center" : "text-left"
                        }`}
                    >
                      {row.particular}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center align-middle tabular-nums">
                      {formatSheetNumber(row.length, 4)}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center align-middle tabular-nums">
                      {formatSheetNumber(row.breadth, 4)}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center align-middle tabular-nums">
                      {formatSheetNumber(row.number, 4)}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center align-middle tabular-nums">
                      {formatSheetNumber(row.qty, 5)}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center align-middle uppercase">
                      {row.unit}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center align-middle tabular-nums">
                      {item.mode === "DIRECT" ? formatSheetNumber(row.rate, 2) : ""}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center align-middle tabular-nums">
                      {item.mode === "DIRECT" && row.amount !== null
                        ? formatSheetNumber(row.amount, 2)
                        : ""}
                    </td>
                  </tr>
                );
              })}

              {/* Grouped Total Row (e.g. TOTAL SLAB / TOTAL PARAPEET) */}
              {item.mode === "GROUPED" && (
                <tr className="bg-white">
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                  <td className="border border-black px-1.5 py-0.5 text-left font-bold uppercase">
                    {item.totalLabel || `TOTAL ${item.title}`}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                  <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                    {formatSheetNumber(item.netQty, 5)}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center uppercase">
                    {item.unit}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                    {formatSheetNumber(item.rate, 2)}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                    {formatSheetNumber(item.amount, 2)}
                  </td>
                </tr>
              )}

              {/* Optional Blank Spacer Row matching the Excel separator between groups */}
              {item.addSpacerAfter && (
                <tr className="bg-white h-4">
                  <td className="border border-black px-1 py-0.5">&nbsp;</td>
                  <td colSpan={7} className="border-t border-b border-black px-1 py-0.5">
                    &nbsp;
                  </td>
                  <td className="border border-black px-1 py-0.5">&nbsp;</td>
                </tr>
              )}
            </React.Fragment>
          ))}

          {/* TOTAL RS Row */}
          <tr className="bg-white">
            <td className="border-t-2 border-b-2 border-x border-black px-1 py-0.5 text-center">
              &nbsp;
            </td>
            <td
              colSpan={7}
              className="border-t-2 border-b-2 border-x border-black px-2 py-0.5 text-center font-bold uppercase"
            >
              TOTAL RS
            </td>
            <td className="border-t-2 border-b-2 border-x border-black px-1.5 py-0.5 text-center tabular-nums">
              {formatSheetNumber(calc.totalAmount, 2)}
            </td>
          </tr>

          {/* Blank Spacer & Deductions / Advance / Kharcha Summary */}
          {calc.deductions.length > 0 && (
            <>
              <tr className="bg-white h-4">
                <td className="border border-black px-1 py-0.5">&nbsp;</td>
                <td colSpan={7} className="border border-black px-1 py-0.5">
                  &nbsp;
                </td>
                <td className="border border-black px-1 py-0.5">&nbsp;</td>
              </tr>

              {calc.deductions.map((d, idx) => (
                <tr key={`ded-${idx}`} className="bg-white">
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                  <td colSpan={3} className="border border-black px-1.5 py-0.5 text-left uppercase">
                    {d.label}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center font-medium">
                    {d.operator}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                    {formatSheetNumber(d.amount, 2)}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                  <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                </tr>
              ))}

              {/* Deduction Combined Total Row */}
              <tr className="bg-white">
                <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                <td className="border border-black px-1.5 py-0.5 text-left">&nbsp;</td>
                <td colSpan={3} className="border border-black px-1 py-0.5 text-center">
                  &nbsp;
                </td>
                <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                  {formatSheetNumber(calc.totalDeductions, 2)}
                </td>
                <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                <td className="border border-black px-1.5 py-0.5 text-center tabular-nums">
                  {formatSheetNumber(calc.totalDeductions, 2)}
                </td>
              </tr>

              {/* REST AMOUNT Row */}
              <tr className="bg-white">
                <td className="border border-black px-1 py-0.5 text-center">&nbsp;</td>
                <td className="border border-black px-1.5 py-0.5 text-left">&nbsp;</td>
                <td
                  colSpan={6}
                  className="border border-black px-2 py-0.5 text-center font-bold uppercase"
                >
                  REST AMOUNT
                </td>
                <td className="border border-black px-1.5 py-0.5 text-center tabular-nums">
                  {formatSheetNumber(calc.restAmount, 2)}
                </td>
              </tr>
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

interface MeasurementSheetPrintModalProps {
  sheet: MeasurementSheetPayload | null;
  onClose: () => void;
}

export function MeasurementSheetPrintModal({
  sheet,
  onClose,
}: MeasurementSheetPrintModalProps) {
  if (!sheet) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-lg shadow-md overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* Toolbar (Hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Ruler className="h-4 w-4 text-[#2563eb] shrink-0" />
            <span className="font-bold text-slate-800 text-sm truncate">
              {sheet.sheetNumber ? `${sheet.sheetNumber} • ` : ""}
              {sheet.customer?.name || "Client Measurement Sheet"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportMeasurementSheetToExcel(sheet)}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportMeasurementSheetToPDF(sheet)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1d4ed8] shadow-xs cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Sheet</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Exact Format Area */}
        <div className="printable-area flex-1 overflow-y-auto p-4 sm:p-8 bg-white">
          <MeasurementSheetDocument sheet={sheet} />
        </div>
      </div>
    </div>
  );
}
