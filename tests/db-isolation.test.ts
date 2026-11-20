import { describe, expect, it } from "vitest";
import { migrateLegacyMealPlanEntries } from "@/lib/migrations";
import { query, getDatabaseSchema } from "@/lib/db";

describe("database test isolation", () => {
  it("uses the dedicated test schema even when DATABASE_URL requests public", async () => {
    const result = await query<{ current_schema: string; search_path: string }>(
      "SELECT current_schema(), current_setting('search_path') AS search_path",
    );

    expect(result.rows[0].current_schema).toBe("mealplan_test");
    expect(result.rows[0].search_path.split(",")[0]).toBe("mealplan_test");
  });

  it("does not let the test reset target production tables", async () => {
    const before = await query<{ id: string; name: string }>("SELECT id, name FROM public.recipes ORDER BY id");
    await query("TRUNCATE recipes, ingredients CASCADE");
    const after = await query<{ id: string; name: string }>("SELECT id, name FROM public.recipes ORDER BY id");

    expect(after.rows).toEqual(before.rows);
  });

  it("fails closed for unsafe test schema overrides", () => {
    for (const schema of ["", "public", "pg_catalog", "information_schema", "pg_toast", "pg_temp", "mealplan_test; DROP SCHEMA public"]) {
      expect(() => getDatabaseSchema({ NODE_ENV: "test", TEST_DATABASE_SCHEMA: schema })).toThrow(/unsafe/i);
    }
    expect(getDatabaseSchema({ NODE_ENV: "test" })).toBe("mealplan_test");
    expect(getDatabaseSchema({ NODE_ENV: "production", TEST_DATABASE_SCHEMA: "public" })).toBe("public");
  });

  it("creates additive multi-meal tables and defaults each recipe to ENTREE once", async () => {
    const tables = await query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name IN ('recipe_tags', 'recipe_roles', 'meal_assignments', 'meal_sides') ORDER BY table_name",
    );
    expect(tables.rows.map(row => row.table_name)).toEqual([
      "meal_assignments",
      "meal_sides",
      "recipe_roles",
      "recipe_tags",
    ]);

    const recipeIds = ["migration-role-1", "migration-role-2"];
    try {
      await query("INSERT INTO recipes (id, household_id, name) VALUES ($1, 'migration-test', 'Role one'), ($2, 'migration-test', 'Role two')", recipeIds);
      await migrateLegacyMealPlanEntries();
      await migrateLegacyMealPlanEntries();
      const roles = await query<{ recipe_id: string; count: string }>("SELECT recipe_id, COUNT(*)::text AS count FROM recipe_roles WHERE recipe_id = ANY($1) AND role = 'ENTREE' GROUP BY recipe_id ORDER BY recipe_id", [recipeIds]);
      expect(roles.rows).toEqual(recipeIds.map(recipe_id => ({ recipe_id, count: "1" })));
    } finally {
      await query("DELETE FROM recipe_roles WHERE recipe_id = ANY($1)", [recipeIds]);
      await query("DELETE FROM recipes WHERE id = ANY($1)", [recipeIds]);
    }
  });

  it("backfills legacy entries into Dinner assignments idempotently", async () => {
    const recipeId = "migration-recipe-1";
    await query("DELETE FROM meal_sides WHERE meal_assignment_id IN (SELECT id FROM meal_assignments WHERE household_id = 'migration-test')");
    await query("DELETE FROM meal_assignments WHERE household_id = 'migration-test'");
    await query("DELETE FROM meal_plan_entries WHERE household_id = 'migration-test'");
    await query("DELETE FROM recipe_roles WHERE recipe_id = $1", [recipeId]);
    await query("DELETE FROM recipes WHERE id = $1", [recipeId]);
    try {
      await query("INSERT INTO recipes (id, household_id, name) VALUES ($1, 'migration-test', 'Legacy dinner')", [recipeId]);
      await query("INSERT INTO meal_assignments (id, household_id, plan_date, meal_slot) VALUES ('legacy-entry-1', 'other-household', '2026-11-14', 'DINNER'), ('legacy-' || md5('migration-test:2026-11-15:legacy-entry-1'), 'other-household', '2026-11-13', 'DINNER')");
      await query("INSERT INTO meal_plan_entries (id, household_id, plan_date, recipe_id) VALUES ('legacy-entry-1', 'migration-test', '2026-11-15', $1)", [recipeId]);
      const sourceBefore = await query<{ id: string; plan_date: string; recipe_id: string }>(
        "SELECT id, plan_date::text, recipe_id FROM meal_plan_entries WHERE id = 'legacy-entry-1' AND household_id = 'migration-test'",
      );

      await migrateLegacyMealPlanEntries();
      await migrateLegacyMealPlanEntries();

      const meals = await query<{ id: string; legacy_entry_id: string; slot: string; entree_recipe_id: string | null }>(
        "SELECT id, legacy_entry_id, meal_slot AS slot, entree_recipe_id FROM meal_assignments WHERE household_id = 'migration-test' AND plan_date = '2026-11-15'",
      );
      expect(meals.rows).toHaveLength(1);
      expect(meals.rows[0]).toMatchObject({ legacy_entry_id: "legacy-entry-1", slot: "DINNER", entree_recipe_id: recipeId });
      expect(meals.rows[0].id).not.toBe("legacy-entry-1");
      expect(meals.rows[0].id).not.toBe("legacy-d99c9236dbd5f1392ef794e359219e77");
      expect(meals.rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
      expect(sourceBefore.rows).toEqual([{ id: "legacy-entry-1", plan_date: "2026-11-15", recipe_id: recipeId }]);
      const sourceAfter = await query<{ id: string; plan_date: string; recipe_id: string }>(
        "SELECT id, plan_date::text, recipe_id FROM meal_plan_entries WHERE id = 'legacy-entry-1' AND household_id = 'migration-test'",
      );
      expect(sourceAfter.rows).toEqual(sourceBefore.rows);
      const roleRows = await query<{ role: string }>("SELECT role FROM recipe_roles WHERE recipe_id = $1", [recipeId]);
      expect(roleRows.rows).toEqual([{ role: "ENTREE" }]);
    } finally {
      await query("DELETE FROM meal_assignments WHERE household_id IN ('migration-test', 'other-household')");
      await query("DELETE FROM meal_plan_entries WHERE household_id = 'migration-test'");
      await query("DELETE FROM recipe_roles WHERE recipe_id = $1", [recipeId]);
      await query("DELETE FROM recipes WHERE id = $1", [recipeId]);
    }
  });
});
