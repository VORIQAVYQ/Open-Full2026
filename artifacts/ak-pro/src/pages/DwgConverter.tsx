import { AppLayout } from "@/components/layout/AppLayout";
import { useState, useRef, useCallback, useEffect } from "react";
import { useMobile } from "@/lib/useMobile";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload, Download, FileCode2, ImageIcon, FileText,
  CheckCircle2, AlertTriangle, X, Loader2, RefreshCw,
  ArrowRight, Layers, Info, ZoomIn, ZoomOut,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import jsPDF from "jspdf";
// @ts-ignore
import DxfParser from "dxf-parser";

// ─── ACI Color Index ──────────────────────────────────────────────────────────
const ACI: Record<number, string> = {
  1: "#ff2020", 2: "#ffff00", 3: "#00cc44", 4: "#00ffff",
  5: "#4488ff", 6: "#ff44ff", 7: "#e8e8e8", 8: "#888888",
  9: "#aaaaaa", 30: "#ff8800", 40: "#ffcc00", 60: "#99cc00",
  70: "#00ff88", 90: "#0088cc", 130: "#6600ff", 150: "#ff0066",
};
const aciColor = (n?: number): string => {
  if (!n || n === 256 || n === 0) return "#a0aabf";
  return ACI[n] ?? "#a0aabf";
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface ConvertedFile {
  name: string;
  type: "dxf" | "dwg";
  size: number;
  raw: File;
  parsed?: any;
  entityCount?: number;
  layerCount?: number;
  error?: string;
}

interface ExportFormat {
  id: "dxf" | "pdf" | "png" | "jpg";
  label: string;
  desc: string;
  icon: React.ComponentType<any>;
  color: string;
  available: boolean;
}

// ─── Canvas Renderer ──────────────────────────────────────────────────────────
function renderDxfToCanvas(canvas: HTMLCanvasElement, parsed: any, bg = "#060d1a") {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const entities = parsed?.entities ?? [];
  if (!entities.length) return;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const pts = (e: any) => {
    const xs: number[] = [], ys: number[] = [];
    if (e.x !== undefined) { xs.push(e.x); ys.push(e.y); }
    if (e.x2 !== undefined) { xs.push(e.x2); ys.push(e.y2); }
    if (e.center) { xs.push(e.center.x); ys.push(e.center.y); }
    if (e.vertices) e.vertices.forEach((v: any) => { xs.push(v.x); ys.push(v.y); });
    return { xs, ys };
  };

  for (const e of entities) {
    const { xs, ys } = pts(e);
    for (const x of xs) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
    for (const y of ys) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
    if (e.type === "ARC" || e.type === "CIRCLE") {
      if (e.center) {
        const r = e.radius ?? 0;
        if (e.center.x - r < minX) minX = e.center.x - r;
        if (e.center.x + r > maxX) maxX = e.center.x + r;
        if (e.center.y - r < minY) minY = e.center.y - r;
        if (e.center.y + r > maxY) maxY = e.center.y + r;
      }
    }
  }

  if (!isFinite(minX)) return;

  const pad = 32;
  const rw = maxX - minX || 1;
  const rh = maxY - minY || 1;
  const scale = Math.min((w - pad * 2) / rw, (h - pad * 2) / rh);
  const ox = (w - rw * scale) / 2 - minX * scale;
  const oy = (h - rh * scale) / 2 + maxY * scale;

  const tx = (x: number) => x * scale + ox;
  const ty = (y: number) => -y * scale + oy;

  const layers = parsed.tables?.layer?.layers ?? {};

  const getColor = (e: any): string => {
    const layerColor = layers[e.layer]?.color;
    return e.colorIndex ? aciColor(e.colorIndex) : layerColor ? aciColor(layerColor) : "#a0aabf";
  };

  ctx.lineWidth = 0.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const e of entities) {
    const color = getColor(e);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;

    if (e.type === "LINE") {
      ctx.beginPath();
      ctx.moveTo(tx(e.start?.x ?? e.x ?? 0), ty(e.start?.y ?? e.y ?? 0));
      ctx.lineTo(tx(e.end?.x ?? e.x2 ?? 0), ty(e.end?.y ?? e.y2 ?? 0));
      ctx.stroke();
    } else if (e.type === "CIRCLE") {
      ctx.beginPath();
      ctx.arc(tx(e.center.x), ty(e.center.y), e.radius * scale, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.type === "ARC") {
      const sa = -(e.startAngle * Math.PI) / 180;
      const ea = -(e.endAngle * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(tx(e.center.x), ty(e.center.y), e.radius * scale, sa, ea, true);
      ctx.stroke();
    } else if (e.type === "POLYLINE" || e.type === "LWPOLYLINE") {
      const verts = e.vertices ?? [];
      if (verts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(tx(verts[0].x), ty(verts[0].y));
      for (let i = 1; i < verts.length; i++) ctx.lineTo(tx(verts[i].x), ty(verts[i].y));
      if (e.shape) ctx.closePath();
      ctx.stroke();
    } else if (e.type === "SPLINE" && e.controlPoints?.length) {
      const cp = e.controlPoints;
      ctx.beginPath();
      ctx.moveTo(tx(cp[0].x), ty(cp[0].y));
      for (let i = 1; i < cp.length - 2; i++) {
        const mx = (cp[i].x + cp[i + 1].x) / 2;
        const my = (cp[i].y + cp[i + 1].y) / 2;
        ctx.quadraticCurveTo(tx(cp[i].x), ty(cp[i].y), tx(mx), ty(my));
      }
      ctx.stroke();
    } else if (e.type === "ELLIPSE" && e.center) {
      const rx = Math.sqrt(e.majorAxisEndPoint.x ** 2 + e.majorAxisEndPoint.y ** 2) * scale;
      const ry = rx * (e.axisRatio ?? 1);
      ctx.beginPath();
      ctx.ellipse(tx(e.center.x), ty(e.center.y), rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.type === "POINT" && e.position) {
      ctx.beginPath();
      ctx.arc(tx(e.position.x), ty(e.position.y), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function DwgConverter() {
  const { lang, isRTL } = useI18n();
  const isMobile = useMobile();
  const [panelOpen, setPanelOpen] = useState(true);
  const [file, setFile] = useState<ConvertedFile | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [exportStatus, setExportStatus] = useState<Record<string, "idle" | "loading" | "done" | "error">>({});
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const t = (ar: string, en: string) => lang === "ar" ? ar : en;

  const FORMATS: ExportFormat[] = [
    { id: "dxf", label: "DXF",  desc: t("تحويل إلى DXF", "Export as DXF"), icon: FileCode2, color: "#3b82f6", available: !!file?.parsed },
    { id: "pdf", label: "PDF",  desc: t("تصدير PDF احترافي", "Professional PDF export"), icon: FileText,  color: "#f43f5e", available: !!file?.parsed },
    { id: "png", label: "PNG",  desc: t("صورة شفافة عالية الجودة", "High-quality transparent image"), icon: ImageIcon, color: "#10b981", available: !!file?.parsed },
    { id: "jpg", label: "JPG",  desc: t("صورة مضغوطة للمشاركة", "Compressed image for sharing"), icon: ImageIcon, color: "#f59e0b", available: !!file?.parsed },
  ];

  const processFile = useCallback(async (raw: File) => {
    const name = raw.name.toLowerCase();
    const isDxf = name.endsWith(".dxf");
    const isDwg = name.endsWith(".dwg");

    if (!isDxf && !isDwg) return;

    setIsProcessing(true);
    setFile(null);
    setExportStatus({});

    await new Promise(r => setTimeout(r, 80));

    if (isDwg) {
      setFile({
        name: raw.name, type: "dwg", size: raw.size, raw,
        error: t(
          "ملفات DWG هي صيغة خاصة (Autodesk). يُرجى تحويلها إلى DXF أولاً باستخدام AutoCAD أو ODA File Converter، ثم ارفع ملف DXF هنا.",
          "DWG is a proprietary Autodesk format that requires server-side tools to parse. Please convert to DXF first using AutoCAD or the free ODA File Converter, then upload the DXF here.",
        ),
      });
      setIsProcessing(false);
      return;
    }

    try {
      const text = await raw.text();
      const parser = new DxfParser();
      const parsed = parser.parseSync(text);
      const entities = parsed?.entities ?? [];
      const layers = Object.keys(parsed?.tables?.layer?.layers ?? {});

      const cf: ConvertedFile = {
        name: raw.name,
        type: "dxf",
        size: raw.size,
        raw,
        parsed,
        entityCount: entities.length,
        layerCount: layers.length,
      };
      setFile(cf);

      setTimeout(() => {
        if (canvasRef.current && parsed) {
          canvasRef.current.width = 1200;
          canvasRef.current.height = 900;
          renderDxfToCanvas(canvasRef.current, parsed, "#060d1a");
        }
        if (previewCanvasRef.current && parsed) {
          previewCanvasRef.current.width = 640;
          previewCanvasRef.current.height = 480;
          renderDxfToCanvas(previewCanvasRef.current, parsed, "#060d1a");
        }
      }, 50);
    } catch (err: any) {
      setFile({
        name: raw.name, type: "dxf", size: raw.size, raw,
        error: `${t("خطأ في التحليل:", "Parse error:")} ${err?.message ?? "Unknown error"}`,
      });
    }
    setIsProcessing(false);
  }, [lang]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) processFile(f);
  }, [processFile]);

  const exportFile = async (fmt: ExportFormat) => {
    if (!file || !file.parsed) return;
    setExportStatus(s => ({ ...s, [fmt.id]: "loading" }));
    try {
      const baseName = file.name.replace(/\.[^.]+$/, "");

      if (fmt.id === "dxf") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file.raw);
        a.download = `${baseName}_converted.dxf`;
        a.click();
        URL.revokeObjectURL(a.href);
      }

      if (fmt.id === "png" || fmt.id === "jpg") {
        if (!canvasRef.current) throw new Error("Canvas not ready");
        const mime = fmt.id === "jpg" ? "image/jpeg" : "image/png";
        const quality = fmt.id === "jpg" ? 0.95 : undefined;
        await new Promise<void>((res, rej) => {
          canvasRef.current!.toBlob(blob => {
            if (!blob) { rej(new Error("No blob")); return; }
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `${baseName}.${fmt.id}`;
            a.click();
            URL.revokeObjectURL(a.href);
            res();
          }, mime, quality);
        });
      }

      if (fmt.id === "pdf") {
        if (!canvasRef.current) throw new Error("Canvas not ready");
        const imgData = canvasRef.current.toDataURL("image/png", 1.0);
        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3" });
        const pw = doc.internal.pageSize.getWidth();
        const ph = doc.internal.pageSize.getHeight();

        doc.setFillColor(6, 13, 26);
        doc.rect(0, 0, pw, ph, "F");

        doc.setFillColor(201, 162, 39);
        doc.rect(0, 0, 3, ph, "F");
        doc.rect(0, 0, pw, 3, "F");
        doc.rect(pw - 3, 0, 3, ph, "F");
        doc.rect(0, ph - 3, pw, 3, "F");

        doc.setFontSize(10);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(201, 162, 39);
        doc.text("AK P-PRO\u2122", 8, 12);

        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(130, 140, 155);
        doc.text(`Drawing: ${baseName}`, 8, 19);
        doc.text(new Date().toLocaleDateString("en-GB"), pw - 8, 19, { align: "right" });

        const margin = 8;
        const imgW = pw - margin * 2;
        const imgH = (canvasRef.current.height / canvasRef.current.width) * imgW;
        const imgY = Math.max(24, (ph - imgH) / 2);
        doc.addImage(imgData, "PNG", margin, imgY, imgW, Math.min(imgH, ph - imgY - 8));

        doc.setFontSize(7);
        doc.setTextColor(80, 90, 105);
        doc.text("AK P-PRO\u2122 — AI Architectural Operating System", pw / 2, ph - 5, { align: "center" });

        doc.save(`${baseName}.pdf`);
      }

      setExportStatus(s => ({ ...s, [fmt.id]: "done" }));
      setTimeout(() => setExportStatus(s => ({ ...s, [fmt.id]: "idle" })), 2200);
    } catch {
      setExportStatus(s => ({ ...s, [fmt.id]: "error" }));
      setTimeout(() => setExportStatus(s => ({ ...s, [fmt.id]: "idle" })), 2500);
    }
  };

  const gold = "hsl(var(--primary))";
  const goldBg = "rgba(201,162,39,0.08)";

  return (
    <AppLayout>
      <div className="split-pane">

        {/* ── Left Panel ── */}
        <div className={`split-pane-left${isMobile && !panelOpen ? " mobile-collapsed" : ""}`} style={{ width: 340, borderInlineEnd: "1px solid rgba(255,255,255,0.06)" }}>

          {/* Header */}
          <div style={{ padding: "16px 18px 12px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 4 }}>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: "rgba(59,130,246,0.12)", border: "1px solid rgba(59,130,246,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <ArrowRight style={{ width: 14, height: 14, color: "#3b82f6" }} />
              </div>
              <div>
                <h1 style={{ fontSize: 14, fontWeight: 800, color: "hsl(var(--foreground))", letterSpacing: "0.04em" }}>
                  {t("محوّل الرسومات", "DWG/DXF CONVERTER")}
                  <span style={{ fontSize: 9, color: gold, verticalAlign: "super", marginInlineStart: 3 }}>™</span>
                </h1>
                <p style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}>
                  {t("مجاني · DXF → PDF + PNG + JPG", "Free · DXF → PDF + PNG + JPG")}
                </p>
              </div>
            </div>
          </div>

          <div style={{ flex: 1, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>

            {/* Drop Zone */}
            <div
              onDragEnter={e => { e.preventDefault(); setIsDragging(true); }}
              onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              style={{
                border: `2px dashed ${isDragging ? gold : "rgba(255,255,255,0.12)"}`,
                borderRadius: 14,
                padding: "28px 20px",
                textAlign: "center",
                cursor: "pointer",
                background: isDragging ? goldBg : "rgba(255,255,255,0.02)",
                transition: "all 0.2s",
              }}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".dxf,.dwg"
                style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) processFile(f); e.target.value = ""; }}
              />
              {isProcessing ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                  <Loader2 style={{ width: 28, height: 28, color: gold, animation: "spin 1s linear infinite" }} />
                  <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{t("جارٍ تحليل الملف...", "Parsing file...")}</span>
                </div>
              ) : (
                <>
                  <Upload style={{ width: 28, height: 28, color: isDragging ? gold : "hsl(var(--muted-foreground))", margin: "0 auto 10px" }} />
                  <p style={{ fontSize: 13, fontWeight: 700, color: isDragging ? gold : "hsl(var(--foreground))", marginBottom: 4 }}>
                    {t("اسحب ملف DWG أو DXF هنا", "Drop DWG or DXF file here")}
                  </p>
                  <p style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}>
                    {t("أو انقر للاختيار", "or click to browse")}
                  </p>
                  <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 12 }}>
                    {[".DWG", ".DXF"].map(ext => (
                      <span key={ext} style={{ padding: "3px 8px", borderRadius: 6, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", fontSize: 10, fontWeight: 700, color: "hsl(var(--muted-foreground))", fontFamily: "monospace" }}>
                        {ext}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* File Info */}
            <AnimatePresence>
              {file && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  style={{ background: "rgba(255,255,255,0.03)", borderRadius: 12, border: "1px solid rgba(255,255,255,0.07)", overflow: "hidden" }}
                >
                  <div style={{ padding: "10px 13px", display: "flex", alignItems: "center", gap: 9, borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                    <FileCode2 style={{ width: 16, height: 16, color: "#3b82f6", flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 12, fontWeight: 700, color: "hsl(var(--foreground))", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</p>
                      <p style={{ fontSize: 10, color: "hsl(var(--muted-foreground))" }}>{fmtSize(file.size)}</p>
                    </div>
                    <button
                      onClick={() => { setFile(null); setExportStatus({}); }}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "hsl(var(--muted-foreground))", padding: 2, flexShrink: 0 }}
                    >
                      <X style={{ width: 14, height: 14 }} />
                    </button>
                  </div>

                  {file.error ? (
                    <div style={{ padding: "12px 13px", display: "flex", gap: 8 }}>
                      <AlertTriangle style={{ width: 15, height: 15, color: "#f59e0b", flexShrink: 0, marginTop: 1 }} />
                      <p style={{ fontSize: 11, color: "#f59e0b", lineHeight: 1.6 }}>{file.error}</p>
                    </div>
                  ) : (
                    <div style={{ padding: "10px 13px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <div style={{ background: "rgba(59,130,246,0.07)", borderRadius: 8, padding: "7px 10px", border: "1px solid rgba(59,130,246,0.15)" }}>
                        <p style={{ fontSize: 10, color: "hsl(var(--muted-foreground))", marginBottom: 2 }}>{t("الكيانات", "Entities")}</p>
                        <p style={{ fontSize: 16, fontWeight: 800, color: "#3b82f6", fontFamily: "monospace" }}>{file.entityCount?.toLocaleString()}</p>
                      </div>
                      <div style={{ background: "rgba(16,185,129,0.07)", borderRadius: 8, padding: "7px 10px", border: "1px solid rgba(16,185,129,0.15)" }}>
                        <p style={{ fontSize: 10, color: "hsl(var(--muted-foreground))", marginBottom: 2 }}>{t("الطبقات", "Layers")}</p>
                        <p style={{ fontSize: 16, fontWeight: 800, color: "#10b981", fontFamily: "monospace" }}>{file.layerCount?.toLocaleString()}</p>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Export Formats */}
            {file && !file.error && (
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: gold, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
                  {t("تصدير بصيغة", "EXPORT AS")}
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {FORMATS.map(fmt => {
                    const status = exportStatus[fmt.id] ?? "idle";
                    const Icon = fmt.icon;
                    return (
                      <motion.button
                        key={fmt.id}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => exportFile(fmt)}
                        disabled={!fmt.available || status === "loading"}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "10px 13px",
                          borderRadius: 10,
                          background: fmt.available ? `${fmt.color}08` : "rgba(255,255,255,0.02)",
                          border: `1px solid ${fmt.available ? fmt.color + "25" : "rgba(255,255,255,0.06)"}`,
                          cursor: fmt.available ? "pointer" : "not-allowed",
                          opacity: fmt.available ? 1 : 0.4,
                          transition: "all 0.15s",
                          width: "100%",
                          textAlign: isRTL ? "right" : "left",
                        }}
                      >
                        <div style={{ width: 32, height: 32, borderRadius: 8, background: `${fmt.color}12`, border: `1px solid ${fmt.color}25`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          {status === "loading" ? (
                            <Loader2 style={{ width: 14, height: 14, color: fmt.color, animation: "spin 1s linear infinite" }} />
                          ) : status === "done" ? (
                            <CheckCircle2 style={{ width: 14, height: 14, color: fmt.color }} />
                          ) : (
                            <Icon style={{ width: 14, height: 14, color: fmt.color }} />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 12, fontWeight: 700, color: fmt.color, marginBottom: 2 }}>{fmt.label}</p>
                          <p style={{ fontSize: 10, color: "hsl(var(--muted-foreground))" }}>{fmt.desc}</p>
                        </div>
                        <Download style={{ width: 13, height: 13, color: "hsl(var(--muted-foreground))", flexShrink: 0 }} />
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Info box */}
            <div style={{ marginTop: "auto", background: "rgba(59,130,246,0.05)", borderRadius: 10, padding: "10px 13px", border: "1px solid rgba(59,130,246,0.12)" }}>
              <div style={{ display: "flex", gap: 8 }}>
                <Info style={{ width: 13, height: 13, color: "#3b82f6", flexShrink: 0, marginTop: 1 }} />
                <div>
                  <p style={{ fontSize: 11, fontWeight: 700, color: "#3b82f6", marginBottom: 4 }}>{t("يعمل بالمتصفح", "Runs in browser")}</p>
                  <p style={{ fontSize: 10, color: "hsl(var(--muted-foreground))", lineHeight: 1.6 }}>
                    {t(
                      "التحويل يعمل بالكامل في متصفحك — لا يُرسل ملفك لأي خادم خارجي. خصوصيتك محمية.",
                      "Conversion runs entirely in your browser — your file is never sent to any external server. Your data stays private.",
                    )}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Right: Preview ── */}
        <div className="split-pane-right">

          {/* Mobile panel toggle */}
          <div className="mobile-panel-bar">
            <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", fontWeight: 600 }}>
              {lang === "ar" ? "معاينة الملف" : "File Preview"}
            </span>
            <button className="mobile-panel-btn" onClick={() => setPanelOpen(v => !v)}>
              {panelOpen ? (lang === "ar" ? "إخفاء القائمة" : "Hide Files") : (lang === "ar" ? "إظهار القائمة" : "Show Files")}
            </button>
          </div>

          {/* Preview toolbar */}
          <div style={{ height: 44, flexShrink: 0, display: "flex", alignItems: "center", gap: 8, padding: "0 16px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            <Layers style={{ width: 13, height: 13, color: "hsl(var(--muted-foreground))" }} />
            <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", fontWeight: 600 }}>
              {t("معاينة الرسم", "Drawing Preview")}
            </span>
            {file && !file.error && (
              <>
                <div style={{ marginInlineStart: "auto", display: "flex", gap: 4 }}>
                  <button onClick={() => setZoom(z => Math.min(z + 0.2, 4))} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 6, padding: "4px 8px", cursor: "pointer", color: "hsl(var(--muted-foreground))", display: "flex", alignItems: "center" }}>
                    <ZoomIn style={{ width: 13, height: 13 }} />
                  </button>
                  <button onClick={() => setZoom(z => Math.max(z - 0.2, 0.3))} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 6, padding: "4px 8px", cursor: "pointer", color: "hsl(var(--muted-foreground))", display: "flex", alignItems: "center" }}>
                    <ZoomOut style={{ width: 13, height: 13 }} />
                  </button>
                  <button onClick={() => setZoom(1)} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 6, padding: "4px 10px", cursor: "pointer", color: "hsl(var(--muted-foreground))", fontSize: 10, fontWeight: 700 }}>
                    {Math.round(zoom * 100)}%
                  </button>
                  <button onClick={() => { if (file) processFile(file.raw); }} style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 6, padding: "4px 8px", cursor: "pointer", color: "hsl(var(--muted-foreground))", display: "flex", alignItems: "center" }}>
                    <RefreshCw style={{ width: 13, height: 13 }} />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Canvas preview area */}
          <div style={{ flex: 1, overflow: "auto", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.2)", position: "relative" }}>

            {!file && !isProcessing && (
              <div style={{ textAlign: "center", color: "hsl(var(--muted-foreground))" }}>
                <FileCode2 style={{ width: 48, height: 48, margin: "0 auto 16px", opacity: 0.2 }} />
                <p style={{ fontSize: 14, fontWeight: 600, opacity: 0.5 }}>
                  {t("ارفع ملف DXF أو DWG لمعاينته وتحويله", "Upload a DXF or DWG file to preview and convert")}
                </p>
              </div>
            )}

            {isProcessing && (
              <div style={{ textAlign: "center" }}>
                <Loader2 style={{ width: 36, height: 36, color: gold, margin: "0 auto 12px", animation: "spin 1s linear infinite" }} />
                <p style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>{t("جارٍ تحليل الرسم...", "Parsing drawing...")}</p>
              </div>
            )}

            {file?.error && (
              <div style={{ maxWidth: 440, textAlign: "center", padding: 24 }}>
                <AlertTriangle style={{ width: 40, height: 40, color: "#f59e0b", margin: "0 auto 14px" }} />
                <p style={{ fontSize: 13, color: "#f59e0b", lineHeight: 1.7 }}>{file.error}</p>
                {file.type === "dwg" && (
                  <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                    <p style={{ fontSize: 11, color: "hsl(var(--muted-foreground))", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      {t("أدوات تحويل DWG مجانية", "Free DWG → DXF tools")}
                    </p>
                    {[
                      { name: "ODA File Converter", url: "https://www.opendesign.com/guestfiles/oda_file_converter", desc: t("برنامج مجاني لسطح المكتب", "Free desktop app") },
                      { name: "CloudConvert", url: "https://cloudconvert.com/dwg-to-dxf", desc: t("تحويل مجاني في المتصفح", "Free web-based conversion") },
                    ].map(tool => (
                      <a
                        key={tool.name}
                        href={tool.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 10, background: "rgba(245,158,11,0.07)", border: "1px solid rgba(245,158,11,0.2)", textDecoration: "none", transition: "all 0.15s" }}
                      >
                        <ArrowRight style={{ width: 14, height: 14, color: "#f59e0b" }} />
                        <div style={{ textAlign: "left" }}>
                          <p style={{ fontSize: 12, fontWeight: 700, color: "#f59e0b" }}>{tool.name}</p>
                          <p style={{ fontSize: 10, color: "hsl(var(--muted-foreground))" }}>{tool.desc}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            {file && !file.error && (
              <div style={{ overflow: "auto", display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", padding: 16 }}>
                <canvas
                  ref={previewCanvasRef}
                  style={{
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.08)",
                    maxWidth: "100%",
                    maxHeight: "100%",
                    transform: `scale(${zoom})`,
                    transformOrigin: "center center",
                    transition: "transform 0.2s",
                    boxShadow: "0 8px 48px rgba(0,0,0,0.5)",
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hidden hi-res canvas for export */}
      <canvas ref={canvasRef} style={{ display: "none" }} />
    </AppLayout>
  );
}
