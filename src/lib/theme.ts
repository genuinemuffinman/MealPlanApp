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

export function subscribeToThemeMedia(
  mode: ThemeMode,
  media: MediaQueryList,
  onChange: (event: MediaQueryListEvent) => void,
): (() => void) | undefined {
  if (mode !== "system") return undefined;
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
