import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable, { RowInput } from "jspdf-autotable";

export type RowOperation = "ADD" | "LESS";
export type ItemMode = "DIRECT" | "GROUPED";
export type DeductionOperator = "" | "+" | "-";

export interface SheetRowInput {
  id?: string;
  sortOrder?: number;
  operation: RowOperation;
  particular: string;
  length?: number | string | null;
  breadth?: number | string | null;
  number?: number | string | null;
  manualQty?: number | string | null;
  qty?: number;
  unit?: string;
  rate?: number | string | null;
  amount?: number | null;
}

export interface SheetItemInput {
  id?: string;
  sortOrder?: number;
  serialNumber: string;
  title: string;
  mode: ItemMode;
  totalLabel?: string | null;
  unit: string;
  rate?: number | string | null;
  netQty?: number;
  amount?: number;
  addSpacerAfter?: boolean;
  rows: SheetRowInput[];
}

export interface SheetDeductionInput {
  id?: string;
  sortOrder?: number;
  label: string;
  operator: DeductionOperator;
  amount: number | string;
}

export interface MeasurementSheetPayload {
  id?: string;
  sheetNumber?: string;
  sheetDate?: string | Date;
  customerId: string;
  siteId?: string | null;
  companyTitle: string;
  companySubtitle: string;
  sheetTitle: string;
  notes?: string | null;
  items: SheetItemInput[];
  deductions: SheetDeductionInput[];
  totalAmount?: number;
  totalDeductions?: number;
  restAmount?: number;
  customer?: { id: string; name: string; mobile?: string | null; address?: string | null } | null;
  site?: { id: string; siteNumber?: string; siteCode?: string; siteName?: string } | null;
}

export function roundQty(value: number | string | null | undefined): number {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100000) / 100000;
}

export function roundMoney(value: number | string | null | undefined): number {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function toOptionalNum(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Formats numbers cleanly without commas or forced trailing zeros, matching Excel/sheet output:
 * e.g. 2703.32, 2589.284, 2977676.6, 212.97286, 244918.79, 140850, 3583945.39
 */
export function formatSheetNumber(
  value: number | string | null | undefined,
  maxDecimals = 5
): string {
  const num = toOptionalNum(value);
  if (num === null) return "";
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round((num + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? "0" : rounded.toString();
}

export function computeRowQty(row: SheetRowInput): number {
  const L = toOptionalNum(row.length);
  const BH = toOptionalNum(row.breadth);
  const NO = toOptionalNum(row.number);
  const manual = toOptionalNum(row.manualQty);

  if (L !== null && BH !== null) {
    return roundQty(L * BH * (NO ?? 1));
  }
  if (L !== null) {
    return roundQty(L * (NO ?? 1));
  }
  if (BH !== null) {
    return roundQty(BH * (NO ?? 1));
  }
  if (manual !== null) {
    return roundQty(manual * (NO ?? 1));
  }
  if (NO !== null) {
    return roundQty(NO);
  }
  return 0;
}

export function recalculateSheetData(input: {
  items: SheetItemInput[];
  deductions: SheetDeductionInput[];
}) {
  const calculatedItems = (input.items || []).map((item, itemIdx) => {
    const mode: ItemMode = item.mode === "GROUPED" ? "GROUPED" : "DIRECT";
    const itemUnit = (item.unit || "SQFT").trim().toUpperCase() || "SQFT";
    const groupRate = toOptionalNum(item.rate);

    let addSum = 0;
    let lessSum = 0;
    let directAmountSum = 0;

    const calculatedRows = (item.rows || []).map((row, rowIdx) => {
      const operation: RowOperation = row.operation === "LESS" ? "LESS" : "ADD";
      const qty = computeRowQty(row);
      const rowUnit = (row.unit || itemUnit).trim().toUpperCase() || itemUnit;

      if (operation === "LESS") {
        lessSum += qty;
      } else {
        addSum += qty;
      }

      if (mode === "GROUPED") {
        return {
          sortOrder: rowIdx,
          operation,
          particular:
            row.particular !== undefined && row.particular !== null
              ? String(row.particular)
              : operation === "LESS"
                ? "LESS ( - )"
                : "-",
          length: toOptionalNum(row.length),
          breadth: toOptionalNum(row.breadth),
          number: toOptionalNum(row.number),
          manualQty: toOptionalNum(row.manualQty),
          qty,
          unit: rowUnit,
          rate: null as number | null,
          amount: null as number | null,
        };
      }

      const rowRate = toOptionalNum(row.rate) ?? groupRate;
      const signedQty = operation === "LESS" ? -qty : qty;
      const rowAmount = rowRate !== null ? roundMoney(signedQty * rowRate) : null;
      if (rowAmount !== null) {
        directAmountSum += rowAmount;
      }

      return {
        sortOrder: rowIdx,
        operation,
        particular: String(row.particular ?? ""),
        length: toOptionalNum(row.length),
        breadth: toOptionalNum(row.breadth),
        number: toOptionalNum(row.number),
        manualQty: toOptionalNum(row.manualQty),
        qty,
        unit: rowUnit,
        rate: rowRate,
        amount: rowAmount,
      };
    });

    const netQty = roundQty(addSum - lessSum);
    const itemAmount =
      mode === "GROUPED"
        ? groupRate !== null
          ? roundMoney(netQty * groupRate)
          : 0
        : roundMoney(directAmountSum);

    const trimmedTitle = String(item.title || "").trim();
    const totalLabel =
      mode === "GROUPED"
        ? String(item.totalLabel || (trimmedTitle ? `TOTAL ${trimmedTitle}` : "TOTAL"))
        : item.totalLabel || null;

    return {
      sortOrder: itemIdx,
      serialNumber: String(item.serialNumber ?? ""),
      title: trimmedTitle || String(calculatedRows[0]?.particular || ""),
      mode,
      totalLabel,
      unit: itemUnit,
      rate: mode === "GROUPED" ? groupRate : null,
      netQty,
      amount: itemAmount,
      addSpacerAfter: Boolean(item.addSpacerAfter),
      rows: calculatedRows,
    };
  });

  const totalAmount = roundMoney(
    calculatedItems.reduce((sum, item) => sum + (item.amount || 0), 0)
  );

  const calculatedDeductions = (input.deductions || []).map((d, idx) => {
    const operator: DeductionOperator =
      d.operator === "+" ? "+" : d.operator === "-" ? "-" : "";
    const amount = roundMoney(toOptionalNum(d.amount) ?? 0);
    return {
      sortOrder: idx,
      label: String(d.label || "").trim(),
      operator,
      amount,
    };
  });

  const totalDeductions = roundMoney(
    calculatedDeductions.reduce(
      (sum, d) => sum + (d.operator === "-" ? -d.amount : d.amount),
      0
    )
  );

  const restAmount = roundMoney(totalAmount - totalDeductions);

  return {
    items: calculatedItems,
    deductions: calculatedDeductions,
    totalAmount,
    totalDeductions,
    restAmount,
  };
}

/**
 * Sample template matching the uploaded DEMO Measurement Sheet format.
 * Used only when Admin clicks "Load Sample Format" in the UI editor.
 */
export const SAMPLE_MEASUREMENT_TEMPLATE: {
  companyTitle: string;
  companySubtitle: string;
  sheetTitle: string;
  items: SheetItemInput[];
  deductions: SheetDeductionInput[];
} = {
  companyTitle: "DEMO",
  companySubtitle: "100 Business Park, Ring Road Phase 2, Pune - +91 90000 12345",
  sheetTitle: "MEASUREMENT SHEET",
  items: [
    {
      serialNumber: "1",
      title: "SLAB",
      mode: "GROUPED",
      totalLabel: "TOTAL SLAB",
      unit: "SQFT",
      rate: 1150,
      addSpacerAfter: true,
      rows: [
        {
          operation: "ADD",
          particular: "SLAB",
          length: 67.583,
          breadth: 20,
          number: 2,
          unit: "SQFT",
        },
        {
          operation: "LESS",
          particular: "LESS ( - )",
          length: 13.416,
          breadth: 8.5,
          number: "",
          unit: "SQFT",
        },
      ],
    },
    {
      serialNumber: "2",
      title: "TOWER",
      mode: "DIRECT",
      unit: "SQFT",
      addSpacerAfter: false,
      rows: [
        {
          operation: "ADD",
          particular: "TOWER",
          length: 13.667,
          breadth: 15.583,
          number: "",
          unit: "SQFT",
          rate: 1150,
        },
      ],
    },
    {
      serialNumber: "3",
      title: "PARAPEET",
      mode: "GROUPED",
      totalLabel: "TOTAL PARAPEET",
      unit: "SQFT",
      rate: 225,
      addSpacerAfter: false,
      rows: [
        {
          operation: "ADD",
          particular: "PARAPEET",
          length: 162,
          breadth: 3.5,
          number: "",
          unit: "SQFT",
        },
        {
          operation: "ADD",
          particular: "-",
          length: 59,
          breadth: 1,
          number: "",
          unit: "SQFT",
        },
      ],
    },
    {
      serialNumber: "4",
      title: "NAALI",
      mode: "DIRECT",
      unit: "SQFT",
      addSpacerAfter: false,
      rows: [
        {
          operation: "ADD",
          particular: "NAALI",
          length: 40,
          breadth: 1.5,
          number: "",
          unit: "SQFT",
          rate: 225,
        },
      ],
    },
    {
      serialNumber: "5",
      title: "SEPTIC TANK",
      mode: "DIRECT",
      unit: "SQFT",
      addSpacerAfter: false,
      rows: [
        {
          operation: "ADD",
          particular: "SEPTIC TANK",
          length: 10,
          breadth: 9,
          number: "",
          unit: "SQFT",
          rate: 825,
        },
      ],
    },
    {
      serialNumber: "6",
      title: "EXTRA PLINTH WORK",
      mode: "DIRECT",
      unit: "SQFT",
      addSpacerAfter: false,
      rows: [
        {
          operation: "ADD",
          particular: "EXTRA PLINTH",
          length: 65,
          breadth: 2,
          number: 3,
          unit: "SQFT",
          rate: 225,
        },
        {
          operation: "ADD",
          particular: "WORK",
          length: 20,
          breadth: 2,
          number: 5,
          unit: "SQFT",
          rate: 225,
        },
      ],
    },
  ],
  deductions: [
    { label: "ADVANCE", operator: "", amount: 2400000 },
    { label: "TOTAL KHARCHA AYEGA", operator: "+", amount: 366705 },
  ],
};

/**
 * Generates an exact-format A4 black-bordered PDF matching the uploaded spreadsheet layout.
 */
export function exportMeasurementSheetToPDF(sheet: MeasurementSheetPayload) {
  const calc = recalculateSheetData({
    items: sheet.items || [],
    deductions: sheet.deductions || [],
  });

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const body: RowInput[] = [];

  // Header Rows (only include company header when entered)
  if (sheet.companyTitle || sheet.companySubtitle) {
    const headerLines = [sheet.companyTitle, sheet.companySubtitle].filter(Boolean).join("\n");
    body.push([
      {
        content: headerLines,
        colSpan: 9,
        styles: {
          halign: "center",
          valign: "middle",
          fontStyle: "bold",
          fontSize: 11,
          cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        },
      },
    ]);
  }

  body.push([
    {
      content: sheet.sheetTitle || "MEASUREMENT SHEET",
      colSpan: 9,
      styles: {
        halign: "center",
        valign: "middle",
        fontStyle: "bold",
        fontSize: 10,
        cellPadding: 1.8,
      },
    },
  ]);

  // Column Header Row
  body.push(
    ["S.NO.", "PARTICULAR", "L", "B/H", "NO.", "QTY.", "UNIT", "RATE", "AMOUNT"].map((h) => ({
      content: h,
      styles: {
        halign: "center",
        valign: "middle",
        fontStyle: "bold",
        fontSize: 8.5,
      },
    }))
  );

  // Item Rows
  calc.items.forEach((item) => {
    item.rows.forEach((row, rIdx) => {
      const isCenteredDash = row.particular.trim() === "-";
      body.push([
        {
          content: rIdx === 0 ? item.serialNumber : "",
          styles: { halign: "center" },
        },
        {
          content: row.particular,
          styles: { halign: isCenteredDash ? "center" : "left" },
        },
        {
          content: formatSheetNumber(row.length, 4),
          styles: { halign: "center" },
        },
        {
          content: formatSheetNumber(row.breadth, 4),
          styles: { halign: "center" },
        },
        {
          content: formatSheetNumber(row.number, 4),
          styles: { halign: "center" },
        },
        {
          content: formatSheetNumber(row.qty, 5),
          styles: { halign: "center" },
        },
        {
          content: row.unit || "",
          styles: { halign: "center" },
        },
        {
          content: item.mode === "DIRECT" ? formatSheetNumber(row.rate, 2) : "",
          styles: { halign: "center" },
        },
        {
          content:
            item.mode === "DIRECT" && row.amount !== null
              ? formatSheetNumber(row.amount, 2)
              : "",
          styles: { halign: "center" },
        },
      ]);
    });

    if (item.mode === "GROUPED") {
      body.push([
        { content: "", styles: { halign: "center" } },
        {
          content: item.totalLabel || `TOTAL ${item.title}`,
          styles: { halign: "left", fontStyle: "bold" },
        },
        { content: "", styles: { halign: "center" } },
        { content: "", styles: { halign: "center" } },
        { content: "", styles: { halign: "center" } },
        {
          content: formatSheetNumber(item.netQty, 5),
          styles: { halign: "center" },
        },
        {
          content: item.unit || "",
          styles: { halign: "center" },
        },
        {
          content: formatSheetNumber(item.rate, 2),
          styles: { halign: "center" },
        },
        {
          content: formatSheetNumber(item.amount, 2),
          styles: { halign: "center" },
        },
      ]);
    }

    if (item.addSpacerAfter) {
      body.push([
        { content: "", styles: { minCellHeight: 4.5, cellPadding: 0.5 } },
        {
          content: "",
          colSpan: 7,
          styles: { minCellHeight: 4.5, cellPadding: 0.5 },
        },
        { content: "", styles: { minCellHeight: 4.5, cellPadding: 0.5 } },
      ]);
    }
  });

  // TOTAL RS Row
  body.push([
    { content: "", styles: { halign: "center" } },
    {
      content: "TOTAL RS",
      colSpan: 7,
      styles: { halign: "center", fontStyle: "bold" },
    },
    {
      content: formatSheetNumber(calc.totalAmount, 2),
      styles: { halign: "center" },
    },
  ]);

  // Blank Separator Row before Deductions
  if (calc.deductions.length > 0) {
    body.push([
      { content: "", styles: { minCellHeight: 4.5, cellPadding: 0.5 } },
      { content: "", colSpan: 7, styles: { minCellHeight: 4.5, cellPadding: 0.5 } },
      { content: "", styles: { minCellHeight: 4.5, cellPadding: 0.5 } },
    ]);

    calc.deductions.forEach((d) => {
      body.push([
        { content: "", styles: { halign: "center" } },
        {
          content: d.label,
          colSpan: 3,
          styles: { halign: "left" },
        },
        {
          content: d.operator || "",
          styles: { halign: "center" },
        },
        {
          content: formatSheetNumber(d.amount, 2),
          styles: { halign: "center" },
        },
        { content: "", styles: { halign: "center" } },
        { content: "", styles: { halign: "center" } },
        { content: "", styles: { halign: "center" } },
      ]);
    });

    // Deductions Total Row
    body.push([
      { content: "", styles: { halign: "center" } },
      { content: "", styles: { halign: "left" } },
      { content: "", colSpan: 3, styles: { halign: "center" } },
      {
        content: formatSheetNumber(calc.totalDeductions, 2),
        styles: { halign: "center" },
      },
      { content: "", styles: { halign: "center" } },
      { content: "", styles: { halign: "center" } },
      {
        content: formatSheetNumber(calc.totalDeductions, 2),
        styles: { halign: "center" },
      },
    ]);

    // REST AMOUNT Row
    body.push([
      { content: "", styles: { halign: "center" } },
      { content: "", styles: { halign: "left" } },
      {
        content: "REST AMOUNT",
        colSpan: 6,
        styles: { halign: "center", fontStyle: "bold" },
      },
      {
        content: formatSheetNumber(calc.restAmount, 2),
        styles: { halign: "center" },
      },
    ]);
  }

  autoTable(doc, {
    startY: 12,
    margin: { left: 10, right: 10 },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      fillColor: [255, 255, 255],
      cellPadding: { top: 1.5, bottom: 1.5, left: 2, right: 2 },
      valign: "middle",
    },
    columnStyles: {
      0: { cellWidth: 12 }, // S.NO.
      1: { cellWidth: 43 }, // PARTICULAR
      2: { cellWidth: 19 }, // L
      3: { cellWidth: 19 }, // B/H
      4: { cellWidth: 12 }, // NO.
      5: { cellWidth: 27 }, // QTY.
      6: { cellWidth: 16 }, // UNIT
      7: { cellWidth: 17 }, // RATE
      8: { cellWidth: 25 }, // AMOUNT (sum = 190mm = A4 210mm - 20mm margins)
    },
    body,
    didParseCell: (data) => {
      // Custom crisp bold header first row
      if (data.row.index === 0) {
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  const safeClient = (sheet.customer?.name || "Client").replace(/[^a-z0-9_-]+/gi, "_");
  const safeNo = (sheet.sheetNumber || "Measurement_Sheet").replace(/[^a-z0-9_-]+/gi, "_");
  doc.save(`${safeClient}_${safeNo}.pdf`);
}

/**
 * Generates an Excel (.xlsx) workbook replicating the exact 9-column sheet layout & merges.
 */
export function exportMeasurementSheetToExcel(sheet: MeasurementSheetPayload) {
  const calc = recalculateSheetData({
    items: sheet.items || [],
    deductions: sheet.deductions || [],
  });

  const rows: (string | number)[][] = [];
  const merges: XLSX.Range[] = [];

  // Header Rows (only include company header when entered)
  if (sheet.companyTitle) {
    const r = rows.length;
    rows.push([sheet.companyTitle, "", "", "", "", "", "", "", ""]);
    merges.push({ s: { r, c: 0 }, e: { r, c: 8 } });
  }
  if (sheet.companySubtitle) {
    const r = rows.length;
    rows.push([sheet.companySubtitle, "", "", "", "", "", "", "", ""]);
    merges.push({ s: { r, c: 0 }, e: { r, c: 8 } });
  }

  // Sheet Title Row
  const titleRowIdx = rows.length;
  rows.push([sheet.sheetTitle || "MEASUREMENT SHEET", "", "", "", "", "", "", "", ""]);
  merges.push({ s: { r: titleRowIdx, c: 0 }, e: { r: titleRowIdx, c: 8 } });

  // Column Headers
  rows.push(["S.NO.", "PARTICULAR", "L", "B/H", "NO.", "QTY.", "UNIT", "RATE", "AMOUNT"]);

  calc.items.forEach((item) => {
    item.rows.forEach((row, idx) => {
      rows.push([
        idx === 0 ? item.serialNumber : "",
        row.particular,
        row.length ?? "",
        row.breadth ?? "",
        row.number ?? "",
        row.qty,
        row.unit || "",
        item.mode === "DIRECT" ? (row.rate ?? "") : "",
        item.mode === "DIRECT" ? (row.amount ?? "") : "",
      ]);
    });

    if (item.mode === "GROUPED") {
      rows.push([
        "",
        item.totalLabel || `TOTAL ${item.title}`,
        "",
        "",
        "",
        item.netQty,
        item.unit || "",
        item.rate ?? "",
        item.amount,
      ]);
    }

    if (item.addSpacerAfter) {
      const rIdx = rows.length;
      rows.push(["", "", "", "", "", "", "", "", ""]);
      merges.push({ s: { r: rIdx, c: 1 }, e: { r: rIdx, c: 7 } });
    }
  });

  // TOTAL RS
  const totalRsRow = rows.length;
  rows.push(["", "TOTAL RS", "", "", "", "", "", "", calc.totalAmount]);
  merges.push({ s: { r: totalRsRow, c: 1 }, e: { r: totalRsRow, c: 7 } });

  if (calc.deductions.length > 0) {
    const spacerRow = rows.length;
    rows.push(["", "", "", "", "", "", "", "", ""]);
    merges.push({ s: { r: spacerRow, c: 1 }, e: { r: spacerRow, c: 7 } });

    calc.deductions.forEach((d) => {
      const rIdx = rows.length;
      rows.push(["", d.label, "", "", d.operator || "", d.amount, "", "", ""]);
      merges.push({ s: { r: rIdx, c: 1 }, e: { r: rIdx, c: 3 } });
    });

    const dedTotalRow = rows.length;
    rows.push(["", "", "", "", "", calc.totalDeductions, "", "", calc.totalDeductions]);
    merges.push({ s: { r: dedTotalRow, c: 2 }, e: { r: dedTotalRow, c: 4 } });

    const restRow = rows.length;
    rows.push(["", "", "REST AMOUNT", "", "", "", "", "", calc.restAmount]);
    merges.push({ s: { r: restRow, c: 2 }, e: { r: restRow, c: 7 } });
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!merges"] = merges;
  ws["!cols"] = [
    { wch: 7 },  // S.NO.
    { wch: 24 }, // PARTICULAR
    { wch: 11 }, // L
    { wch: 11 }, // B/H
    { wch: 7 },  // NO.
    { wch: 15 }, // QTY.
    { wch: 9 },  // UNIT
    { wch: 10 }, // RATE
    { wch: 15 }, // AMOUNT
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Measurement Sheet");
  const safeClient = (sheet.customer?.name || "Client").replace(/[^a-z0-9_-]+/gi, "_");
  const safeNo = (sheet.sheetNumber || "Measurement_Sheet").replace(/[^a-z0-9_-]+/gi, "_");
  XLSX.writeFile(wb, `${safeClient}_${safeNo}.xlsx`);
}
