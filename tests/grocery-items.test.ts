import { beforeEach, describe, expect, it } from "vitest";
import { query } from "@/lib/db";
import { normalizeManualGroceryItem } from "@/lib/domain";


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

import { GET as getList } from "@/app/api/grocery-list/route";
import { POST as createItem } from "@/app/api/grocery-items/route";
import { PATCH as updateItem } from "@/app/api/grocery-items/[id]/route";
import { PATCH as regenerate } from "@/app/api/grocery-list/regenerate/route";

const jsonRequest = (value: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(value), headers: { "content-type": "application/json" } });
const patchRequest = (value: unknown) => new Request("http://localhost/api", { method: "PATCH", body: JSON.stringify(value), headers: { "content-type": "application/json" } });

describe("grocery persistence API", () => {
  beforeEach(async () => {
    await query("TRUNCATE grocery_item_states, grocery_list_items, meal_plan_entries, ingredients, recipes, pantry_items, household_store_preferences CASCADE");
  });

  it("creates a manual item and reads it after reload", async () => {
    const created = await createItem(jsonRequest({ name: "  Milk ", quantity: 2, unit: " cartons ", store: "ALDI", note: " 2% " }));
    expect(created.status).toBe(201);
    const item = await created.json();
    const response = await getList();
    expect((await response.json()).items).toContainEqual({ ...item });
  });

  it("toggles purchased state for manual and generated items", async () => {
    const created = await createItem(jsonRequest({ name: "Milk", quantity: 1 }));
    const manual = await created.json();
    const manualPatch = await updateItem(patchRequest({ purchased: true }), { params: Promise.resolve({ id: manual.id }) });
    expect((await manualPatch.json()).purchased).toBe(true);

    const generatedPatch = await updateItem(patchRequest({ source: "generated", purchased: true }), { params: Promise.resolve({ id: "milk|carton|generic|||UNASSIGNED" }) });
    expect(generatedPatch.status).toBe(200);
    expect((await generatedPatch.json()).purchased).toBe(true);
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
});
