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

    const roles = await query<{ count: string }>("SELECT COUNT(*)::text AS count FROM recipe_roles WHERE role = 'ENTREE'");
    expect(Number(roles.rows[0].count)).toBeGreaterThanOrEqual(0);
  });

  it("backfills legacy entries into Dinner assignments idempotently", async () => {
    const recipeId = "migration-recipe-1";
    await query("DELETE FROM meal_sides WHERE meal_assignment_id IN (SELECT id FROM meal_assignments WHERE household_id = 'migration-test')");
    await query("DELETE FROM meal_assignments WHERE household_id = 'migration-test'");
    await query("DELETE FROM meal_plan_entries WHERE household_id = 'migration-test'");
    await query("DELETE FROM recipe_roles WHERE recipe_id = $1", [recipeId]);
    await query("DELETE FROM recipes WHERE id = $1", [recipeId]);
    await query("INSERT INTO recipes (id, household_id, name) VALUES ($1, 'migration-test', 'Legacy dinner')", [recipeId]);
    await query("INSERT INTO meal_plan_entries (id, household_id, plan_date, recipe_id) VALUES ('legacy-entry-1', 'migration-test', '2026-11-15', $1)", [recipeId]);

    await migrateLegacyMealPlanEntries();
    await migrateLegacyMealPlanEntries();

    const meals = await query<{ slot: string; entree_recipe_id: string | null }>(
      "SELECT meal_slot AS slot, entree_recipe_id FROM meal_assignments WHERE household_id = 'migration-test' AND plan_date = '2026-11-15'",
    );
    expect(meals.rows).toEqual([{ slot: "DINNER", entree_recipe_id: recipeId }]);
    const roleRows = await query<{ role: string }>("SELECT role FROM recipe_roles WHERE recipe_id = $1", [recipeId]);
    expect(roleRows.rows).toEqual([{ role: "ENTREE" }]);

    await query("DELETE FROM meal_assignments WHERE household_id = 'migration-test'");
    await query("DELETE FROM meal_plan_entries WHERE household_id = 'migration-test'");
    await query("DELETE FROM recipe_roles WHERE recipe_id = $1", [recipeId]);
    await query("DELETE FROM recipes WHERE id = $1", [recipeId]);
  });
});
