import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { newId, query, withTransaction } from "@/lib/db";
import { MEAL_SLOTS, normalizeDateOnly, normalizeMealSlot, tenDates, type MealSlot } from "@/lib/domain";

export const dynamic = "force-dynamic";

type PlanRow = { plan_date: Date | string; meal_slot: MealSlot; assignment_id: string; recipe_id: string | null; name: string | null; side_recipe_id: string | null; side_name: string | null; side_position: number | null };
type SlotInput = { entreeRecipeId: string | null; sideRecipeIds: string[] };

function errorResponse(error: unknown, status = 400) {
  return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid meal plan request." }, { status });
}

function parseDate(value: unknown): string {
  if (typeof value !== "string" || !/^(\d{4})-(\d{2})-(\d{2})$/.test(value)) throw new Error("A valid date in YYYY-MM-DD format is required.");
  const [, yearText, monthText, dayText] = value.match(/^(\d{4})-(\d{2})-(\d{2})$/) as RegExpMatchArray;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) throw new Error("A valid date in YYYY-MM-DD format is required.");
  return value;
}

function parseBody(body: unknown): { date: string; slots: Record<MealSlot, SlotInput>; legacy: boolean } {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Meal plan must be an object.");
  const value = body as Record<string, unknown>;
  const date = parseDate(value.date);
  const hasCanonicalMeals = Object.prototype.hasOwnProperty.call(value, "meals");
  // Legacy payloads are translated to the canonical complete-day Dinner write only when meals is absent.
  if (!hasCanonicalMeals && value.recipeId !== undefined) {
    if (typeof value.recipeId !== "string" || !value.recipeId.trim()) throw new Error("Recipe ID must be a non-empty string.");
    return { date, legacy: true, slots: { BREAKFAST: { entreeRecipeId: null, sideRecipeIds: [] }, LUNCH: { entreeRecipeId: null, sideRecipeIds: [] }, DINNER: { entreeRecipeId: value.recipeId.trim(), sideRecipeIds: [] } } };
  }
  const rawSlots = hasCanonicalMeals ? value.meals : value.slots;
  if (!rawSlots || typeof rawSlots !== "object" || Array.isArray(rawSlots)) throw new Error("Exactly the BREAKFAST, LUNCH, and DINNER meal slots are required.");
  const input = Object.fromEntries(Object.entries(rawSlots as Record<string, unknown>).map(([key, entry]) => [key.trim().toUpperCase(), entry])) as Record<string, unknown>;
  const keys = Object.keys(input);
  if (keys.length !== MEAL_SLOTS.length || MEAL_SLOTS.some(slot => !keys.includes(slot))) throw new Error("Exactly the BREAKFAST, LUNCH, and DINNER meal slots are required.");
  const slots = {} as Record<MealSlot, SlotInput>;
  for (const slot of MEAL_SLOTS) {
    const raw = input[slot];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(`${slot} meal must be an object.`);
    const item = raw as Record<string, unknown>;
    const entree = item.entreeRecipeId ?? item.recipeId ?? null;
    if (entree !== null && (typeof entree !== "string" || !entree.trim())) throw new Error(`${slot} entrée recipe ID must be null or a non-empty string.`);
    const sides = item.sideRecipeIds ?? item.sides ?? [];
    if (!Array.isArray(sides) || sides.some(id => typeof id !== "string" || !id.trim())) throw new Error(`${slot} side recipe IDs must be an array of strings.`);
    const sideRecipeIds = sides.map(id => (id as string).trim());
    if (new Set(sideRecipeIds).size !== sideRecipeIds.length) throw new Error("Duplicate side recipe IDs are not allowed.");
    slots[slot] = { entreeRecipeId: entree === null ? null : (entree as string).trim(), sideRecipeIds };
  }
  return { date, legacy: false, slots };
}

export async function GET(request?: Request) {
  const unauthorized = await requireSession(request ?? new Request("http://localhost/api/meal-plan"));
  if (unauthorized) return unauthorized;
  const dates = tenDates();
  const result = await query<PlanRow>(`SELECT a.plan_date, a.meal_slot, a.id AS assignment_id,
    a.entree_recipe_id AS recipe_id, r.name, s.recipe_id AS side_recipe_id, sr.name AS side_name, s.position AS side_position
    FROM meal_assignments a LEFT JOIN recipes r ON r.id = a.entree_recipe_id
    LEFT JOIN meal_sides s ON s.meal_assignment_id = a.id LEFT JOIN recipes sr ON sr.id = s.recipe_id
    WHERE a.household_id = 'default' AND a.plan_date BETWEEN $1 AND $2 AND a.meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')
    ORDER BY a.plan_date, a.meal_slot, s.position`, [dates[0], dates[9]]);
  const byDate = new Map<string, Record<MealSlot, { recipeId: string | null; recipeName: string | null; sides: { recipeId: string; recipeName: string | null }[] }>>();
  for (const date of dates) byDate.set(date, Object.fromEntries(MEAL_SLOTS.map(slot => [slot, { recipeId: null, recipeName: null, sides: [] }])) as unknown as Record<MealSlot, { recipeId: string | null; recipeName: string | null; sides: { recipeId: string; recipeName: string | null }[] }>);
  for (const row of result.rows) {
    const meals = byDate.get(normalizeDateOnly(row.plan_date)); if (!meals) continue;
    const slot = row.meal_slot ?? "DINNER";
    meals[slot] = meals[slot] ?? { recipeId: null, recipeName: null, sides: [] };
    meals[slot].recipeId = row.recipe_id; meals[slot].recipeName = row.name;
    if (row.side_recipe_id) meals[slot].sides.push({ recipeId: row.side_recipe_id, recipeName: row.side_name });
  }
  return NextResponse.json(dates.map(date => ({ date, meals: byDate.get(date), recipeId: byDate.get(date)?.DINNER.recipeId ?? null, recipeName: byDate.get(date)?.DINNER.recipeName ?? null })));
}

export async function POST(request: Request) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  let parsed: { date: string; slots: Record<MealSlot, SlotInput>; legacy: boolean };
  try { parsed = parseBody(await request.json()); } catch (error) { return errorResponse(error); }
  const ids = MEAL_SLOTS.flatMap(slot => [parsed.slots[slot].entreeRecipeId, ...parsed.slots[slot].sideRecipeIds]).filter((id): id is string => Boolean(id));
  const found = ids.length ? await query<{ id: string }>("SELECT id FROM recipes WHERE household_id = 'default' AND id = ANY($1::text[])", [ids]) : { rows: [] as { id: string }[] };
  const foundIds = new Set(found.rows.map(row => row.id));
  const missing = ids.find(id => !foundIds.has(id));
  if (missing) return errorResponse(new Error("Recipe not found."), 404);
  if (parsed.legacy) {
    await query("INSERT INTO meal_assignments (id, household_id, plan_date, meal_slot, entree_recipe_id) VALUES ($1, 'default', $2, 'DINNER', $3) ON CONFLICT (household_id, plan_date, meal_slot) DO UPDATE SET entree_recipe_id = EXCLUDED.entree_recipe_id", [newId(), parsed.date, parsed.slots.DINNER.entreeRecipeId]);
    return NextResponse.json({ ok: true });
  }
  await withTransaction(async client => {
    for (const slot of MEAL_SLOTS) {
      const meal = parsed.slots[slot];
      const assignment = await client.query<{ id: string }>("INSERT INTO meal_assignments (id, household_id, plan_date, meal_slot, entree_recipe_id) VALUES ($1, 'default', $2, $3, $4) ON CONFLICT (household_id, plan_date, meal_slot) DO UPDATE SET entree_recipe_id = EXCLUDED.entree_recipe_id RETURNING id", [newId(), parsed.date, normalizeMealSlot(slot), meal.entreeRecipeId]);
      const assignmentId = assignment.rows[0]?.id ?? newId();
      await client.query("DELETE FROM meal_sides WHERE meal_assignment_id = $1", [assignmentId]);
      for (const [position, recipeId] of meal.sideRecipeIds.entries()) await client.query("INSERT INTO meal_sides (meal_assignment_id, position, recipe_id) VALUES ($1, $2, $3)", [assignmentId, position, recipeId]);
    }
  });
  return NextResponse.json({ ok: true });
}

export const PUT = POST;
