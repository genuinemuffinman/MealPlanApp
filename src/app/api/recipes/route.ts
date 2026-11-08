import { NextResponse } from "next/server";
import { newId, query, withTransaction } from "@/lib/db";
import { validateRecipe } from "@/lib/domain";

export async function GET() {
  const result = await query(`SELECT r.*, COALESCE(json_agg(json_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity, 'unit', i.unit) ORDER BY i.id) FILTER (WHERE i.id IS NOT NULL), '[]') AS ingredients FROM recipes r LEFT JOIN ingredients i ON i.recipe_id = r.id WHERE r.household_id = 'default' GROUP BY r.id ORDER BY r.created_at DESC`);
  return NextResponse.json(result.rows);
}

export async function POST(request: Request) {
  const input = await request.json();
  const errors = validateRecipe(input);
  if (Object.keys(errors).length) return NextResponse.json({ error: "Please correct the highlighted fields.", fieldErrors: errors }, { status: 400 });
  const id = newId();
  await withTransaction(async (client) => {
    await client.query("INSERT INTO recipes (id, name, servings, instructions) VALUES ($1,$2,$3,$4)", [id, input.name.trim(), input.servings, input.instructions ?? ""]);
    for (const ingredient of input.ingredients) await client.query("INSERT INTO ingredients (id, recipe_id, name, quantity, unit) VALUES ($1,$2,$3,$4,$5)", [newId(), id, ingredient.name.trim(), ingredient.quantity, ingredient.unit ?? ""]);
  });
  return NextResponse.json({ id }, { status: 201 });
}
