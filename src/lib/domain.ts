export const STORE_CODES = ["KROGER", "ALDI", "WALMART", "COSTCO", "SAMS_CLUB"] as const;
export type StoreCode = typeof STORE_CODES[number];
export type StoreAssignment = StoreCode | "UNASSIGNED";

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
export type GrocerySource = { recipeName: string };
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

function normalizeUnit(unit: string): string {
  const normalized = unit.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized.length > 1 && normalized.endsWith("s") ? normalized.slice(0, -1) : normalized;
}

function normalizeBrand(brand: string | null | undefined): string | null {
  const normalized = brand?.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized || null;
}

function resolveStore(ingredient: IngredientInput, householdDefaults: Partial<Record<StoreCode, StoreCode | null>>): StoreAssignment {
  if (ingredient.defaultStore !== undefined && ingredient.defaultStore !== null) {
    if (!STORE_CODES.includes(ingredient.defaultStore)) throw new Error(`Invalid store code: ${ingredient.defaultStore}`);
    return ingredient.defaultStore;
  }
  const legacyDefault = (householdDefaults as Record<string, StoreCode | null>).defaultStore;
  if (legacyDefault) {
    if (!STORE_CODES.includes(legacyDefault)) throw new Error(`Invalid store code: ${legacyDefault}`);
    return legacyDefault;
  }
  for (const code of STORE_CODES) {
    const selected = householdDefaults[code];
    if (selected !== undefined && selected !== null) {
      if (!STORE_CODES.includes(selected)) throw new Error(`Invalid store code: ${selected}`);
      return selected;
    }
  }
  return "UNASSIGNED";
}

export function buildGroceryList(
  recipes: PlannedRecipe[],
  pantry: PantryInput[],
  householdDefaults: Partial<Record<StoreCode, StoreCode | null>>,
): GroceryItem[] {
  const aggregated = new Map<string, GroceryItem>();
  for (const recipe of recipes) {
    const multiplier = recipe.plannedServings === undefined ? 1 : recipe.plannedServings / recipe.servings;
    for (const ingredient of recipe.ingredients) {
      const name = normalizeIngredientName(ingredient.name);
      const unit = normalizeUnit(ingredient.unit);
      const allowGeneric = ingredient.allowGeneric ?? true;
      const requiredBrand = normalizeBrand(ingredient.requiredBrand);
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

  aggregated.forEach(item => {
    let remaining = item.quantity;
    for (const stock of pantry) {
      if (normalizeIngredientName(stock.name) !== item.name || normalizeUnit(stock.unit) !== item.unit) continue;
      const stockBrand = normalizeBrand(stock.requiredBrand);
      if (item.requiredBrand ? stockBrand !== item.requiredBrand : (!item.allowGeneric && stockBrand !== null)) continue;
      remaining -= Math.max(0, stock.quantity);
    }
    item.quantity = Math.max(0, remaining);
  });
  const result: GroceryItem[] = [];
  aggregated.forEach(item => { if (item.quantity > 0) result.push(item); });
  return result;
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
