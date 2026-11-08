# Task 2 Report: Persist ingredient constraints and store preferences

## Scope completed

- Added `ingredients.allow_generic`, `ingredients.required_brand`, and `ingredients.default_store` schema columns with safe defaults/nullable values.
- Added guarded `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migrations for existing alpha databases.
- Added `household_store_preferences` with JSONB defaults and the `default` household API behavior.
- Recipe GET now returns `allowGeneric`, `requiredBrand`, and `defaultStore` for each ingredient.
- Recipe POST persists constraint fields, defaults legacy ingredients to `allowGeneric: true`, trims ingredient name/unit/brand values, and rejects invalid store codes.
- Added `GET /api/store-preferences` and `POST /api/store-preferences`; POST validates supported store keys and values and returns saved defaults.
- Preserved legacy recipe payload compatibility: existing ingredient payloads remain valid and receive safe defaults.

## TDD evidence

- Added focused validation tests before implementation.
- Ran the focused suite while the helpers were absent; it failed with `TypeError: normalizeRecipeIngredient is not a function`.
- Implemented the minimal domain helpers and persistence/API slice.
- Re-ran the focused suite successfully.

## Verification

- `npm test -- --run tests/domain.test.ts` — PASS (11 tests).
- `npm test -- --run` — PASS (1 file, 11 tests).
- `npm run build` — PASS; Next.js compiled and included `/api/store-preferences`.
- `git diff --check` — PASS.
- `npm run lint` — FAIL due to a pre-existing unrelated error in `src/app/page.tsx:26` (`react-hooks/set-state-in-effect`). No UI files were modified.

## Files changed

- `src/lib/db.ts`
- `src/lib/domain.ts`
- `src/app/api/recipes/route.ts`
- `src/app/api/store-preferences/route.ts`
- `tests/domain.test.ts`
- This report

Unrelated pre-existing untracked `docs/superpowers/` content was left untouched.

## Task 2 review fixes

- `normalizeRecipeIngredient` now maps an omitted legacy `unit` to `""` instead of calling `.trim()` on `undefined`.
- `normalizeRecipeIngredient` now rejects non-boolean `allowGeneric` values with the deterministic message `allowGeneric must be a boolean.`; the recipes API catches this normalization error and returns HTTP 400.
- Added regression tests covering omitted `unit` and malformed `allowGeneric: "false"`.

## Fix verification

- `npm test -- --run tests/domain.test.ts` — PASS (13 tests).
- `npm test -- --run` — PASS (1 file, 13 tests).
- `npm run build` — PASS.
- `git diff --check` — PASS.
- `npm run lint` — FAIL on the same pre-existing unrelated `src/app/page.tsx:26` error.
