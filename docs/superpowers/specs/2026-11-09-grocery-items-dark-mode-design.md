# Grocery Items, Regeneration, and Dark Mode Design

**Date:** 2026-11-09
**Status:** Approved in chat; awaiting written-spec review
**Project:** MealPlan web alpha

## Goal

Extend the existing offline grocery-list workflow with persisted manual items, purchased-state cleanup during deliberate regeneration, and system-aware dark mode with a remembered user override. Preserve the existing meal-plan-driven grocery calculation and keep future price-check API integration provider-neutral and out of scope for this slice.

## Confirmed product decisions

- Manual grocery items are persisted as first-class items.
- Manual items have name, quantity, unit, optional store, and optional note.
- Every displayed grocery item has a purchased checkbox.
- Purchased state is saved immediately.
- Grocery regeneration is initiated only by a dedicated button.
- Regeneration removes purchased items, recomputes generated items from the current meal plan and pantry, and preserves unchecked manual items.
- Generated items remain derived data; they are not converted into persistent manual items.
- Dark mode follows the operating-system preference by default.
- The user can override the system preference with System, Light, or Dark settings, remembered locally.
- No retailer, price, inventory, or external API calls are part of this implementation.
- Future price checks must be able to search manual items using their stable name, quantity, unit, optional store, and note without redesigning the core list model.

## Existing context

The app is a Next.js web alpha at `/home/isaac/Projects/mealplan-web` using React, TypeScript, PostgreSQL, Vitest, and Playwright. The current grocery route computes an offline list from assigned recipes, pantry stock, recipe ingredient constraints, and household store defaults. The current UI already has store grouping and presentation-only store overrides; the new work will make manual-item data durable and add explicit regeneration semantics.

## Architecture

### Domain and persistence boundary

Add a PostgreSQL table for manual grocery items scoped to the existing default household. The table stores:

- `id TEXT PRIMARY KEY`
- `household_id TEXT NOT NULL DEFAULT 'default'`
- `name TEXT NOT NULL`
- `quantity NUMERIC NOT NULL DEFAULT 1`
- `unit TEXT NOT NULL DEFAULT ''`
- `store TEXT`
- `note TEXT NOT NULL DEFAULT ''`
- `purchased BOOLEAN NOT NULL DEFAULT FALSE`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`

The migration must be safe for an existing database because this project initializes schema at runtime. Existing tables and rows must remain compatible. Store values must be validated against supported store codes or null/unassigned.

Because generated items remain derived but still need a purchased checkbox, add a second small state table keyed by household and deterministic generated item key:

- `household_id TEXT NOT NULL DEFAULT 'default'`
- `item_key TEXT NOT NULL`
- `purchased BOOLEAN NOT NULL DEFAULT FALSE`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- primary key: `(household_id, item_key)`

This table stores UI state only; it is not a generated grocery snapshot. Generated grocery items remain computed by the existing domain function. The API response will distinguish `source: "generated"` from `source: "manual"`, and every item will expose an id/key suitable for purchased-state updates and UI rendering. Generated keys must remain deterministic for a given current calculation so state can be matched across reloads and regeneration without creating duplicate items.

### API boundary

Add or extend routes under `src/app/api` for:

- listing the unified current grocery list,
- creating manual items,
- updating manual-item purchased state and editable fields where supported,
- deleting manual items,
- regenerating the list.

The regeneration operation should be transactional for manual-item cleanup, generated-item state cleanup, and the resulting response. It will:

1. Delete purchased manual items.
2. Delete purchased generated-item state rows.
3. Remove stale generated-item state rows that no longer correspond to the current calculation.
4. Recompute generated requirements from the current meal plan, recipe data, pantry inventory, and store preferences.
5. Return remaining unchecked manual items plus current generated items and their saved unchecked state.
6. Never persist generated snapshots or make external retailer calls.

The exact route split should follow existing project conventions. Invalid names, quantities, store codes, and malformed runtime payloads must return visible client errors without silently discarding input.

### Future price-check contract

This slice must not add provider-specific price fields or call a retailer API. Manual items should remain provider-neutral. A later adapter can accept a normalized grocery-item search request built from name, quantity, unit, store, and note and attach offers separately from the core item. No current UI should claim prices or availability.

## User interface

### Grocery list

Update the grocery panel to:

- show a manual-item form with name, quantity, unit, optional store, and optional note;
- show a Purchased checkbox on every manual and generated row;
- persist checkbox changes immediately;
- distinguish manual rows from meal-plan-generated rows;
- provide edit and delete actions for manual rows;
- provide a prominent `Regenerate grocery list` button;
- explain that regeneration removes purchased items and recalculates meal-plan requirements;
- preserve existing grouping by store and store preferences;
- make manual store assignments durable rather than presentation-only;
- show empty, loading, validation, and error states.

Generated items will be recalculated strictly from the current meal plan during regeneration. Unchecked manual items persist across regeneration. Checked items are removed at regeneration; checking an item does not immediately delete it.

### Dark mode

Implement theme tokens in `src/app/globals.css` using light and dark variable sets. Use `prefers-color-scheme` for the default System mode. Add a three-state control:

- System
- Light
- Dark

Persist the override in `localStorage`. Apply the selected theme as early as practical to avoid a flash of the wrong colors. All existing surfaces, text, form controls, notices, borders, status indicators, and focus states must remain readable in both themes. The control must have an accessible label and explicit current selection.

## Error handling

- API validation errors return a structured error message and an appropriate 4xx status.
- Database failures surface a non-destructive user-facing error; the current list remains visible where possible.
- Failed purchased-state updates must not optimistically remove or hide the row.
- Regeneration reports success only after the database operation and fresh list response complete.
- Dark-mode storage failures fall back to the in-memory/current-session selection without breaking the app.
- No external integration failure handling is needed in this slice because external price APIs are explicitly excluded.

## Testing strategy

Use vertical TDD slices:

1. Add failing domain/API tests for manual-item validation and unified item shapes.
2. Add failing persistence tests for create, update, delete, and purchased cleanup on regeneration.
3. Add failing regression tests proving unchecked manual items survive regeneration and generated items follow the current plan.
4. Add focused UI/browser coverage for manual-item creation, purchased checkboxes, regeneration messaging, and theme selection.
5. Run the focused tests after each slice, then the full Vitest suite, lint, production build, and Playwright smoke test against the running production app.

Acceptance requires observable behavior: manual items survive reload, checked items remain visible until regeneration, regeneration removes checked items and refreshes generated requirements, dark mode follows system preference by default, overrides persist locally, and the existing recipe/pantry/meal-plan/grocery workflow remains functional.

## Scope and non-goals

In scope:

- persisted manual grocery items;
- purchased-state tracking and explicit regeneration;
- durable manual store assignment;
- dark mode with system default and local override;
- tests, documentation, and production-like verification.

Out of scope:

- live price lookup;
- retailer inventory or product matching;
- authentication or multi-household access;
- price optimization or route optimization;
- converting generated items into persistent snapshots;
- mobile-native UI changes.
