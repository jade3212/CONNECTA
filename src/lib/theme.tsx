"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type ThemeId = "white-grey" | "night-obsidian" | "midnight-slate" | "forest-sage";
export type ThemeMode = "auto" | "manual";

export interface ThemePalette {
  id: ThemeId;
  name: string;
  isDark: boolean;
  bg: string;
  sidebar: string;
  card: string;
  cardElevated: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  bubbleOwn: string;
  bubbleOwnText: string;
  bubbleOther: string;
  bubbleOtherText: string;
  inputBg: string;
  hoverBg: string;
  activeBg: string;
  ambientGlow: string;
}

export const THEMES: Record<ThemeId, ThemePalette> = {
  "white-grey": {
    id: "white-grey",
    name: "White & Grey",
    isDark: false,
    bg: "bg-[#F3F4F6]",
    sidebar: "bg-[#FFFFFF]/90 backdrop-blur-xl",
    card: "bg-[#FFFFFF]",
    cardElevated: "bg-[#FFFFFF] shadow-[0_8px_30px_rgb(0,0,0,0.06)]",
    border: "border-[#E5E7EB]",
    text: "text-[#111827]",
    textMuted: "text-[#6B7280]",
    accent: "bg-[#111827]",
    accentText: "text-[#FFFFFF]",
    accentSoft: "bg-[#F3F4F6]",
    bubbleOwn: "bg-[#111827]",
    bubbleOwnText: "text-[#FFFFFF]",
    bubbleOther: "bg-[#FFFFFF] border border-[#E5E7EB]",
    bubbleOtherText: "text-[#111827]",
    inputBg: "bg-[#F3F4F6]",
    hoverBg: "hover:bg-[#F3F4F6]",
    activeBg: "bg-[#E5E7EB]/70",
    ambientGlow:
      "radial-gradient(circle at 18% 15%, rgba(209, 213, 219, 0.45), transparent 55%), radial-gradient(circle at 82% 85%, rgba(229, 231, 235, 0.55), transparent 55%)",
  },
  "night-obsidian": {
    id: "night-obsidian",
    name: "Night Obsidian",
    isDark: true,
    bg: "bg-[#0B0C0E]",
    sidebar: "bg-[#121418]/90 backdrop-blur-xl",
    card: "bg-[#15181E]",
    cardElevated: "bg-[#191D24] shadow-[0_12px_36px_rgb(0,0,0,0.45)]",
    border: "border-[#252A34]",
    text: "text-[#F3F4F6]",
    textMuted: "text-[#9CA3AF]",
    accent: "bg-[#F3F4F6]",
    accentText: "text-[#0B0C0E]",
    accentSoft: "bg-[#1F242D]",
    bubbleOwn: "bg-[#F3F4F6]",
    bubbleOwnText: "text-[#0B0C0E]",
    bubbleOther: "bg-[#191D24] border border-[#252A34]",
    bubbleOtherText: "text-[#F3F4F6]",
    inputBg: "bg-[#1A1E26]",
    hoverBg: "hover:bg-[#1E232C]",
    activeBg: "bg-[#252B36]",
    ambientGlow:
      "radial-gradient(circle at 20% 15%, rgba(55, 65, 81, 0.22), transparent 55%), radial-gradient(circle at 80% 85%, rgba(31, 41, 55, 0.28), transparent 55%)",
  },
  "midnight-slate": {
    id: "midnight-slate",
    name: "Midnight Slate",
    isDark: true,
    bg: "bg-[#0F172A]",
    sidebar: "bg-[#1E293B]/90 backdrop-blur-xl",
    card: "bg-[#1E293B]",
    cardElevated: "bg-[#243247] shadow-[0_12px_36px_rgb(2,6,23,0.5)]",
    border: "border-[#334155]",
    text: "text-[#F8FAFC]",
    textMuted: "text-[#94A3B8]",
    accent: "bg-[#E2E8F0]",
    accentText: "text-[#0F172A]",
    accentSoft: "bg-[#293548]",
    bubbleOwn: "bg-[#E2E8F0]",
    bubbleOwnText: "text-[#0F172A]",
    bubbleOther: "bg-[#1E293B] border border-[#334155]",
    bubbleOtherText: "text-[#F8FAFC]",
    inputBg: "bg-[#263349]",
    hoverBg: "hover:bg-[#29374F]",
    activeBg: "bg-[#334155]/80",
    ambientGlow:
      "radial-gradient(circle at 18% 18%, rgba(71, 85, 105, 0.25), transparent 55%), radial-gradient(circle at 82% 82%, rgba(30, 41, 59, 0.35), transparent 55%)",
  },
  "forest-sage": {
    id: "forest-sage",
    name: "Forest Sage",
    isDark: false,
    bg: "bg-[#EFF3F0]",
    sidebar: "bg-[#F8FAF8]/90 backdrop-blur-xl",
    card: "bg-[#FFFFFF]",
    cardElevated: "bg-[#FFFFFF] shadow-[0_8px_30px_rgb(20,40,28,0.06)]",
    border: "border-[#DCE4DE]",
    text: "text-[#16241B]",
    textMuted: "text-[#5C6F63]",
    accent: "bg-[#1F3A2B]",
    accentText: "text-[#FFFFFF]",
    accentSoft: "bg-[#E4ECE6]",
    bubbleOwn: "bg-[#1F3A2B]",
    bubbleOwnText: "text-[#FFFFFF]",
    bubbleOther: "bg-[#FFFFFF] border border-[#DCE4DE]",
    bubbleOtherText: "text-[#16241B]",
    inputBg: "bg-[#E8EFEA]",
    hoverBg: "hover:bg-[#E8EFEA]",
    activeBg: "bg-[#DCE6DF]",
    ambientGlow:
      "radial-gradient(circle at 20% 15%, rgba(187, 210, 195, 0.4), transparent 55%), radial-gradient(circle at 80% 85%, rgba(212, 226, 216, 0.5), transparent 55%)",
  },
};

function getTimeBasedTheme(): ThemeId {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18 ? "white-grey" : "night-obsidian";
}

interface ThemeContextValue {
  themeId: ThemeId;
  mode: ThemeMode;
  palette: ThemePalette;
  setTheme: (id: ThemeId) => void;
  setAutoMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>("auto");
  const [themeId, setThemeId] = useState<ThemeId>("white-grey");

  useEffect(() => {
    const savedMode = localStorage.getItem("connecta_theme_mode") as ThemeMode | null;
    const savedId = localStorage.getItem("connecta_theme_id") as ThemeId | null;

    if (savedMode === "manual" && savedId && THEMES[savedId]) {
      setMode("manual");
      setThemeId(savedId);
    } else {
      setMode("auto");
      setThemeId(getTimeBasedTheme());
    }
  }, []);

  useEffect(() => {
    if (mode !== "auto") return;
    setThemeId(getTimeBasedTheme());
    const interval = setInterval(() => {
      setThemeId(getTimeBasedTheme());
    }, 60_000);
    return () => clearInterval(interval);
  }, [mode]);

  const setTheme = (id: ThemeId) => {
    setMode("manual");
    setThemeId(id);
    localStorage.setItem("connecta_theme_mode", "manual");
    localStorage.setItem("connecta_theme_id", id);
  };

  const setAutoMode = () => {
    setMode("auto");
    const autoId = getTimeBasedTheme();
    setThemeId(autoId);
    localStorage.setItem("connecta_theme_mode", "auto");
  };

  return (
    <ThemeContext.Provider
      value={{
        themeId,
        mode,
        palette: THEMES[themeId],
        setTheme,
        setAutoMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}