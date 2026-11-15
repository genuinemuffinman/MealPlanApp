import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");

describe("settings page", () => {
  it("owns theme controls, store defaults, and placeholders outside Grocery List", () => {
    expect(page).toMatch(/aria-label=\"Open settings\"/);
    expect(page).not.toMatch(/\\[\\\"settings\\\", \\\"Settings\\\"\\]/);
    expect(page).toMatch(/function Settings\(/);
    expect(page).toMatch(/<ThemeControl \/>/);
    expect(page).toMatch(/Ko-fi/);
    expect(page).toMatch(/App information/);
    const grocery = page.slice(page.indexOf("function GroceryList"), page.indexOf("function Settings"));
    expect(grocery).not.toMatch(/<ThemeControl/);
    expect(grocery).not.toMatch(/HOUSEHOLD DEFAULTS/);
  });
});

describe("settings loading", () => {
  it("loads store defaults independently from the grocery list", () => {
    expect(page).toMatch(/async function loadGroceryList\(\)/);
    expect(page).toMatch(/async function loadStoreDefaults\(\)/);
    expect(page).toMatch(/loadStoreDefaults\(\)/);
    expect(page).toMatch(/loadGroceryList\(\)/);
    expect(page).not.toMatch(/async function loadGrocery\(\)/);
  });
});

describe("recipe workflow", () => {
  it("keeps recipes library-first with an accessible add/edit modal", () => {
    expect(page).toMatch(/Add\/import recipe/);
    expect(page).toMatch(/role="dialog"/);
    expect(page).toMatch(/Edit/);
    expect(page).toMatch(/body, id\) => create\(id \? `\/api\/recipes\/\$\{id\}` : "\/api\/recipes", body, id \? "PATCH" : "POST"\)/);
    expect(page).toMatch(/\/api\/recipes\/\$\{id\}/);
  });

  it("renders collapsed recipe summaries with accessible disclosure and time fields", () => {
    expect(page).toContain("aria-expanded={expanded}");
    expect(page).toMatch(/prepTimeMinutes/);
    expect(page).toMatch(/cookTimeMinutes/);
    expect(page).toContain("ref={element => { ingredientInputRefs.current[i] = element; }}");
  });

  it("places ingredient store controls in an accessible context popup and adds after rows", () => {
    expect(page).toMatch(/aria-expanded=\{openIngredientMenu === i\}/);
    expect(page).toMatch(/aria-controls=\{`ingredient-store-menu-\$\{i\}`\}/);
    expect(page).toMatch(/id=\{`ingredient-store-menu-\$\{i\}`\}/);
    expect(page).toMatch(/className="text-button add-ingredient"/);
    expect(page).toMatch(/ingredients\.map[\s\S]*?add-ingredient/);
  });
});
