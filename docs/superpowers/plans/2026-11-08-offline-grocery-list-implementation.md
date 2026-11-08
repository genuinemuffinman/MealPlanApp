# Offline Grocery List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add offline grocery-list generation, pantry subtraction, ingredient brand/generic constraints, and store defaults/overrides to the MealPlan web alpha without live retailer integrations.

**Architecture:** Keep grocery computation in pure domain functions and expose it through a read-only `/api/grocery-list` route. Store ingredient constraints and household store defaults in PostgreSQL; render the generated result in a new client-side tab. Do not persist generated grocery snapshots or make retailer network calls.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, PostgreSQL via `pg`, Vitest, existing CSS.

**Spec:** `docs/superpowers/specs/2026-11-08-offline-grocery-list-design.md`

## Global Constraints

- No live price, inventory, availability, retailer API, scraping, coupon, loyalty, or route-optimization calls.
- Supported stores are exactly `KROGER`, `ALDI`, `WALMART`, `COSTCO`, and `SAMS_CLUB`.
- Grocery output is computed dynamically from current meal-plan, recipe, and pantry data.
- Required-brand items must never silently become generic substitutions.
- Pantry subtraction only occurs for normalized name and exact unit matches.
- Existing recipes, pantry items, meal plans, tests, and build behavior must remain compatible.

## Review Focus

- Recipe ingredients created before the migration receive safe defaults (`allow_generic=true`, no brand/store constraint).
- Decimal quantities and serving multipliers preserve numeric precision.
- Required-brand ingredients remain distinct from generic ingredients during aggregation and pantry subtraction.
- Ingredient-level store overrides take precedence over household defaults, while missing preferences remain `UNASSIGNED`.
- Empty meal plans and partially populated ten-day plans return a valid empty/partial grocery response rather than an exception.

---

### Task 1: Extend domain types and deterministic grocery calculation

**Files:**
- Modify: `src/lib/domain.ts`
- Test: `tests/domain.test.ts`

**Interfaces:**
- Consumes: recipe ingredients, meal-plan recipe entries, pantry items, household store defaults.
- Produces: `StoreCode`, `RecipeIngredient`, `GrocerySource`, `GroceryItem`, `normalizeIngredientName`, `buildGroceryList`.

- [ ] **Step 1: Write failing tests for store validation and ingredient constraints**

Add tests asserting that valid store codes are accepted, invalid store codes are rejected, and legacy ingredients without optional fields receive compatible defaults.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `npm test -- --run tests/domain.test.ts`
Expected: FAIL because the new types and functions do not exist.

- [ ] **Step 3: Write failing tests for aggregation and provenance**

Add a test that two planned recipes requiring `1 can` and `2 cans` of the same generic ingredient produce one `3 cans` item with both recipe names. Add a separate test proving a required-brand ingredient does not aggregate with a generic ingredient.

- [ ] **Step 4: Run the focused test and verify failure**

Run: `npm test -- --run tests/domain.test.ts`
Expected: FAIL on missing `buildGroceryList` behavior.

- [ ] **Step 5: Write failing tests for pantry subtraction and store precedence**

Add tests for exact name/unit pantry subtraction, no subtraction on unit mismatch, ingredient store overriding household store, household fallback, and `UNASSIGNED` when neither exists. Include serving scaling using `planned servings / recipe servings`.

- [ ] **Step 6: Run the focused test and verify failure**

Run: `npm test -- --run tests/domain.test.ts`
Expected: FAIL for the new assertions.

- [ ] **Step 7: Implement the minimal pure domain functions**

Add explicit types and implement:

```ts
export const STORE_CODES = ["KROGER", "ALDI", "WALMART", "COSTCO", "SAMS_CLUB"] as const;
export type StoreCode = typeof STORE_CODES[number];
export type StoreAssignment = StoreCode | "UNASSIGNED";

export type IngredientInput = {
  name: string;
  quantity: number;
  unit: string;
  allowGeneric?: boolean;
  requiredBrand?: string | null;
  defaultStore?: StoreCode | null;
};

export type PlannedRecipe = {
  id: string;
  name: string;
  servings: number;
  ingredients: IngredientInput[];
  plannedServings?: number;
};

export type GroceryItem = {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  allowGeneric: boolean;
  requiredBrand: string | null;
  store: StoreAssignment;
  recipeNames: string[];
};

export function normalizeIngredientName(name: string): string;
export function buildGroceryList(
  recipes: PlannedRecipe[],
  pantry: PantryInput[],
  householdDefaults: Partial<Record<StoreCode, StoreCode | null>>,
): GroceryItem[];
```

Use a deterministic key consisting of normalized name, normalized unit, generic policy, required brand, and selected store. Subtract pantry quantities only from matching normalized name/unit/brand-compatible items, never below zero.

- [ ] **Step 8: Run focused tests and then all tests**

Run: `npm test -- --run tests/domain.test.ts`
Expected: PASS.

Run: `npm test -- --run`
Expected: PASS with no regressions.

- [ ] **Step 9: Commit the domain slice**

```bash
git add src/lib/domain.ts tests/domain.test.ts
 git commit -m "feat: add offline grocery list domain rules"
```

### Task 2: Persist ingredient constraints and store preferences

**Files:**
- Modify: `src/lib/db.ts`
- Modify: `src/app/api/recipes/route.ts`
- Create: `src/app/api/store-preferences/route.ts`
- Test: `tests/domain.test.ts` for validation helpers

**Interfaces:**
- Consumes: domain types from Task 1.
- Produces: recipe GET/POST records with constraint fields and store-preference GET/POST API behavior.

- [ ] **Step 1: Write failing validation tests**

Test that invalid store codes are rejected and that recipe ingredient values are trimmed/normalized at the API boundary without changing valid legacy payload behavior.

- [ ] **Step 2: Run the focused tests and verify failure**

Run: `npm test -- --run tests/domain.test.ts`
Expected: FAIL until validation helpers are added.

- [ ] **Step 3: Add schema columns and a preferences table**

In `ensureSchema`, add nullable/default-safe columns to `ingredients` and create:

```sql
CREATE TABLE IF NOT EXISTS household_store_preferences (
  household_id TEXT PRIMARY KEY,
  defaults JSONB NOT NULL DEFAULT '{}'::jsonb
);
```

Because this alpha uses `CREATE TABLE IF NOT EXISTS`, add guarded `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements for existing databases.

- [ ] **Step 4: Update recipe GET/POST**

Select and return `allow_generic`, `required_brand`, and `default_store`. Insert those values with `allowGeneric ?? true`, trimmed nullable brand, and validated nullable store. Legacy request payloads must continue to work.

- [ ] **Step 5: Implement store-preferences GET/POST**

GET returns the current household defaults or an empty object. POST validates keys and values against the five supported stores, writes the JSON object for household `default`, and returns the saved defaults.

- [ ] **Step 6: Run tests, lint, and build**

Run: `npm test -- --run`
Expected: PASS.

Run: `npm run lint`
Expected: PASS.

Run: `npm run build`
Expected: PASS.

- [ ] **Step 7: Commit the persistence slice**

```bash
git add src/lib/db.ts src/app/api/recipes/route.ts src/app/api/store-preferences/route.ts tests/domain.test.ts
 git commit -m "feat: persist grocery constraints and store defaults"
```

### Task 3: Add the grocery-list API

**Files:**
- Create: `src/app/api/grocery-list/route.ts`
- Modify: `src/lib/domain.ts` only if the API response needs a narrowly scoped type adjustment

**Interfaces:**
- Consumes: recipes, ingredients, meal-plan entries, pantry items, store preferences from PostgreSQL.
- Produces: `GET /api/grocery-list` returning `{ items, stores, livePrices: false }`.

- [ ] **Step 1: Write a deterministic route contract test or domain-backed fixture test**

Exercise the mapping from database-shaped rows to `buildGroceryList` inputs, including a recipe assigned to a plan date and an unassigned recipe excluded from the output.

- [ ] **Step 2: Run the focused test and verify failure**

Run: `npm test -- --run tests/domain.test.ts`
Expected: FAIL until the mapping helper exists.

- [ ] **Step 3: Implement the GET route**

Query planned entries joined to recipes and ingredients, pantry items, and the JSON household preference row. Build the list with the pure domain function. Return a stable response:

```json
{
  "livePrices": false,
  "items": [],
  "stores": ["KROGER", "ALDI", "WALMART", "COSTCO", "SAMS_CLUB", "UNASSIGNED"]
}
```

The route must make no outbound network calls.

- [ ] **Step 4: Run all tests and build**

Run: `npm test -- --run && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit the API slice**

```bash
git add src/app/api/grocery-list/route.ts src/lib/domain.ts tests/domain.test.ts
 git commit -m "feat: expose generated grocery list API"
```

### Task 4: Add recipe controls, household defaults, and grocery UI

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/app/globals.css`
- Modify: `README.md`

**Interfaces:**
- Consumes: recipe API constraint fields, store-preferences API, grocery-list API.
- Produces: recipe ingredient controls, store-default controls, Grocery List tab, and per-item store override UI.

- [ ] **Step 1: Add UI state/types and write the visible behavior test**

Add a Playwright-oriented test if the existing browser test setup is available; otherwise add domain assertions and manually verify the rendered controls after the dev server starts. The required visible behavior is: ingredient row shows generic checkbox, brand input, store selector; Grocery List tab shows offline notice and grouped items.

- [ ] **Step 2: Implement recipe ingredient controls**

Extend the ingredient row with:

```tsx
<input type="checkbox" checked={ingredient.allowGeneric ?? true} />
<input placeholder="Required brand (optional)" />
<select aria-label="Default store">...</select>
```

Ensure changing the checkbox clears or disables the brand field only visually; the submitted payload must preserve explicit values correctly.

- [ ] **Step 3: Implement household store-default controls**

Add a compact settings card, reachable from the Grocery List tab, with one selector for each supported store key. Save through `/api/store-preferences` and reload the generated list.

- [ ] **Step 4: Implement grocery-list rendering and item overrides**

Fetch `/api/grocery-list` when the Grocery List tab opens. Render the offline/no-live-prices notice, group items by store, show quantity/unit/brand/provenance, and add a per-item store selector stored in component state. Overrides are presentation-only in this phase and do not alter recipes or database data.

- [ ] **Step 5: Add focused styling and documentation**

Add styles for store groups, constraint controls, brand-required labels, unassigned items, and the offline pricing notice. Update README routes and alpha status to document `/api/grocery-list`, `/api/store-preferences`, and the absence of live price checks.

- [ ] **Step 6: Run full verification**

Run:

```bash
npm test -- --run
npm run lint
npm run build
 git diff --check
```

Expected: all commands pass with no new warnings or errors.

- [ ] **Step 7: Commit the UI slice**

```bash
git add src/app/page.tsx src/app/globals.css README.md
 git commit -m "feat: add offline grocery planning interface"
```

### Task 5: Final verification and independent review

**Files:**
- Modify only files required by verification findings.

- [ ] **Step 1: Run the complete local verification suite**

```bash
npm test -- --run
npm run lint
npm run build
 git diff --check
```

- [ ] **Step 2: Exercise the deployed/local API path**

Start the app with the repository's supported PostgreSQL configuration, then verify `/api/health`, `/api/recipes`, `/api/store-preferences`, and `/api/grocery-list`. Confirm the grocery endpoint reports `livePrices: false` and that no price/inventory network calls occur.

- [ ] **Step 3: Send the completed diff through Gemini**

Run the independent Gemini review against the final working tree. Include the spec, plan, changed files, tests, and the explicit requirement that live price checks remain excluded.

- [ ] **Step 4: Address actionable review findings**

For each valid finding, add or update a regression test first, implement the smallest fix, rerun the focused test, then rerun the full suite and build.

- [ ] **Step 5: Report only after verification**

Report exact test/build/review output, changed files, commit IDs, and any remaining limitations. Do not claim live retailer integration exists.
