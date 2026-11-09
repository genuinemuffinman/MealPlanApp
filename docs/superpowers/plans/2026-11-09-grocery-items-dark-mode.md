# Grocery Items, Regeneration, and Dark Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add persisted manual grocery items, purchased-state cleanup during explicit regeneration, and system-aware dark mode with a remembered override to the existing MealPlan web alpha.

**Architecture:** Keep meal-plan grocery requirements derived by the existing domain calculation. Persist manual rows in PostgreSQL and persist generated-item purchased state separately by deterministic key; expose a unified list API and explicit regeneration transaction. Implement theme selection entirely in the client with CSS variables, `prefers-color-scheme`, and localStorage.

**Tech Stack:** Next.js 16.4.5, React 19, TypeScript, PostgreSQL via `pg`, Vitest, Playwright, ESLint.

**Spec:** `docs/superpowers/specs/2026-11-09-grocery-items-dark-mode-design.md`

## Global Constraints

- Generated grocery items remain derived; do not persist generated grocery snapshots.
- Manual items persist independently with name, quantity, unit, optional store, and optional note.
- Regeneration is explicit and removes purchased manual items and purchased generated-state rows before returning a fresh list.
- Every displayed item has a purchased checkbox; failed updates must not hide rows.
- Dark mode defaults to the operating-system preference and supports remembered System, Light, and Dark overrides.
- No retailer, price, inventory, or external API calls are introduced.
- Preserve the existing no-login, single-household alpha and current recipe, pantry, meal-plan, and grocery behavior.

## Review Focus

- A generated item checked as purchased must remain visible until regeneration, requiring generated-state persistence rather than only the manual-item table.
- Regeneration must preserve unchecked manual items while removing checked manual items and checked generated-state rows in one transaction.
- A changed meal plan must not reuse stale generated purchased state for an item key that no longer exists; stale generated-state rows must be removed.
- Invalid runtime payloads, negative quantities, blank names, and unsupported stores must return visible 4xx errors instead of relying on TypeScript types.
- System theme changes and local override selection must not cause a flash of the wrong theme or break when localStorage is unavailable.

---

### Task 1: Add grocery persistence and domain/API contracts

**Files:**
- Modify: `src/lib/db.ts`
- Modify: `src/lib/domain.ts`
- Modify: `src/app/api/grocery-list/route.ts`
- Create: `src/app/api/grocery-items/route.ts`
- Create: `src/app/api/grocery-items/[id]/route.ts`
- Create: `src/app/api/grocery-list/regenerate/route.ts`
- Test: `tests/domain.test.ts`
- Create: `tests/grocery-items.test.ts`

**Interfaces:**
- `ManualGroceryItem`: `{ id: string; name: string; quantity: number; unit: string; store: StoreAssignment; note: string; purchased: boolean; source: "manual" }`.
- `GeneratedGroceryItem`: existing grocery shape extended with `{ source: "generated"; purchased: boolean }`.
- `GroceryItem`: union of the two shapes.
- `normalizeManualGroceryItem(input: unknown): Omit<ManualGroceryItem, "id" | "source" | "purchased">` validates a trimmed non-empty name, finite non-negative quantity, trimmed unit/note, and supported store or null.
- `GET /api/grocery-list` returns `{ livePrices: false, items: GroceryItem[], stores }`.
- `POST /api/grocery-items` accepts `{ name, quantity, unit, store, note }` and returns the created manual item.
- `PATCH /api/grocery-items/:id` accepts editable manual fields and/or `{ purchased: boolean }`.
- `DELETE /api/grocery-items/:id` deletes one manual item.
- `PATCH /api/grocery-list/regenerate` deletes purchased manual rows and purchased generated-state rows, removes stale generated-state rows, then returns the fresh unified list.

- [ ] **Step 1: Write failing domain tests for manual-item normalization**

Add tests to `tests/grocery-items.test.ts`:

```ts
it("normalizes a valid manual grocery item", () => {
  expect(normalizeManualGroceryItem({
    name: "  Bananas ", quantity: 6, unit: " each ", store: "ALDI", note: "yellow only",
  })).toEqual({ name: "Bananas", quantity: 6, unit: "each", store: "ALDI", note: "yellow only" });
});

it("rejects blank names, negative quantities, and invalid stores", () => {
  expect(() => normalizeManualGroceryItem({ name: " ", quantity: 1 })).toThrow(/name/i);
  expect(() => normalizeManualGroceryItem({ name: "Milk", quantity: -1 })).toThrow(/quantity/i);
  expect(() => normalizeManualGroceryItem({ name: "Milk", quantity: 1, store: "NOPE" })).toThrow(/store/i);
});
```

- [ ] **Step 2: Run the focused test and verify the expected RED failure**

Run: `npm test -- --run tests/grocery-items.test.ts`

Expected: FAIL because `normalizeManualGroceryItem` and the manual-item contract do not exist yet.

- [ ] **Step 3: Add the schema tables and minimal domain types/normalizer**

In `src/lib/db.ts`, extend `ensureSchema()` with `CREATE TABLE IF NOT EXISTS grocery_list_items` and `CREATE TABLE IF NOT EXISTS grocery_item_states`, including the default household, numeric quantity, optional store, purchased flag, timestamps, and the composite generated-state primary key described in the spec. In `src/lib/domain.ts`, add the manual-item types, `GroceryItem` union, and `normalizeManualGroceryItem`; reuse the existing store-code validator and normalize all boundary strings.

- [ ] **Step 4: Run the focused tests and verify GREEN**

Run: `npm test -- --run tests/grocery-items.test.ts tests/domain.test.ts`

Expected: PASS, with existing domain tests still green.

- [ ] **Step 5: Add failing API contract tests for persistence and regeneration**

Test the exported route handlers with a disposable PostgreSQL database configured through the existing `DATABASE_URL` test environment. Cover: creating a manual item, reading it after reload, toggling purchased state on a manual item, toggling purchased state on a generated item, preserving unchecked manual items on regeneration, removing checked manual items on regeneration, removing checked generated-state rows on regeneration, and deleting stale generated state for an item key absent from the fresh calculation.

- [ ] **Step 6: Run the new API tests and verify RED for missing routes/schema behavior**

Run: `npm test -- --run tests/grocery-items.test.ts`

Expected: FAIL on the missing persistence routes or regeneration behavior, not on test syntax or database setup.

- [ ] **Step 7: Implement the grocery routes with safe runtime validation**

Implement the three route areas using existing `query`, `withTransaction`, `newId`, and `NextResponse` patterns. `GET /api/grocery-list` should compute generated items, read manual rows and generated-state rows, merge purchased state, and return the existing stores/live-prices fields. Manual create/update/delete must validate route payloads at runtime. The generated purchased-state update must validate the generated key and upsert only the state row. Regeneration must run cleanup and stale-state removal in `withTransaction`, then compute and return the fresh unified response.

- [ ] **Step 8: Run focused API/domain tests and verify GREEN**

Run: `npm test -- --run tests/grocery-items.test.ts tests/domain.test.ts`

Expected: PASS.

- [ ] **Step 9: Commit the persistence/API slice**

```bash
git add src/lib/db.ts src/lib/domain.ts src/app/api/grocery-list/route.ts src/app/api/grocery-items src/app/api/grocery-list/regenerate tests/domain.test.ts tests/grocery-items.test.ts
git commit -m "feat: persist grocery items and regeneration state"
```

### Task 2: Build the manual-item and purchased-state grocery UI

**Files:**
- Modify: `src/app/page.tsx`
- Modify: `src/app/globals.css`
- Test: `/tmp/mealplan-grocery-ui.spec.ts` (temporary Playwright test outside the repository; the current repo has no committed React UI test harness)

**Interfaces:**
- `GroceryItem` client type matches Task 1’s API union.
- `GroceryList` receives the unified list and callbacks for create, update, delete, and regenerate.
- `Home.loadGrocery()` fetches the fresh unified list after each successful mutation.

- [ ] **Step 1: Write failing UI tests for manual creation and purchased behavior**

Create `/tmp/mealplan-grocery-ui.spec.ts` and cover these observable interactions: the form submits a manual item with all fields; the new item is visible and marked manual; checking a generated or manual item sends a purchased update and leaves the row visible; clicking Regenerate calls the regeneration endpoint and refreshes the list; checked rows disappear only after the regeneration response.

- [ ] **Step 2: Run the focused UI test and verify RED**

Run the temporary browser test with `npx playwright test /tmp/mealplan-grocery-ui.spec.ts` against the running production-like app.

Expected: FAIL because the manual form, purchased controls, and regeneration button are absent.

- [ ] **Step 3: Implement the manual form and row actions**

Extend the client `GroceryItem` type with source/id/purchased/manual note fields. Add controlled form state for name, quantity, unit, store, and note. Submit to `POST /api/grocery-items`, reload the list, and clear the form only after success. Add row checkboxes that call the appropriate manual-item PATCH or generated-state PATCH endpoint and reload on success; display API errors without hiding the row. Add edit/delete controls for manual rows and a regeneration button with explanatory copy and a success/error status.

- [ ] **Step 4: Preserve store grouping and add durable manual store display**

Keep the existing grouping by effective store and store selector. For manual rows, use the persisted store field and route updates through the manual-item PATCH endpoint. Keep generated per-item store overrides presentation-only unless they are already represented by the API contract; do not expand this slice into price optimization.

- [ ] **Step 5: Run focused UI tests and verify GREEN**

Run the same focused UI command from Step 2.

Expected: PASS with visible manual creation, purchased checkbox, regeneration, and error-state behavior.

- [ ] **Step 6: Commit the grocery UI slice**

```bash
git add src/app/page.tsx src/app/globals.css tests/grocery-ui.test.tsx
# Add only a temporary external Playwright test if it is required for verification; do not commit it unless it belongs to the project’s established test suite.
git commit -m "feat: add manual grocery items and purchase controls"
```

### Task 3: Add system-aware dark mode and remembered override

**Files:**
- Create: `src/components/ThemeControl.tsx`
- Create: `src/lib/theme.ts`
- Create: `src/components/ThemeScript.tsx`
- Modify: `src/app/layout.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/globals.css`
- Test: `tests/theme.test.ts`
- Browser test: `/tmp/mealplan-theme.spec.ts` (temporary Playwright test outside the repository)

**Interfaces:**
- Theme mode is the union `"system" | "light" | "dark"`.
- Storage key is `mealplan-theme-mode`.
- `ThemeControl` exposes an accessible three-state selection and calls `onChange(mode)`.
- The document theme attribute is `data-theme="light" | "dark"`; System mode resolves from `matchMedia("(prefers-color-scheme: dark)")`.

- [ ] **Step 1: Write failing tests for theme resolution and persistence**

Add pure unit tests in `tests/theme.test.ts` for: System resolves to the supplied media-query result; Light and Dark override the media query; malformed stored values fall back to System; and the theme attribute resolver returns the expected `light` or `dark` value. The browser test will cover localStorage persistence and accessible control selection.

- [ ] **Step 2: Run the focused theme test and verify RED**

Run: `npm test -- --run tests/theme.test.ts`

Expected: FAIL because the theme resolver/control does not exist.

- [ ] **Step 3: Implement the theme resolver, early script, and control**

Create `src/lib/theme.ts` with the exact mode union, storage key, `resolveTheme(mode, prefersDark)` helper, and stored-mode parser. Create `ThemeScript.tsx` with an early inline script that reads the stored mode and sets the initial `data-theme` attribute before hydration. Create `ThemeControl.tsx` with an accessible System/Light/Dark control, localStorage persistence, and `matchMedia` subscription while mode is System. Render the control in the app header.

- [ ] **Step 4: Add light and dark design tokens**

Refactor the existing CSS variables into light defaults plus `[data-theme="dark"]` overrides. Cover page background, cards, text, muted text, borders, inputs/selects, tabs, notices, error/success states, focus outlines, and status indicators. Keep system preference behavior available when no explicit data attribute is present or when System resolves to the matching theme.

- [ ] **Step 5: Run focused theme tests and the browser smoke test**

Run: `npm test -- --run tests/theme.test.ts`

Then run `npx playwright test /tmp/mealplan-theme.spec.ts` against the production-like app and verify System, Light, and Dark selections visibly change the page and survive reload.

Expected: all focused tests PASS and no flash or unreadable controls is observed in the smoke flow.

- [ ] **Step 6: Commit the theme slice**

```bash
git add src/lib/theme.ts src/components/ThemeControl.tsx src/components/ThemeScript.tsx src/app/layout.tsx src/app/page.tsx src/app/globals.css tests/theme.test.ts
git commit -m "feat: add system-aware dark mode"
```

### Task 4: Full verification, documentation, and independent review

**Files:**
- Modify: `README.md`
- Modify: `CHANGELOG.md`
- Test/verification: `npm test -- --run`, `npm run lint`, `npm run build`, `npx playwright test`, and `git diff --check`

- [ ] **Step 1: Update user-facing documentation**

Document the manual grocery-item workflow, purchased-checkbox behavior, explicit regeneration semantics, dark-mode modes, and the continued absence of live price/retailer integration in `README.md`. Add the feature summary to `CHANGELOG.md`. State that future price-check adapters can consume manual item name, quantity, unit, store, and note.

- [ ] **Step 2: Run the full automated suite**

Run:

```bash
npm test -- --run
npm run lint
npm run build

git diff --check
```

Expected: all tests pass, lint passes, the production build succeeds, and `git diff --check` is clean. Report any pre-existing failure with its raw output rather than modifying unrelated code.

- [ ] **Step 3: Run production-like browser verification**

Start the supported PostgreSQL-backed production app, then verify through Playwright or the browser harness:

1. Create a recipe with ingredients.
2. Assign a meal-plan day.
3. Confirm the generated grocery item appears.
4. Add a manual grocery item with a store and note.
5. Reload and confirm the manual item persists.
6. Check both a generated and manual item as purchased.
7. Confirm both remain visible.
8. Regenerate and confirm both checked items are gone while unchecked manual items remain.
9. Change the plan, regenerate, and confirm generated items reflect the new plan.
10. Verify System, Light, and Dark modes and reload persistence.

- [ ] **Step 4: Request independent Gemini review**

Run the repository’s configured independent Gemini review workflow against the complete diff. Include the full raw error if the client/account is unavailable; do not claim review completion if it does not run.

- [ ] **Step 5: Fix review findings with regression tests**

For each important finding, add a focused failing regression test, implement the smallest fix, rerun the focused test, then rerun the relevant full suite. Do not change unrelated files.

- [ ] **Step 6: Verify final status and report**

Run `git status --short --branch`, inspect `git diff HEAD~N --stat`, and record exact test/build/review outcomes, known limitations, and any raw errors in the session recap and requested report.
