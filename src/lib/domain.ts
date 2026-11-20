export const STORE_CODES = ["KROGER", "ALDI", "WALMART", "COSTCO", "SAMS_CLUB"] as const;
export type StoreCode = typeof STORE_CODES[number];
export type StoreAssignment = StoreCode | "UNASSIGNED";
export type HouseholdStorePreferences = { defaultStore: StoreCode | null };

export const MEAL_SLOTS = ["BREAKFAST", "LUNCH", "DINNER"] as const;
export type MealSlot = typeof MEAL_SLOTS[number];
export const MEAL_SLOT_ORDER: Record<MealSlot, number> = { BREAKFAST: 0, LUNCH: 1, DINNER: 2 };
export const RECIPE_ROLES = ["ENTREE", "SIDE"] as const;
export type RecipeRole = typeof RECIPE_ROLES[number];
export const RECIPE_ROLE_ORDER: Record<RecipeRole, number> = { ENTREE: 0, SIDE: 1 };
export const MEALTIME_TAGS = MEAL_SLOTS;
export type MealtimeTag = typeof MEALTIME_TAGS[number];
export type MealComponent = { recipeId: string; role: RecipeRole; position: number };

export type IngredientInput = {
  name: string;
  quantity: number;
  unit: string;
  allowGeneric?: boolean;
  requiredBrand?: string | null;
  defaultStore?: StoreCode | null;
};
export type RecipeIngredient = IngredientInput;
export type RecipeInput = { name: string; servings: number; instructions: string; ingredients: IngredientInput[]; prepTimeMinutes?: number | null; cookTimeMinutes?: number | null; caloriesPerServing?: number | null; carbsPerServing?: number | null; fatPerServing?: number | null; proteinPerServing?: number | null; sodiumPerServing?: number | null; tags?: unknown; roles?: unknown; role?: unknown };
export type PlannedRecipe = { id: string; name: string; servings: number; ingredients: IngredientInput[]; plannedServings?: number; scheduledDate?: string; mealSlot?: MealSlot; componentType?: RecipeRole; componentPosition?: number };
export type PantryInput = { name: string; quantity: number; unit: string; location: string; expiryDate?: string | Date | null; allowGeneric?: boolean; requiredBrand?: string | null };
export type GeneratedGroceryItem = {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  allowGeneric: boolean;
  requiredBrand: string | null;
  store: StoreAssignment;
  recipeNames: string[];
  source: "generated";
  purchased: boolean;
};
export type ManualGroceryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  store: StoreAssignment;
  note: string;
  purchased: boolean;
  source: "manual";
};
export type GroceryItem = GeneratedGroceryItem | ManualGroceryItem;

function normalizeEnumValue(value: unknown, values: readonly string[], label: string, fallback?: string): string {
  if (value == null || value === "") {
    if (fallback !== undefined) return fallback;
    throw new Error(`${label} is required.`);
  }
  if (typeof value !== "string") throw new Error(`Invalid ${label}: ${String(value)}`);
  const normalized = value.trim().toUpperCase();
  if (!values.includes(normalized)) throw new Error(`Invalid ${label}: ${String(value)}`);
  return normalized;
}

export function normalizeMealSlot(value: unknown): MealSlot {
  return normalizeEnumValue(value, MEAL_SLOTS, "meal slot") as MealSlot;
}

export function normalizeRecipeRole(value?: unknown): RecipeRole {
  return normalizeEnumValue(value, RECIPE_ROLES, "recipe role", "ENTREE") as RecipeRole;
}

export function normalizeRecipeRoles(value?: unknown, legacyRole?: unknown): RecipeRole[] {
  if (value === undefined) return [normalizeRecipeRole(legacyRole)];
  if (!Array.isArray(value)) throw new Error("Recipe roles must be an array.");
  const roles = value.map(role => normalizeEnumValue(role, RECIPE_ROLES, "recipe role") as RecipeRole);
  if (new Set(roles).size !== roles.length) throw new Error("Duplicate recipe roles are not allowed.");
  return roles.length === 0 ? ["ENTREE"] : roles;
}

export function normalizeMealtimeTags(value?: unknown): MealtimeTag[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error("Mealtime tags must be an array.");
  return Array.from(new Set(value.map(tag => normalizeEnumValue(tag, MEALTIME_TAGS, "mealtime tag") as MealtimeTag)));
}

export function normalizeMealComponents(value: unknown): MealComponent[] {
  if (!Array.isArray(value)) throw new Error("Meal components must be an array.");
  const sideRecipeIds = new Set<string>();
  return value.map((component, position) => {
    if (!component || typeof component !== "object" || Array.isArray(component)) {
      throw new Error("Meal component must be an object.");
    }
    const input = component as Record<string, unknown>;
    if (typeof input.recipeId !== "string" || !input.recipeId.trim()) throw new Error("Meal component recipe ID is required.");
    if (input.position !== undefined && (!Number.isInteger(input.position) || (input.position as number) < 0)) {
      throw new Error("Meal component position must be a non-negative integer.");
    }
    const recipeId = input.recipeId.trim();
    const role = normalizeRecipeRole(input.role);
    if (role === "SIDE") {
      if (sideRecipeIds.has(recipeId)) throw new Error("Duplicate side recipe IDs are not allowed.");
      sideRecipeIds.add(recipeId);
    }
    return { recipeId, role, position: input.position === undefined ? position : input.position as number };
  });
}

export function normalizeDateOnly(value: Date | string | null | undefined): string {
  if (value == null) return "";
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export function normalizeIngredientName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function isStoreCode(value: unknown): value is StoreCode {
  return typeof value === "string" && STORE_CODES.includes(value as StoreCode);
}

export function normalizeManualGroceryItem(input: unknown): Omit<ManualGroceryItem, "id" | "source" | "purchased"> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Grocery item must be an object.");
  const value = input as Record<string, unknown>;
  const name = typeof value.name === "string" ? value.name.trim().replace(/\s+/g, " ") : "";
  if (!name) throw new Error("Grocery item name is required.");
  if (typeof value.quantity !== "number" || !Number.isFinite(value.quantity) || value.quantity < 0) throw new Error("Grocery item quantity must be a finite number zero or greater.");
  const storeValue = value.store == null || value.store === "" ? "UNASSIGNED" : typeof value.store === "string" ? value.store.trim() : value.store;
  if (storeValue !== "UNASSIGNED" && !isStoreCode(storeValue)) throw new Error(`Invalid store code: ${String(storeValue)}`);
  const unit = value.unit == null ? "" : typeof value.unit === "string" ? value.unit.trim().replace(/\s+/g, " ") : null;
  const note = value.note == null ? "" : typeof value.note === "string" ? value.note.trim().replace(/\s+/g, " ") : null;
  if (unit === null) throw new Error("Grocery item unit must be a string.");
  if (note === null) throw new Error("Grocery item note must be a string.");
  return { name, quantity: value.quantity, unit, store: storeValue as StoreAssignment, note };
}

export function normalizeRecipeIngredient(input: Omit<IngredientInput, "defaultStore"> & { defaultStore?: unknown }): IngredientInput {
  if (input.allowGeneric !== undefined && typeof input.allowGeneric !== "boolean") {
    throw new Error("allowGeneric must be a boolean.");
  }
  const rawDefaultStore = input.defaultStore;
  const defaultStore: StoreCode | null = rawDefaultStore == null || rawDefaultStore === ""
    ? null
    : typeof rawDefaultStore === "string" ? rawDefaultStore.trim() as StoreCode : rawDefaultStore as StoreCode;
  if (defaultStore !== null && !isStoreCode(defaultStore)) throw new Error(`Invalid store code: ${String(defaultStore)}`);
  const requiredBrand = input.requiredBrand?.trim().replace(/\s+/g, " ") || null;
  return {
    ...input,
    name: input.name.trim().replace(/\s+/g, " "),
    unit: input.unit?.trim().replace(/\s+/g, " ") ?? "",
    allowGeneric: input.allowGeneric ?? true,
    requiredBrand,
    defaultStore,
  };
}

export function validateStorePreferences(input: unknown): HouseholdStorePreferences {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Store preferences must be an object.");
  const entries = Object.entries(input);
  const explicit = (input as { defaultStore?: unknown }).defaultStore;
  if (explicit !== undefined && explicit !== null && explicit !== "" && !isStoreCode(explicit)) {
    throw new Error(`Invalid store code: ${String(explicit)}`);
  }
  if (explicit !== undefined) return { defaultStore: explicit === "" || explicit === null ? null : explicit as StoreCode };
  if (entries.some(([key, value]) => !isStoreCode(key) || (value !== null && !isStoreCode(value)))) {
    throw new Error("Invalid store code in preferences.");
  }
  const uniqueLegacyValues = Array.from(new Set(entries.filter(([, value]) => value !== null).map(([, value]) => value as StoreCode)));
  return { defaultStore: uniqueLegacyValues.length === 1 ? uniqueLegacyValues[0] : null };
}

function normalizeUnit(unit: string): string {
  const normalized = unit.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized.length > 1 && normalized.endsWith("s") ? normalized.slice(0, -1) : normalized;
}

function normalizeBrand(brand: string | null | undefined): string | null {
  const normalized = brand?.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized || null;
}

function resolveStore(ingredient: IngredientInput, householdDefaults: HouseholdStorePreferences | Partial<Record<StoreCode, StoreCode | null>>): StoreAssignment {
  if (ingredient.defaultStore !== undefined && ingredient.defaultStore !== null) {
    if (!STORE_CODES.includes(ingredient.defaultStore)) throw new Error(`Invalid store code: ${ingredient.defaultStore}`);
    return ingredient.defaultStore;
  }
  const legacyDefault = (householdDefaults as Record<string, unknown>).defaultStore;
  if (legacyDefault !== undefined && legacyDefault !== null && legacyDefault !== "" && !isStoreCode(legacyDefault)) {
    throw new Error(`Invalid store code: ${String(legacyDefault)}`);
  }
  if (legacyDefault) return legacyDefault as StoreCode;
  return "UNASSIGNED";
}

export function comparePlannedRecipes(a: PlannedRecipe, b: PlannedRecipe): number {
  const dateCompare = (a.scheduledDate ?? "9999-99-99").localeCompare(b.scheduledDate ?? "9999-99-99");
  if (dateCompare) return dateCompare;
  const slotCompare = MEAL_SLOT_ORDER[a.mealSlot ?? "DINNER"] - MEAL_SLOT_ORDER[b.mealSlot ?? "DINNER"];
  if (slotCompare) return slotCompare;
  const roleCompare = RECIPE_ROLE_ORDER[a.componentType ?? "ENTREE"] - RECIPE_ROLE_ORDER[b.componentType ?? "ENTREE"];
  if (roleCompare) return roleCompare;
  const positionCompare = (a.componentPosition ?? 0) - (b.componentPosition ?? 0);
  return positionCompare || a.id.localeCompare(b.id);
}

export function buildGroceryList(recipes: PlannedRecipe[], pantry: PantryInput[], householdDefaults: HouseholdStorePreferences | Partial<Record<StoreCode, StoreCode | null>>): GroceryItem[] {
  const aggregated = new Map<string, GeneratedGroceryItem>();
  const remainingPantry = pantry.map(stock => Math.max(0, stock.quantity));
  const orderedRecipes = [...recipes].sort(comparePlannedRecipes);
  for (const recipe of orderedRecipes) {
    const multiplier = recipe.plannedServings === undefined ? 1 : recipe.plannedServings / recipe.servings;
    for (const ingredient of recipe.ingredients) {
      const name = normalizeIngredientName(ingredient.name); const unit = normalizeUnit(ingredient.unit);
      const allowGeneric = ingredient.allowGeneric ?? true; const requiredBrand = allowGeneric ? null : normalizeBrand(ingredient.requiredBrand);
      const store = resolveStore(ingredient, householdDefaults);
      let needed = ingredient.quantity * multiplier;
      for (let index = 0; index < pantry.length && needed > 0; index += 1) {
        const stock = pantry[index];
        const expiryDate = normalizeDateOnly(stock.expiryDate);
        if (expiryDate && recipe.scheduledDate && expiryDate < recipe.scheduledDate) continue;
        if (normalizeIngredientName(stock.name) !== name || normalizeUnit(stock.unit) !== unit) continue;
        const stockBrand = normalizeBrand(stock.requiredBrand);
        if (requiredBrand ? stockBrand !== requiredBrand : (!allowGeneric && stockBrand !== null)) continue;
        const allocation = Math.min(needed, remainingPantry[index]); needed -= allocation; remainingPantry[index] -= allocation;
      }
      if (needed <= 0) continue;
      const key = [name, unit, allowGeneric ? "generic" : "strict", requiredBrand ?? "", store].join("|");
      const existing = aggregated.get(key);
      if (existing) { existing.quantity += needed; if (!existing.recipeNames.includes(recipe.name)) existing.recipeNames.push(recipe.name); }
      else aggregated.set(key, { key, name, quantity: needed, unit, allowGeneric, requiredBrand, store, recipeNames: [recipe.name], source: "generated", purchased: false });
    }
  }
  const result: GroceryItem[] = []; aggregated.forEach(item => { item.quantity = roundQuantity(item.quantity); if (item.quantity > 0) result.push(item); }); return result;
}

function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

export function validateRecipe(input: RecipeInput) {
  const errors: Record<string, string> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return { recipe: "Recipe must be an object." };
  if (typeof input.name !== "string" || !input.name.trim()) errors.name = "Recipe name is required.";
  if (!Number.isInteger(input.servings) || input.servings < 1) errors.servings = "Servings must be a positive whole number.";
  if (input.prepTimeMinutes !== undefined && input.prepTimeMinutes !== null && (!Number.isInteger(input.prepTimeMinutes) || input.prepTimeMinutes < 0)) errors.prepTimeMinutes = "Prep time must be a non-negative whole number.";
  if (input.cookTimeMinutes !== undefined && input.cookTimeMinutes !== null && (!Number.isInteger(input.cookTimeMinutes) || input.cookTimeMinutes < 0)) errors.cookTimeMinutes = "Cook time must be a non-negative whole number.";
  for (const [field, label] of [["caloriesPerServing", "Calories"], ["carbsPerServing", "Carbohydrates"], ["fatPerServing", "Fat"], ["proteinPerServing", "Protein"], ["sodiumPerServing", "Sodium"]] as const) {
    const value = input[field];
    if (value !== undefined && value !== null && (!Number.isFinite(value) || value < 0)) errors[field] = `${label} per serving must be zero or greater.`;
  }
  if (!Array.isArray(input.ingredients) || !input.ingredients.length) errors.ingredients = "Add at least one ingredient.";
  if (!Array.isArray(input.ingredients)) return errors;
  input.ingredients.forEach((ingredient, index) => {
    if (!ingredient || typeof ingredient !== "object" || Array.isArray(ingredient)) {
      errors[`ingredient-${index}`] = "Ingredient must be an object.";
      return;
    }
    if (typeof ingredient.name !== "string" || !ingredient.name.trim()) errors[`ingredient-${index}`] = "Ingredient name is required.";
    if (!Number.isFinite(ingredient.quantity) || ingredient.quantity < 0) errors[`quantity-${index}`] = "Quantity must be zero or greater.";
  });
  return errors;
}

export function validatePantry(input: PantryInput) {
  const errors: Record<string, string> = {};
  if (!input.name?.trim()) errors.name = "Item name is required.";
  if (!Number.isFinite(input.quantity) || input.quantity < 0) errors.quantity = "Quantity must be zero or greater.";
  if (!input.location) errors.location = "Choose a location.";
  if (input.allowGeneric !== undefined && typeof input.allowGeneric !== "boolean") errors.allowGeneric = "Allow generic must be a boolean.";
  if (input.requiredBrand !== undefined && input.requiredBrand !== null && typeof input.requiredBrand !== "string") errors.requiredBrand = "Brand must be text.";
  if (input.allowGeneric === false && (typeof input.requiredBrand !== "string" || !input.requiredBrand.trim())) errors.requiredBrand = "Brand is required when generic substitutions are not allowed.";
  return errors;
}

export function tenDates(start = new Date()) {
  const base = new Date(start);
  base.setHours(12, 0, 0, 0);
  return Array.from({ length: 10 }, (_, index) => {
    const date = new Date(base);
    date.setDate(base.getDate() + index);
    return date.toISOString().slice(0, 10);
  });
}
