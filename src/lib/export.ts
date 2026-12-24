import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * Sanitize text for jsPDF built-in Helvetica (which cannot render the ₹ glyph).
 */
export function pdfSafeText(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === "") return "-";
  return String(val)
    .replace(/₹/g, "Rs. ")
    .replace(/\u2014/g, "-")
    .replace(/\u2013/g, "-")
    .replace(/\u2022/g, "|")
    .replace(/\u00a0/g, " ");
}

/**
 * Format Indian currency safely for PDF documents (uses "Rs." instead of ₹).
 */
export function pdfINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) return "Rs. 0.00";
  return `Rs. ${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

export interface PDFCompanyMeta {
  name?: string;
  legalName?: string;
  gstin?: string;
  address?: string;
  phone?: string;
}

export interface PDFSection {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  /** Column indices that should be right-aligned (numeric/currency) */
  rightAlignCols?: number[];
  /** Optional footer/total row styled bold */
  footerRow?: (string | number | null | undefined)[];
  /** Start this section on a fresh page */
  pageBreakBefore?: boolean;
}

function drawExecutiveHeader(
  doc: jsPDF,
  {
    title,
    subtitle,
    company,
    periodLabel,
  }: {
    title: string;
    subtitle?: string;
    company?: PDFCompanyMeta;
    periodLabel?: string;
  }
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const brandName = pdfSafeText(company?.legalName || company?.name || "DEMO ERP");

  // Top dark slate band with blue accent rule
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 24, "F");
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 24, pageW, 1.4, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.text(brandName.toUpperCase(), 14, 10.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(203, 213, 225);
  const metaParts = [
    company?.gstin ? `GSTIN: ${company.gstin}` : "",
    company?.address ? pdfSafeText(company.address) : "Construction Management System",
    company?.phone ? `Ph: ${company.phone}` : "",
  ].filter(Boolean);
  doc.text(metaParts.join("  |  "), 14, 16.5, { maxWidth: pageW - 95 });

  // Right side stamp
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("OFFICIAL REPORT", pageW - 14, 10.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Generated: ${new Date().toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`,
    pageW - 14,
    16.5,
    { align: "right" }
  );

  // Report title block
  let y = 33.5;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13.5);
  doc.text(pdfSafeText(title), 14, y);

  if (periodLabel) {
    doc.setFontSize(8.2);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(37, 99, 235);
    doc.text(pdfSafeText(periodLabel), pageW - 14, y, { align: "right" });
  }

  y += 5;
  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.4);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafeText(subtitle), 14, y);
    y += 5.5;
  }

  return y + 1.5;
}

function drawSummaryCards(
  doc: jsPDF,
  summaryPairs: { label: string; value: string }[],
  startY: number
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const usableW = pageW - 28;
  const count = Math.min(summaryPairs.length, 4);
  const gap = 3.5;
  const cardW = (usableW - gap * (count - 1)) / count;
  const cardH = 15;

  summaryPairs.slice(0, 4).forEach((pair, i) => {
    const x = 14 + i * (cardW + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, startY, cardW, cardH, 1.5, 1.5, "FD");

    // Subtle top accent
    doc.setFillColor(37, 99, 235);
    doc.rect(x, startY, 1.1, cardH, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafeText(pair.label).toUpperCase(), x + 3.5, startY + 5);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafeText(pair.value), x + 3.5, startY + 11.2, { maxWidth: cardW - 6 });
  });

  return startY + cardH + 6;
}

function drawRunningFooters(doc: jsPDF, footerNote?: string) {
  const pageCount = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(14, pageH - 10, pageW - 14, pageH - 10);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafeText(footerNote || "Computer-generated business report. No signature required unless stamped."),
      14,
      pageH - 5.8
    );
    doc.setFont("helvetica", "bold");
    doc.setTextColor(71, 85, 105);
    doc.text(`Page ${i} of ${pageCount}`, pageW - 14, pageH - 5.8, { align: "right" });
  }
}

function detectNumericCols(headers: string[], rows: (string | number | null | undefined)[][]): number[] {
  const rightCols: number[] = [];
  const kw = /amount|value|tax|gst|cgst|sgst|igst|cess|total|qty|quantity|balance|payable|paid|rate|price|cost|cash|upi|bank|cheque|debit|credit|opening|closing/i;
  headers.forEach((h, i) => {
    if (kw.test(h)) {
      rightCols.push(i);
    } else if (rows.length > 0) {
      const sample = rows.slice(0, 5).map((r) => r[i]).filter((v) => v !== null && v !== undefined && v !== "");
      if (sample.length > 0 && sample.every((v) => typeof v === "number" || /^-?(Rs\.\s*|₹)?[\d,]+(\.\d+)?%?$/.test(String(v).trim()))) {
        rightCols.push(i);
      }
    }
  });
  return rightCols;
}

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

  const colWidths = headers.map((h, i) => {
    const maxLen = Math.max(h.length, ...rows.map((r) => String(r[i] ?? "").length));
    return { wch: Math.min(Math.max(maxLen + 3, 12), 45) };
  });
  worksheet["!cols"] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31) || "Report");

  const finalName = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  XLSX.writeFile(workbook, finalName);
}

/**
 * Export a single structured table to a crisp, executive A4 PDF.
 */
export function exportToPDF({
  filename,
  title,
  subtitle,
  headers,
  rows,
  orientation = "landscape",
  summaryPairs,
  company,
  periodLabel,
  footerRow,
  showSignatory = false,
}: {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  orientation?: "portrait" | "landscape";
  summaryPairs?: { label: string; value: string }[];
  company?: PDFCompanyMeta;
  periodLabel?: string;
  footerRow?: (string | number | null | undefined)[];
  showSignatory?: boolean;
}) {
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4" });
  let nextY = drawExecutiveHeader(doc, { title, subtitle, company, periodLabel });

  if (summaryPairs && summaryPairs.length > 0) {
    nextY = drawSummaryCards(doc, summaryPairs, nextY);
  }

  const rightCols = detectNumericCols(headers, rows);
  const columnStyles: Record<number, any> = {};
  rightCols.forEach((idx) => {
    columnStyles[idx] = { halign: "right" };
  });

  autoTable(doc, {
    startY: nextY,
    head: [headers.map((h) => pdfSafeText(h))],
    body: rows.map((r) => r.map((v) => pdfSafeText(v))),
    ...(footerRow ? { foot: [footerRow.map((v) => pdfSafeText(v))] } : {}),
    theme: "grid",
    styles: {
      fontSize: 7.4,
      cellPadding: { top: 2.3, right: 2.5, bottom: 2.3, left: 2.5 },
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: "middle",
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.1,
      lineColor: [15, 23, 42],
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: "bold",
      fontSize: 7.5,
      lineColor: [148, 163, 184],
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    margin: { left: 14, right: 14, bottom: 15 },
    showHead: "everyPage",
  });

  if (showSignatory) {
    const finalY = (doc as any).lastAutoTable?.finalY || nextY;
    const pageH = doc.internal.pageSize.getHeight();
    const pageW = doc.internal.pageSize.getWidth();
    let sigY = finalY + 14;
    if (sigY > pageH - 28) {
      doc.addPage();
      sigY = 26;
    }
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(pageW - 68, sigY + 10, pageW - 14, sigY + 10);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text("Authorized Signatory", pageW - 14, sigY + 14.5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(`For ${pdfSafeText(company?.legalName || company?.name || "DEMO ERP")}`, pageW - 14, sigY, { align: "right" });
  }

  drawRunningFooters(doc);
  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

/**
 * Export a multi-section CA-grade A4 PDF pack (ideal for GSTR-1 & GSTR-3B).
 */
export function exportMultiSectionPDF({
  filename,
  title,
  subtitle,
  company,
  periodLabel,
  summaryPairs,
  sections,
  orientation = "landscape",
  footerNote,
}: {
  filename: string;
  title: string;
  subtitle?: string;
  company?: PDFCompanyMeta;
  periodLabel?: string;
  summaryPairs?: { label: string; value: string }[];
  sections: PDFSection[];
  orientation?: "portrait" | "landscape";
  footerNote?: string;
}) {
  const doc = new jsPDF({ orientation, unit: "mm", format: "a4" });
  const pageH = doc.internal.pageSize.getHeight();
  const pageW = doc.internal.pageSize.getWidth();

  let cursorY = drawExecutiveHeader(doc, { title, subtitle, company, periodLabel });
  if (summaryPairs && summaryPairs.length > 0) {
    cursorY = drawSummaryCards(doc, summaryPairs, cursorY);
  }

  for (const sec of sections) {
    if (sec.pageBreakBefore || cursorY > pageH - 42) {
      doc.addPage();
      cursorY = 16;
    }

    // Section heading with blue left bar
    doc.setFillColor(37, 99, 235);
    doc.rect(14, cursorY, 1.4, 5.4, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafeText(sec.title), 17.5, cursorY + 4.3);
    cursorY += 6.5;

    if (sec.subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.4);
      doc.setTextColor(100, 116, 139);
      doc.text(pdfSafeText(sec.subtitle), 17.5, cursorY + 1);
      cursorY += 4;
    }

    const bodyRows =
      sec.rows.length > 0
        ? sec.rows.map((r) => r.map((v) => pdfSafeText(v)))
        : [[`No records for this section in the selected period.`, ...Array(Math.max(0, sec.headers.length - 1)).fill("")]];

    const rightCols = sec.rightAlignCols ?? detectNumericCols(sec.headers, sec.rows);
    const columnStyles: Record<number, any> = {};
    rightCols.forEach((idx) => {
      columnStyles[idx] = { halign: "right" };
    });

    autoTable(doc, {
      startY: cursorY,
      head: [sec.headers.map((h) => pdfSafeText(h))],
      body: bodyRows,
      ...(sec.footerRow ? { foot: [sec.footerRow.map((v) => pdfSafeText(v))] } : {}),
      theme: "grid",
      styles: {
        fontSize: 7.1,
        cellPadding: { top: 2.1, right: 2.2, bottom: 2.1, left: 2.2 },
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: "middle",
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 6.9,
        lineColor: [15, 23, 42],
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: "bold",
        fontSize: 7.2,
        lineColor: [148, 163, 184],
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles,
      margin: { left: 14, right: 14, bottom: 15 },
      showHead: "everyPage",
    });

    cursorY = ((doc as any).lastAutoTable?.finalY || cursorY) + 8;
  }

  // Authorized Signatory block
  if (cursorY > pageH - 30) {
    doc.addPage();
    cursorY = 24;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(`For ${pdfSafeText(company?.legalName || company?.name || "DEMO ERP")}`, pageW - 14, cursorY + 2, { align: "right" });
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.line(pageW - 68, cursorY + 13, pageW - 14, cursorY + 13);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text("Authorized Signatory / CA Verification", pageW - 14, cursorY + 17.5, { align: "right" });

  drawRunningFooters(doc, footerNote);
  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
