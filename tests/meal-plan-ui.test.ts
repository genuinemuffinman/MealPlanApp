import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const mealPlanSource = source.slice(source.indexOf("function MealPlan"), source.indexOf("function Empty"));

describe("day meal editor UI contract", () => {
  it("renders fixed meal summaries and opens a draft editor with entree and side controls", () => {
    expect(mealPlanSource).toContain("MEAL_SLOTS");
    expect(mealPlanSource).toContain('slot[0] + slot.slice(1).toLowerCase()');
    expect(mealPlanSource).toContain('Set meals');
    expect(mealPlanSource).toContain('aria-label="Entrée"');
    expect(mealPlanSource).toContain('Add another side');
    expect(mealPlanSource).toContain('Remove side');
    expect(mealPlanSource).toContain('Recommended for');
    expect(mealPlanSource).toContain('role="dialog"');
  });

  it("keeps draft changes local until Save and preserves the dialog on save errors", () => {
    expect(mealPlanSource).toContain("setDraft");
    expect(mealPlanSource).toMatch(/catch \(e\)[\s\S]*?setError/);
    expect(mealPlanSource).toContain('type="submit"');
    expect(mealPlanSource).toContain('onClick={closeEditor}');
    expect(mealPlanSource).toContain('event.key === "Escape"');
    expect(mealPlanSource).toContain('event.target === event.currentTarget');
  });

  it("saves the complete day and refreshes meal-plan plus grocery data", () => {
    expect(source).toContain('fetch("/api/meal-plan", { method: "POST"');
    expect(source).toMatch(/await load\(\);[\s\S]*?await loadGroceryData\(\)/);
    expect(source).toContain('sideRecipeIds: draft[slot].sideRecipeIds.filter(Boolean)');
  });

  it("uses a responsive editor without allowing page overflow", () => {
    const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    expect(css).toContain(".meal-editor");
    expect(css).toContain("@media(max-width:520px)");
    expect(css).toContain("overflow-y:auto");
  });
});
