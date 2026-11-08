export type IngredientInput = { name: string; quantity: number; unit: string };
export type RecipeInput = { name: string; servings: number; instructions: string; ingredients: IngredientInput[] };
export type PantryInput = { name: string; quantity: number; unit: string; location: string; expiryDate?: string };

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
