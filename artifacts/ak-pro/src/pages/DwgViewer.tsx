import { AppLayout } from "@/components/layout/AppLayout";
import { useState, useRef, useMemo, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload, Eye, EyeOff, RotateCcw, Box, Square,
  Layers, X, ExternalLink, AlertTriangle, ZoomIn,
  ChevronRight, FileCode, Info, Maximize2,
} from "lucide-react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
// @ts-ignore
import DxfParser from "dxf-parser";
import { useI18n } from "@/lib/i18n";

// ─── ACI Color Index → hex ────────────────────────────────────────────────────
const ACI: Record<number, number> = {
  1: 0xff2020, 2: 0xffff00, 3: 0x00cc44, 4: 0x00ffff,
  5: 0x4488ff, 6: 0xff44ff, 7: 0xe8e8e8, 8: 0x888888,
  9: 0xaaaaaa, 10: 0xff6666, 11: 0xffcccc, 12: 0xff9933,
  30: 0xff8800, 40: 0xffcc00, 50: 0xcccc00, 60: 0x99cc00,
  70: 0x00ff88, 80: 0x00cccc, 90: 0x0088cc, 100: 0x0044ff,
  130: 0x6600ff, 140: 0xff00aa, 150: 0xff0066,
};
const aciToHex = (n?: number): number => {
  if (!n || n === 256 || n === 0) return 0xa0aabf;
  return ACI[n] ?? 0xa0aabf;
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface LayerInfo { name: string; color: number; visible: boolean }
interface BBox {
  cx: number; cy: number; scale: number;
  w: number; h: number; minX: number; minY: number;
}
interface GeomData {
  layerLines: Record<string, number[]>;
  closedShapes: Array<{ pts: number[]; layer: string }>;
  bbox: BBox;
  entityCount: number;
}

// ─── DXF geometry builder ─────────────────────────────────────────────────────
function buildBBox(entities: any[]): BBox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const ex = (x: number, y: number) => {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  };
  for (const e of entities) {
    try {
      switch (e.type) {
        case "LINE": ex(e.start.x, e.start.y); ex(e.end.x, e.end.y); break;
        case "LWPOLYLINE": case "POLYLINE":
          (e.vertices || []).forEach((v: any) => ex(v.x ?? 0, v.y ?? 0)); break;
        case "CIRCLE": case "ARC":
          ex((e.center?.x ?? 0) - (e.radius ?? 0), e.center?.y ?? 0);
          ex((e.center?.x ?? 0) + (e.radius ?? 0), e.center?.y ?? 0); break;
        case "ELLIPSE":
          ex((e.center?.x ?? 0) - (e.majorAxisEndPoint?.x ?? 0), e.center?.y ?? 0);
          ex((e.center?.x ?? 0) + (e.majorAxisEndPoint?.x ?? 0), e.center?.y ?? 0); break;
      }
    } catch { /* skip bad entity */ }
  }
  if (!isFinite(minX)) { minX = -50; maxX = 50; minY = -50; maxY = 50; }
  const w = maxX - minX || 1, h = maxY - minY || 1;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const scale = 100 / Math.max(w, h);
  return { cx, cy, scale, w, h, minX, minY };
}

function buildGeometry(entities: any[], bbox: BBox): GeomData {
  const { cx, cy, scale } = bbox;
  // DXF X→Three X, DXF Y→Three -Z, DXF Z→Three Y
  const tx = (x: number) => (x - cx) * scale;
  const tz = (y: number) => -(y - cy) * scale;
  const ty = (z?: number) => (z ?? 0) * scale;

  const layerLines: Record<string, number[]> = {};
  const closedShapes: GeomData["closedShapes"] = [];
  let entityCount = 0;

  const pL = (layer: string, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
    if (!layerLines[layer]) layerLines[layer] = [];
    layerLines[layer].push(tx(x1), ty(z1), tz(y1), tx(x2), ty(z2), tz(y2));
  };

  const arcPoints = (cx2: number, cy2: number, cz2: number, r: number, sa: number, ea: number, segs: number) => {
    const pts: [number, number, number][] = [];
    let a = sa * Math.PI / 180, b = ea * Math.PI / 180;
    if (b < a) b += Math.PI * 2;
    const step = (b - a) / segs;
    for (let i = 0; i <= segs; i++) {
      const ang = a + i * step;
      pts.push([cx2 + r * Math.cos(ang), cy2 + r * Math.sin(ang), cz2]);
    }
    return pts;
  };

  for (const e of entities) {
    const layer = e.layer || "0";
    try {
      switch (e.type) {
        case "LINE":
          if (!e.start || !e.end) break;
          pL(layer, e.start.x, e.start.y, e.start.z ?? 0, e.end.x, e.end.y, e.end.z ?? 0);
          entityCount++;
          break;

        case "LWPOLYLINE":
        case "POLYLINE": {
          const verts: any[] = e.vertices || [];
          if (verts.length < 2) break;
          for (let i = 0; i < verts.length - 1; i++) {
            const v0 = verts[i], v1 = verts[i + 1];
            pL(layer, v0.x ?? 0, v0.y ?? 0, v0.z ?? 0, v1.x ?? 0, v1.y ?? 0, v1.z ?? 0);
          }
          if (e.closed) {
            const v0 = verts[0], vn = verts[verts.length - 1];
            pL(layer, vn.x ?? 0, vn.y ?? 0, vn.z ?? 0, v0.x ?? 0, v0.y ?? 0, v0.z ?? 0);
            if (verts.length >= 3) {
              closedShapes.push({ layer, pts: verts.flatMap((v: any) => [v.x ?? 0, v.y ?? 0]) });
            }
          }
          entityCount++;
          break;
        }

        case "CIRCLE": {
          if (!e.center) break;
          const pts = arcPoints(e.center.x, e.center.y, e.center.z ?? 0, e.radius ?? 1, 0, 360, 64);
          for (let i = 0; i < pts.length - 1; i++) pL(layer, pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
          entityCount++;
          break;
        }

        case "ARC": {
          if (!e.center) break;
          let sa = e.startAngle ?? 0, ea = e.endAngle ?? 360;
          if (ea < sa) ea += 360;
          const pts = arcPoints(e.center.x, e.center.y, e.center.z ?? 0, e.radius ?? 1, sa, ea, 36);
          for (let i = 0; i < pts.length - 1; i++) pL(layer, pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
          entityCount++;
          break;
        }

        case "ELLIPSE": {
          if (!e.center) break;
          const majorLen = Math.sqrt((e.majorAxisEndPoint?.x ?? 1) ** 2 + (e.majorAxisEndPoint?.y ?? 0) ** 2);
          const minorLen = majorLen * (e.axisRatio ?? 0.5);
          const rot = Math.atan2(e.majorAxisEndPoint?.y ?? 0, e.majorAxisEndPoint?.x ?? 1);
          const ptse: [number, number, number][] = [];
          for (let i = 0; i <= 64; i++) {
            const a = (i / 64) * Math.PI * 2;
            const px = e.center.x + majorLen * Math.cos(a) * Math.cos(rot) - minorLen * Math.sin(a) * Math.sin(rot);
            const py = e.center.y + majorLen * Math.cos(a) * Math.sin(rot) + minorLen * Math.sin(a) * Math.cos(rot);
            ptse.push([px, py, e.center.z ?? 0]);
          }
          for (let i = 0; i < ptse.length - 1; i++) pL(layer, ptse[i][0], ptse[i][1], ptse[i][2], ptse[i + 1][0], ptse[i + 1][1], ptse[i + 1][2]);
          entityCount++;
          break;
        }

        case "SPLINE": {
          const pts = (e.controlPoints || e.fitPoints || []) as any[];
          for (let i = 0; i < pts.length - 1; i++) pL(layer, pts[i].x ?? 0, pts[i].y ?? 0, pts[i].z ?? 0, pts[i + 1].x ?? 0, pts[i + 1].y ?? 0, pts[i + 1].z ?? 0);
          entityCount++;
          break;
        }

        case "3DFACE": {
          const v = (e.vertices || []) as any[];
          if (v.length >= 3) {
            for (let i = 0; i < v.length - 1; i++) pL(layer, v[i].x, v[i].y, v[i].z ?? 0, v[i + 1].x, v[i + 1].y, v[i + 1].z ?? 0);
            pL(layer, v[v.length - 1].x, v[v.length - 1].y, v[v.length - 1].z ?? 0, v[0].x, v[0].y, v[0].z ?? 0);
            entityCount++;
          }
          break;
        }
      }
    } catch { /* skip bad entity */ }
  }

  return { layerLines, closedShapes, bbox, entityCount };
}

// ─── Camera controller ────────────────────────────────────────────────────────
function CameraController({ bbox, trigger }: { bbox: BBox; trigger: string }) {
  const { camera, controls } = useThree() as any;
  useEffect(() => {
    const dist = Math.max(bbox.w, bbox.h) * bbox.scale * 0.75;
    if (trigger === "top") {
      camera.position.set(0, dist + 10, 0.01);
    } else if (trigger === "iso") {
      camera.position.set(dist * 0.7, dist * 0.6, dist * 0.7);
    } else if (trigger === "front") {
      camera.position.set(0, 10, dist + 10);
    } else if (trigger === "right") {
      camera.position.set(dist + 10, 10, 0);
    }
    camera.lookAt(0, 0, 0);
    controls?.target.set(0, 0, 0);
    controls?.update();
  }, [trigger, bbox]);
  return null;
}

// ─── DXF Scene ────────────────────────────────────────────────────────────────
function DxfScene({
  geom, layers, mode3d, viewPreset, floorH,
}: {
  geom: GeomData;
  layers: LayerInfo[];
  mode3d: boolean;
  viewPreset: string;
  floorH: number;
}) {
  const layerColorMap = useMemo(() => {
    const m: Record<string, number> = {};
    layers.forEach(l => { m[l.name] = l.color; });
    return m;
  }, [layers]);

  const visibleSet = useMemo(() => new Set(layers.filter(l => l.visible).map(l => l.name)), [layers]);

  // Build BufferGeometry per layer
  const layerBuffers = useMemo(() => {
    const result: Array<{ layer: string; buf: Float32Array; color: number }> = [];
    for (const [layer, pts] of Object.entries(geom.layerLines)) {
      if (!visibleSet.has(layer)) continue;
      result.push({
        layer,
        buf: new Float32Array(pts),
        color: layerColorMap[layer] ?? 0xa0aabf,
      });
    }
    return result;
  }, [geom.layerLines, visibleSet, layerColorMap]);

  // Build extruded meshes for 3D mode
  const extrudedMeshes = useMemo(() => {
    if (!mode3d) return [];
    const { cx, cy, scale } = geom.bbox;
    const tx = (x: number) => (x - cx) * scale;
    const tz = (y: number) => -(y - cy) * scale;
    const h = floorH * scale;

    return geom.closedShapes
      .filter(s => visibleSet.has(s.layer))
      .map((s, i) => {
        try {
          const shape = new THREE.Shape();
          for (let j = 0; j < s.pts.length; j += 2) {
            const x = tx(s.pts[j]), z = tz(s.pts[j + 1]);
            if (j === 0) shape.moveTo(x, z); else shape.lineTo(x, z);
          }
          shape.closePath();
          const extSettings = { depth: h, bevelEnabled: false };
          const geo = new THREE.ExtrudeGeometry(shape, extSettings);
          geo.rotateX(-Math.PI / 2);
          return { geo, color: layerColorMap[s.layer] ?? 0x4488ff, key: i };
        } catch { return null; }
      })
      .filter(Boolean) as Array<{ geo: THREE.ExtrudeGeometry; color: number; key: number }>;
  }, [geom, mode3d, visibleSet, layerColorMap, floorH]);

  const gridSize = Math.max(geom.bbox.w, geom.bbox.h) * geom.bbox.scale * 1.5;

  return (
    <>
      <CameraController bbox={geom.bbox} trigger={viewPreset} />

      <ambientLight intensity={0.6} />
      <directionalLight position={[50, 80, 50]} intensity={0.9} />
      <directionalLight position={[-50, 40, -30]} intensity={0.4} />

      {/* Line entities */}
      {layerBuffers.map(({ layer, buf, color }) => (
        <LineLayer key={layer} buf={buf} color={color} />
      ))}

      {/* Extruded 3D walls */}
      {mode3d && extrudedMeshes.map(({ geo, color, key }) => (
        <mesh key={key} geometry={geo}>
          <meshStandardMaterial
            color={color}
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            roughness={0.6}
            metalness={0.1}
          />
        </mesh>
      ))}

      {/* Ground grid */}
      <gridHelper
        args={[gridSize, Math.min(40, Math.round(gridSize / 5)), "#1a2a3a", "#0d1825"]}
        position={[0, -0.1, 0]}
      />
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
    </>
  );
}

function LineLayer({ buf, color }: { buf: Float32Array; color: number }) {
  const geomRef = useRef<THREE.BufferGeometry>(null);
  useEffect(() => {
    if (geomRef.current) {
      geomRef.current.setAttribute("position", new THREE.BufferAttribute(buf, 3));
    }
  }, [buf]);
  return (
    <lineSegments>
      <bufferGeometry ref={geomRef} />
      <lineBasicMaterial color={color} />
    </lineSegments>
  );
}

// ─── Upload Zone ──────────────────────────────────────────────────────────────
function UploadZone({ onFile }: { onFile: (f: File) => void }) {
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handle = (f: File) => {
    if (f) onFile(f);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 32 }}>
      {/* Drop zone */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handle(f); }}
        onClick={() => inputRef.current?.click()}
        style={{
          width: "min(520px, 90vw)",
          padding: "56px 40px",
          borderRadius: "24px",
          border: `2px dashed ${drag ? "rgba(229,169,60,0.7)" : "rgba(255,255,255,0.12)"}`,
          background: drag ? "rgba(229,169,60,0.06)" : "rgba(10,16,28,0.6)",
          backdropFilter: "blur(16px)",
          cursor: "pointer",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
          transition: "all 0.2s",
          boxShadow: drag ? "0 0 40px rgba(229,169,60,0.15)" : "0 8px 40px rgba(0,0,0,0.4)",
        }}
      >
        <input ref={inputRef} type="file" accept=".dxf,.dwg" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) handle(f); }} />

        <motion.div
          animate={{ y: drag ? -6 : 0, scale: drag ? 1.1 : 1 }}
          transition={{ duration: 0.2 }}
          style={{
            width: 72, height: 72, borderRadius: 18,
            background: "rgba(229,169,60,0.12)",
            border: "1px solid rgba(229,169,60,0.3)",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 0 24px rgba(229,169,60,0.18)",
          }}
        >
          <Upload style={{ width: 30, height: 30, color: "hsl(var(--primary))" }} />
        </motion.div>

        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "hsl(var(--foreground))", marginBottom: 8 }}>
            اسحب ملف DXF أو DWG هنا
          </div>
          <div style={{ fontSize: 13.5, color: "hsl(var(--muted-foreground))", lineHeight: 1.6 }}>
            يدعم ملفات AutoCAD — DXF يُعرض مباشرةً · DWG يحتاج تحويل
          </div>
        </div>

        <div style={{
          padding: "10px 22px",
          borderRadius: 10,
          background: "rgba(229,169,60,0.10)",
          border: "1px solid rgba(229,169,60,0.28)",
          color: "hsl(var(--primary))",
          fontSize: 13,
          fontWeight: 600,
        }}>
          اختر ملفاً
        </div>
      </motion.div>

      {/* Feature cards */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center", maxWidth: 600 }}>
        {[
          { icon: Square, title: "عرض ثنائي الأبعاد", desc: "كل الكيانات: خطوط، دوائر، أقواس، منحنيات" },
          { icon: Box, title: "تحويل ثلاثي الأبعاد", desc: "رفع الجدران تلقائياً كما في Revit" },
          { icon: Layers, title: "إدارة الطبقات", desc: "تحكم كامل في الطبقات والألوان والرؤية" },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} style={{
            padding: "16px 20px",
            borderRadius: 14,
            background: "rgba(10,16,28,0.5)",
            border: "1px solid rgba(255,255,255,0.07)",
            flex: "1 1 160px",
            minWidth: 160,
          }}>
            <Icon style={{ width: 18, height: 18, color: "hsl(var(--primary))", marginBottom: 8 }} />
            <div style={{ fontSize: 13, fontWeight: 600, color: "hsl(var(--foreground))", marginBottom: 4 }}>{title}</div>
            <div style={{ fontSize: 11.5, color: "hsl(var(--muted-foreground))", lineHeight: 1.5 }}>{desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── DWG Conversion Help ──────────────────────────────────────────────────────
function DwgConvertHelp({ fileName, onReset }: { fileName: string; onReset: () => void }) {
  const converters = [
    { name: "Autodesk Viewer (Online)", url: "https://viewer.autodesk.com", desc: "مجاني · DWG مباشر · لا تنزيل" },
    { name: "CloudConvert", url: "https://cloudconvert.com/dwg-to-dxf", desc: "مجاني · تحويل DWG → DXF" },
    { name: "ODA File Converter", url: "https://www.opendesign.com/guestfiles/oda_file_converter", desc: "مجاني · برنامج سطح مكتب" },
  ];
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 24 }}
    >
      <div style={{
        maxWidth: 480,
        padding: "36px 32px",
        borderRadius: 20,
        background: "rgba(10,16,28,0.8)",
        border: "1px solid rgba(255,180,50,0.3)",
        boxShadow: "0 0 40px rgba(255,180,50,0.1)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
          <AlertTriangle style={{ width: 24, height: 24, color: "#f59e0b" }} />
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "hsl(var(--foreground))" }}>ملف DWG محدد</div>
            <div style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{fileName}</div>
          </div>
        </div>

        <p style={{ fontSize: 13.5, color: "hsl(var(--muted-foreground))", lineHeight: 1.7, marginBottom: 20 }}>
          ملفات <strong style={{ color: "hsl(var(--foreground))" }}>DWG</strong> هي صيغة مملوكة لـ Autodesk ولا يمكن قراءتها مباشرةً في المتصفح.
          حوّل الملف إلى <strong style={{ color: "hsl(var(--primary))" }}>DXF</strong> أولاً باستخدام AutoCAD (Save As → DXF) أو أحد الأدوات المجانية:
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 24 }}>
          {converters.map(c => (
            <a
              key={c.name}
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                borderRadius: 10,
                background: "rgba(229,169,60,0.06)",
                border: "1px solid rgba(229,169,60,0.2)",
                textDecoration: "none",
                transition: "all 0.15s",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(229,169,60,0.12)"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "rgba(229,169,60,0.06)"; }}
            >
              <ExternalLink style={{ width: 13, height: 13, color: "hsl(var(--primary))", flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "hsl(var(--primary))" }}>{c.name}</div>
                <div style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}>{c.desc}</div>
              </div>
            </a>
          ))}
        </div>

        <button
          onClick={onReset}
          style={{
            width: "100%",
            padding: "11px",
            borderRadius: 10,
            background: "rgba(229,169,60,0.10)",
            border: "1px solid rgba(229,169,60,0.28)",
            color: "hsl(var(--primary))",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          <RotateCcw style={{ width: 14, height: 14 }} />
          رفع ملف DXF
        </button>
      </div>
    </motion.div>
  );
}

// ─── Layers Panel ─────────────────────────────────────────────────────────────
function LayersPanel({
  layers, onToggle, collapsed, onCollapse,
}: {
  layers: LayerInfo[];
  onToggle: (name: string) => void;
  collapsed: boolean;
  onCollapse: () => void;
}) {
  return (
    <motion.div
      animate={{ width: collapsed ? 40 : 220 }}
      transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
      style={{
        height: "100%",
        background: "rgba(6,10,20,0.92)",
        borderInlineEnd: "1px solid rgba(255,255,255,0.07)",
        backdropFilter: "blur(12px)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <button
        onClick={onCollapse}
        style={{
          padding: "12px 10px",
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "none",
          border: "none",
          cursor: "pointer",
          color: "hsl(var(--muted-foreground))",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          flexShrink: 0,
          whiteSpace: "nowrap",
        }}
      >
        <Layers style={{ width: 15, height: 15, flexShrink: 0, color: "hsl(var(--primary))" }} />
        {!collapsed && <span style={{ fontSize: 12.5, fontWeight: 600, color: "hsl(var(--foreground))" }}>الطبقات ({layers.length})</span>}
      </button>

      {!collapsed && (
        <div style={{ flex: 1, overflowY: "auto", padding: "6px 0" }}>
          {layers.map(l => (
            <button
              key={l.name}
              onClick={() => onToggle(l.name)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                width: "100%",
                padding: "7px 10px",
                background: "none",
                border: "none",
                cursor: "pointer",
                opacity: l.visible ? 1 : 0.4,
                transition: "opacity 0.15s, background 0.15s",
                textAlign: "left",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "none"; }}
            >
              <div style={{
                width: 12, height: 12, borderRadius: 3, flexShrink: 0,
                background: `#${(l.color).toString(16).padStart(6, "0")}`,
                boxShadow: `0 0 6px #${(l.color).toString(16).padStart(6, "0")}66`,
              }} />
              <span style={{ fontSize: 11.5, color: "hsl(var(--foreground))", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{l.name}</span>
              {l.visible
                ? <Eye style={{ width: 10, height: 10, opacity: 0.4, flexShrink: 0 }} />
                : <EyeOff style={{ width: 10, height: 10, opacity: 0.4, flexShrink: 0 }} />
              }
            </button>
          ))}
        </div>
      )}
    </motion.div>
  );
}

// ─── Main DwgViewer ───────────────────────────────────────────────────────────
export default function DwgViewer() {
  const { t, isRTL } = useI18n();
  const [dxfData, setDxfData] = useState<any | null>(null);
  const [geom, setGeom] = useState<GeomData | null>(null);
  const [layers, setLayers] = useState<LayerInfo[]>([]);
  const [isDwg, setIsDwg] = useState(false);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode3d, setMode3d] = useState(false);
  const [viewPreset, setViewPreset] = useState("top");
  const [layersCollapsed, setLayersCollapsed] = useState(false);
  const [floorH, setFloorH] = useState(3); // meters

  const handleFile = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);

      // Detect DWG (header starts with "AC")
      if (bytes[0] === 0x41 && bytes[1] === 0x43) {
        setIsDwg(true);
        setLoading(false);
        return;
      }

      // Parse DXF
      const text = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
      const parser = new DxfParser();
      const parsed = parser.parseSync(text);

      if (!parsed) throw new Error("فشل تحليل الملف");

      // Extract layers
      const layerTable = parsed.tables?.layer?.layers ?? {};
      const layerList: LayerInfo[] = Object.values(layerTable).map((l: any) => ({
        name: l.name,
        color: aciToHex(l.color),
        visible: true,
      }));

      // Also collect layers from entities not in table
      const entityLayers = new Set((parsed.entities ?? []).map((e: any) => e.layer || "0"));
      for (const ln of entityLayers) {
        if (!layerList.find(l => l.name === ln)) {
          layerList.push({ name: ln, color: 0xa0aabf, visible: true });
        }
      }

      if (layerList.length === 0) layerList.push({ name: "0", color: 0xa0aabf, visible: true });

      const entities = parsed.entities ?? [];
      const bbox = buildBBox(entities);
      const builtGeom = buildGeometry(entities, bbox);

      setDxfData(parsed);
      setGeom(builtGeom);
      setLayers(layerList);
      setViewPreset("top_" + Date.now()); // trigger camera reset
    } catch (e: any) {
      setError(e?.message ?? "خطأ في قراءة الملف");
    }
    setLoading(false);
  }, []);

  const reset = () => {
    setDxfData(null); setGeom(null); setLayers([]);
    setIsDwg(false); setFileName(""); setError(null); setMode3d(false);
  };

  const toggleLayer = (name: string) => {
    setLayers(prev => prev.map(l => l.name === name ? { ...l, visible: !l.visible } : l));
  };

  const viewButtons = [
    { key: "top", label: "أعلى", icon: Maximize2 },
    { key: "iso", label: "مائل", icon: Box },
    { key: "front", label: "أمامي", icon: Square },
  ];

  const hasFile = !!(geom && dxfData);
  const gold = "hsl(var(--primary))";

  return (
    <AppLayout>
      <div style={{ height: "100%", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* ── Toolbar ── */}
        {hasFile && (
          <div style={{
            height: 46,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "0 14px",
            background: "rgba(6,10,20,0.92)",
            borderBottom: "1px solid rgba(255,255,255,0.07)",
            flexShrink: 0,
            backdropFilter: "blur(12px)",
          }}>
            {/* File name */}
            <div style={{ display: "flex", alignItems: "center", gap: 7, marginInlineEnd: 12 }}>
              <FileCode style={{ width: 14, height: 14, color: gold, flexShrink: 0 }} />
              <span style={{ fontSize: 12.5, color: "hsl(var(--foreground))", fontWeight: 600, maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fileName}</span>
              <span style={{ fontSize: 11, color: "hsl(var(--muted-foreground))", background: "rgba(255,255,255,0.06)", padding: "1px 8px", borderRadius: 5 }}>
                {geom.entityCount.toLocaleString()} كيان
              </span>
            </div>

            <div style={{ width: 1, height: 20, background: "rgba(255,255,255,0.08)", marginInlineEnd: 4 }} />

            {/* View presets */}
            {viewButtons.map(b => (
              <button
                key={b.key}
                onClick={() => setViewPreset(b.key + "_" + Date.now())}
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 7,
                  fontSize: 11.5,
                  fontWeight: 500,
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: "hsl(var(--muted-foreground))",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  transition: "all 0.14s",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "hsl(var(--foreground))"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "hsl(var(--muted-foreground))"; }}
              >
                <b.icon style={{ width: 11, height: 11 }} />
                {b.label}
              </button>
            ))}

            <div style={{ width: 1, height: 20, background: "rgba(255,255,255,0.08)", margin: "0 4px" }} />

            {/* 2D/3D toggle */}
            <div style={{
              display: "flex",
              gap: 2,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 8,
              padding: 2,
            }}>
              {[{ key: false, label: "2D مسطح" }, { key: true, label: "3D ثلاثي" }].map(m => (
                <button
                  key={String(m.key)}
                  onClick={() => setMode3d(m.key)}
                  style={{
                    height: 24,
                    padding: "0 10px",
                    borderRadius: 6,
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: "pointer",
                    transition: "all 0.14s",
                    background: mode3d === m.key ? "rgba(229,169,60,0.15)" : "transparent",
                    border: mode3d === m.key ? "1px solid rgba(229,169,60,0.35)" : "1px solid transparent",
                    color: mode3d === m.key ? gold : "hsl(var(--muted-foreground))",
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Floor height for 3D */}
            {mode3d && (
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginInlineStart: 4 }}>
                <span style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}>ارتفاع:</span>
                <input
                  type="number"
                  min={1} max={50} step={0.5}
                  value={floorH}
                  onChange={e => setFloorH(Number(e.target.value))}
                  style={{
                    width: 50, height: 24,
                    borderRadius: 6,
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    color: "hsl(var(--foreground))",
                    fontSize: 12,
                    textAlign: "center",
                    padding: "0 4px",
                  }}
                />
                <span style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}>م</span>
              </div>
            )}

            <div style={{ flex: 1 }} />

            {/* Reset */}
            <button
              onClick={reset}
              style={{
                height: 30,
                padding: "0 12px",
                borderRadius: 7,
                fontSize: 12,
                fontWeight: 500,
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
                color: "hsl(var(--muted-foreground))",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
                transition: "all 0.14s",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "hsl(var(--foreground))"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "hsl(var(--muted-foreground))"; }}
            >
              <RotateCcw style={{ width: 12, height: 12 }} />
              ملف جديد
            </button>
          </div>
        )}

        {/* ── Body ── */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden", position: "relative" }}>
          {/* Layers panel */}
          {hasFile && (
            <LayersPanel
              layers={layers}
              onToggle={toggleLayer}
              collapsed={layersCollapsed}
              onCollapse={() => setLayersCollapsed(v => !v)}
            />
          )}

          {/* Main content */}
          <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
            {/* Loading */}
            <AnimatePresence>
              {loading && (
                <motion.div
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  style={{
                    position: "absolute", inset: 0, zIndex: 10,
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                    background: "rgba(6,10,20,0.85)", backdropFilter: "blur(8px)",
                    gap: 16,
                  }}
                >
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
                    style={{
                      width: 48, height: 48, borderRadius: "50%",
                      border: "3px solid rgba(229,169,60,0.2)",
                      borderTopColor: gold,
                    }}
                  />
                  <div style={{ fontSize: 14, color: "hsl(var(--muted-foreground))" }}>جارٍ تحليل الملف…</div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  style={{
                    position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", zIndex: 20,
                    background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.35)",
                    borderRadius: 10, padding: "10px 16px",
                    display: "flex", alignItems: "center", gap: 8, maxWidth: 400,
                  }}
                >
                  <AlertTriangle style={{ width: 14, height: 14, color: "#ef4444", flexShrink: 0 }} />
                  <span style={{ fontSize: 13, color: "#fca5a5" }}>{error}</span>
                  <button onClick={() => setError(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "#ef4444", marginInlineStart: "auto" }}>
                    <X style={{ width: 13, height: 13 }} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Upload zone */}
            {!hasFile && !isDwg && !loading && (
              <UploadZone onFile={handleFile} />
            )}

            {/* DWG help */}
            {isDwg && !loading && (
              <DwgConvertHelp fileName={fileName} onReset={reset} />
            )}

            {/* 3D Viewer */}
            {hasFile && (
              <Canvas
                camera={{ fov: 45, near: 0.01, far: 10000 }}
                style={{ background: "#060c18" }}
                gl={{ antialias: true, alpha: false }}
              >
                <DxfScene
                  geom={geom}
                  layers={layers}
                  mode3d={mode3d}
                  viewPreset={viewPreset}
                  floorH={floorH}
                />
              </Canvas>
            )}

            {/* 3D mode hint */}
            {hasFile && mode3d && geom.closedShapes.length === 0 && (
              <div style={{
                position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)",
                background: "rgba(6,10,20,0.85)", border: "1px solid rgba(255,200,50,0.25)",
                borderRadius: 10, padding: "9px 16px",
                display: "flex", alignItems: "center", gap: 8,
              }}>
                <Info style={{ width: 13, height: 13, color: "#f59e0b" }} />
                <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                  لم يُكتشف مضلعات مغلقة — الوضع ثلاثي الأبعاد يحتاج LWPOLYLINE مغلق
                </span>
              </div>
            )}

            {/* Controls hint */}
            {hasFile && (
              <div style={{
                position: "absolute", bottom: 12, right: 14,
                background: "rgba(6,10,20,0.7)",
                border: "1px solid rgba(255,255,255,0.07)",
                borderRadius: 8, padding: "6px 12px",
                display: "flex", gap: 14,
              }}>
                {[
                  ["درّ", "زر يسار"],
                  ["انتقل", "وسط / شيفت"],
                  ["زوّم", "عجلة"],
                ].map(([a, b]) => (
                  <div key={a} style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: gold }}>{a}</div>
                    <div style={{ fontSize: 9.5, color: "hsl(var(--muted-foreground))" }}>{b}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
