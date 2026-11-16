import { NextResponse } from "next/server";
import { newId, query } from "@/lib/db";
import { normalizeDateOnly, tenDates } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET() {
  const dates = tenDates();
  const result = await query<{ plan_date: Date | string; recipe_id: string | null; name: string | null }>("SELECT a.plan_date, a.entree_recipe_id AS recipe_id, r.name FROM meal_assignments a LEFT JOIN recipes r ON r.id = a.entree_recipe_id WHERE a.household_id = 'default' AND a.meal_slot = 'DINNER' AND a.plan_date BETWEEN $1 AND $2 ORDER BY a.plan_date", [dates[0], dates[9]]);
  const byDate = new Map(result.rows.map((row) => [normalizeDateOnly(row.plan_date), row]));
  return NextResponse.json(dates.map((date) => ({ date, recipeId: byDate.get(date)?.recipe_id ?? null, recipeName: byDate.get(date)?.name ?? null })));
}

export async function POST(request: Request) {
  const { date, recipeId } = await request.json();
  if (!date || !recipeId) return NextResponse.json({ error: "Date and recipe are required." }, { status: 400 });
  const recipe = await query("SELECT id FROM recipes WHERE id = $1 AND household_id = 'default'", [recipeId]);
  if (!recipe.rowCount) return NextResponse.json({ error: "Recipe not found." }, { status: 404 });
  await query("INSERT INTO meal_assignments (id, household_id, plan_date, meal_slot, entree_recipe_id) VALUES ($1, 'default', $2, 'DINNER', $3) ON CONFLICT (household_id, plan_date, meal_slot) DO UPDATE SET entree_recipe_id = EXCLUDED.entree_recipe_id", [newId(), date, recipeId]);
  return NextResponse.json({ ok: true });
}
