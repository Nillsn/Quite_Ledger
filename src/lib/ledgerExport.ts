import type { CustomerLedgerResult } from "@/lib/customerService";
import { getTodayISODate } from "@/lib/alerts";
import { downloadFile, type FileDownloadResult } from "@/lib/fileDownload";
import { formatCurrency, formatDisplayDate } from "@/lib/utils";
import type { Customer, Shop } from "@/types";

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "customer"
  );
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  // Prevent spreadsheet formula injection and wrap special characters per RFC 4180
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatDateRangeLabel(startDate?: string, endDate?: string): string {
  const start = startDate?.trim();
  const end = endDate?.trim();
  if (start && end) {
    return `${formatDisplayDate(start)} - ${formatDisplayDate(end)}`;
  }
  if (start) {
    return `From ${formatDisplayDate(start)}`;
  }
  if (end) {
    return `Up to ${formatDisplayDate(end)}`;
  }
  return "All Dates";
}

function formatAmountNumber(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Exports the filtered customer ledger statement to a downloadable `.csv` file.
 */
export async function exportLedgerCsv(params: {
  shop: Shop;
  customer: Customer;
  ledger: CustomerLedgerResult;
  startDate?: string;
  endDate?: string;
}): Promise<FileDownloadResult> {
  const { shop, customer, ledger, startDate, endDate } = params;
  const currency = shop.currency || "BDT";
  const lines: string[] = [];

  lines.push([escapeCsvCell("Shop"), escapeCsvCell(shop.name)].join(","));
  lines.push(
    [escapeCsvCell("Customer"), escapeCsvCell(customer.name)].join(",")
  );
  if (customer.phone) {
    lines.push([escapeCsvCell("Phone"), escapeCsvCell(customer.phone)].join(","));
  }
  if (customer.address) {
    lines.push(
      [escapeCsvCell("Address"), escapeCsvCell(customer.address)].join(",")
    );
  }
  lines.push(
    [
      escapeCsvCell("Date Range"),
      escapeCsvCell(formatDateRangeLabel(startDate, endDate)),
    ].join(",")
  );
  lines.push(
    [escapeCsvCell("Currency"), escapeCsvCell(currency)].join(",")
  );
  lines.push("");

  lines.push(
    [
      "Date",
      "Particulars / Items",
      `Debit (Billed) [${currency}]`,
      `Credit (Paid) [${currency}]`,
      `Running Balance [${currency}]`,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  if (ledger.hasOpeningBalance) {
    lines.push(
      [
        startDate || "",
        "Opening Balance (prior transactions)",
        "0",
        "0",
        ledger.openingBalance.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  for (const row of ledger.rows) {
    lines.push(
      [
        row.date,
        row.particulars,
        row.debit > 0 ? row.debit.toFixed(2) : "0",
        row.credit > 0 ? row.credit.toFixed(2) : "0",
        row.runningBalance.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  lines.push(
    [
      "",
      "Total / Closing Balance",
      ledger.periodDebit.toFixed(2),
      ledger.periodCredit.toFixed(2),
      ledger.closingBalance.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const filename = `ledger-${slugifyFilename(customer.name)}-${getTodayISODate()}.csv`;

  return downloadFile({
    filename,
    data: csvContent,
    mimeType: "text/csv;charset=utf-8;",
    shareTitle: `${customer.name} Ledger CSV`,
  });
}

interface LoadedLogoAsset {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Converts a shop logo (`logoBase64` / `logoUrl`, including WebP) into a PNG data URL
 * compatible with `jsPDF.addImage`.
 */
async function loadShopLogoAsPng(
  shop: Shop
): Promise<LoadedLogoAsset | null> {
  const src = shop.logoBase64 || shop.logoUrl;
  if (!src) return null;

  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      try {
        const w = Math.max(1, img.naturalWidth || 128);
        const h = Math.max(1, img.naturalHeight || 128);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: canvas.toDataURL("image/png"),
          width: w,
          height: h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates and downloads a formatted PDF Ledger Statement using `jspdf` + `jspdf-autotable`,
 * including the Shop Logo, Shop Name, Customer Info, Date Range, and full ledger table.
 */
export async function exportLedgerPdf(params: {
  shop: Shop;
  customer: Customer;
  ledger: CustomerLedgerResult;
  startDate?: string;
  endDate?: string;
}): Promise<FileDownloadResult> {
  const { shop, customer, ledger, startDate, endDate } = params;
  const currency = shop.currency || "BDT";

  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    loadShopLogoAsPng(shop),
  ]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  let cursorY = 14;

  // --- Top Brand Accent Bar (Emerald + Deep Slate) ---
  doc.setFillColor(5, 150, 105); // #059669
  doc.rect(0, 0, pageWidth * 0.65, 2.2, "F");
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(pageWidth * 0.65, 0, pageWidth * 0.35, 2.2, "F");

  // --- Header: Shop Logo + Shop Name + Statement Title ---
  const logoBoxSize = 16;
  let textStartX = marginX;

  if (logo) {
    const ratio = Math.min(logoBoxSize / logo.width, logoBoxSize / logo.height);
    const drawW = logo.width * ratio;
    const drawH = logo.height * ratio;
    const offsetY = cursorY + (logoBoxSize - drawH) / 2;
    doc.addImage(logo.dataUrl, "PNG", marginX, offsetY, drawW, drawH);
    textStartX = marginX + logoBoxSize + 4;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(shop.name || "Shop", textStartX, cursorY + 5.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105); // slate-600
  const shopSubparts = [shop.phone, shop.address].filter(Boolean);
  if (shopSubparts.length > 0) {
    doc.text(shopSubparts.join("  |  "), textStartX, cursorY + 11);
  } else {
    doc.text("Customer Account Ledger", textStartX, cursorY + 11);
  }

  // Right-aligned statement title & date range
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(5, 150, 105); // emerald-600
  doc.text("LEDGER STATEMENT", pageWidth - marginX, cursorY + 5.5, {
    align: "right",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(
    `Period: ${formatDateRangeLabel(startDate, endDate)}`,
    pageWidth - marginX,
    cursorY + 10.5,
    { align: "right" }
  );
  doc.text(
    `Generated: ${formatDisplayDate(getTodayISODate())}`,
    pageWidth - marginX,
    cursorY + 15,
    { align: "right" }
  );

  cursorY += 20;

  // Divider line
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 6;

  // --- Customer Info & Summary Box ---
  const infoBoxHeight = 25;
  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(
    marginX,
    cursorY,
    pageWidth - marginX * 2,
    infoBoxHeight,
    2,
    2,
    "FD"
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("CUSTOMER", marginX + 4, cursorY + 5.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(customer.name, marginX + 4, cursorY + 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const contactLine = [
    customer.phone ? `Phone: ${customer.phone}` : null,
    customer.email ? `Email: ${customer.email}` : null,
  ]
    .filter(Boolean)
    .join("   |   ");
  doc.text(
    contactLine || "No phone/email on file",
    marginX + 4,
    cursorY + 16
  );

  if (customer.address) {
    doc.text(
      `Address: ${customer.address}`.slice(0, 75),
      marginX + 4,
      cursorY + 21
    );
  }

  // Right side summary inside info box
  const summaryRightX = pageWidth - marginX - 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Period Billed: ${formatCurrency(ledger.periodDebit, currency)}`,
    summaryRightX,
    cursorY + 7,
    { align: "right" }
  );
  doc.text(
    `Period Paid: ${formatCurrency(ledger.periodCredit, currency)}`,
    summaryRightX,
    cursorY + 12.5,
    { align: "right" }
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(
    ledger.closingBalance > 0 ? 190 : 5,
    ledger.closingBalance > 0 ? 18 : 150,
    ledger.closingBalance > 0 ? 60 : 105
  );
  doc.text(
    `Closing Balance: ${formatCurrency(ledger.closingBalance, currency)}`,
    summaryRightX,
    cursorY + 19.5,
    { align: "right" }
  );

  cursorY += infoBoxHeight + 6;

  // --- Ledger Table Rows ---
  type TableRowCell = string | { content: string; styles?: Record<string, unknown> };
  const bodyRows: TableRowCell[][] = [];

  if (ledger.hasOpeningBalance) {
    bodyRows.push([
      startDate ? formatDisplayDate(startDate) : "—",
      {
        content: "Opening Balance (prior transactions)",
        styles: { fontStyle: "italic", textColor: [71, 85, 105] },
      },
      "—",
      "—",
      {
        content: formatAmountNumber(ledger.openingBalance),
        styles: { fontStyle: "bold" },
      },
    ]);
  }

  for (const row of ledger.rows) {
    bodyRows.push([
      formatDisplayDate(row.date),
      row.particulars,
      row.debit > 0 ? formatAmountNumber(row.debit) : "—",
      row.credit > 0 ? formatAmountNumber(row.credit) : "—",
      formatAmountNumber(row.runningBalance),
    ]);
  }

  if (bodyRows.length === 0) {
    bodyRows.push([
      "—",
      "No ledger entries recorded in the selected date range.",
      "—",
      "—",
      formatAmountNumber(ledger.closingBalance),
    ]);
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [
      [
        "Date",
        "Particulars / Items",
        `Debit (${currency})`,
        `Credit (${currency})`,
        `Balance (${currency})`,
      ],
    ],
    body: bodyRows,
    foot: [
      [
        "",
        "Period Totals / Closing Balance",
        formatAmountNumber(ledger.periodDebit),
        formatAmountNumber(ledger.periodCredit),
        formatAmountNumber(ledger.closingBalance),
      ],
    ],
    theme: "grid",
    headStyles: {
      fillColor: [5, 150, 105], // emerald-600
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
      cellPadding: 2.8,
    },
    bodyStyles: {
      fontSize: 8.2,
      textColor: [30, 41, 59],
      cellPadding: 2.5,
      valign: "top",
    },
    footStyles: {
      fillColor: [241, 245, 249], // slate-100
      textColor: [15, 23, 42],
      fontStyle: "bold",
      fontSize: 8.5,
      cellPadding: 2.8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: "auto" },
      2: { cellWidth: 26, halign: "right" },
      3: { cellWidth: 26, halign: "right" },
      4: { cellWidth: 28, halign: "right", fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.section === "head" || data.section === "foot") {
        if (data.column.index >= 2) {
          data.cell.styles.halign = "right";
        }
      }
    },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const currentPage = doc.getCurrentPageInfo().pageNumber;
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `${shop.name} — Customer Statement (${customer.name}) · Powered by QuiteLedger`,
        marginX,
        pageHeight - 8
      );
      doc.text(
        `Page ${currentPage} of ${pageCount}`,
        pageWidth - marginX,
        pageHeight - 8,
        { align: "right" }
      );
    },
  });

  const filename = `statement-${slugifyFilename(customer.name)}-${getTodayISODate()}.pdf`;
  const pdfBlob = doc.output("blob");

  return downloadFile({
    filename,
    data: pdfBlob,
    mimeType: "application/pdf",
    shareTitle: `${customer.name} Ledger Statement`,
  });
}
