import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ requireSession: vi.fn(async () => null) }));
import { DELETE } from "@/app/api/recipes/[id]/route";
import { query } from "@/lib/db";

const ids = {
  recipe: "delete-isolation-shared-side",
  unrelatedSide: "delete-isolation-unrelated-side",
  defaultAssignment: "delete-isolation-default-assignment",
  otherAssignment: "delete-isolation-other-assignment",
  unrelatedAssignment: "delete-isolation-unrelated-assignment",
};

async function cleanUp() {
  await query("DELETE FROM meal_assignments WHERE id = ANY($1)", [[ids.defaultAssignment, ids.otherAssignment, ids.unrelatedAssignment]]);
  await query("DELETE FROM recipes WHERE id = ANY($1)", [[ids.recipe, ids.unrelatedSide]]);
}

describe("DELETE /api/recipes/[id] household isolation", () => {
  afterEach(cleanUp);

  it("detaches only default-household side assignments while preserving other households", async () => {
    await query(
      "INSERT INTO recipes (id, household_id, name, servings) VALUES ($1, 'default', 'Shared side', 1), ($2, 'default', 'Unrelated side', 1)",
      [ids.recipe, ids.unrelatedSide],
    );
    await query(
      "INSERT INTO meal_assignments (id, household_id, plan_date, meal_slot, entree_recipe_id) VALUES ($1, 'default', '2026-11-16', 'DINNER', $3), ($2, 'other-household', '2026-11-16', 'DINNER', $3), ($4, 'default', '2026-11-17', 'DINNER', NULL)",
      [ids.defaultAssignment, ids.otherAssignment, ids.recipe, ids.unrelatedAssignment],
    );
    await query(
      "INSERT INTO meal_sides (meal_assignment_id, position, recipe_id) VALUES ($1, 0, $3), ($2, 0, $3), ($4, 0, $5)",
      [ids.defaultAssignment, ids.otherAssignment, ids.recipe, ids.unrelatedAssignment, ids.unrelatedSide],
    );

    const response = await DELETE(new Request(`http://localhost/api/recipes/${ids.recipe}`, { method: "DELETE" }), {
      params: Promise.resolve({ id: ids.recipe }),
    });

    expect(response.status).toBe(204);
    expect((await query("SELECT id FROM recipes WHERE id = $1", [ids.recipe])).rowCount).toBe(0);
    expect((await query("SELECT meal_assignment_id, recipe_id FROM meal_sides WHERE meal_assignment_id = $1", [ids.otherAssignment])).rows).toEqual([
      { meal_assignment_id: ids.otherAssignment, recipe_id: null },
    ]);
    expect((await query("SELECT meal_assignment_id, recipe_id FROM meal_sides WHERE meal_assignment_id = $1", [ids.unrelatedAssignment])).rows).toEqual([
      { meal_assignment_id: ids.unrelatedAssignment, recipe_id: ids.unrelatedSide },
    ]);
    expect((await query("SELECT entree_recipe_id FROM meal_assignments WHERE id = ANY($1) ORDER BY id", [[ids.defaultAssignment, ids.otherAssignment]])).rows).toEqual([
      { entree_recipe_id: null },
      { entree_recipe_id: null },
    ]);
  });
});
