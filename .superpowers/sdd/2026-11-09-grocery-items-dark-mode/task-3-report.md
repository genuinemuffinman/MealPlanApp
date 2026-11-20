# Task 3 report: system-aware dark mode

## Scope

Implemented Task 3 without changing the existing grocery UI behavior:

- Added `ThemeMode` (`system | light | dark`), `mealplan-theme-mode`, parsing, resolution, and `data-theme` helpers.
- Added an early inline theme script to set the initial `data-theme` before hydration.
- Added an accessible three-option radio-group control in the header.
- Persisted selections in `localStorage`; system mode follows `matchMedia` changes.
- Added light/dark design tokens and dark-state styling for cards, text, controls, tabs, notices, statuses, and focus outlines.
- Added focused unit coverage and a temporary external Playwright smoke test.

## TDD evidence

### RED

Command:

```bash
npm test -- --run tests/theme.test.ts
```

Outcome: **FAIL (expected)**. Vitest could not import the missing implementation:

```text
Error: Cannot find package '@/lib/theme' imported from .../tests/theme.test.ts
Test Files  1 failed
Tests  no tests
```

The failure was caused by the missing theme resolver module, not by a test typo.

### GREEN

Command:

```bash
npm test -- --run tests/theme.test.ts
```

Outcome: **PASS** — 1 test file, 4 tests passed. Vitest emitted its existing Vite config loader warning about ESM syntax in `vitest.config.ts`; it did not affect the result.

## Browser verification

Temporary source spec: `/tmp/mealplan-theme.spec.ts` (not committed). Because the repository depends on `playwright` rather than the separately named `@playwright/test` package, the temporary config uses `playwright/test`, `NODE_PATH` points at the worktree's dependencies, and the spec is copied only to `/tmp/mealplan-playwright-tests/` for execution.

The app was served from the target worktree with:

```bash
npm run dev -- --hostname 127.0.0.1 --port 4317
```

The final focused browser command was:

```bash
cp /tmp/mealplan-theme.spec.ts /tmp/mealplan-playwright-tests/theme.spec.ts
NODE_PATH="$PWD/node_modules" npx playwright test --config=/tmp/mealplan-playwright.config.ts
```

Outcome: **PASS** — 1 test passed. Verified system resolution, Light and Dark selection, localStorage persistence through reload, accessible radio semantics, and returning to System.

A first smoke attempt failed because the test cleared localStorage on every reload; the test was corrected to clear only in a fresh browser context. A second attempt failed because `about:blank` disallows localStorage; that setup was removed. The final run passed.

## Quality gates

- `npm test -- --run tests/theme.test.ts`: **PASS**, 4/4.
- `npm test -- --run`: **FAIL**, 23 passed / 7 failed. The seven pre-existing grocery persistence tests fail at PostgreSQL initialization with the raw error:

```text
error: password authentication failed for user "mealplan"
```

No unrelated database or test changes were made.
- `npm run lint`: **PASS**.
- `npm run build`: **PASS**. Next.js compiled, TypeScript completed, and static page generation completed.
- `npx tsc --noEmit`: **PASS**.
- `git diff --check`: **PASS**.

## Concerns

- The full suite remains blocked by the local PostgreSQL credential/configuration failure above; this is outside the Task 3 theme slice.
- The temporary browser test/config and generated browser artifacts are outside the repository and were not committed.
- The existing Vitest Vite config warning remains; lint and build are clean.

## Commits

- `6e94b3c feat: add system-aware dark mode`
- Report-only commit follows to include this report at the required path.

## Fix round 2 review-correction evidence

### Regression TDD

Added `subscribeToThemeMedia` coverage in `tests/theme.test.ts` for listener lifecycle: Light/Dark install no listener, System installs exactly one, cleanup removes it, and Dark installs none.

RED command:

```bash
npm test -- --run tests/theme.test.ts
```

Raw failure before implementation:

```text
TypeError: subscribeToThemeMedia is not a function
```

GREEN command:

```bash
npm test -- --run tests/theme.test.ts
```

Outcome: **PASS** — 1 file, 4 tests passed. The existing Vitest Vite config ESM warning remains.

### Review fixes

- `ThemeControl` now subscribes through `subscribeToThemeMedia` only for System; effect cleanup runs when changing to Light/Dark and a new System effect reinstalls it.
- Replaced custom button radios with native radio inputs while preserving the visible three-option control. The temporary smoke test now verifies native `checked` semantics and activates the visible labels.
- Added semantic tokens for input/form surfaces and borders, disabled surfaces, notice/status/error colors, row separators, and focus rings, including system-preference dark fallback; replaced relevant hard-coded UI colors.
- Removed the unused `themeAttribute` helper and its test.

### Browser smoke verification

Target worktree server was verified with `readlink -f /proc/275488/cwd`:

```text
/home/isaac/Projects/mealplan-web/.worktrees/grocery-items-dark-mode
```

Final command:

```bash
cp /tmp/mealplan-theme.spec.ts /tmp/mealplan-playwright-tests/theme.spec.ts
NODE_PATH="$PWD/node_modules" npx playwright test --config=/tmp/mealplan-playwright.config.ts
```

Outcome: **PASS** — 1 test passed in 1.9s. Verified System resolution, Light/Dark selection, native radio checked state, persistence through reload, and return to System.

Intermediate raw browser failures during correction:

```text
Expected: "true"
Received: ""
```

This was the stale `aria-checked` assertion from the removed custom radio implementation. After changing to native `toBeChecked`, the hidden input click timed out because the html overlay intercepted pointer events; the test was corrected to click the visible associated label text. A subsequent reload assertion exposed hydration-state mismatch, fixed by hydration-safe System initialization plus queued stored-mode synchronization.

### Quality gates

- `npm run lint`: **PASS**.
- `npm run build`: **PASS** — Next.js compile, TypeScript, static generation all passed.
- `npx tsc --noEmit`: **PASS**.
- `git diff --check`: **PASS**.
- `npm test -- --run`: **FAIL**, 23 passed / 7 failed. Raw unrelated environment error:

```text
error: password authentication failed for user "mealplan"
```

The failures are the pre-existing grocery persistence tests blocked by local PostgreSQL credentials; no database/test setup was changed.

### Fix-round concerns

- Vitest continues to emit its existing Vite config ESM warning.
- The temporary Playwright spec/config and generated artifacts remain outside the repository.

## Correction: recipe role metadata round-trip

### Regression TDD

Added API regressions in `tests/recipes-api.test.ts` for:

- POST with canonical `roles: ["ENTREE", "SIDE"]` and default `roles: ["ENTREE"]`.
- PATCH round-trip of returned `roles: ["SIDE"]` without losing SIDE metadata.
- PATCH round-trip of multiple roles and compatibility with legacy singular `role: "SIDE"`.
- Rejection of non-array, duplicate, and invalid roles before entering a transaction.

RED command:

```bash
npm test -- --run tests/recipes-api.test.ts
```

Outcome: **FAIL (expected)** — 26 tests ran with 6 new failures: roles were ignored/defaulted, and invalid role payloads were not validated.

GREEN command:

```bash
npm test -- --run tests/recipes-api.test.ts
```

Outcome: **PASS** — 1 file, 26 tests passed. Existing Vitest Vite config ESM warning remains.

### Implementation

- Added `normalizeRecipeRoles`, with canonical array input, legacy singular fallback, ENTREE default, duplicate detection, and enum validation.
- POST/PATCH now persist every normalized role while preserving recipe IDs, tags, and ingredients.
- PATCH accepts returned recipe aggregates using `roles`; singular `role` remains backward-compatible.

### Quality gates

- `npm test -- --run tests/recipes-api.test.ts`: **PASS**, 26/26.
- `npm test -- --run`: **PASS**, 8 files / 97 tests.
- `npm run lint`: **PASS**.
- `npm run build`: **PASS**.
- `npx tsc --noEmit`: **PASS**.
- `git diff --check`: **PASS**.

The existing Vitest Vite config ESM warning is non-blocking.

## Correction: empty recipe roles preserve the Entrée invariant

### Regression TDD

Added regressions in `tests/domain.test.ts` and `tests/recipes-api.test.ts` covering explicit `roles: []` on the domain normalizer, POST, and PATCH. The API tests assert that persistence inserts `ENTREE` after replacing the role rows, rather than leaving a recipe without role metadata. Existing legacy singular `role` and canonical multi-role coverage remains unchanged.

Canonical normalization is defined at the domain boundary: `normalizeRecipeRoles` accepts the canonical `roles` array, maps an omitted array to the legacy singular/default behavior, and maps an explicitly empty array to `["ENTREE"]`; valid non-empty arrays retain their order and values. API routes persist only this normalized result.

RED command:

```bash
npm test -- --run tests/domain.test.ts tests/recipes-api.test.ts
```

Outcome: **FAIL (expected)** — 2 tests failed: the domain normalizer was not imported/defined for the new contract, and explicit empty POST roles produced no `recipe_roles` insert.

GREEN command:

```bash
npm test -- --run tests/domain.test.ts tests/recipes-api.test.ts
```

Outcome: **PASS** — 2 files, 55 tests passed. The existing Vitest Vite config ESM warning remains.

### Implementation

- `normalizeRecipeRoles([])` now returns `["ENTREE"]`.
- POST and PATCH inherit the canonical default through the shared domain normalizer, so replacement cannot delete all recipe roles.
- Added API and direct domain regression coverage while preserving legacy singular and multi-role behavior.

### Quality gates

- `npm test -- --run tests/domain.test.ts tests/recipes-api.test.ts`: **PASS**, 55/55.
- `npm test -- --run`: **PASS**, 8 files / 100 tests.
- `npm run lint`: **PASS**.
- `npx tsc --noEmit`: **PASS**.
- `npm run build`: **PASS**.
- `git diff --check`: **PASS**.

The existing Vitest Vite config ESM warning is non-blocking.
