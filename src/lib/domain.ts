export const STORE_CODES = ["KROGER", "ALDI", "WALMART", "COSTCO", "SAMS_CLUB"] as const;
export type StoreCode = typeof STORE_CODES[number];
export type StoreAssignment = StoreCode | "UNASSIGNED";
export type HouseholdStorePreferences = { defaultStore: StoreCode | null };

export type IngredientInput = {
  name: string;
  quantity: number;
  unit: string;
  allowGeneric?: boolean;
  requiredBrand?: string | null;
  defaultStore?: StoreCode | null;
};
export type RecipeIngredient = IngredientInput;
export type RecipeInput = { name: string; servings: number; instructions: string; ingredients: IngredientInput[] };
export type PlannedRecipe = { id: string; name: string; servings: number; ingredients: IngredientInput[]; plannedServings?: number };
export type PantryInput = { name: string; quantity: number; unit: string; location: string; expiryDate?: string; allowGeneric?: boolean; requiredBrand?: string | null };
export type GroceryItem = {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  allowGeneric: boolean;
  requiredBrand: string | null;
  store: StoreAssignment;
  recipeNames: string[];
};

export function normalizeIngredientName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function isStoreCode(value: unknown): value is StoreCode {
  return typeof value === "string" && STORE_CODES.includes(value as StoreCode);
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

export function buildGroceryList(
  recipes: PlannedRecipe[],
  pantry: PantryInput[],
  householdDefaults: HouseholdStorePreferences | Partial<Record<StoreCode, StoreCode | null>>,
): GroceryItem[] {
  const aggregated = new Map<string, GroceryItem>();
  for (const recipe of recipes) {
    const multiplier = recipe.plannedServings === undefined ? 1 : recipe.plannedServings / recipe.servings;
    for (const ingredient of recipe.ingredients) {
      const name = normalizeIngredientName(ingredient.name);
      const unit = normalizeUnit(ingredient.unit);
      const allowGeneric = ingredient.allowGeneric ?? true;
      const requiredBrand = allowGeneric ? null : normalizeBrand(ingredient.requiredBrand);
      const store = resolveStore(ingredient, householdDefaults);
      const key = [name, unit, allowGeneric ? "generic" : "strict", requiredBrand ?? "", store].join("|");
      const existing = aggregated.get(key);
      if (existing) {
        existing.quantity += ingredient.quantity * multiplier;
        if (!existing.recipeNames.includes(recipe.name)) existing.recipeNames.push(recipe.name);
      } else {
        aggregated.set(key, { key, name, quantity: ingredient.quantity * multiplier, unit, allowGeneric, requiredBrand, store, recipeNames: [recipe.name] });
      }
    }
  }

  const remainingPantry = pantry.map(stock => Math.max(0, stock.quantity));
  aggregated.forEach(item => {
    let remaining = item.quantity;
    for (let index = 0; index < pantry.length; index += 1) {
      const stock = pantry[index];
      if (normalizeIngredientName(stock.name) !== item.name || normalizeUnit(stock.unit) !== item.unit) continue;
      const stockBrand = normalizeBrand(stock.requiredBrand);
      if (item.requiredBrand ? stockBrand !== item.requiredBrand : (!item.allowGeneric && stockBrand !== null)) continue;
      const allocation = Math.min(remaining, remainingPantry[index]);
      remaining -= allocation;
      remainingPantry[index] -= allocation;
      if (remaining <= 0) break;
    }
    item.quantity = roundQuantity(Math.max(0, remaining));
  });
  const result: GroceryItem[] = [];
  aggregated.forEach(item => { if (item.quantity > 0) result.push(item); });
  return result;
}

function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

export function validateRecipe(input: RecipeInput) {
  const errors: Record<string, string> = {};
  if (!input.name?.trim()) errors.name = "Recipe name is required.";
  if (!Number.isInteger(input.servings) || input.servings < 1) errors.servings = "Servings must be a positive whole number.";
  if (!input.ingredients?.length) errors.ingredients = "Add at least one ingredient.";
  input.ingredients?.forEach((ingredient, index) => {
    if (!ingredient.name?.trim()) errors[`ingredient-${index}`] = "Ingredient name is required.";
    if (!Number.isFinite(ingredient.quantity) || ingredient.quantity < 0) errors[`quantity-${index}`] = "Quantity must be zero or greater.";
  });
  return errors;
}

export function validatePantry(input: PantryInput) {
  const errors: Record<string, string> = {};
  if (!input.name?.trim()) errors.name = "Item name is required.";
  if (!Number.isFinite(input.quantity) || input.quantity < 0) errors.quantity = "Quantity must be zero or greater.";
  if (!input.location) errors.location = "Choose a location.";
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
