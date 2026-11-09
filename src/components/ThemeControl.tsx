"use client";

import { useEffect, useState } from "react";
import { parseStoredTheme, resolveTheme, STORAGE_KEY, type ThemeMode } from "@/lib/theme";

const modes: ThemeMode[] = ["system", "light", "dark"];
const labels: Record<ThemeMode, string> = { system: "System", light: "Light", dark: "Dark" };

export default function ThemeControl({ onChange }: { onChange?: (mode: ThemeMode) => void }) {
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const stored = parseStoredTheme(window.localStorage.getItem(STORAGE_KEY));
    const apply = (nextMode: ThemeMode) => {
      setMode(nextMode);
      document.documentElement.setAttribute("data-theme", resolveTheme(nextMode, media.matches));
    };
    apply(stored);
    const onChange = () => {
      const currentMode = parseStoredTheme(window.localStorage.getItem(STORAGE_KEY));
      if (currentMode === "system") {
        document.documentElement.setAttribute("data-theme", resolveTheme("system", media.matches));
      }
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function changeMode(nextMode: ThemeMode) {
    window.localStorage.setItem(STORAGE_KEY, nextMode);
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setMode(nextMode);
    onChange?.(nextMode);
    document.documentElement.setAttribute("data-theme", resolveTheme(nextMode, prefersDark));
  }

  return <div className="theme-control" role="radiogroup" aria-label="Color theme">
    <span className="theme-label">Theme</span>
    {modes.map((item) => <button key={item} type="button" role="radio" aria-checked={mode === item} className={mode === item ? "selected" : ""} onClick={() => changeMode(item)}>{labels[item]}</button>)}
  </div>;
}
