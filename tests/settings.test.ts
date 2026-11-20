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

  it("renders plain Ko-fi support text and a separate coffee button with safe external attributes", () => {
    const support = page.slice(page.indexOf('<p className="eyebrow">SUPPORT</p>'), page.indexOf('<p className="eyebrow">ABOUT</p>'));
    expect(support).toContain("<h3>Support on Ko-fi</h3>");
    expect(support).not.toMatch(/<h3>\s*<a[^>]*>Support on Ko-fi<\/a>\s*<\/h3>/);
    expect(support).toMatch(/<a className="primary support-button" href="https:\/\/ko-fi\.com\/genuinemuffinman" target="_blank" rel="noopener noreferrer">Buy me a coffee<\/a>/);
    expect(support).not.toMatch(/future release|Coming soon/);
  });

  it("keeps the settings pane scrollable within the mobile viewport", () => {
    const styles = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    const pane = styles.slice(styles.indexOf(".settings-pane"), styles.indexOf(".support-button"));
    expect(pane).toContain("max-height:calc(100dvh - 24px)");
    expect(pane).toContain("overflow-y:auto");
  });
});

describe("pantry generic preference", () => {
  it("uses Generic as the checkbox label and accessible name", () => {
    const pantry = page.slice(page.indexOf("function Pantry"), page.indexOf("function MealPlan"));
    expect(pantry).toContain('checked={form.allowGeneric}');
    expect(pantry).toMatch(/<label className="generic-control" htmlFor="allow-generic">\s*<input id="allow-generic" type="checkbox" checked=\{form\.allowGeneric\}/);
    expect(pantry).toContain('<span>Generic</span></label>');
    expect(pantry).not.toContain("Allow generic");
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

  it("waits for store defaults before opening settings and disables stale saves", () => {
    expect(page).toMatch(/const \[storeDefaults, setStoreDefaults\] = useState<HouseholdStorePreferences \| null>\(null\)/);
    expect(page).toMatch(/async function openSettings\(\) \{[\s\S]*?await loadStoreDefaults\(\);[\s\S]*?setSettingsOpen\(true\);/);
    expect(page).toMatch(/onClick=\{openSettings\}/);
    expect(page).toMatch(/saveDisabled=\{storeDefaults === null \|\| settingsLoading\}/);
    expect(page).toMatch(/disabled=\{saveDisabled\}/);
    expect(page).toMatch(/settingsLoading/);
  });

  it("invalidates populated settings before a reload so failures cannot save stale defaults", () => {
    expect(page).toMatch(/async function openSettings\(\) \{[\s\S]*?setStoreDefaults\(null\);[\s\S]*?await loadStoreDefaults\(\);[\s\S]*?catch \(error\)/);
    expect(page).toMatch(/saveDisabled=\{storeDefaults === null \|\| settingsLoading\}/);
    expect(page).toMatch(/catch \(error\) \{ setSettingsError\(error instanceof Error \? error\.message : "Could not load store defaults\."\); \}/);
  });

  it("closes the open settings pane when Escape is pressed", () => {
    expect(page).toMatch(/useEffect\(\(\) => \{ const close = \(event: KeyboardEvent\) => \{ if \(event\.key === "Escape" && settingsOpen\) setSettingsOpen\(false\); \}; window\.addEventListener\("keydown", close\); return \(\) => window\.removeEventListener\("keydown", close\); \}, \[settingsOpen\]\);/);
  });
});

describe("recipe disclosure markup", () => {
  it("does not nest a heading inside the disclosure button", () => {
    const summary = page.slice(page.indexOf('className="recipe-summary"'), page.indexOf('<button className="text-button" type="button" onClick={() => openForm(recipe)}'));
    expect(summary).not.toMatch(/<button[\s\S]*<h3/);
    expect(page).toContain("<h3 className=\"recipe-title\">");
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

  it("passes deletion through Home and exposes a guarded edit-modal confirmation", () => {
    expect(page).toMatch(/onDelete=\{async \(id\) => \{[\s\S]*?fetch\(`\/api\/recipes\/\$\{id\}`, \{ method: "DELETE" \}\)/);
    expect(page).toMatch(/async function deleteRecipe\(\)/);
    expect(page).toMatch(/await onDelete\(editingRecipe\.id\)/);
    expect(page).toMatch(/Delete recipe/);
    expect(page).toMatch(/Confirm delete/);
    expect(page).toMatch(/Cancel deletion/);
    expect(page).toMatch(/editingRecipe && !deleteConfirmation/);
    expect(page).toMatch(/deleteConfirmation &&/);
    expect(page).toMatch(/setDeleteConfirmation\(true\)/);
  });

  it("places ingredient store controls in an accessible context popup and adds after rows", () => {
    expect(page).toMatch(/aria-expanded=\{openIngredientMenu === i\}/);
    expect(page).toMatch(/aria-controls=\{`ingredient-store-menu-\$\{i\}`\}/);
    expect(page).toMatch(/id=\{`ingredient-store-menu-\$\{i\}`\}/);
    expect(page).toMatch(/className="text-button add-ingredient"/);
    expect(page).toMatch(/ingredients\.map[\s\S]*?add-ingredient/);
  });
});

describe("recipe metadata controls", () => {
  it("renders accessible mealtime and role checkbox groups", () => {
    const recipes = page.slice(page.indexOf("function Recipes"), page.indexOf("function GroceryList"));
    expect(recipes).toContain('aria-label="Recommended mealtimes"');
    expect(recipes).toContain('aria-label="Recipe roles"');
    expect(recipes).toMatch(/id=\{`recipe-mealtime-\$\{tag\.toLowerCase\(\)\}`\}/);
    expect(recipes).toMatch(/id=\{`recipe-role-\$\{role\.toLowerCase\(\)\}`\}/);
  });

  it("prefills metadata and defaults new recipes to an entree", () => {
    const recipes = page.slice(page.indexOf("function Recipes"), page.indexOf("function GroceryList"));
    expect(recipes).toMatch(/const \[tags, setTags\] = useState<RecipeTag\[]>\(\[\]\)/);
    expect(recipes).toMatch(/const \[roles, setRoles\] = useState<RecipeRole\[]>\(\[\"ENTREE\"\]\)/);
    expect(recipes).toMatch(/setTags\(recipe\?\.tags \?\? \[\]\)/);
    expect(recipes).toMatch(/setRoles\(recipe\?\.roles\?\.length \? recipe\.roles : \[\"ENTREE\"\]\)/);
  });

  it("round trips tags and roles in create and edit payloads", () => {
    const recipes = page.slice(page.indexOf("function Recipes"), page.indexOf("function GroceryList"));
    expect(recipes).toMatch(/tags, roles, ingredients:/);
    expect(recipes).toContain("checked={tags.includes(tag)}");
    expect(recipes).toContain("checked={roles.includes(role)}");
    expect(recipes).toMatch(/setRoles\(current => current\.includes\(role\) \? current\.filter\(value => value !== role\) : \[\.\.\.current, role\]\)/);
  });
});
