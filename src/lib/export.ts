import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * Export data to a downloadable CSV file with Excel-compatible UTF-8 BOM.
 */
export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
) {
  const escapeCSV = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return "";
    const str = String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvRows = [
    headers.map(escapeCSV).join(","),
    ...rows.map((r) => r.map(escapeCSV).join(",")),
  ];

  const csvString = "\uFEFF" + csvRows.join("\r\n");
  const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename.endsWith(".csv") ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export data to a true Excel (.xlsx) workbook.
 */
export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
  summaryRows?: (string | number | null | undefined)[][]
) {
  const worksheetData = [
    headers,
    ...rows.map((r) => r.map((v) => (v === null || v === undefined ? "" : v))),
    ...(summaryRows ? [[], ...summaryRows] : []),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

  // Auto-size columns reasonably
  const colWidths = headers.map((h, i) => {
    const maxLen = Math.max(
      h.length,
      ...rows.map((r) => String(r[i] ?? "").length)
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 45) };
  });
  worksheet["!cols"] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31) || "Report");

  const finalName = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  XLSX.writeFile(workbook, finalName);
}

/**
 * Export structured report data to a formatted A4 PDF file.
 */
export function exportToPDF({
  filename,
  title,
  subtitle,
  headers,
  rows,
  orientation = "landscape",
  summaryPairs,
}: {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  orientation?: "portrait" | "landscape";
  summaryPairs?: { label: string; value: string }[];
}) {
  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
  });

  // Header brand bar
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 22, "F");
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 22, doc.internal.pageSize.getWidth(), 1.5, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("DEMO ERP", 14, 10);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("Building Material Supply & Site Accounting", 14, 16);

  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, doc.internal.pageSize.getWidth() - 14, 16, {
    align: "right",
  });

  // Report Title
  doc.setTextColor(36, 40, 44);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, 33);

  let nextY = 39;
  if (subtitle) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(subtitle, 14, 38.5);
    nextY = 44;
  }

  if (summaryPairs && summaryPairs.length > 0) {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(36, 40, 44);
    const summaryText = summaryPairs.map((p) => `${p.label}: ${p.value}`).join("   |   ");
    doc.text(summaryText, 14, nextY);
    nextY += 5;
  }

  autoTable(doc, {
    startY: nextY,
    head: [headers],
    body: rows.map((r) => r.map((v) => (v === null || v === undefined ? "-" : String(v)))),
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [36, 40, 44],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const finalName = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  doc.save(finalName);
}
