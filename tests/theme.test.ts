import { describe, expect, it } from "vitest";
import { STORAGE_KEY, parseStoredTheme, resolveTheme, themeAttribute } from "@/lib/theme";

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

  it("returns the document data-theme value", () => {
    expect(themeAttribute("system", true)).toBe("dark");
    expect(themeAttribute("system", false)).toBe("light");
    expect(themeAttribute("light", true)).toBe("light");
    expect(themeAttribute("dark", false)).toBe("dark");
  });
});
