export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const STORAGE_KEY = "mealplan-theme-mode";

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  return prefersDark ? "dark" : "light";
}

export function parseStoredTheme(value: string | null): ThemeMode {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

export function readStoredTheme(getStorage: () => Pick<Storage, "getItem">): ThemeMode {
  try {
    return parseStoredTheme(getStorage().getItem(STORAGE_KEY));
  } catch {
    return "system";
  }
}

export function writeStoredTheme(getStorage: () => Pick<Storage, "setItem">, mode: ThemeMode): ThemeMode {
  try {
    getStorage().setItem(STORAGE_KEY, mode);
  } catch {
    // Storage can be unavailable or full; the in-memory React state still applies.
  }
  return mode;
}

export function subscribeToThemeMedia(
  mode: ThemeMode,
  media: MediaQueryList,
  onChange: (event: MediaQueryListEvent) => void,
): (() => void) | undefined {
  if (mode !== "system") return undefined;
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
