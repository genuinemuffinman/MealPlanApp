import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ requireSession: vi.fn(async () => null) }));
import { query } from "@/lib/db";
import { buildGroceryList, normalizeManualGroceryItem } from "@/lib/domain";


describe("manual grocery items", () => {
  it("normalizes a valid manual grocery item", () => {
    expect(normalizeManualGroceryItem({ name: "  Bananas ", quantity: 6, unit: " each ", store: "ALDI", note: "yellow only" })).toEqual({ name: "Bananas", quantity: 6, unit: "each", store: "ALDI", note: "yellow only" });
  });
  it("rejects blank names, negative quantities, and invalid stores", () => {
    expect(() => normalizeManualGroceryItem({ name: " ", quantity: 1 })).toThrow(/name/i);
    expect(() => normalizeManualGroceryItem({ name: "Milk", quantity: -1 })).toThrow(/quantity/i);
    expect(() => normalizeManualGroceryItem({ name: "Milk", quantity: 1, store: "NOPE" })).toThrow(/store/i);
  });
});

import { GET as getList, getGroceryListResponse } from "@/app/api/grocery-list/route";
import { POST as createItem } from "@/app/api/grocery-items/route";
import { PATCH as updateItem } from "@/app/api/grocery-items/[id]/route";
import { PATCH as regenerate } from "@/app/api/grocery-list/regenerate/route";
import { mapPantryRows } from "@/app/api/grocery-list/route";
import { POST as createPantry } from "@/app/api/pantry/route";

const jsonRequest = (value: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(value), headers: { "content-type": "application/json" } });
const patchRequest = (value: unknown) => new Request("http://localhost/api", { method: "PATCH", body: JSON.stringify(value), headers: { "content-type": "application/json" } });
const rawPatchRequest = (body: string) => new Request("http://localhost/api", { method: "PATCH", body, headers: { "content-type": "application/json" } });

async function addGeneratedItem(name = "Milk") {
  await query("INSERT INTO recipes (id, name, servings) VALUES ($1, $2, 1)", ["recipe-1", "Recipe"]);
  await query("INSERT INTO ingredients (id, recipe_id, name, quantity, unit) VALUES ($1, 'recipe-1', $2, 1, 'carton')", ["ingredient-1", name]);
  await query("INSERT INTO meal_assignments (id, plan_date, meal_slot, entree_recipe_id) VALUES ('entry-1', CURRENT_DATE, 'DINNER', 'recipe-1')");
  const list = await getList();
  return (await list.json()).items.find((item: { source: string }) => item.source === "generated") as { key: string };
}

describe("grocery persistence API", () => {
  beforeEach(async () => {
    await query("TRUNCATE grocery_item_states, grocery_list_items, meal_assignments, meal_plan_entries, ingredients, recipes, pantry_items, household_store_preferences CASCADE");
  });

  it("creates a manual item and reads it after reload", async () => {
    const created = await createItem(jsonRequest({ name: "  Milk ", quantity: 2, unit: " cartons ", store: "ALDI", note: " 2% " }));
    expect(created.status).toBe(201);
    const item = await created.json();
    const response = await getList();
    expect((await response.json()).items).toContainEqual({ ...item });
  });

  it("generates groceries from entrées and ordered sides across meal slots", async () => {
    await query("INSERT INTO recipes (id, name, servings) VALUES ('entree', 'Pasta', 1), ('side-a', 'Salad', 1), ('side-b', 'Bread', 1)");
    await query("INSERT INTO ingredients (id, recipe_id, name, quantity, unit) VALUES ('i-entree', 'entree', 'pasta', 1, 'box'), ('i-side-a', 'side-a', 'lettuce', 2, 'cups'), ('i-side-b', 'side-b', 'bread', 1, 'loaf')");
    await query("INSERT INTO meal_assignments (id, plan_date, meal_slot, entree_recipe_id) VALUES ('assignment', CURRENT_DATE, 'LUNCH', 'entree')");
    await query("INSERT INTO meal_sides (meal_assignment_id, position, recipe_id) VALUES ('assignment', 0, 'side-a'), ('assignment', 1, 'side-b')");
    const items = (await getGroceryListResponse()).items.filter(item => item.source === "generated");
    expect(items.map(item => item.name)).toEqual(["pasta", "lettuce", "bread"]);
    expect(items[1]).toMatchObject({ recipeNames: ["Salad"] });
  });

  it("toggles purchased state for manual and generated items", async () => {
    const created = await createItem(jsonRequest({ name: "Milk", quantity: 1 }));
    const manual = await created.json();
    const manualPatch = await updateItem(patchRequest({ purchased: true }), { params: Promise.resolve({ id: manual.id }) });
    expect((await manualPatch.json()).purchased).toBe(true);

    const generated = await addGeneratedItem();
    const generatedPatch = await updateItem(patchRequest({ source: "generated", purchased: true }), { params: Promise.resolve({ id: generated.key }) });
    expect(generatedPatch.status).toBe(200);
    expect((await generatedPatch.json()).purchased).toBe(true);
  });

  it("returns a structured 400 for malformed PATCH JSON", async () => {
    const response = await updateItem(rawPatchRequest("{"), { params: Promise.resolve({ id: "missing" }) });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid JSON body." });
  });

  it("rejects unknown generated keys and unmarked generated updates", async () => {
    const unknown = await updateItem(patchRequest({ source: "generated", purchased: true }), { params: Promise.resolve({ id: "unknown-generated-key" }) });
    expect(unknown.status).toBe(404);
    const unmarked = await updateItem(patchRequest({ purchased: true }), { params: Promise.resolve({ id: "another-unknown-key" }) });
    expect(unmarked.status).toBe(404);
    expect((await query("SELECT item_key FROM grocery_item_states")).rowCount).toBe(0);
  });

  it("clears a manual store when PATCH explicitly supplies null", async () => {
    const created = await createItem(jsonRequest({ name: "Milk", quantity: 1, store: "ALDI" }));
    const item = await created.json();
    const response = await updateItem(patchRequest({ store: null }), { params: Promise.resolve({ id: item.id }) });
    expect(response.status).toBe(200);
    expect((await response.json()).store).toBe("UNASSIGNED");
    expect((await getList().then(result => result.json())).items[0].store).toBe("UNASSIGNED");
  });

  it("regeneration preserves unchecked manual items and removes checked rows and stale state", async () => {
    const unchecked = await (await createItem(jsonRequest({ name: "Keep", quantity: 1 }))).json();
    const checked = await (await createItem(jsonRequest({ name: "Remove", quantity: 1 }))).json();
    await updateItem(patchRequest({ purchased: true }), { params: Promise.resolve({ id: checked.id }) });
    await query("INSERT INTO grocery_item_states (item_key, purchased) VALUES ($1, false)", ["stale-key"]);
    const response = await regenerate();
    expect(response.status).toBe(200);
    const items = (await response.json()).items;
    expect(items.some((item: { id?: string }) => item.id === unchecked.id)).toBe(true);
    expect(items.some((item: { id?: string }) => item.id === checked.id)).toBe(false);
    expect((await query("SELECT item_key FROM grocery_item_states WHERE item_key='stale-key'")).rowCount).toBe(0);
  });

  it("hides a purchased generated item after regeneration while retaining a different generated item", async () => {
    const generated = await addGeneratedItem("Milk");
    await query("INSERT INTO ingredients (id, recipe_id, name, quantity, unit) VALUES ($1, 'recipe-1', $2, 1, 'dozen')", ["ingredient-2", "Eggs"]);
    const before = await getGroceryListResponse();
    const generatedItems = before.items.filter((item: { source: string }) => item.source === "generated") as Array<{ key: string; name: string; purchased: boolean }>;
    const eggs = generatedItems.find(item => item.name === "eggs");
    expect(eggs).toBeDefined();
    const purchased = await updateItem(patchRequest({ source: "generated", purchased: true }), { params: Promise.resolve({ id: generated.key }) });
    expect(purchased.status).toBe(200);
    const checkedBeforeRegen = (await getGroceryListResponse()).items.find(item => "key" in item && item.key === generated.key);
    expect(checkedBeforeRegen).toMatchObject({ key: generated.key, purchased: true });

    const response = await regenerate();
    expect(response.status).toBe(200);
    const items = (await response.json()).items as Array<{ key?: string; name?: string; source: string }>;
    expect(items.some(item => item.key === generated.key)).toBe(false);
    expect(items.some(item => item.key === eggs?.key)).toBe(true);
    expect((await query("SELECT purchased, cleared FROM grocery_item_states WHERE item_key=$1", [generated.key])).rows[0]).toEqual({ purchased: true, cleared: true });
    const afterReload = (await getGroceryListResponse()).items;
    expect(afterReload.some(item => "key" in item && item.key === generated.key)).toBe(false);
    expect(afterReload.some(item => "key" in item && item.key === eggs?.key)).toBe(true);
  });

  it("removes a cleared generated state when its key is absent from the fresh calculation", async () => {
    const generated = await addGeneratedItem("Apples");
    await query("INSERT INTO grocery_item_states (item_key, purchased, cleared) VALUES ($1, true, true)", [generated.key]);
    await query("DELETE FROM meal_assignments");
    const response = await regenerate();
    expect(response.status).toBe(200);
    expect((await query("SELECT item_key FROM grocery_item_states WHERE item_key=$1", [generated.key])).rowCount).toBe(0);
  });
});

describe("pantry controls", () => {
  beforeEach(async () => {
    await query("TRUNCATE pantry_items CASCADE");
  });

  it("maps persisted pantry brand controls and normalizes Date expiry values", () => {
    expect(mapPantryRows([{ name: "Ground Beef", quantity: "1", unit: "lb", location: "FREEZER", expiryDate: new Date("2026-11-13T00:00:00Z"), allow_generic: false, required_brand: "  Acme  " }])).toEqual([
      { name: "Ground Beef", quantity: 1, unit: "lb", location: "FREEZER", expiryDate: "2026-11-13", allowGeneric: false, requiredBrand: "  Acme  " },
    ]);
  });

  it("keeps pantry stock with null or undefined expiry dates usable", () => {
    const recipe = { id: "r", name: "Dinner", servings: 1, scheduledDate: "2026-11-15", ingredients: [{ name: "beans", quantity: 1, unit: "can" }] };
    for (const expiryDate of [null, undefined]) {
      const pantry = mapPantryRows([{ name: "beans", quantity: "1", unit: "can", location: "PANTRY", expiryDate }]);
      expect(pantry[0].expiryDate).toBe("");
      expect(buildGroceryList([recipe], pantry, {})).toEqual([]);
    }
  });

  it("persists strict brands and defaults legacy-shaped submissions to generic", async () => {
    const strict = await createPantry(jsonRequest({ name: "Ground Beef", quantity: 1, unit: "lb", location: "FREEZER", allowGeneric: false, requiredBrand: "Acme" }));
    expect(strict.status).toBe(201);
    const generic = await createPantry(jsonRequest({ name: "Beans", quantity: 2, unit: "cans", location: "PANTRY", requiredBrand: "Ignored" }));
    expect(generic.status).toBe(201);
    expect((await query("SELECT name, allow_generic, required_brand FROM pantry_items ORDER BY name")).rows).toEqual([
      { name: "Beans", allow_generic: true, required_brand: null },
      { name: "Ground Beef", allow_generic: false, required_brand: "Acme" },
    ]);
  });

  it("rejects a strict pantry item without a nonblank brand", async () => {
    const response = await createPantry(jsonRequest({ name: "Beans", quantity: 1, unit: "can", location: "PANTRY", allowGeneric: false, requiredBrand: "  " }));
    expect(response.status).toBe(400);
    expect((await response.json()).fieldErrors).toHaveProperty("requiredBrand");
  });
});
