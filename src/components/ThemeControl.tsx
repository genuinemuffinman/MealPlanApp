"use client";

import { useEffect, useState } from "react";
import { readStoredTheme, resolveTheme, subscribeToThemeMedia, writeStoredTheme, type ThemeMode } from "@/lib/theme";

const modes: ThemeMode[] = ["system", "light", "dark"];
const labels: Record<ThemeMode, string> = { system: "System", light: "Light", dark: "Dark" };

export default function ThemeControl({ onChange }: { onChange?: (mode: ThemeMode) => void }) {
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const stored = readStoredTheme(() => window.localStorage);
    queueMicrotask(() => setMode(stored));
    document.documentElement.setAttribute("data-theme", resolveTheme(stored, media.matches));
    const handleMediaChange = () => {
      document.documentElement.setAttribute("data-theme", resolveTheme("system", media.matches));
    };
    return subscribeToThemeMedia(stored, media, handleMediaChange);
  }, []);

  function changeMode(nextMode: ThemeMode) {
    const appliedMode = writeStoredTheme(() => window.localStorage, nextMode);
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setMode(appliedMode);
    onChange?.(nextMode);
    document.documentElement.setAttribute("data-theme", resolveTheme(nextMode, prefersDark));
  }

  return <div className="theme-control" role="radiogroup" aria-label="Color theme">
    <span className="theme-label">Theme</span>
    {modes.map((item) => <label key={item} className={`theme-option${mode === item ? " selected" : ""}`}>
      <input type="radio" name="theme-mode" value={item} checked={mode === item} onChange={() => changeMode(item)} />
      <span>{labels[item]}</span>
    </label>)}
  </div>;
}
