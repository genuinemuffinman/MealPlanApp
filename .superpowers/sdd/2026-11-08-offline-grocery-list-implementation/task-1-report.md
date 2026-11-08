# Task 1 Implementation Report

## Scope

Implemented Task 1 of the offline grocery-list plan in `/home/isaac/Projects/mealplan-web` only. No retailer integrations, prices, persistence, API, or UI changes were made.

## Files changed

- `src/lib/domain.ts`
  - Added supported store constants/types: `STORE_CODES`, `StoreCode`, `StoreAssignment`.
  - Extended `IngredientInput` with optional generic/brand/store constraints while preserving legacy inputs.
  - Added `RecipeIngredient`, `PlannedRecipe`, `GrocerySource`, and `GroceryItem` types.
  - Added whitespace/case normalization for ingredient names.
  - Added deterministic grocery aggregation keyed by normalized name, unit, generic policy, required brand, and selected store.
  - Added serving scaling using `plannedServings / servings`.
  - Added recipe provenance, compatible pantry subtraction, non-negative quantities, omission of fully satisfied items, and store precedence.
  - Preserved existing recipe/pantry validation and date behavior.
- `tests/domain.test.ts`
  - Added focused tests for supported/invalid stores, legacy defaults, normalization, aggregation, provenance, brand separation, serving scaling, pantry matching/unit mismatch, and store precedence.
- `.superpowers/sdd/2026-11-08-offline-grocery-list-implementation/task-1-report.md`
  - This report.

## Strict TDD evidence

1. Added new tests before the implementation.
2. Ran `npm test -- --run tests/domain.test.ts`; it failed with the expected missing exports/behavior (`STORE_CODES` undefined, `normalizeIngredientName` and `buildGroceryList` unavailable).
3. Implemented the minimal domain slice.
4. Corrected a test-detected normalization issue (literal backslash regex) and re-ran the focused suite.
5. Focused tests passed, followed by the complete Vitest suite.
6. Performed self-review and adjusted iteration to match the repository compiler target; tests remained green.

## Verification

- `npm test -- --run tests/domain.test.ts` — PASS (9 tests)
- `npm test -- --run` — PASS (1 file, 9 tests)
- `npx tsc --noEmit` — PASS
- `git diff --check` — PASS
- `npm run lint` — FAIL due to a pre-existing error in `src/app/page.tsx:26` (`react-hooks/set-state-in-effect`); no lint error remains in the modified domain file.

Vitest emits an existing Vite `configLoader: 'native'` warning; it does not affect test results.

## Commit

To be recorded after this report and the final verification: `feat: add offline grocery list domain rules`.

## Concerns

- The plan’s `householdDefaults` type is a map from supported store codes to store codes, which is semantically unusual for a single household fallback. The implementation follows that declared interface deterministically: the first non-null configured value in `STORE_CODES` order is used, with an additional runtime-compatible `defaultStore` property path. This matches the task’s requested precedence tests but may need alignment if a later task changes the preference shape.
- The repository-wide lint failure predates this task and is outside the requested domain slice.

## Review Fix Report

- Added a regression test covering `allowGeneric: true` with a supplied required brand, aggregation with an unbranded generic ingredient, and subtraction of branded pantry stock.
- Corrected grocery normalization so `requiredBrand` is ignored (and exposed as `null`) whenever generic substitutions are allowed; this also makes the aggregation key brand-independent for that case.
- Removed the unused `GrocerySource` type to keep the domain types consistent with the implemented `GroceryItem` shape.

### Verification

- Red test before implementation: `npm test -- --run tests/domain.test.ts` — FAIL (expected two items instead of one).
- `npm test -- --run tests/domain.test.ts` — PASS (10 tests).
- `npm test -- --run` — PASS (1 file, 10 tests).
- `npx tsc --noEmit` — PASS.
- `git diff --check` — PASS.

### Fix Concerns

- Vitest continues to emit the pre-existing Vite `configLoader: 'native'` warning.
- The existing repository-wide lint issue in `src/app/page.tsx` was not rerun or changed; it remains outside this fix scope.
