import ExcelJS from "exceljs";

// ─── Brand Palette ────────────────────────────────────────────────────────────
const C = {
  gold:       "FFC9A227",
  goldLight:  "FFFFF3CC",
  goldMid:    "FFFFDF80",
  navy:       "FF060D1A",
  navyMid:    "FF0E1624",
  navyLight:  "FF142236",
  white:      "FFFFFFFF",
  muted:      "FF8A94A6",
  border:     "FF1E2D42",
  rowAlt:     "FF0A1220",

  // section colours (hex argb)
  site:   "FFF59E0B",
  civil:  "FF3B82F6",
  mason:  "FF8B5CF6",
  finish: "FF06B6D4",
  doors:  "FF10B981",
  mep:    "FFF43F5E",
  elec:   "FFEAB308",
  ext:    "FF64748B",
};

// ─── Style Helpers ────────────────────────────────────────────────────────────
function solidFill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb } };
}

function thinBorder(argb = C.border): ExcelJS.Borders {
  const side: ExcelJS.BorderStyle = "thin";
  const b = { style: side, color: { argb } };
  return { top: b, bottom: b, left: b, right: b, diagonal: {} };
}

function medBorder(argb = C.gold): ExcelJS.Borders {
  const b = { style: "medium" as ExcelJS.BorderStyle, color: { argb } };
  return { top: b, bottom: b, left: b, right: b, diagonal: {} };
}

function boldFont(size = 10, argb = C.white): Partial<ExcelJS.Font> {
  return { name: "Calibri", size, bold: true, color: { argb } };
}

function normalFont(size = 9.5, argb = C.white): Partial<ExcelJS.Font> {
  return { name: "Calibri", size, bold: false, color: { argb } };
}

function center(wrap = false): Partial<ExcelJS.Alignment> {
  return { horizontal: "center", vertical: "middle", wrapText: wrap };
}

function right(): Partial<ExcelJS.Alignment> {
  return { horizontal: "right", vertical: "middle" };
}

function left(wrap = false): Partial<ExcelJS.Alignment> {
  return { horizontal: "left", vertical: "middle", wrapText: wrap };
}

// Currency format — e.g. "EGP 1,234.56"
const EGP_FMT = '#,##0.00" EGP"';
const PCT_FMT = "0.00%";
const NUM_FMT = "#,##0";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface BоqItem {
  no: string;
  description: string;
  unit: string;
  qty: number;
  rate: number;
  amount: number;
  note?: string;
}

export interface BоqSection {
  id?: string;
  titleEn: string;
  titleAr?: string;
  color?: string;   // hex e.g. "#3b82f6"
  total: number;
  items: BоqItem[];
}

export interface BоqExcelProOptions {
  projectName: string;
  projectType: string;
  location: string;
  floors: string;
  areaPerFloor: string;
  standard: string;
  notes?: string;
  sections: BоqSection[];
  grandTotal: number;
  lang?: string;
  currency?: string;
}

// ─── Colour resolver ──────────────────────────────────────────────────────────
const SECTION_COLORS: Record<string, string> = {
  site: C.site, civil: C.civil, masonry: C.mason, finishes: C.finish,
  doors: C.doors, mep: C.mep, elec: C.elec, external: C.ext,
};

function sectionArgb(sec: BоqSection, idx: number): string {
  if (sec.id && SECTION_COLORS[sec.id]) return SECTION_COLORS[sec.id];
  if (sec.color) return "FF" + sec.color.replace("#", "").toUpperCase().slice(-6);
  const palette = [C.civil, C.mep, C.finish, C.mason, C.site, C.doors, C.elec, C.ext];
  return palette[idx % palette.length];
}

function lighten(argb: string): string {
  const hex = argb.slice(2);
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const mix = (v: number) => Math.min(255, Math.round(v + (255 - v) * 0.82));
  return `FF${mix(r).toString(16).padStart(2, "0")}${mix(g).toString(16).padStart(2, "0")}${mix(b).toString(16).padStart(2, "0")}`.toUpperCase();
}

// ─── MAIN EXPORT ──────────────────────────────────────────────────────────────
export async function exportBoqExcelPro(opts: BоqExcelProOptions): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "AK P-PRO™";
  wb.created = new Date();
  wb.modified = new Date();

  const currency = opts.currency ?? "EGP";
  const totalArea = parseInt(opts.floors || "1") * parseInt(opts.areaPerFloor || "100");
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-GB");
  const totalItems = opts.sections.reduce((a, s) => a + s.items.length, 0);

  // ════════════════════════════════════════════════════════════════════════════
  // SHEET 1 — COVER
  // ════════════════════════════════════════════════════════════════════════════
  const cover = wb.addWorksheet("📋 Cover", {
    properties: { tabColor: { argb: C.gold } },
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true },
  });
  cover.views = [{ showGridLines: false }];
  cover.columns = [
    { width: 3 }, { width: 28 }, { width: 32 }, { width: 3 },
  ];

  // --- Row 1: top spacer ---
  cover.getRow(1).height = 12;

  // --- Rows 2–5: Brand header ---
  cover.mergeCells("B2:C5");
  const brandCell = cover.getCell("B2");
  brandCell.value = "AK P-PRO™";
  brandCell.font = { name: "Calibri", size: 36, bold: true, color: { argb: C.gold } };
  brandCell.alignment = center(false);
  brandCell.fill = solidFill(C.navy);
  brandCell.border = medBorder(C.gold);
  cover.getRow(2).height = 28;
  cover.getRow(3).height = 28;
  cover.getRow(4).height = 28;
  cover.getRow(5).height = 28;

  // --- Row 6 sub-brand ---
  cover.getRow(6).height = 18;
  cover.mergeCells("B6:C6");
  const subBrand = cover.getCell("B6");
  subBrand.value = "AI Architectural Operating System";
  subBrand.font = { name: "Calibri", size: 11, italic: true, color: { argb: C.muted } };
  subBrand.alignment = center();
  subBrand.fill = solidFill(C.navy);

  // --- Row 7 spacer ---
  cover.getRow(7).height = 10;

  // --- Row 8: BOQ title ---
  cover.getRow(8).height = 32;
  cover.mergeCells("B8:C8");
  const boqTitle = cover.getCell("B8");
  boqTitle.value = "BILL OF QUANTITIES";
  boqTitle.font = { name: "Calibri", size: 22, bold: true, color: { argb: C.navy } };
  boqTitle.alignment = center();
  boqTitle.fill = solidFill(C.gold);
  boqTitle.border = medBorder(C.gold);

  // --- Row 9 spacer ---
  cover.getRow(9).height = 14;

  // ── Project Info block ──
  const infoRows: [string, string | number][] = [
    ["Project Name", opts.projectName || "Untitled Project"],
    ["Project Type", opts.projectType],
    ["Location", opts.location || "—"],
    ["No. of Floors", opts.floors],
    ["Area per Floor", `${opts.areaPerFloor} m²`],
    ["Total Built-up Area", `${totalArea.toLocaleString()} m²`],
    ["Engineering Standard", opts.standard],
    ["Date Issued", dateStr],
    ["Prepared By", "AK P-PRO™ AI System"],
  ];

  let r = 10;
  infoRows.forEach(([label, value], i) => {
    const row = cover.getRow(r);
    row.height = 20;
    cover.mergeCells(`B${r}:B${r}`);
    cover.mergeCells(`C${r}:C${r}`);
    const lCell = cover.getCell(`B${r}`);
    const vCell = cover.getCell(`C${r}`);
    lCell.value = label;
    lCell.font = boldFont(10, C.muted);
    lCell.fill = solidFill(i % 2 === 0 ? C.navyMid : C.navyLight);
    lCell.alignment = left();
    lCell.border = thinBorder();
    vCell.value = value;
    vCell.font = boldFont(10, C.white);
    vCell.fill = solidFill(i % 2 === 0 ? C.navyMid : C.navyLight);
    vCell.alignment = left();
    vCell.border = thinBorder();
    r++;
  });

  // ── Financial summary ──
  r++;
  cover.getRow(r).height = 16;
  cover.mergeCells(`B${r}:C${r}`);
  const finHdr = cover.getCell(`B${r}`);
  finHdr.value = "FINANCIAL SUMMARY";
  finHdr.font = boldFont(11, C.navy);
  finHdr.fill = solidFill(C.gold);
  finHdr.alignment = center();
  finHdr.border = medBorder(C.gold);
  r++;

  opts.sections.forEach((sec, i) => {
    const row = cover.getRow(r);
    row.height = 19;
    const argb = sectionArgb(sec, i);
    const lCell = cover.getCell(`B${r}`);
    const vCell = cover.getCell(`C${r}`);
    lCell.value = `${i + 1}. ${sec.titleEn}`;
    lCell.font = boldFont(9.5, C.white);
    lCell.fill = solidFill(i % 2 === 0 ? C.navyMid : C.navyLight);
    lCell.alignment = left();
    lCell.border = { ...thinBorder(), left: { style: "thick", color: { argb } } };
    vCell.value = sec.total;
    vCell.numFmt = EGP_FMT;
    vCell.font = boldFont(9.5, argb);
    vCell.fill = solidFill(i % 2 === 0 ? C.navyMid : C.navyLight);
    vCell.alignment = right();
    vCell.border = thinBorder();
    r++;
  });

  // Grand total row
  cover.getRow(r).height = 24;
  const gtL = cover.getCell(`B${r}`);
  const gtV = cover.getCell(`C${r}`);
  gtL.value = "GRAND TOTAL";
  gtL.font = boldFont(13, C.navy);
  gtL.fill = solidFill(C.gold);
  gtL.alignment = left();
  gtL.border = medBorder(C.gold);
  gtV.value = opts.grandTotal;
  gtV.numFmt = EGP_FMT;
  gtV.font = boldFont(13, C.navy);
  gtV.fill = solidFill(C.gold);
  gtV.alignment = right();
  gtV.border = medBorder(C.gold);
  r++;

  // Stats row
  r++;
  cover.getRow(r).height = 18;
  cover.mergeCells(`B${r}:C${r}`);
  const stats = cover.getCell(`B${r}`);
  stats.value = `${opts.sections.length} Sections  ·  ${totalItems} Line Items  ·  BUA: ${totalArea.toLocaleString()} m²`;
  stats.font = normalFont(9, C.muted);
  stats.alignment = center();

  // ════════════════════════════════════════════════════════════════════════════
  // SHEET 2 — FULL BOQ
  // ════════════════════════════════════════════════════════════════════════════
  const boq = wb.addWorksheet("📊 Full BOQ", {
    properties: { tabColor: { argb: C.civil } },
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });
  boq.views = [
    { state: "frozen", xSplit: 0, ySplit: 4, showGridLines: false },
  ];

  // Column definitions
  boq.columns = [
    { key: "no",   width: 7  },
    { key: "desc", width: 52 },
    { key: "unit", width: 8  },
    { key: "qty",  width: 11 },
    { key: "rate", width: 16 },
    { key: "amt",  width: 18 },
    { key: "sec",  width: 24 },
    { key: "note", width: 32 },
  ];

  // Row 1 — main title banner
  boq.mergeCells("A1:H1");
  boq.getRow(1).height = 30;
  const boqBanner = boq.getCell("A1");
  boqBanner.value = `AK P-PRO™  ·  BILL OF QUANTITIES  ·  ${opts.projectName || "Project"}`;
  boqBanner.font = boldFont(14, C.navy);
  boqBanner.fill = solidFill(C.gold);
  boqBanner.alignment = center();
  boqBanner.border = medBorder(C.gold);

  // Row 2 — project meta
  boq.mergeCells("A2:D2");
  boq.mergeCells("E2:H2");
  boq.getRow(2).height = 16;
  const metaL = boq.getCell("A2");
  const metaR = boq.getCell("E2");
  metaL.value = `Type: ${opts.projectType}  |  Location: ${opts.location || "—"}  |  Floors: ${opts.floors}  |  BUA: ${totalArea.toLocaleString()} m²`;
  metaL.font = normalFont(9, C.muted);
  metaL.fill = solidFill(C.navyMid);
  metaL.alignment = left();
  metaR.value = `Standard: ${opts.standard}  |  Date: ${dateStr}`;
  metaR.font = normalFont(9, C.muted);
  metaR.fill = solidFill(C.navyMid);
  metaR.alignment = right();

  // Row 3 — spacer
  boq.getRow(3).height = 6;
  ["A3", "B3", "C3", "D3", "E3", "F3", "G3", "H3"].forEach(addr => {
    boq.getCell(addr).fill = solidFill(C.navy);
  });

  // Row 4 — column headers
  boq.getRow(4).height = 22;
  const headers = ["No.", "Description", "Unit", "Quantity", `Rate (${currency})`, `Amount (${currency})`, "Section", "Notes / Specs"];
  const headerAligns: Array<Partial<ExcelJS.Alignment>> = [center(), left(), center(), right(), right(), right(), left(), left()];
  headers.forEach((h, i) => {
    const cell = boq.getCell(4, i + 1);
    cell.value = h;
    cell.font = boldFont(10, C.navy);
    cell.fill = solidFill(C.gold);
    cell.alignment = headerAligns[i];
    cell.border = thinBorder(C.gold);
  });

  // Auto-filter on header row
  boq.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 8 } };

  // Data rows
  let row = 5;
  let isAlt = false;

  for (let si = 0; si < opts.sections.length; si++) {
    const sec = opts.sections[si];
    const argb = sectionArgb(sec, si);
    const lightArgb = lighten(argb);
    const sectionStartRow = row;

    // Section header row
    boq.mergeCells(`A${row}:H${row}`);
    boq.getRow(row).height = 20;
    const secHdr = boq.getCell(`A${row}`);
    secHdr.value = `  ${si + 1}. ${sec.titleEn.toUpperCase()}`;
    secHdr.font = boldFont(11, C.white);
    secHdr.fill = solidFill(argb);
    secHdr.alignment = left();
    secHdr.border = { top: { style: "thick", color: { argb } }, bottom: { style: "medium", color: { argb } }, left: { style: "medium", color: { argb } }, right: { style: "medium", color: { argb } } };
    row++;
    isAlt = false;

    const itemStartRow = row;

    // Items
    for (const item of sec.items) {
      boq.getRow(row).height = 16;
      const bg = isAlt ? C.rowAlt : C.navyMid;
      const leftAccent: ExcelJS.Border = { style: "medium", color: { argb } };

      const cells: [number, string | number, string, Partial<ExcelJS.Alignment>, string][] = [
        [1, item.no, "", center(), ""],
        [2, item.description, "", left(true), ""],
        [3, item.unit, "", center(), ""],
        [4, item.qty, NUM_FMT, right(), ""],
        [5, item.rate, EGP_FMT, right(), ""],
        [6, item.amount, EGP_FMT, right(), ""],
        [7, sec.titleEn, "", left(), ""],
        [8, item.note ?? "", "", left(true), ""],
      ];

      cells.forEach(([col, val, fmt, align], ci) => {
        const cell = boq.getCell(row, col);
        cell.value = val;
        if (fmt) cell.numFmt = fmt;
        cell.font = normalFont(9.5, C.white);
        cell.fill = solidFill(bg);
        cell.alignment = align;
        cell.border = {
          top: { style: "hair", color: { argb: C.border } },
          bottom: { style: "hair", color: { argb: C.border } },
          left: ci === 0 ? leftAccent : { style: "hair", color: { argb: C.border } },
          right: { style: "hair", color: { argb: C.border } },
        };
        if (col === 2) cell.font = { ...normalFont(9.5, C.white) };
        if (col === 6) cell.font = boldFont(9.5, lightArgb);
      });
      isAlt = !isAlt;
      row++;
    }

    // Section subtotal formula row
    boq.getRow(row).height = 20;
    boq.mergeCells(`A${row}:E${row}`);
    const stLabelCell = boq.getCell(`A${row}`);
    stLabelCell.value = `Section Total — ${sec.titleEn}`;
    stLabelCell.font = boldFont(10, argb);
    stLabelCell.fill = solidFill(C.navyLight);
    stLabelCell.alignment = right();
    stLabelCell.border = { top: { style: "medium", color: { argb } }, bottom: { style: "medium", color: { argb } }, left: { style: "thin", color: { argb: C.border } }, right: { style: "thin", color: { argb: C.border } } };

    const stValCell = boq.getCell(`F${row}`);
    stValCell.value = { formula: `SUM(F${itemStartRow}:F${row - 1})` };
    stValCell.numFmt = EGP_FMT;
    stValCell.font = boldFont(11, argb);
    stValCell.fill = solidFill(C.navyLight);
    stValCell.alignment = right();
    stValCell.border = { top: { style: "medium", color: { argb } }, bottom: { style: "medium", color: { argb } }, left: { style: "medium", color: { argb } }, right: { style: "medium", color: { argb } } };

    const stG = boq.getCell(`G${row}`);
    stG.fill = solidFill(C.navyLight);
    stG.border = thinBorder();
    const stH = boq.getCell(`H${row}`);
    stH.fill = solidFill(C.navyLight);
    stH.border = thinBorder();
    row++;

    // Blank spacer
    boq.getRow(row).height = 6;
    ["A", "B", "C", "D", "E", "F", "G", "H"].forEach(col => {
      boq.getCell(`${col}${row}`).fill = solidFill(C.navy);
    });
    row++;
  }

  // Grand Total
  const grandTotalSumFormula = opts.sections.length > 0
    ? `SUM(${opts.sections.map(() => "").join(",")})` // placeholder
    : "0";

  boq.mergeCells(`A${row}:E${row}`);
  boq.getRow(row).height = 28;
  const gtLabel = boq.getCell(`A${row}`);
  gtLabel.value = "GRAND TOTAL";
  gtLabel.font = boldFont(14, C.navy);
  gtLabel.fill = solidFill(C.gold);
  gtLabel.alignment = right();
  gtLabel.border = medBorder(C.gold);

  const gtVal = boq.getCell(`F${row}`);
  gtVal.value = opts.grandTotal;
  gtVal.numFmt = EGP_FMT;
  gtVal.font = boldFont(14, C.navy);
  gtVal.fill = solidFill(C.gold);
  gtVal.alignment = right();
  gtVal.border = medBorder(C.gold);

  ["G", "H"].forEach(col => {
    const c = boq.getCell(`${col}${row}`);
    c.fill = solidFill(C.gold);
    c.border = medBorder(C.gold);
  });

  // ════════════════════════════════════════════════════════════════════════════
  // SHEETS 3…N — PER-SECTION SHEETS
  // ════════════════════════════════════════════════════════════════════════════
  for (let si = 0; si < opts.sections.length; si++) {
    const sec = opts.sections[si];
    const argb = sectionArgb(sec, si);
    const lightArgb = lighten(argb);
    const sheetName = `${si + 1}. ${sec.titleEn}`.slice(0, 31).replace(/[:\\/?*[\]]/g, "_");

    const ws = wb.addWorksheet(sheetName, {
      properties: { tabColor: { argb } },
      pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1 },
    });
    ws.views = [{ state: "frozen", xSplit: 0, ySplit: 4, showGridLines: false }];

    ws.columns = [
      { width: 8 }, { width: 55 }, { width: 9 }, { width: 12 }, { width: 17 }, { width: 19 }, { width: 32 },
    ];

    // Row 1: section title banner
    ws.mergeCells("A1:G1");
    ws.getRow(1).height = 28;
    const banner = ws.getCell("A1");
    banner.value = `${sec.titleEn.toUpperCase()}  —  Bill of Quantities`;
    banner.font = boldFont(14, C.white);
    banner.fill = solidFill(argb);
    banner.alignment = center();
    banner.border = medBorder(argb);

    // Row 2: project info
    ws.mergeCells("A2:D2");
    ws.mergeCells("E2:G2");
    ws.getRow(2).height = 15;
    const infoL = ws.getCell("A2");
    const infoR = ws.getCell("E2");
    infoL.value = `Project: ${opts.projectName || "Untitled"}  |  ${opts.projectType}  |  BUA: ${totalArea.toLocaleString()} m²`;
    infoL.font = normalFont(9, C.muted);
    infoL.fill = solidFill(C.navyMid);
    infoL.alignment = left();
    infoR.value = `Standard: ${opts.standard}  |  ${dateStr}`;
    infoR.font = normalFont(9, C.muted);
    infoR.fill = solidFill(C.navyMid);
    infoR.alignment = right();

    // Row 3: spacer
    ws.getRow(3).height = 6;
    ["A3","B3","C3","D3","E3","F3","G3"].forEach(a => { ws.getCell(a).fill = solidFill(C.navy); });

    // Row 4: column headers
    ws.getRow(4).height = 22;
    const hdrLabels = ["No.", "Description / Specification", "Unit", "Quantity", `Rate (${currency})`, `Amount (${currency})`, "Notes / Material Specs"];
    const hdrAligns: Array<Partial<ExcelJS.Alignment>> = [center(), left(), center(), right(), right(), right(), left()];
    hdrLabels.forEach((h, i) => {
      const cell = ws.getCell(4, i + 1);
      cell.value = h;
      cell.font = boldFont(10, C.white);
      cell.fill = solidFill(argb);
      cell.alignment = hdrAligns[i];
      cell.border = thinBorder(argb);
    });

    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 7 } };

    // Items
    let itemRow = 5;
    let alt = false;
    const itemStartRow = itemRow;

    for (const item of sec.items) {
      ws.getRow(itemRow).height = 15;
      const bg = alt ? C.rowAlt : C.navyMid;
      const leftB: ExcelJS.Border = { style: "medium", color: { argb } };

      const vals: [string | number, string, Partial<ExcelJS.Alignment>][] = [
        [item.no, "", center()],
        [item.description, "", left(true)],
        [item.unit, "", center()],
        [item.qty, NUM_FMT, right()],
        [item.rate, EGP_FMT, right()],
        [item.amount, EGP_FMT, right()],
        [item.note ?? "", "", left(true)],
      ];

      vals.forEach(([val, fmt, align], ci) => {
        const cell = ws.getCell(itemRow, ci + 1);
        cell.value = val;
        if (fmt) cell.numFmt = fmt;
        cell.font = ci === 5 ? boldFont(9.5, lightArgb) : normalFont(9.5, C.white);
        cell.fill = solidFill(bg);
        cell.alignment = align;
        cell.border = {
          top: { style: "hair", color: { argb: C.border } },
          bottom: { style: "hair", color: { argb: C.border } },
          left: ci === 0 ? leftB : { style: "hair", color: { argb: C.border } },
          right: { style: "hair", color: { argb: C.border } },
        };
      });
      alt = !alt;
      itemRow++;
    }

    // Section total formula row
    ws.getRow(itemRow).height = 22;
    ws.mergeCells(`A${itemRow}:E${itemRow}`);
    const totL = ws.getCell(`A${itemRow}`);
    totL.value = "SECTION TOTAL";
    totL.font = boldFont(11, C.navy);
    totL.fill = solidFill(argb);
    totL.alignment = right();
    totL.border = medBorder(argb);

    const totV = ws.getCell(`F${itemRow}`);
    totV.value = { formula: `SUM(F${itemStartRow}:F${itemRow - 1})` };
    totV.numFmt = EGP_FMT;
    totV.font = boldFont(12, C.navy);
    totV.fill = solidFill(argb);
    totV.alignment = right();
    totV.border = medBorder(argb);

    const totN = ws.getCell(`G${itemRow}`);
    totN.fill = solidFill(argb);
    totN.border = medBorder(argb);

    // Summary stats below
    itemRow += 2;
    ws.getRow(itemRow).height = 15;
    ws.mergeCells(`A${itemRow}:B${itemRow}`);
    const statItems = ws.getCell(`A${itemRow}`);
    statItems.value = `No. of Line Items: ${sec.items.length}`;
    statItems.font = normalFont(9, C.muted);
    statItems.alignment = left();

    ws.getCell(`C${itemRow}`).value = "";
    ws.mergeCells(`D${itemRow}:F${itemRow}`);
    const statArea = ws.getCell(`D${itemRow}`);
    statArea.value = `Cost per m²: ${totalArea > 0 ? (sec.total / totalArea).toFixed(2) : "—"} ${currency}/m²`;
    statArea.font = normalFont(9, C.muted);
    statArea.alignment = right();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // SHEET LAST — SUMMARY
  // ════════════════════════════════════════════════════════════════════════════
  const sumWs = wb.addWorksheet("📈 Summary", {
    properties: { tabColor: { argb: C.gold } },
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true },
  });
  sumWs.views = [{ state: "frozen", xSplit: 0, ySplit: 4, showGridLines: false }];
  sumWs.columns = [
    { width: 5 }, { width: 36 }, { width: 20 }, { width: 12 }, { width: 12 }, { width: 14 },
  ];

  // Title
  sumWs.mergeCells("A1:F1");
  sumWs.getRow(1).height = 28;
  const sumBanner = sumWs.getCell("A1");
  sumBanner.value = `BILL OF QUANTITIES — SUMMARY  ·  ${opts.projectName || "Project"}`;
  sumBanner.font = boldFont(14, C.navy);
  sumBanner.fill = solidFill(C.gold);
  sumBanner.alignment = center();
  sumBanner.border = medBorder(C.gold);

  // Sub-title
  sumWs.mergeCells("A2:F2");
  sumWs.getRow(2).height = 15;
  const sumSub = sumWs.getCell("A2");
  sumSub.value = `${opts.sections.length} Sections  ·  ${totalItems} Items  ·  BUA: ${totalArea.toLocaleString()} m²  ·  ${dateStr}`;
  sumSub.font = normalFont(9, C.muted);
  sumSub.fill = solidFill(C.navyMid);
  sumSub.alignment = center();

  // Spacer
  sumWs.getRow(3).height = 6;
  ["A","B","C","D","E","F"].forEach(c => { sumWs.getCell(`${c}3`).fill = solidFill(C.navy); });

  // Headers
  sumWs.getRow(4).height = 22;
  const sumHdrs = ["#", "Section Name", `Total (${currency})`, "% Share", "Items", `Cost/m²`];
  const sumAligns: Array<Partial<ExcelJS.Alignment>> = [center(), left(), right(), right(), center(), right()];
  sumHdrs.forEach((h, i) => {
    const cell = sumWs.getCell(4, i + 1);
    cell.value = h;
    cell.font = boldFont(10, C.navy);
    cell.fill = solidFill(C.gold);
    cell.alignment = sumAligns[i];
    cell.border = thinBorder(C.gold);
  });

  sumWs.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 6 } };

  let sr = 5;
  opts.sections.forEach((sec, i) => {
    const argb = sectionArgb(sec, i);
    const bg = i % 2 === 0 ? C.navyMid : C.navyLight;
    sumWs.getRow(sr).height = 19;

    const rowVals: [string | number, string, Partial<ExcelJS.Alignment>][] = [
      [i + 1, "", center()],
      [sec.titleEn, "", left()],
      [sec.total, EGP_FMT, right()],
      [opts.grandTotal > 0 ? sec.total / opts.grandTotal : 0, PCT_FMT, right()],
      [sec.items.length, NUM_FMT, center()],
      [totalArea > 0 ? sec.total / totalArea : 0, `#,##0.00" ${currency}/m²"`, right()],
    ];

    rowVals.forEach(([val, fmt, align], ci) => {
      const cell = sumWs.getCell(sr, ci + 1);
      cell.value = val;
      if (fmt) cell.numFmt = fmt;
      cell.font = ci === 0 ? boldFont(9.5, argb) : ci === 2 ? boldFont(9.5, argb) : normalFont(9.5, C.white);
      cell.fill = solidFill(bg);
      cell.alignment = align;
      cell.border = {
        top: { style: "hair", color: { argb: C.border } },
        bottom: { style: "hair", color: { argb: C.border } },
        left: ci === 0 ? { style: "medium", color: { argb } } : { style: "hair", color: { argb: C.border } },
        right: { style: "hair", color: { argb: C.border } },
      };
    });
    sr++;
  });

  // Grand total summary row
  sumWs.getRow(sr).height = 24;
  const gtCells = ["TOTAL", "", opts.grandTotal, 1, totalItems, totalArea > 0 ? opts.grandTotal / totalArea : 0];
  const gtFmts = ["", "", EGP_FMT, PCT_FMT, NUM_FMT, `#,##0.00" ${currency}/m²"`];
  const gtAligns: Array<Partial<ExcelJS.Alignment>> = [left(), center(), right(), right(), center(), right()];
  gtCells.forEach((val, i) => {
    const cell = sumWs.getCell(sr, i + 1);
    cell.value = val;
    if (gtFmts[i]) cell.numFmt = gtFmts[i];
    cell.font = boldFont(11, C.navy);
    cell.fill = solidFill(C.gold);
    cell.alignment = gtAligns[i];
    cell.border = medBorder(C.gold);
  });

  // ─── Print options on all sheets ─────────────────────────────────────────────
  [boq, sumWs, ...opts.sections.map((_, i) => wb.getWorksheet(`${i + 1}. ${opts.sections[i].titleEn}`.slice(0, 31).replace(/[:\\/?*[\]]/g, "_")))].forEach(ws => {
    if (!ws) return;
    ws.headerFooter = {
      oddHeader: `&L&"Calibri,Bold"&14AK P-PRO™&C&"Calibri,Regular"&10${opts.projectName || "Project"}&R&D`,
      oddFooter: `&L&"Calibri,Regular"&8AK P-PRO™ — AI Architectural Operating System&R&"Calibri,Regular"&8Page &P of &N`,
    };
    ws.pageSetup = { ...ws.pageSetup, margins: { left: 0.5, right: 0.5, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } };
  });

  // ─── SAVE ─────────────────────────────────────────────────────────────────────
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const safeName = (opts.projectName || "Project").replace(/[^a-zA-Z0-9_\- ]/g, "").trim() || "Project";
  const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `BOQ_${safeName}_${ts}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
