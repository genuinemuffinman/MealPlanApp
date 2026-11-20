import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { newId, query } from "@/lib/db";
import { tenDates } from "@/lib/domain";

export const dynamic = "force-dynamic";

function dateKey(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

export async function GET(request: Request) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  const dates = tenDates();
  const result = await query<{ plan_date: Date | string; recipe_id: string | null; name: string | null }>("SELECT e.plan_date, e.recipe_id, r.name FROM meal_plan_entries e LEFT JOIN recipes r ON r.id = e.recipe_id WHERE e.household_id = 'default' AND e.plan_date BETWEEN $1 AND $2 ORDER BY e.plan_date", [dates[0], dates[9]]);
  const byDate = new Map(result.rows.map((row) => [dateKey(row.plan_date), row]));
  return NextResponse.json(dates.map((date) => ({ date, recipeId: byDate.get(date)?.recipe_id ?? null, recipeName: byDate.get(date)?.name ?? null })));
}

export async function POST(request: Request) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  const { date, recipeId } = await request.json();
  if (!date || !recipeId) return NextResponse.json({ error: "Date and recipe are required." }, { status: 400 });
  const recipe = await query("SELECT id FROM recipes WHERE id = $1 AND household_id = 'default'", [recipeId]);
  if (!recipe.rowCount) return NextResponse.json({ error: "Recipe not found." }, { status: 404 });
  await query("INSERT INTO meal_plan_entries (id, plan_date, recipe_id) VALUES ($1, $2, $3) ON CONFLICT (household_id, plan_date) DO UPDATE SET recipe_id = EXCLUDED.recipe_id", [newId(), date, recipeId]);
  return NextResponse.json({ ok: true });
}
