import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  Activity, LayoutTemplate, Layers, Settings, Video, FileText,
  Image as ImageIcon, Sparkles, Code2, Calculator, Hexagon,
  ChevronDown, Wrench, Zap, ClipboardList, Menu, X, Globe, ScanLine,
  ArrowRightLeft,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion, type Transition } from "framer-motion";

interface NavChild { key: string; href: string; icon: React.ComponentType<any>; desc?: string }
interface NavItem  { key: string; href?: string; icon: React.ComponentType<any>; children?: NavChild[]; badge?: string }

const AI_CHILDREN: NavChild[] = [
  { key: "nav_ai_tools",       href: "/ai-tools",       icon: Hexagon,   desc: "محادثة ذكاء متعددة النماذج" },
  { key: "nav_live_architect", href: "/live-architect",  icon: Activity,  desc: "معماري صوتي حي بالذكاء الاصطناعي" },
];

const MEDIA_CHILDREN: NavChild[] = [
  { key: "nav_image_studio",   href: "/image-studio",   icon: Sparkles,  desc: "توليد الصور بالذكاء الاصطناعي" },
  { key: "nav_image_analyzer", href: "/image-analyzer",  icon: ImageIcon, desc: "تحليل الصور المعمارية" },
  { key: "nav_video_studio",   href: "/video-studio",   icon: Video,     desc: "استوديو الفيديو المعماري" },
];

const ENGINEERING_CHILDREN: NavChild[] = [
  { key: "nav_dwg_viewer",           href: "/dwg-viewer",           icon: ScanLine,        desc: "فتح ملفات DWG/DXF ثلاثياً" },
  { key: "nav_dwg_converter",        href: "/dwg-converter",        icon: ArrowRightLeft,  desc: "تحويل DXF → PDF + PNG + JPG مجاناً" },
  { key: "nav_structural",           href: "/structural",           icon: Calculator,    desc: "تحليل الإنشائي بالذكاء الاصطناعي" },
  { key: "nav_reinforcement_viewer", href: "/reinforcement-viewer", icon: Layers,        desc: "عارض التسليح ثلاثي الأبعاد" },
  { key: "nav_lisp_generator",       href: "/lisp-generator",       icon: Zap,           desc: "توليد أكواد AutoCAD" },
  { key: "nav_cad_automation",       href: "/cad-automation",       icon: Code2,         desc: "أتمتة رسومات CAD" },
  { key: "nav_boq",                  href: "/boq",                  icon: ClipboardList, desc: "جدول الكميات والتكاليف" },
  { key: "nav_drawings",             href: "/drawings",             icon: FileText,      desc: "تحويل الرسومات التخطيطية" },
];

const NAV_ITEMS: NavItem[] = [
  { key: "nav_ai_group",   icon: Hexagon,        children: AI_CHILDREN },
  { key: "nav_media",      icon: Sparkles,       children: MEDIA_CHILDREN },
  { key: "nav_engineering", icon: Wrench,        children: ENGINEERING_CHILDREN },
  { key: "nav_projects",   href: "/projects",    icon: LayoutTemplate },
];

const spring: Transition = { type: "spring", stiffness: 380, damping: 30 };
const easeOut: Transition = { duration: 0.18, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] };

export function Navbar() {
  const [location, navigate] = useLocation();
  const { t, lang, setLang, isRTL } = useI18n();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen]     = useState(false);
  const [scrolled, setScrolled]         = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);
  const dropRef   = useRef<HTMLDivElement>(null);
  const navRef    = useRef<HTMLElement>(null);
  const reduced   = useReducedMotion();

  /* ─── Scroll detection ─── */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* ─── Close menus on outside click ─── */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setOpenDropdown(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  /* ─── Close on route change ─── */
  useEffect(() => { setMobileOpen(false); setOpenDropdown(null); }, [location]);

  const go = useCallback((href: string) => { navigate(href); }, [navigate]);

  const isDropdownActive = (item: NavItem) =>
    item.children?.some(c => location === c.href || location.startsWith(c.href + "/")) ?? false;

  /* ─── Gold colour token ─── */
  const gold = "hsl(var(--primary))";
  const goldBg = "rgba(229,169,60,0.10)";
  const goldBorder = "rgba(229,169,60,0.28)";
  const goldGlow = "0 0 14px rgba(229,169,60,0.18), inset 0 1px 0 rgba(255,255,255,0.05)";

  /* ─── Active pill style ─── */
  const activePill: React.CSSProperties = {
    background: goldBg,
    border: `1px solid ${goldBorder}`,
    color: gold,
    boxShadow: goldGlow,
  };

  return (
    <>
      {/* ════════════════════════ FLOATING NAV ════════════════════════ */}
      <motion.nav
        ref={navRef}
        aria-label="Main navigation"
        initial={false}
        animate={{
          height: scrolled ? 46 : 52,
          background: scrolled ? "rgba(6,8,18,0.92)" : "rgba(8,10,20,0.82)",
          boxShadow: scrolled
            ? "0 4px 32px rgba(0,0,0,0.65), 0 1px 0 rgba(229,169,60,0.08), inset 0 1px 0 rgba(255,255,255,0.04)"
            : "0 8px 40px rgba(0,0,0,0.50), inset 0 1px 0 rgba(255,255,255,0.05)",
          borderColor: scrolled ? "rgba(229,169,60,0.12)" : "rgba(255,255,255,0.08)",
        }}
        transition={easeOut}
        style={{
          position: "fixed",
          top: "10px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "calc(100% - 24px)",
          maxWidth: "1260px",
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          paddingLeft: "12px",
          paddingRight: "12px",
          gap: "6px",
          backdropFilter: "blur(32px)",
          WebkitBackdropFilter: "blur(32px)",
          border: "1px solid",
          borderRadius: "16px",
        }}
      >
        {/* ── Logo ── */}
        <button
          onClick={() => go("/")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "9px",
            marginInlineEnd: "14px",
            flexShrink: 0,
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "4px 6px",
            borderRadius: "10px",
            transition: "opacity 0.18s",
          }}
          className="hover:opacity-80"
          title="AK P-PRO™ Home"
        >
          {/* Logo icon with animated glow ring */}
          <div style={{ position: "relative", flexShrink: 0 }}>
            <motion.div
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
              style={{
                position: "absolute",
                inset: "-4px",
                borderRadius: "12px",
                background: "radial-gradient(circle, rgba(229,169,60,0.22) 0%, transparent 70%)",
                pointerEvents: "none",
              }}
            />
            <div
              className="icon-box icon-box-sm icon-box-glow"
              style={{ boxShadow: "0 0 16px rgba(229,169,60,0.30)", borderRadius: "10px", position: "relative" }}
            >
              <Layers style={{ width: 15, height: 15, color: gold }} />
            </div>
          </div>
          <span
            className="glow-text-primary"
            style={{
              fontWeight: 800,
              letterSpacing: "0.1em",
              fontSize: "14px",
              color: "hsl(var(--foreground))",
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              lineHeight: 1,
            }}
          >
            AK P‑PRO
            <span style={{ color: gold, fontSize: "9px", verticalAlign: "super" }}>™</span>
          </span>
        </button>

        {/* ── Desktop Nav Links ── */}
        <div
          ref={dropRef}
          className="nav-desktop-links"
          style={{ flex: 1, alignItems: "center", gap: "2px", position: "relative", minWidth: 0, overflow: "visible" }}
        >
          {NAV_ITEMS.map((item) => {
            if (item.children) {
              const isActive = isDropdownActive(item);
              const isOpen   = openDropdown === item.key;
              return (
                <div key={item.key} style={{ position: "relative", flexShrink: 0 }}>
                  <NavPill
                    active={isActive || isOpen}
                    onClick={() => setOpenDropdown(isOpen ? null : item.key)}
                    activePill={activePill}
                    gold={gold}
                  >
                    <item.icon style={{ width: 13, height: 13, flexShrink: 0 }} />
                    {t(item.key as any)}
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={easeOut}
                      style={{ display: "flex", alignItems: "center" }}
                    >
                      <ChevronDown style={{ width: 11, height: 11, opacity: 0.65 }} />
                    </motion.span>
                  </NavPill>

                  {/* Dropdown */}
                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.97 }}
                        transition={reduced ? { duration: 0 } : { duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                        style={{
                          position: "absolute",
                          top: "calc(100% + 8px)",
                          [isRTL ? "right" : "left"]: 0,
                          zIndex: 10000,
                          background: "rgba(6,9,20,0.97)",
                          backdropFilter: "blur(32px)",
                          WebkitBackdropFilter: "blur(32px)",
                          border: "1px solid rgba(255,255,255,0.09)",
                          borderRadius: "16px",
                          padding: "6px",
                          minWidth: "240px",
                          boxShadow: "0 16px 48px rgba(0,0,0,0.60), 0 1px 0 rgba(229,169,60,0.08), inset 0 1px 0 rgba(255,255,255,0.04)",
                          transformOrigin: isRTL ? "top right" : "top left",
                        }}
                      >
                        {item.children!.map((child, idx) => {
                          const childActive = location === child.href || location.startsWith(child.href + "/");
                          return (
                            <motion.button
                              key={child.href}
                              initial={reduced ? {} : { opacity: 0, x: isRTL ? 8 : -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.14, delay: idx * 0.03 }}
                              onClick={() => { go(child.href); setOpenDropdown(null); }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "10px",
                                padding: "9px 12px",
                                borderRadius: "10px",
                                fontSize: "13px",
                                fontWeight: 500,
                                width: "100%",
                                background: childActive ? goldBg : "transparent",
                                border: "1px solid " + (childActive ? goldBorder : "transparent"),
                                color: childActive ? gold : "hsl(var(--muted-foreground))",
                                transition: "all 0.14s",
                                cursor: "pointer",
                                textAlign: isRTL ? "right" : "left",
                              }}
                              onMouseEnter={e => { if (!childActive) { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.color = "hsl(var(--foreground))"; } }}
                              onMouseLeave={e => { if (!childActive) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "hsl(var(--muted-foreground))"; } }}
                            >
                              <div
                                style={{
                                  width: 30,
                                  height: 30,
                                  borderRadius: "8px",
                                  background: childActive ? "rgba(229,169,60,0.12)" : "rgba(255,255,255,0.04)",
                                  border: "1px solid " + (childActive ? goldBorder : "rgba(255,255,255,0.07)"),
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                  transition: "all 0.14s",
                                }}
                              >
                                <child.icon style={{ width: 13, height: 13, color: childActive ? gold : "currentColor" }} />
                              </div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                                <span style={{ lineHeight: 1.2 }}>{t(child.key as any)}</span>
                                {child.desc && (
                                  <span style={{ fontSize: "10.5px", opacity: 0.5, lineHeight: 1.2, fontWeight: 400 }}>
                                    {child.desc}
                                  </span>
                                )}
                              </div>
                              {childActive && (
                                <motion.div
                                  layoutId="dropdown-active-dot"
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: "50%",
                                    background: gold,
                                    boxShadow: "0 0 8px rgba(229,169,60,0.6)",
                                    marginInlineStart: "auto",
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                            </motion.button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            }

            const active = location === item.href || location.startsWith(item.href! + "/");
            return (
              <NavPill
                key={item.href}
                active={active}
                onClick={() => go(item.href!)}
                activePill={activePill}
                gold={gold}
              >
                <item.icon
                  style={{ width: 13, height: 13, flexShrink: 0, color: active ? gold : "currentColor" }}
                />
                {t(item.key as any)}
              </NavPill>
            );
          })}
        </div>

        {/* ── Right Controls ── */}
        <div style={{ display: "flex", alignItems: "center", gap: "5px", flexShrink: 0, marginInlineStart: "8px" }}>

          {/* Language toggle */}
          <motion.button
            whileTap={reduced ? {} : { scale: 0.95 }}
            onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            title={lang === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            style={{
              height: "32px",
              padding: "0 10px",
              borderRadius: "9px",
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.06em",
              background: "rgba(229,169,60,0.08)",
              border: `1px solid ${goldBorder}`,
              color: gold,
              cursor: "pointer",
              transition: "all 0.16s",
              flexShrink: 0,
              whiteSpace: "nowrap",
              display: "flex",
              alignItems: "center",
              gap: "5px",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(229,169,60,0.16)"; e.currentTarget.style.boxShadow = "0 0 12px rgba(229,169,60,0.22)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(229,169,60,0.08)"; e.currentTarget.style.boxShadow = "none"; }}
          >
            <Globe style={{ width: 11, height: 11, opacity: 0.75 }} />
            {lang === "ar" ? "EN" : "عربي"}
          </motion.button>

          {/* Settings */}
          <motion.button
            whileTap={reduced ? {} : { scale: 0.92 }}
            onClick={() => go("/settings")}
            title="Settings"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "32px",
              height: "32px",
              borderRadius: "9px",
              color: location.startsWith("/settings") ? gold : "hsl(var(--muted-foreground))",
              background: location.startsWith("/settings") ? goldBg : "transparent",
              border: "1px solid " + (location.startsWith("/settings") ? goldBorder : "rgba(255,255,255,0.07)"),
              cursor: "pointer",
              transition: "all 0.16s",
              flexShrink: 0,
            }}
            onMouseEnter={e => { if (!location.startsWith("/settings")) { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.color = "hsl(var(--foreground))"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.14)"; } }}
            onMouseLeave={e => { if (!location.startsWith("/settings")) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "hsl(var(--muted-foreground))"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.07)"; } }}
          >
            <motion.span
              animate={location.startsWith("/settings") && !reduced ? { rotate: 90 } : { rotate: 0 }}
              transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
              style={{ display: "flex" }}
            >
              <Settings style={{ width: 14, height: 14 }} />
            </motion.span>
          </motion.button>

          {/* Mobile hamburger */}
          <motion.button
            whileTap={reduced ? {} : { scale: 0.92 }}
            className="nav-mobile-burger"
            onClick={() => setMobileOpen(v => !v)}
            aria-label="Toggle menu"
            style={{
              display: "none",
              alignItems: "center",
              justifyContent: "center",
              width: "32px",
              height: "32px",
              borderRadius: "9px",
              background: mobileOpen ? goldBg : "transparent",
              border: "1px solid " + (mobileOpen ? goldBorder : "rgba(255,255,255,0.07)"),
              color: mobileOpen ? gold : "hsl(var(--muted-foreground))",
              cursor: "pointer",
              transition: "all 0.16s",
              flexShrink: 0,
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={mobileOpen ? "close" : "open"}
                initial={{ opacity: 0, rotate: -30, scale: 0.7 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 30, scale: 0.7 }}
                transition={{ duration: 0.15 }}
                style={{ display: "flex" }}
              >
                {mobileOpen ? <X style={{ width: 15, height: 15 }} /> : <Menu style={{ width: 15, height: 15 }} />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      </motion.nav>

      {/* ════════════════════════ MOBILE DRAWER ════════════════════════ */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              key="mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileOpen(false)}
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 9997,
                background: "rgba(0,0,0,0.45)",
                backdropFilter: "blur(4px)",
              }}
            />

            {/* Drawer */}
            <motion.div
              key="mobile-drawer"
              initial={{ opacity: 0, y: -16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={reduced ? { duration: 0 } : spring}
              style={{
                position: "fixed",
                top: "70px",
                left: "12px",
                right: "12px",
                background: "rgba(6,9,20,0.97)",
                backdropFilter: "blur(36px)",
                WebkitBackdropFilter: "blur(36px)",
                border: "1px solid rgba(255,255,255,0.09)",
                borderRadius: "18px",
                padding: "8px",
                zIndex: 9998,
                boxShadow: "0 24px 64px rgba(0,0,0,0.70), 0 1px 0 rgba(229,169,60,0.06), inset 0 1px 0 rgba(255,255,255,0.04)",
                maxHeight: "calc(100dvh - 90px)",
                overflowY: "auto",
              }}
            >
              {NAV_ITEMS.map((item, i) => {
                if (item.children) {
                  const isActive = isDropdownActive(item);
                  const isOpen = mobileExpanded === item.key;
                  return (
                    <motion.div
                      key={item.key}
                      initial={reduced ? {} : { opacity: 0, x: isRTL ? 16 : -16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.16, delay: i * 0.04 }}
                    >
                      <button
                        onClick={() => setMobileExpanded(isOpen ? null : item.key)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          width: "100%",
                          padding: "11px 14px",
                          borderRadius: "12px",
                          fontSize: "14px",
                          fontWeight: 500,
                          background: isActive || isOpen ? goldBg : "transparent",
                          border: "1px solid " + (isActive || isOpen ? goldBorder : "transparent"),
                          color: isActive || isOpen ? gold : "hsl(var(--muted-foreground))",
                          cursor: "pointer",
                          transition: "all 0.14s",
                          textAlign: isRTL ? "right" : "left",
                        }}
                      >
                        <item.icon style={{ width: 16, height: 16, flexShrink: 0 }} />
                        <span style={{ flex: 1 }}>{t(item.key as any)}</span>
                        <motion.span
                          animate={{ rotate: isOpen ? 180 : 0 }}
                          transition={easeOut}
                          style={{ display: "flex", opacity: 0.55 }}
                        >
                          <ChevronDown style={{ width: 13, height: 13 }} />
                        </motion.span>
                      </button>
                      <AnimatePresence>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                            style={{ overflow: "hidden", paddingInlineStart: "12px", paddingBottom: "4px" }}
                          >
                            {item.children!.map(child => {
                              const childActive = location === child.href;
                              return (
                                <button
                                  key={child.href}
                                  onClick={() => { go(child.href); setMobileExpanded(null); }}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "10px",
                                    width: "100%",
                                    padding: "9px 12px",
                                    borderRadius: "9px",
                                    fontSize: "13px",
                                    fontWeight: 500,
                                    background: childActive ? goldBg : "transparent",
                                    border: "1px solid " + (childActive ? goldBorder : "transparent"),
                                    color: childActive ? gold : "hsl(var(--muted-foreground))",
                                    cursor: "pointer",
                                    transition: "all 0.13s",
                                    textAlign: isRTL ? "right" : "left",
                                    marginBottom: "2px",
                                  }}
                                >
                                  <child.icon style={{ width: 14, height: 14, flexShrink: 0 }} />
                                  <span style={{ flex: 1 }}>{t(child.key as any)}</span>
                                  {child.desc && <span style={{ fontSize: "10px", opacity: 0.4 }}>{child.desc}</span>}
                                </button>
                              );
                            })}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                }

                const active = location === item.href;
                return (
                  <motion.button
                    key={item.href}
                    initial={reduced ? {} : { opacity: 0, x: isRTL ? 16 : -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.16, delay: i * 0.04 }}
                    onClick={() => go(item.href!)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      width: "100%",
                      padding: "11px 14px",
                      borderRadius: "12px",
                      fontSize: "14px",
                      fontWeight: 500,
                      background: active ? goldBg : "transparent",
                      border: "1px solid " + (active ? goldBorder : "transparent"),
                      color: active ? gold : "hsl(var(--muted-foreground))",
                      cursor: "pointer",
                      transition: "all 0.13s",
                      textAlign: isRTL ? "right" : "left",
                      marginBottom: "2px",
                    }}
                  >
                    <item.icon style={{ width: 16, height: 16, flexShrink: 0 }} />
                    <span style={{ flex: 1 }}>{t(item.key as any)}</span>
                    {active && (
                      <motion.div
                        layoutId="mobile-active-dot"
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: gold,
                          boxShadow: "0 0 8px rgba(229,169,60,0.55)",
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </motion.button>
                );
              })}

              {/* Bottom separator + lang switch in drawer */}
              <div style={{ height: 1, background: "rgba(255,255,255,0.06)", margin: "6px 4px" }} />
              <div style={{ display: "flex", gap: 6, padding: "4px" }}>
                <button
                  onClick={() => setLang(lang === "ar" ? "en" : "ar")}
                  style={{
                    flex: 1,
                    padding: "9px",
                    borderRadius: "10px",
                    fontSize: "12px",
                    fontWeight: 600,
                    background: goldBg,
                    border: `1px solid ${goldBorder}`,
                    color: gold,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  <Globe style={{ width: 13, height: 13 }} />
                  {lang === "ar" ? "Switch to English" : "التبديل إلى العربية"}
                </button>
                <button
                  onClick={() => { go("/settings"); setMobileOpen(false); }}
                  style={{
                    width: "42px",
                    padding: "9px",
                    borderRadius: "10px",
                    background: location.startsWith("/settings") ? goldBg : "rgba(255,255,255,0.04)",
                    border: "1px solid " + (location.startsWith("/settings") ? goldBorder : "rgba(255,255,255,0.07)"),
                    color: location.startsWith("/settings") ? gold : "hsl(var(--muted-foreground))",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Settings style={{ width: 15, height: 15 }} />
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

/* ─── Helper: animated nav pill ─────────────────────────────────────────── */
function NavPill({
  children,
  active,
  onClick,
  activePill,
  gold,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
  activePill: React.CSSProperties;
  gold: string;
}) {
  const base: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    height: "34px",
    padding: "0 12px",
    borderRadius: "10px",
    fontSize: "12.5px",
    fontWeight: 500,
    border: "1px solid transparent",
    background: "transparent",
    color: "hsl(var(--muted-foreground))",
    whiteSpace: "nowrap",
    flexShrink: 0,
    cursor: "pointer",
    position: "relative",
    transition: "color 0.15s, background 0.15s, border-color 0.15s, box-shadow 0.15s",
    userSelect: "none",
  };
  return (
    <button
      onClick={onClick}
      style={active ? { ...base, ...activePill } : base}
      onMouseEnter={e => { if (!active) { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.color = "hsl(var(--foreground))"; } }}
      onMouseLeave={e => { if (!active) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "hsl(var(--muted-foreground))"; } }}
    >
      {children}
      {active && (
        <motion.span
          layoutId="nav-active-underline"
          style={{
            position: "absolute",
            bottom: 3,
            left: "50%",
            transform: "translateX(-50%)",
            width: "18px",
            height: "2px",
            borderRadius: "2px",
            background: gold,
            boxShadow: `0 0 8px rgba(229,169,60,0.55)`,
          }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
        />
      )}
    </button>
  );
}
