# Task 1 implementation report

## Scope
Implemented the persistence/API foundation for manual and generated grocery items.

Files changed:
- `src/lib/db.ts`: runtime schema creation for `grocery_list_items` and `grocery_item_states`.
- `src/lib/domain.ts`: manual/generated/unified item contracts and runtime normalizer; generated items now carry `source` and `purchased`.
- `src/app/api/grocery-list/route.ts`: unified list response merging generated requirements, manual rows, and generated purchased state.
- `src/app/api/grocery-items/route.ts`: validated manual-item creation.
- `src/app/api/grocery-items/[id]/route.ts`: manual update/delete and generated-state purchased updates.
- `src/app/api/grocery-list/regenerate/route.ts`: transactional purchased cleanup and stale generated-state cleanup.
- `tests/grocery-items.test.ts`: normalization and PostgreSQL-backed API contract tests.

Unrelated files were preserved.

## TDD evidence

### RED
Command:
```bash
npm test -- --run tests/grocery-items.test.ts
```
Outcome: expected failure. Both initial tests failed because `normalizeManualGroceryItem` was not a function. Vitest reported 2 failed tests.

### GREEN domain
Command:
```bash
npm test -- --run tests/grocery-items.test.ts tests/domain.test.ts
```
Outcome: 2 test files passed, 19 tests passed.

### RED API/persistence environment attempt
Command:
```bash
DATABASE_URL=postgresql:///postgres npm test -- --run tests/grocery-items.test.ts
```
Outcome: database setup was blocked by `SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string`.

The existing local PostgreSQL test database was then used with peer authentication:
```bash
DATABASE_URL='postgresql://isaac@/mealplan?host=/var/run/postgresql' npm test -- --run tests/grocery-items.test.ts
```
Outcome: 1 test file passed, 5 tests passed, including create/reload, manual and generated purchased state, and regeneration cleanup.

## Verification

Focused domain/API:
```bash
DATABASE_URL='postgresql://isaac@/mealplan?host=/var/run/postgresql' npm test -- --run tests/grocery-items.test.ts tests/domain.test.ts
```
Result: 2 files passed, 22 tests passed.

Full Vitest suite:
```bash
DATABASE_URL='postgresql://isaac@/mealplan?host=/var/run/postgresql' npm test -- --run
```
Result: 2 files passed, 22 tests passed.

Lint and whitespace:
```bash
npm run lint && git diff --check
```
Result: ESLint passed; diff check passed.

Production build:
```bash
npm run build
```
Result: Next.js production build passed, TypeScript compilation passed, and all API routes were emitted.

## Raw errors / concerns

- `npx tsc --noEmit` initially reported `src/app/layout.tsx(20,50): error TS2304: Cannot find name 'LayoutProps'`; this is outside the Task 1 files. `npm run build` passed its TypeScript phase after the normal Next build-generated type context.
- Running API tests without the repository's configured PostgreSQL `DATABASE_URL` cannot authenticate against the local server. The passing API evidence uses the local peer-authenticated `mealplan` database URL shown above.
- Vitest emits a pre-existing Vite `configLoader: 'native'` future-warning; tests still pass.

## Commit

Implementation commit: `103ab28` (`feat: persist grocery items and regeneration state`).
