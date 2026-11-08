# Task 5 final review fix report

## Scope

Fixed the final offline grocery review findings:

- Pantry stock is allocated cumulatively across generated items in deterministic insertion order, so split store/brand items cannot reuse the same stock.
- Household preferences now have explicit `{ defaultStore }` semantics. Ingredient-level `defaultStore` remains higher precedence. Empty preferences normalize to `{ defaultStore: null }`; legacy per-store JSON remains readable, using a sole unique value only and treating conflicting legacy values as unset rather than choosing by map order.
- Scaled decimal quantities are rounded to six decimal places.
- Grocery UI displays either `Generic allowed` or the strict brand policy.
- Ingredient store selectors include the ingredient index and name in their accessible labels.
- Main navigation now exposes `role="tablist"`, `role="tab"`, and `aria-selected` state.

## TDD evidence

- Added regression tests for cumulative pantry allocation, decimal rounding, explicit household fallback precedence, and conflicting legacy preference safety.
- RED: `npm test -- --run tests/domain.test.ts` failed 4 tests before implementation (explicit preference validation, pantry reuse, decimal artifact, and legacy order-dependent fallback).
- GREEN: the same focused command passed with 17/17 tests after implementation.

## Verification

- `npm test -- --run` — PASS (1 file, 17 tests).
- `npm run lint` — PASS.
- `npm run build` — PASS (Next.js production build and TypeScript checks).
- `git diff --check` — PASS.

The test runner still emits the repository's existing Vite config-loader deprecation warning; it does not affect the passing result.

## Domain-validation regression fix

- Scope: direct runtime calls to `buildGroceryList()` now validate a non-null household `defaultStore` before applying the fallback, matching the existing ingredient-level validation and preserving explicit single-default semantics.
- TDD RED: added a regression assertion for `{ defaultStore: "NOT_A_STORE" } as never`; `npm test -- --run tests/domain.test.ts` failed 1 test because the call did not throw.
- TDD GREEN: after the minimal `resolveStore()` validation guard, the focused suite passed 17/17 tests and the full suite passed 17/17 tests.
- Verification: `npm run lint` PASS; `npm run build` PASS; `git diff --check` PASS.
- Concern: Vitest continues to emit the existing Vite `configLoader: 'native'` deprecation warning; no functional failures remain.
