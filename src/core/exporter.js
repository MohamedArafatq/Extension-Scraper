const ExcelJS = require("exceljs");
const fs = require("fs");
const path = require("path");
const { generatePlatformSku } = require("./sku");

const ARABIC_HEADERS = [
  "الرقم المسلسل (SKU)",
  "اسم ووصف المنتج (Title)",
  "سعر العرض (Promo)",
  "السعر الأصلي (Original)",
  "نسبة الخصم",
  "حالة المخزن",
  "رابط المنتج لايف"
];

const COLUMN_DEFS = [
  { key: "sku", width: 22 },
  { key: "title", width: 55 },
  { key: "price", width: 20 },
  { key: "compare_price", width: 20 },
  { key: "discount", width: 15 },
  { key: "stock", width: 18 },
  { key: "url", width: 55 }
];

const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "E2E8F0" } };
const THIN_GRAY = { style: "thin", color: { argb: "CBD5E1" } };
const GRID_BORDER = { top: THIN_GRAY, bottom: THIN_GRAY, left: THIN_GRAY, right: THIN_GRAY };

function resolveCurrency(currency) {
  return String(currency || "EGP").toUpperCase() === "USD" ? "USD" : "EGP";
}

function getPriceFormats(currency) {
  return resolveCurrency(currency) === "USD"
    ? { promo: '"$"#,##0.00', original: '"$"#,##0.00' }
    : { promo: '#,##0.00 "ج.م."', original: '#,##0.00 "ج.م."' };
}

function applyHeaderStyle(cell) {
  cell.font = { name: "Segoe UI", bold: true, size: 11, color: { argb: "1E293B" } };
  cell.alignment = { vertical: "middle", horizontal: "center" };
  cell.fill = HEADER_FILL;
  cell.border = {
    top: { style: "thin", color: { argb: "94A3B8" } },
    bottom: { style: "medium", color: { argb: "64748B" } },
    left: { style: "thin", color: { argb: "94A3B8" } },
    right: { style: "thin", color: { argb: "94A3B8" } }
  };
}

function applyDataCellStyle(cell, key, currency) {
  const formats = getPriceFormats(currency);

  cell.font = { name: "Segoe UI", size: 10, color: { argb: "334155" } };
  cell.alignment = { vertical: "middle", horizontal: "left" };
  cell.border = GRID_BORDER;

  if (key === "price" && typeof cell.value === "number") {
    cell.numFmt = formats.promo;
    cell.alignment = { vertical: "middle", horizontal: "right" };
    cell.font = { name: "Segoe UI", bold: true, size: 10, color: { argb: "15803D" } };
  }

  if (key === "compare_price" && typeof cell.value === "number") {
    cell.numFmt = formats.original;
    cell.alignment = { vertical: "middle", horizontal: "right" };
    cell.font = { name: "Segoe UI", size: 10, color: { argb: "64748B" } };
  }

  if (key === "discount" && typeof cell.value === "number") {
    cell.numFmt = "0%";
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.font = { name: "Segoe UI", bold: true, size: 10, color: { argb: "B91C1C" } };
  }

  if (key === "sku") {
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.font = { name: "Segoe UI", bold: true, size: 9, color: { argb: "0F1E36" } };
  }

  if (key === "stock") {
    cell.alignment = { vertical: "middle", horizontal: "center" };
  }

  if (key === "url") {
    cell.font = { name: "Segoe UI", size: 9, color: { argb: "2563EB" }, underline: "single" };
  }
}

function buildRowData(p, index, site, catalog) {
  const curPrice = Number(p.price) || 0;
  const oldPrice = Number(p.compare_price) || 0;
  const normDiscount = Number(p.discount_percent) || 0;

  return {
    sku: generatePlatformSku(p, index, site, catalog),
    title: p.title || "Competitor Commodity Item",
    price: curPrice,
    compare_price: oldPrice > 0 ? oldPrice : "-",
    discount: normDiscount > 0 ? normDiscount / 100 : 0,
    stock: p.stock_status ? "متوفر بالمخزن" : "غير متوفر",
    url: p.product_url || "-"
  };
}

function buildReportFilename(site, catalog, currency) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const siteLabel = (site || "report").charAt(0).toUpperCase() + (site || "report").slice(1);
  const cur = resolveCurrency(currency);
  return `${siteLabel}_${catalog || "all"}_${cur}_Report_${dateStr}.xlsx`;
}

function setDownloadHeaders(res, site, catalog, currency) {
  const filename = buildReportFilename(site, catalog, currency);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
}

function trackColumnWidth(widths, colIndex, value) {
  const len = value != null ? String(value).length : 0;
  const minWidth = COLUMN_DEFS[colIndex]?.width || 14;
  widths[colIndex] = Math.max(widths[colIndex] || minWidth, len + 4, minWidth);
}

async function streamPremiumExcel(products, site, catalog, res, currency = "EGP") {
  setDownloadHeaders(res, site, catalog, currency);

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: true,
    useSharedStrings: true
  });

  const worksheet = workbook.addWorksheet("Matrix Reconciled Report", {
    views: [{ showGridLines: true }]
  });

  worksheet.columns = COLUMN_DEFS.map(def => ({ ...def }));
  const columnWidths = COLUMN_DEFS.map(def => def.width);

  const headerRow = worksheet.getRow(4);
  headerRow.height = 28;
  ARABIC_HEADERS.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    applyHeaderStyle(cell);
    trackColumnWidth(columnWidths, idx, label);
  });
  headerRow.commit();

  products.forEach((p, index) => {
    const rowData = buildRowData(p, index, site, catalog);
    const values = [
      rowData.sku,
      rowData.title,
      rowData.price,
      rowData.compare_price,
      rowData.discount,
      rowData.stock,
      rowData.url
    ];

    values.forEach((val, idx) => trackColumnWidth(columnWidths, idx, val));

    const row = worksheet.addRow(values);
    row.height = 26;
    row.eachCell((cell, colNumber) => {
      const key = COLUMN_DEFS[colNumber - 1]?.key;
      applyDataCellStyle(cell, key, currency);
    });
    row.commit();
  });

  worksheet.columns.forEach((column, idx) => {
    column.width = columnWidths[idx] || COLUMN_DEFS[idx]?.width || 14;
  });

  await workbook.commit();
}

function buildPremiumWorksheet(workbook, products, site, catalog, currency = "EGP") {
  const worksheet = workbook.addWorksheet("Matrix Reconciled Report");
  worksheet.views = [{ rightToLeft: false, showGridLines: true }];
  worksheet.columns = COLUMN_DEFS;

  const headerRow = worksheet.getRow(4);
  headerRow.height = 28;
  ARABIC_HEADERS.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    applyHeaderStyle(cell);
  });

  products.forEach((p, index) => {
    const rowData = buildRowData(p, index, site, catalog);
    const row = worksheet.addRow([
      rowData.sku,
      rowData.title,
      rowData.price,
      rowData.compare_price,
      rowData.discount,
      rowData.stock,
      rowData.url
    ]);
    row.height = 26;
    row.eachCell((cell, colNumber) => {
      const key = COLUMN_DEFS[colNumber - 1]?.key;
      applyDataCellStyle(cell, key, currency);
    });
  });

  worksheet.columns.forEach(column => {
    const def = COLUMN_DEFS.find(c => c.key === column.key);
    let maxLen = def?.width || 14;
    column.eachCell({ includeEmpty: false }, cell => {
      const len = cell.value ? String(cell.value).length : 0;
      if (len > maxLen) maxLen = len;
    });
    column.width = maxLen + 4;
  });

  return worksheet;
}

async function exportExcel(data, filePath, site = "homzmart", catalog = "all", currency = "EGP") {
  if (!data || !data.length) return;

  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  const workbook = new ExcelJS.Workbook();
  buildPremiumWorksheet(workbook, data, site, catalog, currency);
  await workbook.xlsx.writeFile(filePath);
  console.log(`Excel saved with corporate format: ${filePath}`);
}

module.exports = {
  exportExcel,
  streamPremiumExcel,
  buildReportFilename,
  buildPremiumWorksheet,
  resolveCurrency,
  getPriceFormats
};
