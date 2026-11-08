# Task 3 report: offline grocery-list API

## Scope

Implemented `GET /api/grocery-list` and deterministic database-row mapping only. The route reads planned recipes and ingredients, pantry items, and household store defaults from PostgreSQL, then delegates aggregation and pantry subtraction to `buildGroceryList`. It makes no outbound network calls and returns `livePrices: false` with the stable store list.

Files changed:
- `src/app/api/grocery-list/route.ts`
- `tests/domain.test.ts`

No UI, live integrations, or domain behavior outside the route contract was modified.

## TDD evidence

- RED: `npm test -- --run tests/domain.test.ts` failed because `@/app/api/grocery-list/route` and its mapping helper did not yet exist.
- GREEN: after the minimal route and mapper implementation, the focused test passed (14 tests).

The contract test covers a planned recipe row and confirms an unassigned recipe row is excluded from the domain input.

## Verification

- `npm test -- --run tests/domain.test.ts` — PASS (14 tests)
- `npm test -- --run` — PASS (14 tests)
- `npm run build` — PASS; Next.js reported `/api/grocery-list` as a dynamic route
- `git diff --check` — PASS
- `npm run lint` — BLOCKED by a pre-existing error in unrelated `src/app/page.tsx:26:21` (`react-hooks/set-state-in-effect`)

## Concerns

The repository lint command remains failing on the existing UI effect rule. This task intentionally leaves that unrelated UI issue unchanged.
