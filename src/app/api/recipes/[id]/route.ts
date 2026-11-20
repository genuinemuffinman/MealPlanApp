import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { newId, query, withTransaction } from "@/lib/db";
import { normalizeMealtimeTags, normalizeRecipeIngredient, normalizeRecipeRoles, validateRecipe } from "@/lib/domain";

export const dynamic = "force-dynamic";

type RecipeRouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: RecipeRouteContext) {
  const unauthorized = await requireSession(_request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const deleted = await withTransaction(async (client) => {
    const recipe = await client.query("SELECT id FROM recipes WHERE id = $1 AND household_id = 'default'", [id]);
    if (!recipe.rowCount) return false;
    await client.query("DELETE FROM meal_sides s WHERE s.recipe_id = $1 AND EXISTS (SELECT 1 FROM meal_assignments a WHERE a.id = s.meal_assignment_id AND a.household_id = 'default')", [id]);
    const result = await client.query("DELETE FROM recipes WHERE id = $1 AND household_id = 'default'", [id]);
    return Boolean(result.rowCount);
  });
  if (!deleted) return NextResponse.json({ error: "Recipe not found." }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}

export async function PATCH(request: Request, { params }: RecipeRouteContext) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return NextResponse.json({ error: "Recipe must be an object." }, { status: 400 });
  }
  const candidate = input as { name: string; servings: number; instructions?: string; prepTimeMinutes?: number | null; cookTimeMinutes?: number | null; caloriesPerServing?: number | null; carbsPerServing?: number | null; fatPerServing?: number | null; proteinPerServing?: number | null; sodiumPerServing?: number | null; ingredients?: unknown; tags?: unknown; roles?: unknown; role?: unknown };
  if (candidate.roles !== undefined && !Array.isArray(candidate.roles)) {
    return NextResponse.json({ error: "Recipe roles must be an array." }, { status: 400 });
  }
  if (candidate.ingredients !== undefined && !Array.isArray(candidate.ingredients)) {
    return NextResponse.json({ error: "Ingredients must be an array." }, { status: 400 });
  }
  const errors = validateRecipe(input as never);
  if (Object.keys(errors).length) return NextResponse.json({ error: "Please correct the highlighted fields.", fieldErrors: errors }, { status: 400 });

  let ingredients: Parameters<typeof normalizeRecipeIngredient>[0][];
  let tags: ReturnType<typeof normalizeMealtimeTags>;
  let roles: ReturnType<typeof normalizeRecipeRoles>;
  try {
    ingredients = (candidate.ingredients as Parameters<typeof normalizeRecipeIngredient>[0][]).map(normalizeRecipeIngredient);
    tags = normalizeMealtimeTags(candidate.tags);
    roles = normalizeRecipeRoles(candidate.roles, candidate.role);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid recipe metadata." }, { status: 400 });
  }

  const nutritionColumns = [["caloriesPerServing", "calories_per_serving"], ["carbsPerServing", "carbs_per_serving"], ["fatPerServing", "fat_per_serving"], ["proteinPerServing", "protein_per_serving"], ["sodiumPerServing", "sodium_per_serving"]] as const;
  const nutritionAssignments: string[] = [];
  const nutritionValues: unknown[] = [];
  for (const [field, column] of nutritionColumns) {
    if (Object.prototype.hasOwnProperty.call(candidate, field)) {
      nutritionAssignments.push(`${column} = $${6 + nutritionValues.length}`);
      nutritionValues.push(candidate[field] ?? null);
    }
  }
  const updateColumns = nutritionAssignments.length ? `, ${nutritionAssignments.join(", ")}` : "";

  const found = await withTransaction(async (client) => {
    const updated = await client.query(`UPDATE recipes SET name = $1, servings = $2, instructions = $3, prep_time_minutes = $4, cook_time_minutes = $5${updateColumns} WHERE id = $${6 + nutritionValues.length} AND household_id = 'default' RETURNING id`, [candidate.name.trim(), candidate.servings, candidate.instructions ?? "", candidate.prepTimeMinutes ?? null, candidate.cookTimeMinutes ?? null, ...nutritionValues, id]);
    if (!updated.rowCount) return false;
    await client.query("DELETE FROM ingredients WHERE recipe_id = $1", [id]);
    for (const ingredient of ingredients) {
      await client.query("INSERT INTO ingredients (id, recipe_id, name, quantity, unit, allow_generic, required_brand, default_store) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [newId(), id, ingredient.name, ingredient.quantity, ingredient.unit, ingredient.allowGeneric, ingredient.requiredBrand, ingredient.defaultStore]);
    }
    await client.query("DELETE FROM recipe_tags WHERE recipe_id = $1", [id]);
    for (const tag of tags) await client.query("INSERT INTO recipe_tags (recipe_id, tag) VALUES ($1, $2)", [id, tag]);
    await client.query("DELETE FROM recipe_roles WHERE recipe_id = $1", [id]);
    for (const role of roles) await client.query("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", [id, role]);
    return true;
  });

  if (!found) return NextResponse.json({ error: "Recipe not found." }, { status: 404 });
  const result = await query("SELECT r.*, COALESCE(json_agg(json_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity, 'unit', i.unit, 'allowGeneric', i.allow_generic, 'requiredBrand', i.required_brand, 'defaultStore', i.default_store) ORDER BY i.id) FILTER (WHERE i.id IS NOT NULL), '[]') AS ingredients, COALESCE((SELECT json_agg(t.tag ORDER BY t.tag) FROM recipe_tags t WHERE t.recipe_id = r.id), '[]') AS tags, COALESCE((SELECT json_agg(rr.role ORDER BY rr.role) FROM recipe_roles rr WHERE rr.recipe_id = r.id), '[]') AS roles FROM recipes r LEFT JOIN ingredients i ON i.recipe_id = r.id WHERE r.id = $1 AND r.household_id = 'default' GROUP BY r.id", [id]);
  return NextResponse.json(result.rows[0]);
}
