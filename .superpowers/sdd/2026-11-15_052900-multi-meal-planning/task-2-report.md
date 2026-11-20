# Task 2 report

## Scope
- Added additive guarded tables and indexes for recipe mealtime tags, recipe roles, meal assignments, and ordered meal sides.
- Added idempotent legacy `meal_plan_entries` → `DINNER` assignment backfill, preserving source rows and legacy entry IDs.
- Defaulted every existing recipe to one `ENTREE` role with conflict-safe insertion.
- Added integration and migration SQL regressions, including dedicated test-schema/public-schema isolation coverage.

## TDD evidence
- RED: `npm test -- --run tests/db-isolation.test.ts tests/meal-plan.test.ts` failed before implementation because `@/lib/migrations` did not exist.
- GREEN focused: same command passed, 2 files / 9 tests.

## Correction pass evidence
- RED: `npm test -- --run tests/meal-plan.test.ts` failed because Meal Plan still queried `meal_plan_entries` and wrote legacy rows.
- GREEN focused: `npm test -- --run tests/meal-plan.test.ts` — passed, 1 file / 5 tests.
- Migration regression: `npm test -- --run tests/db-isolation.test.ts` — passed, 1 file / 5 tests; known recipes are asserted to have exactly one `ENTREE`, migration is rerun, collision handling preserves `legacy_entry_id`, and cleanup is in `finally`.
- Canonical compatibility: Meal Plan GET/POST and Grocery List reads now use `meal_assignments` filtered to `DINNER`; legacy rows remain untouched.
- Migration safety: `legacy_entry_id` and a partial unique index preserve source identity; colliding assignment IDs receive deterministic `legacy-` IDs. Backfill uses explicit `BEGIN`/`COMMIT`/`ROLLBACK` on a transaction-scoped client.

## Verification
- Full tests: `npm test -- --run` — passed, 8 files / 84 tests.
- Lint: `npm run lint` — passed.
- TypeScript: `npx tsc --noEmit` — passed (tool threat-intelligence lookup emitted an environment warning only).
- Build: `npm run build` — passed.
- Diff: `git diff --check` — passed.
- Isolation regression verified `current_schema()` and leading `search_path` are `mealplan_test`; destructive reset targets the isolated schema and public fixture comparison remains unchanged.

## Files
- `src/app/api/grocery-list/route.ts`
- `src/app/api/meal-plan/route.ts`
- `src/lib/db.ts`
- `src/lib/migrations.ts`
- `tests/db-isolation.test.ts`
- `tests/grocery-items.test.ts`
- `tests/meal-plan.test.ts`

## Concerns
- Vitest/Vite emits an existing config-loader deprecation warning during tests.
- No destructive operation is used by the migration; legacy rows remain available for compatibility.

## Correction round 2 evidence
- RED: `npm test -- --run tests/db-isolation.test.ts` failed with `duplicate key value violates unique constraint "meal_assignments_pkey"` when both the legacy ID and deterministic `legacy-<md5>` fallback were occupied.
- GREEN focused: `npm test -- --run tests/db-isolation.test.ts` — passed, 1 file / 5 tests.
- Collision safety: migration now reads legacy rows inside the transaction, preserves a free legacy ID, otherwise tries the deterministic fallback and then generates UUIDs until the assignment ID is unused; reruns detect `legacy_entry_id` and do not duplicate.
- Source preservation: regression captures the known `meal_plan_entries` row before migration and asserts the same ID/date/recipe remains afterward, with fixture cleanup in `finally`.

Implementation commit: `d5c434c6b2664cadf9ce8ba6945b8511adc9bdbd`
Report commit: `b5a059062460d59dd635bf60fa1fd4a67c95bd89` (this hash contains the report; the final hash below only records the commit-hash annotation)
