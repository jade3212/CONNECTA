"use client";

import React, { useEffect, useState } from "react";

const THEMES = ["dark", "midnight", "emerald", "light"] as const;
type ThemeMode = (typeof THEMES)[number];

export default function ThemeSwitcher() {
  const [theme, setTheme] = useState<ThemeMode>("dark");

  useEffect(() => {
    const saved = (localStorage.getItem("connecta-theme") as ThemeMode | null) || "dark";
    setTheme(saved);
    document.documentElement.setAttribute("data-theme", saved);
  }, []);

  const applyTheme = (next: ThemeMode) => {
    setTheme(next);
    localStorage.setItem("connecta-theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
      {THEMES.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => applyTheme(t)}
          className={`rounded-lg px-2.5 py-1 text-xs capitalize transition ${
            theme === t ? "bg-violet-600 text-white font-medium" : "text-white/65 hover:text-white"
          }`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}