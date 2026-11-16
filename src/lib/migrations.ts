import type { QueryResult, QueryResultRow } from "pg";

export type MigrationQuery = <T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) => Promise<QueryResult<T>>;

/** Apply additive multi-meal data migrations atomically without removing legacy rows. */
export async function runMultiMealDataMigrations(execute: MigrationQuery, manageTransaction = true) {
  if (manageTransaction) await execute("BEGIN");
  try {
    await execute(`INSERT INTO recipe_roles (recipe_id, role)
      SELECT id, 'ENTREE' FROM recipes ON CONFLICT (recipe_id, role) DO NOTHING`);
    await execute(`DO $migration$
      DECLARE
        legacy_row RECORD;
        assignment_id TEXT;
      BEGIN
        FOR legacy_row IN SELECT id, household_id, plan_date, recipe_id FROM meal_plan_entries LOOP
          IF EXISTS (
            SELECT 1 FROM meal_assignments
            WHERE household_id = legacy_row.household_id AND legacy_entry_id = legacy_row.id
          ) THEN
            CONTINUE;
          END IF;

          assignment_id := legacy_row.id;
          IF EXISTS (SELECT 1 FROM meal_assignments WHERE id = assignment_id) THEN
            assignment_id := 'legacy-' || md5(legacy_row.household_id || ':' || legacy_row.plan_date::text || ':' || legacy_row.id);
            IF EXISTS (SELECT 1 FROM meal_assignments WHERE id = assignment_id) THEN
              LOOP
                assignment_id := gen_random_uuid()::text;
                EXIT WHEN NOT EXISTS (SELECT 1 FROM meal_assignments WHERE id = assignment_id);
              END LOOP;
            END IF;
          END IF;

          INSERT INTO meal_assignments (id, legacy_entry_id, household_id, plan_date, meal_slot, entree_recipe_id)
          VALUES (assignment_id, legacy_row.id, legacy_row.household_id, legacy_row.plan_date, 'DINNER', legacy_row.recipe_id)
          ON CONFLICT (household_id, plan_date, meal_slot) DO UPDATE
            SET entree_recipe_id = COALESCE(meal_assignments.entree_recipe_id, EXCLUDED.entree_recipe_id),
                legacy_entry_id = COALESCE(meal_assignments.legacy_entry_id, EXCLUDED.legacy_entry_id);
        END LOOP;
      END
    $migration$`);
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
