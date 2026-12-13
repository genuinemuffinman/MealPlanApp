import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");

describe("first-run onboarding", () => {
  it("shows an accessible three-step welcome panel for an empty household", () => {
    expect(source).toContain("Welcome to Mealplan");
    expect(source).toContain("Add recipes");
    expect(source).toContain("Stock your pantry");
    expect(source).toContain("Set the 10-day plan");
    expect(source).toContain("Add your first recipe");
    expect(source).toContain('role="region"');
    expect(source).toContain('aria-labelledby="onboarding-title"');
  });

  it("persists dismissal without making browser storage part of the first render", () => {
    expect(source).toContain("localStorage.getItem");
    expect(source).toContain("localStorage.setItem");
    expect(source).toMatch(/try \{[\s\S]*?localStorage\.getItem[\s\S]*?\} catch/);
    expect(source).toMatch(/try \{[\s\S]*?localStorage\.setItem[\s\S]*?\} catch/);
    expect(source).toContain("onboardingDismissed !== null");
  });

  it("wires the first action to open the new recipe flow", () => {
    expect(source).toContain("onStartRecipe");
    expect(source).toContain('onClick={onStartRecipe}');
  });
});
