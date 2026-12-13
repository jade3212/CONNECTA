"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

export type ThemeMode = "auto" | "minimal" | "night" | "midnight" | "emerald";
export type ResolvedTheme = "minimal" | "night" | "midnight" | "emerald";

export interface ThemePalette {
  id: ResolvedTheme;
  label: string;
  bg: string;
  panel: string;
  subPanel: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  hover: string;
  inputBg: string;
  inputText: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  bubbleSelf: string;
  bubblePeer: string;
  cardElevated: string;
  glassHeader: string;
  ambientGlow: string;
}

export const PALETTES: Record<ResolvedTheme, ThemePalette> = {
  minimal: {
    id: "minimal",
    label: "Minimal White & Grey",
    bg: "bg-[#f5f6f8]",
    panel: "bg-white",
    subPanel: "bg-[#fafafa]",
    card: "bg-white",
    border: "border-zinc-200",
    text: "text-zinc-900",
    muted: "text-zinc-500",
    hover: "hover:bg-zinc-100",
    inputBg: "bg-zinc-100",
    inputText: "text-zinc-900",
    accent: "bg-zinc-900 text-white",
    accentHover: "hover:bg-zinc-800",
    accentSoft: "bg-zinc-100 text-zinc-900",
    bubbleSelf: "bg-zinc-900 text-white",
    bubblePeer: "bg-zinc-100 text-zinc-900 border border-zinc-200/80",
    cardElevated: "bg-white shadow-[0_8px_30px_-12px_rgba(0,0,0,0.12)]",
    glassHeader: "bg-white/85 backdrop-blur-md",
    ambientGlow:
      "radial-gradient(60rem 40rem at 10% -10%, rgba(124,92,252,0.10), transparent 60%), radial-gradient(50rem 34rem at 110% 0%, rgba(56,189,248,0.08), transparent 55%)",
  },
  night: {
    id: "night",
    label: "Night Obsidian",
    bg: "bg-[#09090b]",
    panel: "bg-[#111114]",
    subPanel: "bg-[#141418]",
    card: "bg-[#18181b]",
    border: "border-zinc-800",
    text: "text-zinc-100",
    muted: "text-zinc-400",
    hover: "hover:bg-zinc-800/70",
    inputBg: "bg-zinc-900",
    inputText: "text-zinc-100",
    accent: "bg-zinc-100 text-zinc-900",
    accentHover: "hover:bg-white",
    accentSoft: "bg-zinc-800 text-zinc-100",
    bubbleSelf: "bg-zinc-100 text-zinc-900",
    bubblePeer: "bg-zinc-800/90 text-zinc-100 border border-zinc-700/70",
    cardElevated: "bg-[#18181b] shadow-[0_8px_30px_-12px_rgba(0,0,0,0.7)]",
    glassHeader: "bg-[#111114]/85 backdrop-blur-md",
    ambientGlow:
      "radial-gradient(60rem 40rem at 10% -10%, rgba(124,92,252,0.16), transparent 60%), radial-gradient(50rem 34rem at 110% 0%, rgba(56,189,248,0.10), transparent 55%)",
  },
  midnight: {
    id: "midnight",
    label: "Midnight Slate",
    bg: "bg-[#060b14]",
    panel: "bg-[#0b1322]",
    subPanel: "bg-[#0e182b]",
    card: "bg-[#111d33]",
    border: "border-slate-800",
    text: "text-slate-100",
    muted: "text-slate-400",
    hover: "hover:bg-slate-800/70",
    inputBg: "bg-slate-900",
    inputText: "text-slate-100",
    accent: "bg-sky-600 text-white",
    accentHover: "hover:bg-sky-500",
    accentSoft: "bg-sky-950 text-sky-200",
    bubbleSelf: "bg-sky-600 text-white",
    bubblePeer: "bg-slate-800 text-slate-100",
    cardElevated: "bg-[#111d33] shadow-[0_8px_30px_-12px_rgba(0,0,0,0.75)]",
    glassHeader: "bg-[#0b1322]/85 backdrop-blur-md",
    ambientGlow:
      "radial-gradient(60rem 40rem at 10% -10%, rgba(56,189,248,0.18), transparent 60%), radial-gradient(50rem 34rem at 110% 0%, rgba(124,92,252,0.12), transparent 55%)",
  },
  emerald: {
    id: "emerald",
    label: "Forest Sage",
    bg: "bg-[#07110e]",
    panel: "bg-[#0c1a16]",
    subPanel: "bg-[#0f211c]",
    card: "bg-[#122822]",
    border: "border-emerald-900/70",
    text: "text-emerald-50",
    muted: "text-emerald-300/65",
    hover: "hover:bg-emerald-900/50",
    inputBg: "bg-emerald-950",
    inputText: "text-emerald-50",
    accent: "bg-emerald-600 text-white",
    accentHover: "hover:bg-emerald-500",
    accentSoft: "bg-emerald-950 text-emerald-200",
    bubbleSelf: "bg-emerald-600 text-white",
    bubblePeer: "bg-emerald-950/90 text-emerald-50",
    cardElevated: "bg-[#122822] shadow-[0_8px_30px_-12px_rgba(0,0,0,0.75)]",
    glassHeader: "bg-[#0c1a16]/85 backdrop-blur-md",
    ambientGlow:
      "radial-gradient(60rem 40rem at 10% -10%, rgba(16,185,129,0.16), transparent 60%), radial-gradient(50rem 34rem at 110% 0%, rgba(56,189,248,0.08), transparent 55%)",
  },
};

function resolveByClock(): ResolvedTheme {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 19 ? "minimal" : "night";
}

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  palette: ThemePalette;
  timePeriodLabel: string;
  setMode: (next: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("auto");
  const [clockTheme, setClockTheme] = useState<ResolvedTheme>("minimal");

  useEffect(() => {
    const saved = localStorage.getItem("connecta-theme-mode") as ThemeMode | null;
    if (saved && ["auto", "minimal", "night", "midnight", "emerald"].includes(saved)) {
      setModeState(saved);
    }
    setClockTheme(resolveByClock());

    const timer = setInterval(() => {
      setClockTheme(resolveByClock());
    }, 60_000);

    return () => clearInterval(timer);
  }, []);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    localStorage.setItem("connecta-theme-mode", next);
  };

  const resolved: ResolvedTheme = mode === "auto" ? clockTheme : mode;
  const palette = PALETTES[resolved];

  const timePeriodLabel = useMemo(() => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return "Morning";
    if (h >= 12 && h < 17) return "Afternoon";
    if (h >= 17 && h < 20) return "Evening";
    return "Night";
  }, [clockTheme]);

  return (
    <ThemeContext.Provider value={{ mode, resolved, palette, timePeriodLabel, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}