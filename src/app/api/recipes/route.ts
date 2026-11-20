import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { newId, query, withTransaction } from "@/lib/db";
import { normalizeMealtimeTags, normalizeRecipeIngredient, normalizeRecipeRoles, validateRecipe, type RecipeInput } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(request?: Request) {
  const unauthorized = await requireSession(request ?? new Request("http://localhost/api/recipes"));
  if (unauthorized) return unauthorized;
  const result = await query(`SELECT r.*, COALESCE(json_agg(json_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity, 'unit', i.unit, 'allowGeneric', i.allow_generic, 'requiredBrand', i.required_brand, 'defaultStore', i.default_store) ORDER BY i.id) FILTER (WHERE i.id IS NOT NULL), '[]') AS ingredients, COALESCE((SELECT json_agg(t.tag ORDER BY t.tag) FROM recipe_tags t WHERE t.recipe_id = r.id), '[]') AS tags, COALESCE((SELECT json_agg(rr.role ORDER BY rr.role) FROM recipe_roles rr WHERE rr.recipe_id = r.id), '[]') AS roles FROM recipes r LEFT JOIN ingredients i ON i.recipe_id = r.id WHERE r.household_id = 'default' GROUP BY r.id ORDER BY r.created_at DESC`);
  return NextResponse.json(result.rows);
}

export async function POST(request: Request) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) return NextResponse.json({ error: "Recipe must be an object." }, { status: 400 });
  const candidate = input as RecipeInput;
  const errors = validateRecipe(candidate);
  if (Object.keys(errors).length) return NextResponse.json({ error: "Please correct the highlighted fields.", fieldErrors: errors }, { status: 400 });
  let ingredients;
  let tags;
  let roles;
  try {
    ingredients = candidate.ingredients.map(normalizeRecipeIngredient);
    tags = normalizeMealtimeTags(candidate.tags);
    roles = normalizeRecipeRoles(candidate.roles, candidate.role);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid recipe metadata." }, { status: 400 });
  }
  const id = newId();
  await withTransaction(async (client) => {
    await client.query("INSERT INTO recipes (id, name, servings, instructions, prep_time_minutes, cook_time_minutes, calories_per_serving, carbs_per_serving, fat_per_serving, protein_per_serving, sodium_per_serving) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [id, candidate.name.trim(), candidate.servings, candidate.instructions ?? "", candidate.prepTimeMinutes ?? null, candidate.cookTimeMinutes ?? null, candidate.caloriesPerServing ?? null, candidate.carbsPerServing ?? null, candidate.fatPerServing ?? null, candidate.proteinPerServing ?? null, candidate.sodiumPerServing ?? null]);
    for (const ingredient of ingredients) await client.query("INSERT INTO ingredients (id, recipe_id, name, quantity, unit, allow_generic, required_brand, default_store) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [newId(), id, ingredient.name, ingredient.quantity, ingredient.unit, ingredient.allowGeneric, ingredient.requiredBrand, ingredient.defaultStore]);
    for (const tag of tags) await client.query("INSERT INTO recipe_tags (recipe_id, tag) VALUES ($1, $2)", [id, tag]);
    for (const role of roles) await client.query("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", [id, role]);
  });
  return NextResponse.json({ id }, { status: 201 });
}
