import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";
import type { QueryResultRow } from "pg";
import {
  STORE_CODES,
  buildGroceryList,
  type GeneratedGroceryItem,
  type IngredientInput,
  type ManualGroceryItem,
  type PantryInput,
  type PlannedRecipe,
  type StoreCode,
  validateStorePreferences,
  normalizeDateOnly,
  normalizeMealSlot,
  normalizeRecipeRole,
  comparePlannedRecipes,
  tenDates,
} from "@/lib/domain";

export const dynamic = "force-dynamic";
export type GroceryListRow = {
  plan_date: string | Date; meal_slot?: string | null; component_type?: string | null; component_position?: number | null; recipe_id: string | null; recipe_name: string | null;
  recipe_servings: number | string | null; ingredient_name: string | null;
  ingredient_quantity: number | string | null; ingredient_unit: string | null;
  allow_generic: boolean | null; required_brand: string | null; default_store: StoreCode | null;
};
function numberValue(value: number | string | null): number { return typeof value === "number" ? value : Number(value ?? 0); }
export function mapGroceryListRows(rows: GroceryListRow[]): PlannedRecipe[] {
  const recipes = new Map<string, PlannedRecipe>();
  for (const row of rows) {
    if (!row.recipe_id || !row.recipe_name || row.recipe_servings == null || row.ingredient_name == null) continue;
    const scheduledDate = normalizeDateOnly(row.plan_date);
    const mealSlot = normalizeMealSlot(row.meal_slot ?? "DINNER");
    const componentType = normalizeRecipeRole(row.component_type ?? "ENTREE");
    const componentPosition = row.component_position ?? (componentType === "SIDE" ? 0 : 0);
    const key = `${row.recipe_id}:${scheduledDate}:${mealSlot}:${componentType}:${componentPosition}`;
    const recipe = recipes.get(key) ?? {
      id: row.recipe_id, name: row.recipe_name, servings: numberValue(row.recipe_servings), scheduledDate,
      ...(row.meal_slot !== undefined || row.component_type !== undefined || row.component_position !== undefined ? { mealSlot, componentType, componentPosition } : {}),
      plannedServings: undefined, ingredients: [],
    };
    const ingredient: IngredientInput = { name: row.ingredient_name, quantity: numberValue(row.ingredient_quantity), unit: row.ingredient_unit ?? "", allowGeneric: row.allow_generic ?? true, requiredBrand: row.required_brand, defaultStore: row.default_store };
    recipe.ingredients.push(ingredient); recipes.set(key, recipe);
  }
  return [...recipes.values()].sort(comparePlannedRecipes);
}
type PantryRow = Pick<PantryInput, "name" | "unit" | "location" | "expiryDate"> & { quantity: number | string; allow_generic?: boolean | null; required_brand?: string | null };
export function mapPantryRows(rows: PantryRow[]): PantryInput[] {
  return rows.map(row => ({ name: row.name, quantity: numberValue(row.quantity), unit: row.unit, location: row.location, expiryDate: normalizeDateOnly(row.expiryDate), allowGeneric: row.allow_generic ?? true, requiredBrand: row.required_brand ?? null }));
}
export const stores = [...STORE_CODES, "UNASSIGNED"] as const;

export type QueryExecutor = <T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) => Promise<{ rows: T[] }>;

export async function getGroceryListResponse(runQuery: QueryExecutor = query, includeCleared = false) {
  const dates = tenDates();
  const planned = await runQuery<GroceryListRow>(`WITH components AS (
    SELECT a.plan_date, a.meal_slot, 'ENTREE'::text AS component_type, 0 AS component_position, a.entree_recipe_id AS recipe_id
    FROM meal_assignments a WHERE a.household_id = 'default' AND a.entree_recipe_id IS NOT NULL
    UNION ALL
    SELECT a.plan_date, a.meal_slot, 'SIDE'::text AS component_type, s.position AS component_position, s.recipe_id
    FROM meal_assignments a JOIN meal_sides s ON s.meal_assignment_id = a.id WHERE a.household_id = 'default'
  )
  SELECT c.plan_date, c.meal_slot, c.component_type, c.component_position, r.id AS recipe_id, r.name AS recipe_name, r.servings AS recipe_servings, i.name AS ingredient_name, i.quantity AS ingredient_quantity, i.unit AS ingredient_unit, i.allow_generic, i.required_brand, i.default_store
  FROM components c JOIN recipes r ON r.id = c.recipe_id JOIN ingredients i ON i.recipe_id = r.id
  WHERE r.household_id = 'default' AND c.plan_date BETWEEN $1 AND $2 ORDER BY c.plan_date, CASE c.meal_slot WHEN 'BREAKFAST' THEN 0 WHEN 'LUNCH' THEN 1 WHEN 'DINNER' THEN 2 ELSE 3 END, CASE c.component_type WHEN 'ENTREE' THEN 0 ELSE 1 END, c.component_position, r.id, i.id`, [dates[0], dates[9]]);
  const pantry = await runQuery<PantryRow>(`SELECT name, quantity, unit, location, expiry_date AS "expiryDate", allow_generic, required_brand FROM pantry_items WHERE household_id = 'default' ORDER BY id`);
  const preferences = await runQuery<{ defaults: unknown }>("SELECT defaults FROM household_store_preferences WHERE household_id = 'default'");
  const manual = await runQuery<{ id: string; name: string; quantity: number | string; unit: string; store: StoreCode | null; note: string; purchased: boolean }>("SELECT id, name, quantity, unit, store, note, purchased FROM grocery_list_items WHERE household_id = 'default' ORDER BY created_at, id");
  const states = await runQuery<{ item_key: string; purchased: boolean; cleared: boolean }>("SELECT item_key, purchased, cleared FROM grocery_item_states WHERE household_id = 'default'");
  const pantryItems = mapPantryRows(pantry.rows);
  const householdDefaults = preferences.rows[0] ? validateStorePreferences(preferences.rows[0].defaults) : {};
  const generated = buildGroceryList(mapGroceryListRows(planned.rows), pantryItems, householdDefaults) as GeneratedGroceryItem[];
  const stateByKey = new Map(states.rows.map(row => [row.item_key, row]));
  const generatedItems = generated
    .filter(item => includeCleared || !stateByKey.get(item.key)?.cleared)
    .map(item => ({ ...item, purchased: stateByKey.get(item.key)?.purchased ?? false }));
  const manualItems: ManualGroceryItem[] = manual.rows.map(row => ({ id: row.id, name: row.name, quantity: numberValue(row.quantity), unit: row.unit, store: row.store ?? "UNASSIGNED", note: row.note, purchased: row.purchased, source: "manual" }));
  return { livePrices: false, items: [...manualItems, ...generatedItems], stores };
}
export async function GET(request?: Request) {
  const unauthorized = await requireSession(request ?? new Request("http://localhost/api/grocery-list"));
  if (unauthorized) return unauthorized;
  return NextResponse.json(await getGroceryListResponse());
}
