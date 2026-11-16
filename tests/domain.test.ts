import { describe, expect, it } from "vitest";
import {
  STORE_CODES,
  buildGroceryList,
  normalizeIngredientName,
  tenDates,
  validatePantry,
  validateRecipe,
  normalizeRecipeIngredient,
  validateStorePreferences,
  normalizeDateOnly,
  MEAL_SLOTS,
  RECIPE_ROLES,
  MEALTIME_TAGS,
  normalizeMealSlot,
  normalizeRecipeRole,
  normalizeRecipeRoles,
  normalizeMealtimeTags,
  normalizeMealComponents,
} from "@/lib/domain";
import { mapGroceryListRows } from "@/app/api/grocery-list/route";

describe("alpha domain rules", () => {
  it("normalizes fixed meal slots and rejects invalid runtime values", () => {
    expect(MEAL_SLOTS).toEqual(["BREAKFAST", "LUNCH", "DINNER"]);
    expect(normalizeMealSlot(" lunch ")).toBe("LUNCH");
    expect(() => normalizeMealSlot("BRUNCH" as never)).toThrow(/meal slot/i);
    expect(() => normalizeMealSlot(null as never)).toThrow(/meal slot/i);
  });

  it("normalizes recipe roles with an entree default", () => {
    expect(RECIPE_ROLES).toEqual(["ENTREE", "SIDE"]);
    expect(normalizeRecipeRole()).toBe("ENTREE");
    expect(normalizeRecipeRole(" side ")).toBe("SIDE");
    expect(() => normalizeRecipeRole("SNACK" as never)).toThrow(/recipe role/i);
  });

  it("normalizes an explicitly empty recipe roles array to the entree default", () => {
    expect(normalizeRecipeRoles([])).toEqual(["ENTREE"]);
  });

  it("normalizes empty, unique mealtime tags and rejects malformed values", () => {
    expect(MEALTIME_TAGS).toEqual(MEAL_SLOTS);
    expect(normalizeMealtimeTags()).toEqual([]);
    expect(normalizeMealtimeTags(["breakfast", " BREAKFAST ", "DINNER"])).toEqual(["BREAKFAST", "DINNER"]);
    expect(() => normalizeMealtimeTags(["BRUNCH"] as never)).toThrow(/mealtime/i);
    expect(() => normalizeMealtimeTags("DINNER" as never)).toThrow(/mealtime/i);
  });

  it("defaults component roles and preserves ordered side components", () => {
    expect(normalizeMealComponents([
      { recipeId: "entree" },
      { recipeId: "side-b", role: "side" },
      { recipeId: "side-a", role: "SIDE" },
    ])).toEqual([
      { recipeId: "entree", role: "ENTREE", position: 0 },
      { recipeId: "side-b", role: "SIDE", position: 1 },
      { recipeId: "side-a", role: "SIDE", position: 2 },
    ]);
    expect(() => normalizeMealComponents([{ recipeId: 42 }] as never)).toThrow(/recipe id/i);
    expect(() => normalizeMealComponents([{ recipeId: "a", role: "SIDE", position: "x" }] as never)).toThrow(/position/i);
  });
  it("requires a recipe name and ingredient", () => {
    expect(Object.keys(validateRecipe({ name: "", servings: 0, instructions: "", ingredients: [] })).length).toBeGreaterThan(0);
    expect(Object.keys(validateRecipe({ name: "Soup", servings: 4, instructions: "", ingredients: [{ name: "salt", quantity: 1, unit: "tsp" }] }))).toHaveLength(0);
  });
  it("accepts decimal pantry quantities and rejects negatives", () => {
    expect(Object.keys(validatePantry({ name: "rice", quantity: 1.5, unit: "lb", location: "PANTRY" }))).toHaveLength(0);
    expect(validatePantry({ name: "rice", quantity: -1, unit: "lb", location: "PANTRY" })).toHaveProperty("quantity");
  });
  it("requires a nonblank brand only when generic substitutions are disallowed", () => {
    expect(validatePantry({ name: "beans", quantity: 1, unit: "can", location: "PANTRY", allowGeneric: false })).toHaveProperty("requiredBrand");
    expect(validatePantry({ name: "beans", quantity: 1, unit: "can", location: "PANTRY", allowGeneric: false, requiredBrand: "  Brand A  " })).not.toHaveProperty("requiredBrand");
    expect(validatePantry({ name: "beans", quantity: 1, unit: "can", location: "PANTRY", allowGeneric: true, requiredBrand: "Brand A" })).not.toHaveProperty("requiredBrand");
  });
  it("generates exactly ten consecutive dates", () => {
    const dates = tenDates(new Date("2026-01-01T12:00:00Z"));
    expect(dates).toHaveLength(10); expect(dates[0]).toBe("2026-01-01"); expect(dates[9]).toBe("2026-01-10");
  });
  it("preserves the local calendar date for PostgreSQL Date-only values", () => {
    const localMidnight = new Date(2026, 10, 15, 0, 0, 0, 0);
    expect(normalizeDateOnly(localMidnight)).toBe("2026-11-15");
  });

  it("accepts supported store codes and rejects invalid store codes at the type boundary", () => {
    expect(STORE_CODES).toEqual(["KROGER", "ALDI", "WALMART", "COSTCO", "SAMS_CLUB"]);
    expect(() => buildGroceryList([{ id: "r", name: "Rice", servings: 1, ingredients: [{ name: "rice", quantity: 1, unit: "lb", defaultStore: "NOT_A_STORE" as never }] }], [], {})).toThrow(/store/i);
    expect(() => buildGroceryList([{ id: "r", name: "Rice", servings: 1, ingredients: [{ name: "rice", quantity: 1, unit: "lb" }] }], [], { defaultStore: "NOT_A_STORE" } as never)).toThrow(/store/i);
  });

  it("normalizes recipe constraints and rejects invalid store preferences", () => {
    expect(normalizeRecipeIngredient({ name: "  Olive   Oil ", quantity: 1, unit: " tbsp ", requiredBrand: "  Acme  ", defaultStore: " ALDI " })).toMatchObject({
      name: "Olive Oil", unit: "tbsp", requiredBrand: "Acme", defaultStore: "ALDI", allowGeneric: true,
    });
    expect(() => normalizeRecipeIngredient({ name: "rice", quantity: 1, unit: "lb", defaultStore: "NOPE" })).toThrow(/store/i);
    expect(validateStorePreferences({ defaultStore: "WALMART" })).toEqual({ defaultStore: "WALMART" });
    expect(() => validateStorePreferences({ ALDI: "NOPE" })).toThrow(/store/i);
    expect(() => validateStorePreferences({ defaultStore: "NOPE" })).toThrow(/store/i);
  });

  it("normalizes names and defaults legacy ingredient constraints", () => {
    expect(normalizeIngredientName("  Jasmine   Rice ")).toBe("jasmine rice");
    expect(buildGroceryList([{ id: "r", name: "Rice", servings: 1, ingredients: [{ name: "  Rice ", quantity: 1, unit: "lb" }] }], [], {})).toMatchObject([
      { allowGeneric: true, requiredBrand: null },
    ]);
  });

  it("preserves legacy recipe ingredients that omit unit", () => {
    expect(normalizeRecipeIngredient({ name: "salt", quantity: 1 } as never)).toMatchObject({
      name: "salt", unit: "", allowGeneric: true,
    });
  });

  it("rejects malformed allowGeneric values at recipe input validation", () => {
    expect(() => normalizeRecipeIngredient({ name: "salt", quantity: 1, unit: "tsp", allowGeneric: "false" } as never))
      .toThrow("allowGeneric must be a boolean.");
  });

  it("aggregates compatible ingredients and preserves recipe provenance", () => {
    const list = buildGroceryList([
      { id: "one", name: "Chili", servings: 2, ingredients: [{ name: "beans", quantity: 1, unit: "can" }] },
      { id: "two", name: "Tacos", servings: 2, ingredients: [{ name: " BEANS ", quantity: 2, unit: "cans" }] },
    ], [], {});
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "beans", quantity: 3, unit: "can", recipeNames: ["Chili", "Tacos"] });
  });

  it("keeps required-brand ingredients separate from generic ingredients", () => {
    const list = buildGroceryList([
      { id: "one", name: "A", servings: 1, ingredients: [{ name: "milk", quantity: 1, unit: "carton", requiredBrand: "Brand A", allowGeneric: false }] },
      { id: "two", name: "B", servings: 1, ingredients: [{ name: "milk", quantity: 1, unit: "carton" }] },
    ], [], {});
    expect(list).toHaveLength(2);
  });

  it("ignores a supplied brand when generic substitutions are allowed", () => {
    const list = buildGroceryList([
      { id: "one", name: "A", servings: 1, ingredients: [{ name: "milk", quantity: 1, unit: "carton", requiredBrand: "Brand A", allowGeneric: true }] },
      { id: "two", name: "B", servings: 1, ingredients: [{ name: "milk", quantity: 2, unit: "carton" }] },
    ], [
      { name: "milk", quantity: 1, unit: "carton", location: "PANTRY", requiredBrand: "Brand B" },
    ], {});
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ quantity: 2, allowGeneric: true, requiredBrand: null });
  });

  it("subtracts matching pantry stock, preserves unit mismatches, and scales servings", () => {
    const list = buildGroceryList([
      { id: "r", name: "Curry", servings: 2, plannedServings: 6, ingredients: [{ name: "rice", quantity: 2, unit: "lb" }] },
    ], [
      { name: " RICE ", quantity: 1, unit: "lb", location: "PANTRY" },
      { name: "rice", quantity: 99, unit: "oz", location: "PANTRY" },
    ], {});
    expect(list[0]).toMatchObject({ quantity: 5, unit: "lb" });
  });

  it("allocates pantry stock cumulatively across split store items in item order", () => {
    const list = buildGroceryList([
      { id: "r", name: "Meals", servings: 1, ingredients: [
        { name: "milk", quantity: 2, unit: "cartons", defaultStore: "ALDI" },
        { name: "milk", quantity: 2, unit: "cartons", defaultStore: "KROGER" },
      ] },
    ], [{ name: "milk", quantity: 3, unit: "cartons", location: "FRIDGE" }], {});
    expect(list.map(item => [item.store, item.quantity])).toEqual([["KROGER", 1]]);
  });

  it("rounds scaled decimal quantities to six decimal places", () => {
    const list = buildGroceryList([
      { id: "r", name: "Meals", servings: 3, plannedServings: 9, ingredients: [{ name: "spice", quantity: 0.1, unit: "tsp" }] },
    ], [], {});
    expect(list[0].quantity).toBe(0.3);
  });

  it("maps planned recipe rows and excludes unassigned recipes", () => {
    const mapped = mapGroceryListRows([
      { plan_date: "2026-01-01", recipe_id: "r1", recipe_name: "Chili", recipe_servings: 2, ingredient_name: "Beans", ingredient_quantity: "2", ingredient_unit: "cans", allow_generic: true, required_brand: null, default_store: null },
      { plan_date: "2026-01-02", recipe_id: null, recipe_name: null, recipe_servings: null, ingredient_name: null, ingredient_quantity: null, ingredient_unit: null, allow_generic: null, required_brand: null, default_store: null },
    ]);
    expect(mapped).toEqual([{ id: "r1", name: "Chili", servings: 2, plannedServings: undefined, scheduledDate: "2026-01-01", ingredients: [{ name: "Beans", quantity: 2, unit: "cans", allowGeneric: true, requiredBrand: null, defaultStore: null }] }]);
  });

  it("orders entrée before side when IDs sort in the opposite direction", () => {
    const recipes = [
      { id: "a-side", name: "Side", servings: 1, scheduledDate: "2026-01-01", mealSlot: "BREAKFAST" as const, componentType: "SIDE" as const, componentPosition: 0, ingredients: [{ name: "beans", quantity: 1, unit: "can" }] },
      { id: "z-entree", name: "Entrée", servings: 1, scheduledDate: "2026-01-01", mealSlot: "BREAKFAST" as const, componentType: "ENTREE" as const, componentPosition: 0, ingredients: [{ name: "beans", quantity: 1, unit: "can" }] },
    ];
    expect(buildGroceryList(recipes, [{ name: "beans", quantity: 1, unit: "can", location: "PANTRY" }], {})).toMatchObject([
      { name: "beans", quantity: 1, recipeNames: ["Side"] },
    ]);
  });

  it("uses canonical slot and role order when mapping rows", () => {
    const mapped = mapGroceryListRows([
      { plan_date: "2026-01-01", meal_slot: "DINNER", component_type: "SIDE", component_position: 0, recipe_id: "a-side", recipe_name: "Side", recipe_servings: 1, ingredient_name: "beans", ingredient_quantity: 1, ingredient_unit: "can", allow_generic: true, required_brand: null, default_store: null },
      { plan_date: "2026-01-01", meal_slot: "LUNCH", component_type: "ENTREE", component_position: 0, recipe_id: "z-lunch", recipe_name: "Lunch", recipe_servings: 1, ingredient_name: "beans", ingredient_quantity: 1, ingredient_unit: "can", allow_generic: true, required_brand: null, default_store: null },
      { plan_date: "2026-01-01", meal_slot: "DINNER", component_type: "ENTREE", component_position: 0, recipe_id: "z-dinner", recipe_name: "Dinner", recipe_servings: 1, ingredient_name: "beans", ingredient_quantity: 1, ingredient_unit: "can", allow_generic: true, required_brand: null, default_store: null },
    ]);
    expect(mapped.map(recipe => recipe.name)).toEqual(["Lunch", "Dinner", "Side"]);
  });

  it("allocates same-day component demand by role while respecting expiry, brand, and store", () => {
    const recipes = [
      { id: "a-side", name: "Side", servings: 1, scheduledDate: "2026-01-02", mealSlot: "LUNCH" as const, componentType: "SIDE" as const, componentPosition: 0, ingredients: [{ name: "milk", quantity: 1, unit: "carton", allowGeneric: false, requiredBrand: "Acme", defaultStore: "ALDI" as const }] },
      { id: "z-entree", name: "Entrée", servings: 1, scheduledDate: "2026-01-02", mealSlot: "LUNCH" as const, componentType: "ENTREE" as const, componentPosition: 0, ingredients: [{ name: "milk", quantity: 1, unit: "carton", allowGeneric: false, requiredBrand: "Acme", defaultStore: "KROGER" as const }] },
    ];
    const pantry = [
      { name: "milk", quantity: 1, unit: "carton", location: "FRIDGE", expiryDate: "2026-01-01", requiredBrand: "Acme" },
      { name: "milk", quantity: 1, unit: "carton", location: "FRIDGE", expiryDate: "2026-01-02", requiredBrand: "Acme" },
    ];
    expect(buildGroceryList(recipes, pantry, {})).toEqual([
      expect.objectContaining({ quantity: 1, store: "ALDI", recipeNames: ["Side"] }),
    ]);
  });

  it("keeps empty component input empty and supports repeated side positions", () => {
    expect(buildGroceryList([], [], {})).toEqual([]);
    expect(buildGroceryList([
      { id: "side-a", name: "A", servings: 1, mealSlot: "DINNER", componentType: "SIDE", componentPosition: 0, ingredients: [{ name: "salt", quantity: 1, unit: "tsp" }] },
      { id: "side-b", name: "B", servings: 1, mealSlot: "DINNER", componentType: "SIDE", componentPosition: 1, ingredients: [{ name: "pepper", quantity: 1, unit: "tsp" }] },
    ], [], {})).toHaveLength(2);
  });

  it("keeps every entrée and side component without collapsing repeated slots", async () => {
    const { mapGroceryListRows } = await import("@/app/api/grocery-list/route");
    const rows = [
      { plan_date: "2026-01-01", meal_slot: "BREAKFAST" as const, component_type: "ENTREE" as const, component_position: 0, recipe_id: "r1", recipe_name: "Oats", recipe_servings: 1, ingredient_name: "oats", ingredient_quantity: 1, ingredient_unit: "cup", allow_generic: true, required_brand: null, default_store: null },
      { plan_date: "2026-01-01", meal_slot: "BREAKFAST" as const, component_type: "SIDE" as const, component_position: 0, recipe_id: "r2", recipe_name: "Fruit", recipe_servings: 1, ingredient_name: "berries", ingredient_quantity: 1, ingredient_unit: "cup", allow_generic: true, required_brand: null, default_store: null },
      { plan_date: "2026-01-01", meal_slot: "LUNCH" as const, component_type: "ENTREE" as const, component_position: 0, recipe_id: "r1", recipe_name: "Oats", recipe_servings: 1, ingredient_name: "oats", ingredient_quantity: 1, ingredient_unit: "cup", allow_generic: true, required_brand: null, default_store: null },
    ];
    const mapped = mapGroceryListRows(rows);
    expect(mapped).toHaveLength(3);
    expect(mapped.map(recipe => [recipe.name, recipe.scheduledDate, recipe.mealSlot, recipe.componentType])).toEqual([
      ["Oats", "2026-01-01", "BREAKFAST", "ENTREE"], ["Fruit", "2026-01-01", "BREAKFAST", "SIDE"], ["Oats", "2026-01-01", "LUNCH", "ENTREE"],
    ]);
  });

  it("keeps scheduled dates and does not use expired pantry stock for a meal", () => {
    const mapped = mapGroceryListRows([
      { plan_date: "2026-01-01", recipe_id: "r1", recipe_name: "Soup", recipe_servings: 1, ingredient_name: "beans", ingredient_quantity: "2", ingredient_unit: "cans", allow_generic: true, required_brand: null, default_store: null },
      { plan_date: "2026-01-03", recipe_id: "r1", recipe_name: "Soup", recipe_servings: 1, ingredient_name: "beans", ingredient_quantity: "2", ingredient_unit: "cans", allow_generic: true, required_brand: null, default_store: null },
    ]);
    expect(mapped).toHaveLength(2);
    expect(mapped.map(recipe => recipe.scheduledDate)).toEqual(["2026-01-01", "2026-01-03"]);
    expect(buildGroceryList(mapped, [{ name: "beans", quantity: 2, unit: "cans", location: "PANTRY", expiryDate: "2026-01-02" }], {})).toMatchObject([{ quantity: 2 }]);
  });

  it("allows pantry stock expiring on the scheduled meal date", () => {
    const recipe = { id: "r", name: "Soup", servings: 1, scheduledDate: "2026-01-01", ingredients: [{ name: "beans", quantity: 2, unit: "cans" }] };
    expect(buildGroceryList([recipe], [{ name: "beans", quantity: 2, unit: "cans", location: "PANTRY", expiryDate: "2026-01-01" }], {})).toEqual([]);
  });

  it("normalizes PostgreSQL Date pantry expiry at the grocery API boundary", () => {
    const recipe = { id: "r", name: "Dinner", servings: 1, scheduledDate: "2026-11-15", ingredients: [{ name: "ground beef", quantity: 1, unit: "lb" }] };
    expect(buildGroceryList([recipe], [{ name: "ground beef", quantity: 1, unit: "lb", location: "PANTRY", expiryDate: new Date("2026-11-13T00:00:00Z") as never }], {})).toEqual([
      expect.objectContaining({ name: "ground beef", quantity: 1 }),
    ]);
  });

  it("uses ingredient store, then explicit household default, then UNASSIGNED", () => {
    const recipes = [{ id: "r", name: "Meals", servings: 1, ingredients: [
      { name: "a", quantity: 1, unit: "each", defaultStore: "ALDI" as const },
      { name: "b", quantity: 1, unit: "each" },
      { name: "c", quantity: 1, unit: "each" },
    ]}];
    const list = buildGroceryList(recipes, [], { defaultStore: "WALMART" });
    expect(list.map(item => item.store)).toEqual(["ALDI", "WALMART", "WALMART"]);
    expect(buildGroceryList([recipes[0]], [], {}).find(item => item.name === "c")?.store).toBe("UNASSIGNED");
  });

  it("does not infer a household default from conflicting legacy preferences", () => {
    const recipes = [{ id: "r", name: "Meals", servings: 1, ingredients: [{ name: "rice", quantity: 1, unit: "lb" }] }];
    expect(buildGroceryList(recipes, [], { KROGER: "ALDI", WALMART: "COSTCO" } as never)[0].store).toBe("UNASSIGNED");
  });
});
