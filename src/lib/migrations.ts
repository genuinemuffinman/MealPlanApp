import type { QueryResult, QueryResultRow } from "pg";

export type MigrationQuery = <T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) => Promise<QueryResult<T>>;

/** Apply additive multi-meal data migrations without removing legacy rows. */
export async function runMultiMealDataMigrations(execute: MigrationQuery) {
  await execute(`
    INSERT INTO recipe_roles (recipe_id, role)
    SELECT id, 'ENTREE' FROM recipes
    ON CONFLICT (recipe_id, role) DO NOTHING;

    INSERT INTO meal_assignments (id, household_id, plan_date, meal_slot, entree_recipe_id)
    SELECT
      e.id,
      e.household_id,
      e.plan_date,
      'DINNER',
      e.recipe_id
    FROM meal_plan_entries e
    ON CONFLICT (household_id, plan_date, meal_slot) DO UPDATE
      SET entree_recipe_id = COALESCE(meal_assignments.entree_recipe_id, EXCLUDED.entree_recipe_id);
  `);
}

/** Run the legacy backfill through the application database connection. */
export async function migrateLegacyMealPlanEntries() {
  const { query } = await import("@/lib/db");
  await runMultiMealDataMigrations(query);
}
