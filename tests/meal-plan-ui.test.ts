import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const mealPlanSource = source.slice(source.indexOf("function MealPlan"), source.indexOf("function Empty"));

describe("day meal editor UI contract", () => {
  it("renders fixed meal summaries and opens a draft editor with entree and side controls", () => {
    expect(mealPlanSource).toContain("MEAL_SLOTS");
    expect(mealPlanSource).toContain('slot[0] + slot.slice(1).toLowerCase()');
    expect(mealPlanSource).toContain('Set meals');
    expect(mealPlanSource).toContain('aria-label={`${slot} entrée`}');
    expect(mealPlanSource).toContain('Add a Side');
    expect(mealPlanSource).toContain('aria-label={`${slot} remove side ${sideIndex + 1}`}');
    expect(mealPlanSource).toContain('Recommended for');
    expect(mealPlanSource).toContain('role="dialog"');
  });

  it("filters entree and side options by recipe role while allowing dual-role recipes in both", () => {
    expect(mealPlanSource).toContain('const recipeOptions = (role: RecipeRole, selectedId: string | null) => recipes.filter(recipe =>');
    expect(mealPlanSource).toContain('recipeOptions("ENTREE", draft[slot].entreeRecipeId)');
    expect(mealPlanSource).toContain('recipeOptions("SIDE", sideId)');
    expect(mealPlanSource).toContain('recipes.some(recipe => recipe.tags?.includes(slot as RecipeTag))');
  });

  it("keeps draft changes local until Save and preserves the dialog on save errors", () => {
    expect(mealPlanSource).toContain("setDraft");
    expect(mealPlanSource).toMatch(/catch \(e\)[\s\S]*?setError/);
    expect(mealPlanSource).toContain('type="submit"');
    expect(mealPlanSource).toContain('onClick={closeEditor}');
    expect(mealPlanSource).toContain('event.key === "Escape"');
    expect(mealPlanSource).toContain('event.target === event.currentTarget');
  });

  it("keeps role filtering separate from tag-based recommendations", () => {
    expect(mealPlanSource).toContain('const recipeOptions = (role: RecipeRole, selectedId: string | null) => recipes.filter(recipe =>');
    expect(mealPlanSource).toContain('recipes.some(recipe => recipe.tags?.includes(slot as RecipeTag))');
    expect(mealPlanSource).toContain("recommendations are hints; all recipes remain available");
  });

  it("preserves stale selected entree assignments as disabled visible options", () => {
    expect(mealPlanSource).toContain('Current selection: ${recipe.name} (role mismatch)');
    expect(mealPlanSource).toContain('disabled={roleMismatch}');
    expect(mealPlanSource).toContain('draft[slot].entreeRecipeId');
  });

  it("preserves stale selected side assignments as disabled visible options", () => {
    expect(mealPlanSource).toContain('Current selection: ${recipe.name} (role mismatch)');
    expect(mealPlanSource).toContain('recipeOptions("SIDE", sideId)');
    expect(mealPlanSource).toContain('disabled={roleMismatch}');
  });

  it("manages dialog focus and prevents duplicate saves", () => {
    expect(mealPlanSource).toContain("const editorTriggerRef = useRef<HTMLButtonElement | null>(null)");
    expect(mealPlanSource).toContain("const dialogRef = useRef<HTMLDivElement | null>(null)");
    expect(mealPlanSource).toContain('event.key !== "Tab"');
    expect(mealPlanSource).toContain("dialogRef.current?.focus");
    expect(mealPlanSource).toContain("editorTriggerRef.current?.focus");
    expect(mealPlanSource).toContain("savingRef.current) return");
    expect(mealPlanSource).toContain("aria-label={`${slot} entrée`}");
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
