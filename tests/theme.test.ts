import { describe, expect, it } from "vitest";
import {
  STORAGE_KEY,
  parseStoredTheme,
  readStoredTheme,
  resolveTheme,
  subscribeToThemeMedia,
  writeStoredTheme,
} from "@/lib/theme";

describe("theme resolution", () => {
  it("resolves System from the supplied media-query result", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("keeps Light and Dark as explicit overrides", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("falls back malformed stored values to System", () => {
    expect(parseStoredTheme(null)).toBe("system");
    expect(parseStoredTheme("solarized")).toBe("system");
    expect(parseStoredTheme("dark")).toBe("dark");
    expect(STORAGE_KEY).toBe("mealplan-theme-mode");
  });

  it("falls back to System when storage reads throw", () => {
    const storage = { getItem: () => { throw new Error("storage blocked"); } } as unknown as Storage;

    expect(readStoredTheme(() => storage)).toBe("system");
  });

  it("keeps the current-session theme when storage writes throw", () => {
    const storage = { setItem: () => { throw new Error("quota exceeded"); } } as unknown as Storage;

    expect(writeStoredTheme(() => storage, "dark")).toBe("dark");
  });

  it("falls back to System when acquiring storage throws", () => {
    expect(readStoredTheme(() => { throw new Error("storage unavailable"); })).toBe("system");
  });

  it("subscribes to media changes only for System and cleans up", () => {
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    const media = {
      addEventListener: (_: "change", listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
      removeEventListener: (_: "change", listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
    } as unknown as MediaQueryList;
    const onChange = () => undefined;

    expect(subscribeToThemeMedia("light", media, onChange)).toBeUndefined();
    expect(listeners.size).toBe(0);

    const cleanup = subscribeToThemeMedia("system", media, onChange);
    expect(listeners.size).toBe(1);
    cleanup?.();
    expect(listeners.size).toBe(0);

    const secondCleanup = subscribeToThemeMedia("dark", media, onChange);
    expect(secondCleanup).toBeUndefined();
    expect(listeners.size).toBe(0);
  });
});
