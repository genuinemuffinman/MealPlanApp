import type { QueryResult, QueryResultRow } from "pg";

export type MigrationQuery = <T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) => Promise<QueryResult<T>>;

/** Apply additive multi-meal data migrations atomically without removing legacy rows. */
export async function runMultiMealDataMigrations(execute: MigrationQuery, manageTransaction = true) {
  if (manageTransaction) await execute("BEGIN");
  try {
    await execute(`INSERT INTO recipe_roles (recipe_id, role)
      SELECT id, 'ENTREE' FROM recipes ON CONFLICT (recipe_id, role) DO NOTHING`);
    await execute(`INSERT INTO meal_assignments (id, legacy_entry_id, household_id, plan_date, meal_slot, entree_recipe_id)
      SELECT CASE WHEN EXISTS (SELECT 1 FROM meal_assignments occupied WHERE occupied.id = e.id)
        THEN 'legacy-' || md5(e.household_id || ':' || e.plan_date::text || ':' || e.id) ELSE e.id END,
        e.id, e.household_id, e.plan_date, 'DINNER', e.recipe_id
      FROM meal_plan_entries e
      ON CONFLICT (household_id, plan_date, meal_slot) DO UPDATE
        SET entree_recipe_id = COALESCE(meal_assignments.entree_recipe_id, EXCLUDED.entree_recipe_id),
            legacy_entry_id = COALESCE(meal_assignments.legacy_entry_id, EXCLUDED.legacy_entry_id)`);
    if (manageTransaction) await execute("COMMIT");
  } catch (error) {
    if (manageTransaction) {
      try { await execute("ROLLBACK"); } catch { /* preserve original migration failure */ }
    }
    throw error;
  }
}

/** Run the legacy backfill through a transaction-scoped application client. */
export async function migrateLegacyMealPlanEntries() {
  const { withTransaction } = await import("@/lib/db");
  await withTransaction((client) => runMultiMealDataMigrations(client.query.bind(client), false));
}
