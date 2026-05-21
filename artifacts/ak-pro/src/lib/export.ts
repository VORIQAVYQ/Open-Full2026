import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const BRAND_GOLD: [number, number, number] = [201, 162, 39];
const BRAND_DARK: [number, number, number] = [6, 13, 26];
const TEXT_LIGHT: [number, number, number] = [220, 225, 235];
const TEXT_MUTED: [number, number, number] = [130, 140, 155];

// ─── Excel ────────────────────────────────────────────────────────────────────

export interface ExcelSheet {
  name: string;
  headers: string[];
  rows: (string | number)[][];
  colWidths?: number[];
}

export function exportExcel(sheets: ExcelSheet[], filename: string) {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const data = [sheet.headers, ...sheet.rows];
    const ws = XLSX.utils.aoa_to_sheet(data);
    if (sheet.colWidths) {
      ws["!cols"] = sheet.colWidths.map(w => ({ wch: w }));
    }
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : filename + ".xlsx");
}

// ─── PDF Helpers ──────────────────────────────────────────────────────────────

function addHeader(doc: jsPDF, title: string, subtitle?: string) {
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(...BRAND_DARK);
  doc.rect(0, 0, pageW, 28, "F");

  doc.setFillColor(...BRAND_GOLD);
  doc.rect(0, 0, 3, 28, "F");

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BRAND_GOLD);
  doc.text("AK P-PRO\u2122", 10, 11);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...TEXT_MUTED);
  doc.text("AI Architectural Operating System", 10, 18);

  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...TEXT_LIGHT);
  doc.text(title, pageW / 2, 11, { align: "center" });

  if (subtitle) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...TEXT_MUTED);
    doc.text(subtitle, pageW / 2, 18, { align: "center" });
  }

  doc.setFontSize(8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(new Date().toLocaleDateString("en-GB"), pageW - 10, 18, { align: "right" });

  return 35;
}

function addFooter(doc: jsPDF) {
  const pageCount = (doc as any).internal.pages.length - 1;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFillColor(...BRAND_DARK);
    doc.rect(0, pageH - 12, pageW, 12, "F");
    doc.setFontSize(7);
    doc.setTextColor(...TEXT_MUTED);
    doc.text("AK P-PRO\u2122 \u2014 AI Architectural Operating System", 10, pageH - 4);
    doc.text(`Page ${i} of ${pageCount}`, pageW - 10, pageH - 4, { align: "right" });
  }
}

function addSectionLabel(doc: jsPDF, label: string, y: number): number {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(20, 28, 48);
  doc.rect(10, y, pageW - 20, 8, "F");
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BRAND_GOLD);
  doc.text(label.toUpperCase(), 14, y + 5.5);
  return y + 12;
}

// ─── PDF: BOQ ─────────────────────────────────────────────────────────────────

export interface BoqPDFOptions {
  projectName: string;
  projectType: string;
  location: string;
  floors: string;
  areaPerFloor: string;
  standard: string;
  sections: Array<{
    titleEn: string;
    titleAr: string;
    color: string;
    total: number;
    items: Array<{
      no: string;
      description: string;
      unit: string;
      qty: number;
      rate: number;
      amount: number;
    }>;
  }>;
  grandTotal: number;
  lang: string;
}

export function exportBoqPDF(opts: BoqPDFOptions) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  let y = addHeader(doc, "Bill of Quantities", opts.projectName || "Project BOQ");

  y = addSectionLabel(doc, "Project Information", y);
  const infoRows = [
    ["Project Name", opts.projectName || "—"],
    ["Project Type", opts.projectType],
    ["Location", opts.location || "—"],
    ["No. of Floors", opts.floors],
    ["Area per Floor", `${opts.areaPerFloor} m²`],
    ["Total Built-up Area", `${parseInt(opts.floors || "1") * parseInt(opts.areaPerFloor || "100")} m²`],
    ["Engineering Standard", opts.standard],
    ["Generated", new Date().toLocaleDateString("en-GB")],
  ];
  autoTable(doc, {
    startY: y,
    head: [],
    body: infoRows,
    theme: "plain",
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: TEXT_LIGHT as [number, number, number] },
    columnStyles: {
      0: { fontStyle: "bold", textColor: TEXT_MUTED as [number, number, number], cellWidth: 55 },
      1: { textColor: TEXT_LIGHT as [number, number, number] },
    },
    margin: { left: 10, right: 10 },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  for (const sec of opts.sections) {
    const secTitle = opts.lang === "ar" ? sec.titleAr : sec.titleEn;
    if (y > 240) { doc.addPage(); y = addHeader(doc, "Bill of Quantities", opts.projectName); }
    y = addSectionLabel(doc, secTitle, y);

    autoTable(doc, {
      startY: y,
      head: [["No.", "Description", "Unit", "Qty", "Rate (EGP)", "Amount (EGP)"]],
      body: [
        ...sec.items.map(it => [
          it.no,
          it.description,
          it.unit,
          it.qty.toLocaleString(),
          it.rate.toLocaleString("en-US", { minimumFractionDigits: 2 }),
          it.amount.toLocaleString("en-US", { minimumFractionDigits: 2 }),
        ]),
        ["", "Section Total", "", "", "", sec.total.toLocaleString("en-US", { minimumFractionDigits: 2 })],
      ],
      theme: "grid",
      headStyles: { fillColor: [20, 28, 48], textColor: TEXT_MUTED as [number, number, number], fontSize: 7.5, fontStyle: "bold" },
      bodyStyles: { fontSize: 7.5, textColor: TEXT_LIGHT as [number, number, number], fillColor: [10, 18, 36] },
      alternateRowStyles: { fillColor: [14, 22, 42] },
      columnStyles: {
        0: { cellWidth: 14, fontStyle: "bold", textColor: BRAND_GOLD as [number, number, number] },
        1: { cellWidth: "auto" },
        2: { cellWidth: 16, halign: "center" },
        3: { cellWidth: 18, halign: "right" },
        4: { cellWidth: 26, halign: "right" },
        5: { cellWidth: 28, halign: "right", fontStyle: "bold" },
      },
      willDrawCell: (data: any) => {
        if (data.row.index === sec.items.length && data.section === "body") {
          doc.setFillColor(20, 28, 48);
        }
      },
      margin: { left: 10, right: 10 },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  if (y > 250) { doc.addPage(); y = addHeader(doc, "Bill of Quantities", opts.projectName); }
  doc.setFillColor(...BRAND_GOLD);
  doc.rect(10, y, pageW - 20, 12, "F");
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...BRAND_DARK);
  doc.text("GRAND TOTAL", 14, y + 8);
  doc.text(`EGP ${opts.grandTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}`, pageW - 14, y + 8, { align: "right" });

  addFooter(doc);
  doc.save(`BOQ_${opts.projectName || "Project"}_${Date.now()}.pdf`);
}

// ─── PDF: Structural ──────────────────────────────────────────────────────────

export interface StructuralPDFOptions {
  moduleName: string;
  params: Array<{ label: string; value: string; unit: string }>;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
}

export function exportStructuralPDF(opts: StructuralPDFOptions) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const maxWidth = pageW - margin * 2;
  let y = addHeader(doc, "Structural Engineering Report", opts.moduleName);

  y = addSectionLabel(doc, "Design Parameters", y);
  autoTable(doc, {
    startY: y,
    head: [["Parameter", "Value"]],
    body: opts.params.map(p => [p.label, `${p.value}${p.unit ? " " + p.unit : ""}`]),
    theme: "grid",
    headStyles: { fillColor: [20, 28, 48], textColor: TEXT_MUTED as [number, number, number], fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: TEXT_LIGHT as [number, number, number], fillColor: [10, 18, 36] },
    alternateRowStyles: { fillColor: [14, 22, 42] },
    columnStyles: {
      0: { fontStyle: "bold", textColor: TEXT_MUTED as [number, number, number], cellWidth: 65 },
    },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  for (const msg of opts.messages) {
    if (msg.role === "user") {
      y = addSectionLabel(doc, "Engineer Input", y);
    } else {
      y = addSectionLabel(doc, "Structural Analysis", y);
    }

    const lines = doc.splitTextToSize(msg.content, maxWidth - 4);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...TEXT_LIGHT);

    for (const line of lines) {
      if (y > pageH - 20) {
        doc.addPage();
        y = addHeader(doc, "Structural Engineering Report", opts.moduleName);
      }
      doc.text(line, margin + 2, y);
      y += 4.5;
    }
    y += 6;
  }

  addFooter(doc);
  doc.save(`Structural_Report_${opts.moduleName.replace(/\s+/g, "_")}_${Date.now()}.pdf`);
}

// ─── PDF: Projects ────────────────────────────────────────────────────────────

export interface ProjectPDFOptions {
  projects: Array<{
    id: number;
    name: string;
    type: string;
    status: string;
    createdAt: string;
    description?: string | null;
  }>;
  stats?: {
    totalProjects: number;
    totalConversations: number;
    designProjects: number;
    analysisProjects: number;
    videoProjects: number;
  };
}

export function exportProjectsPDF(opts: ProjectPDFOptions) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  let y = addHeader(doc, "Projects Report", `${opts.projects.length} Projects`);

  if (opts.stats) {
    y = addSectionLabel(doc, "Summary Statistics", y);
    autoTable(doc, {
      startY: y,
      head: [["Total Projects", "Total Sessions", "Design", "Analysis", "Video"]],
      body: [[
        opts.stats.totalProjects,
        opts.stats.totalConversations,
        opts.stats.designProjects,
        opts.stats.analysisProjects,
        opts.stats.videoProjects,
      ]],
      theme: "grid",
      headStyles: { fillColor: [20, 28, 48], textColor: TEXT_MUTED as [number, number, number], fontSize: 8, halign: "center" },
      bodyStyles: { fontSize: 10, textColor: BRAND_GOLD as [number, number, number], fillColor: [10, 18, 36], halign: "center", fontStyle: "bold" },
      margin: { left: 10, right: 10 },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  y = addSectionLabel(doc, "Project List", y);
  autoTable(doc, {
    startY: y,
    head: [["#", "Project Name", "Type", "Status", "Created", "Description"]],
    body: opts.projects.map((p, i) => [
      i + 1,
      p.name,
      p.type.charAt(0).toUpperCase() + p.type.slice(1),
      p.status,
      new Date(p.createdAt).toLocaleDateString("en-GB"),
      p.description || "—",
    ]),
    theme: "grid",
    headStyles: { fillColor: [20, 28, 48], textColor: TEXT_MUTED as [number, number, number], fontSize: 8, fontStyle: "bold" },
    bodyStyles: { fontSize: 8, textColor: TEXT_LIGHT as [number, number, number], fillColor: [10, 18, 36] },
    alternateRowStyles: { fillColor: [14, 22, 42] },
    columnStyles: {
      0: { cellWidth: 12, halign: "center", textColor: TEXT_MUTED as [number, number, number] },
      1: { cellWidth: 60, fontStyle: "bold" },
      2: { cellWidth: 28 },
      3: { cellWidth: 22 },
      4: { cellWidth: 28 },
      5: { cellWidth: "auto" },
    },
    margin: { left: 10, right: 10 },
  });

  addFooter(doc);
  doc.save(`Projects_Report_${Date.now()}.pdf`);
}

export function exportProjectsExcel(opts: ProjectPDFOptions) {
  const sheets: ExcelSheet[] = [
    {
      name: "Projects",
      headers: ["#", "Project Name", "Type", "Status", "Created At", "Description"],
      rows: opts.projects.map((p, i) => [
        i + 1,
        p.name,
        p.type,
        p.status,
        new Date(p.createdAt).toLocaleDateString("en-GB"),
        p.description || "",
      ]),
      colWidths: [5, 40, 15, 12, 15, 50],
    },
  ];
  if (opts.stats) {
    sheets.push({
      name: "Stats",
      headers: ["Metric", "Value"],
      rows: [
        ["Total Projects", opts.stats.totalProjects],
        ["Total Conversations", opts.stats.totalConversations],
        ["Design Projects", opts.stats.designProjects],
        ["Analysis Projects", opts.stats.analysisProjects],
        ["Video Projects", opts.stats.videoProjects],
      ],
      colWidths: [30, 15],
    });
  }
  exportExcel(sheets, `Projects_${Date.now()}.xlsx`);
}

// ─── PDF: LISP Generator ──────────────────────────────────────────────────────

export interface LispPDFOptions {
  prompt: string;
  code: string;
  elementType: string;
  scriptType: string;
  commandList?: string[];
  layerList?: string[];
}

export function exportLispPDF(opts: LispPDFOptions) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  let y = addHeader(doc, "AutoCAD LISP Code Report", `${opts.scriptType.toUpperCase()} — ${opts.elementType}`);

  y = addSectionLabel(doc, "Generation Details", y);
  autoTable(doc, {
    startY: y,
    head: [],
    body: [
      ["Element Type", opts.elementType],
      ["Script Type", opts.scriptType.toUpperCase()],
      ["User Prompt", opts.prompt],
      ["Generated", new Date().toLocaleString("en-GB")],
    ],
    theme: "plain",
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: TEXT_LIGHT as [number, number, number] },
    columnStyles: {
      0: { fontStyle: "bold", textColor: TEXT_MUTED as [number, number, number], cellWidth: 40 },
    },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  if (opts.commandList?.length) {
    y = addSectionLabel(doc, "AutoCAD Commands Used", y);
    autoTable(doc, {
      startY: y,
      head: [["Command"]],
      body: opts.commandList.map(c => [c]),
      theme: "grid",
      headStyles: { fillColor: [20, 28, 48], textColor: TEXT_MUTED as [number, number, number], fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: BRAND_GOLD as [number, number, number], fillColor: [10, 18, 36], fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 60 } },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  y = addSectionLabel(doc, "Generated Code", y);
  const codeLines = opts.code.split("\n");
  doc.setFontSize(7);
  doc.setFont("courier", "normal");
  doc.setTextColor(...TEXT_LIGHT);

  for (const line of codeLines) {
    if (y > pageH - 20) {
      doc.addPage();
      y = addHeader(doc, "AutoCAD LISP Code Report", opts.elementType);
      doc.setFontSize(7);
      doc.setFont("courier", "normal");
      doc.setTextColor(...TEXT_LIGHT);
    }
    const trimmed = line.length > 110 ? line.slice(0, 110) + "…" : line;
    if (line.trim().startsWith(";")) {
      doc.setTextColor(...TEXT_MUTED);
    } else if (line.trim().startsWith("(defun") || line.trim().startsWith("(command")) {
      doc.setTextColor(...BRAND_GOLD);
    } else {
      doc.setTextColor(...TEXT_LIGHT);
    }
    doc.text(trimmed || " ", margin + 2, y);
    y += 3.8;
  }

  addFooter(doc);
  doc.save(`LISP_${opts.elementType.replace(/\s+/g, "_")}_${Date.now()}.pdf`);
}

// ─── PDF: AI Conversation ─────────────────────────────────────────────────────

export interface ConversationPDFOptions {
  title: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
}

export function exportConversationPDF(opts: ConversationPDFOptions) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const maxWidth = pageW - margin * 2 - 8;
  let y = addHeader(doc, "AI Conversation Export", opts.title);

  doc.setFontSize(8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(`Model: ${opts.model}  |  Messages: ${opts.messages.length}  |  ${new Date().toLocaleDateString("en-GB")}`, margin, y);
  y += 8;

  for (const msg of opts.messages) {
    const isUser = msg.role === "user";
    const label = isUser ? "YOU" : "AI ASSISTANT";
    const labelColor: [number, number, number] = isUser ? [96, 165, 250] : BRAND_GOLD;

    if (y > pageH - 30) {
      doc.addPage();
      y = addHeader(doc, "AI Conversation Export", opts.title);
    }

    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...labelColor);
    doc.text(label, margin + 2, y);
    y += 5;

    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...TEXT_LIGHT);
    const lines = doc.splitTextToSize(msg.content, maxWidth);

    for (const line of lines) {
      if (y > pageH - 20) {
        doc.addPage();
        y = addHeader(doc, "AI Conversation Export", opts.title);
        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...TEXT_LIGHT);
      }
      doc.text(line, margin + 2, y);
      y += 4.5;
    }
    y += 5;
    doc.setDrawColor(30, 40, 60);
    doc.line(margin, y - 2, pageW - margin, y - 2);
  }

  addFooter(doc);
  doc.save(`Conversation_${opts.title.replace(/\s+/g, "_")}_${Date.now()}.pdf`);
}

// ─── PDF: Image Analysis ──────────────────────────────────────────────────────

export interface ImageAnalysisPDFOptions {
  filename: string;
  question: string;
  facadeStyle: string;
  structuralSystem: string;
  materials: string[];
  insights: string;
  recommendations: string[];
}

export function exportImageAnalysisPDF(opts: ImageAnalysisPDFOptions) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 10;
  const maxWidth = pageW - margin * 2 - 4;
  let y = addHeader(doc, "Architectural Image Analysis", opts.filename || "Image Analysis");

  y = addSectionLabel(doc, "Analysis Overview", y);
  autoTable(doc, {
    startY: y,
    head: [],
    body: [
      ["Image File", opts.filename || "—"],
      ["Question / Focus", opts.question || "General analysis"],
      ["Facade Style", opts.facadeStyle],
      ["Structural System", opts.structuralSystem],
      ["Analyzed", new Date().toLocaleString("en-GB")],
    ],
    theme: "plain",
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: TEXT_LIGHT as [number, number, number] },
    columnStyles: {
      0: { fontStyle: "bold", textColor: TEXT_MUTED as [number, number, number], cellWidth: 45 },
    },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  y = addSectionLabel(doc, "Detected Materials", y);
  autoTable(doc, {
    startY: y,
    head: [["Material"]],
    body: opts.materials.map(m => [m]),
    theme: "grid",
    headStyles: { fillColor: [20, 28, 48], textColor: TEXT_MUTED as [number, number, number], fontSize: 8 },
    bodyStyles: { fontSize: 8.5, textColor: BRAND_GOLD as [number, number, number], fillColor: [10, 18, 36] },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  y = addSectionLabel(doc, "Architectural Insights", y);
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...TEXT_LIGHT);
  const insightLines = doc.splitTextToSize(opts.insights, maxWidth);
  for (const line of insightLines) {
    doc.text(line, margin + 2, y);
    y += 5;
  }
  y += 6;

  y = addSectionLabel(doc, "Recommendations", y);
  autoTable(doc, {
    startY: y,
    head: [["#", "Recommendation"]],
    body: opts.recommendations.map((r, i) => [`0${i + 1}`, r]),
    theme: "grid",
    headStyles: { fillColor: [20, 28, 48], textColor: TEXT_MUTED as [number, number, number], fontSize: 8 },
    bodyStyles: { fontSize: 8.5, textColor: TEXT_LIGHT as [number, number, number], fillColor: [10, 18, 36] },
    alternateRowStyles: { fillColor: [14, 22, 42] },
    columnStyles: {
      0: { cellWidth: 12, halign: "center", textColor: BRAND_GOLD as [number, number, number], fontStyle: "bold" },
    },
    margin: { left: margin, right: margin },
  });

  addFooter(doc);
  doc.save(`Image_Analysis_${Date.now()}.pdf`);
}

// ─── Excel: BOQ ───────────────────────────────────────────────────────────────

export interface BoqExcelOptions {
  projectName: string;
  projectType: string;
  location: string;
  floors: string;
  areaPerFloor: string;
  standard: string;
  sections: Array<{
    titleEn: string;
    titleAr?: string;
    color?: string;
    total: number;
    items: Array<{
      no: string;
      description: string;
      unit: string;
      qty: number;
      rate: number;
      amount: number;
      note?: string;
    }>;
  }>;
  grandTotal: number;
  lang?: string;
  currency?: string;
}

export function exportBoqExcel(opts: BoqExcelOptions) {
  const wb = XLSX.utils.book_new();
  const currency = opts.currency ?? "EGP";
  const totalArea = parseInt(opts.floors || "1") * parseInt(opts.areaPerFloor || "100");
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-GB");
  const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  // ── 1. COVER SHEET ──────────────────────────────────────────────────────────
  const coverData = [
    ["AK P-PRO™ — AI Architectural Operating System"],
    [""],
    ["BILL OF QUANTITIES (BOQ)"],
    [""],
    ["PROJECT DETAILS"],
    ["Project Name", opts.projectName || "Untitled Project"],
    ["Project Type", opts.projectType],
    ["Location", opts.location || "—"],
    ["No. of Floors", opts.floors],
    ["Area per Floor", `${opts.areaPerFloor} m²`],
    ["Total Built-up Area (BUA)", `${totalArea.toLocaleString()} m²`],
    ["Engineering Standard", opts.standard],
    [""],
    ["FINANCIAL SUMMARY"],
    ["No. of BOQ Sections", opts.sections.length],
    ["Total No. of Line Items", opts.sections.reduce((a, s) => a + s.items.length, 0)],
    [""],
    ...opts.sections.map((s, i) => [`Section ${i + 1}: ${s.titleEn}`, `${currency} ${s.total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]),
    [""],
    ["GRAND TOTAL", `${currency} ${opts.grandTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
    [""],
    ["Document Info"],
    ["Generated By", "AK P-PRO™ AI System"],
    ["Date", dateStr],
    ["Time", timeStr],
    ["Version", "1.0"],
  ];

  const coverWs = XLSX.utils.aoa_to_sheet(coverData);
  coverWs["!cols"] = [{ wch: 40 }, { wch: 35 }];
  coverWs["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 1 } },
  ];
  XLSX.utils.book_append_sheet(wb, coverWs, "Cover");

  // ── 2. FULL BOQ SHEET ────────────────────────────────────────────────────────
  const boqHeaders = ["No.", "Description", "Unit", "Qty", "Rate (EGP)", "Amount (EGP)", "Section", "Notes"];
  const boqRows: (string | number)[][] = [];

  for (const sec of opts.sections) {
    boqRows.push([`▶ ${sec.titleEn}`, "", "", "", "", "", "", ""]);
    for (const item of sec.items) {
      boqRows.push([
        item.no,
        item.description,
        item.unit,
        item.qty,
        item.rate,
        item.amount,
        sec.titleEn,
        item.note ?? "",
      ]);
    }
    boqRows.push(["", `SECTION TOTAL — ${sec.titleEn}`, "", "", "", sec.total, "", ""]);
    boqRows.push(["", "", "", "", "", "", "", ""]);
  }
  boqRows.push(["", "GRAND TOTAL", "", "", "", opts.grandTotal, "", ""]);

  const boqWs = XLSX.utils.aoa_to_sheet([boqHeaders, ...boqRows]);
  boqWs["!cols"] = [
    { wch: 8 }, { wch: 50 }, { wch: 8 }, { wch: 10 },
    { wch: 16 }, { wch: 18 }, { wch: 22 }, { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, boqWs, "Full BOQ");

  // ── 3. PER-SECTION SHEETS ────────────────────────────────────────────────────
  for (const sec of opts.sections) {
    const sheetName = sec.titleEn.slice(0, 31);
    const secData: (string | number)[][] = [
      [`BOQ Section: ${sec.titleEn}`],
      [`Project: ${opts.projectName || "Untitled"}`],
      [""],
      ["No.", "Description", "Unit", "Qty", `Rate (${currency})`, `Amount (${currency})`, "Notes"],
    ];

    const dataStartRow = 4;
    sec.items.forEach((item, idx) => {
      secData.push([
        item.no,
        item.description,
        item.unit,
        item.qty,
        item.rate,
        item.amount,
        item.note ?? "",
      ]);
    });

    const totalRowIdx = dataStartRow + sec.items.length;
    secData.push(["", `SECTION TOTAL`, "", "", "", sec.total, ""]);

    const secWs = XLSX.utils.aoa_to_sheet(secData);
    secWs["!cols"] = [
      { wch: 8 }, { wch: 50 }, { wch: 8 }, { wch: 10 }, { wch: 16 }, { wch: 18 }, { wch: 30 },
    ];

    const sheetNameSafe = sheetName.replace(/[:\\/?*[\]]/g, "_");
    XLSX.utils.book_append_sheet(wb, secWs, sheetNameSafe.slice(0, 31));
  }

  // ── 4. SUMMARY SHEET ─────────────────────────────────────────────────────────
  const summaryHeaders = ["#", "Section Name", `Total (${currency})`, "% of Total", "No. Items"];
  const summaryRows: (string | number)[][] = opts.sections.map((s, i) => [
    i + 1,
    s.titleEn,
    s.total,
    opts.grandTotal > 0 ? `${((s.total / opts.grandTotal) * 100).toFixed(1)}%` : "0%",
    s.items.length,
  ]);
  summaryRows.push(["", "GRAND TOTAL", opts.grandTotal, "100%", opts.sections.reduce((a, s) => a + s.items.length, 0)]);

  const summaryWs = XLSX.utils.aoa_to_sheet([summaryHeaders, ...summaryRows]);
  summaryWs["!cols"] = [{ wch: 4 }, { wch: 35 }, { wch: 20 }, { wch: 12 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");

  // ── 5. SAVE ───────────────────────────────────────────────────────────────────
  const safeName = (opts.projectName || "Project").replace(/[^a-zA-Z0-9_\- ]/g, "").trim() || "Project";
  XLSX.writeFile(wb, `BOQ_${safeName}_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}.xlsx`);
}

// ─── Excel: Structural ────────────────────────────────────────────────────────

export function exportStructuralExcel(opts: StructuralPDFOptions) {
  const sheets: ExcelSheet[] = [
    {
      name: "Parameters",
      headers: ["Parameter", "Value", "Unit"],
      rows: opts.params.map(p => [p.label, p.value, p.unit]),
      colWidths: [35, 20, 12],
    },
    {
      name: "Analysis",
      headers: ["Role", "Content"],
      rows: opts.messages.map(m => [m.role === "user" ? "Input" : "Engineer Response", m.content]),
      colWidths: [12, 100],
    },
  ];
  exportExcel(sheets, `Structural_${opts.moduleName.replace(/\s+/g, "_")}_${Date.now()}.xlsx`);
}
