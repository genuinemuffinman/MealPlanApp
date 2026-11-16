# Task 5 report: grocery generation from all meal components

## Scope
- Expanded grocery query/mapping from the dinner entrée only to every scheduled entrée and ordered side across BREAKFAST, LUNCH, and DINNER.
- Carried date, slot, component role, and side position through mapping so repeated recipes in different slots remain distinct allocation demands.
- Preserved existing pantry subtraction, brand/generic matching, store resolution, expiry handling (expired stock rejected; same-day expiry accepted), provenance, and explicit regeneration/purchased-state semantics.

## TDD evidence
- RED: `NODE_ENV=test npx vitest run tests/domain.test.ts -t 'maps every entrée'` failed because repeated recipe components collapsed to two mapped recipes instead of three.
- GREEN: `NODE_ENV=test npx vitest run tests/grocery-items.test.ts tests/domain.test.ts` passed (43 tests).

## Verification
- Focused: `NODE_ENV=test npx vitest run tests/grocery-items.test.ts tests/domain.test.ts` — PASS, 43 tests.
- Full: `NODE_ENV=test npx vitest run` — PASS, 110 tests.
- Lint: `npm run lint` — PASS.
- Typecheck: `npx tsc --noEmit` — PASS.
- Build: `npm run build` — PASS.
- Diff check: `git diff --check` — PASS.

## Changed files
- `src/app/api/grocery-list/route.ts`
- `src/lib/domain.ts`
- `tests/grocery-items.test.ts`
- `tests/domain.test.ts`
- This report.

## Concerns
- Vitest prints an existing Vite config-loader deprecation warning; tests still pass.
- No unrelated files were changed.

## Correction evidence
- Root cause: mapping used lexicographic slot order and both mapping/allocation omitted component role, allowing a side with a lexicographically earlier recipe ID to consume finite pantry stock before the entrée.
- RED: `npm test -- --run tests/domain.test.ts -t "orders entrée before side"` — FAIL; expected residual `recipeNames: ["Side"]`, received `["Entrée"]`.
- GREEN focused: `npm test -- --run tests/domain.test.ts` — PASS, 32 tests.
- Added regressions for canonical slot/role mapping, entrée-before-side pantry allocation with opposite-sorting IDs, empty component input, repeated side positions, same-day/expired multi-component allocation, and component brand/store constraints.
- Shared `MEAL_SLOT_ORDER`, `RECIPE_ROLE_ORDER`, and `comparePlannedRecipes` now drive both API mapping and domain allocation; SQL ordering matches the same canonical sequence.
- Full: `npm test -- --run` — PASS, 115 tests.
- Lint: `npm run lint` — PASS.
- Build/typecheck: `npm run build` — PASS.
- Diff check: `git diff --check` — PASS.
