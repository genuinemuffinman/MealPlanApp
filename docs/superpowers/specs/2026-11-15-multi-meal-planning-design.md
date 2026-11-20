# Multi-Meal Planning and Recipe Roles Design

**Status:** Design approved in chat; written-spec review pending
**Date:** 2026-11-15
**Project:** MealPlan web alpha

## Goal

Expand the current one-recipe-per-day meal plan into fixed Breakfast, Lunch, and Dinner slots, with multiple side recipes per meal, recipe mealtime/role metadata, and a day-level meal editor that selects entrées and sides from the recipe library.

## Confirmed product decisions

- Daily meal slots are fixed: **Breakfast, Lunch, Dinner**.
- Each meal has one entrée and zero or more sides.
- The editor displays one side slot initially and provides **Add another side**.
- Mealtime tags are recommendations, not hard filters; any recipe remains selectable.
- Recipes support role tags **Entrée** and **Side**; a recipe may have either or both roles.
- Recipes with no selected role default to **Entrée**.
- Existing one-recipe-per-day assignments migrate to **Dinner**.
- Existing recipe IDs must remain stable.
- Grocery generation includes all selected entrées and sides.
- Existing pantry subtraction, brand/generic matching, store assignment, expiry handling, and provenance behavior must remain intact.
- No authentication or external retailer/price API is introduced by this work.

## Current context

The current schema has one `meal_plan_entries` row per household/date with one nullable `recipe_id`. The current Meal Plan UI renders one recipe dropdown per date. Recipes already have ingredients, preparation/cook times, brand/generic constraints, and store overrides. Grocery generation consumes meal-plan rows and scheduled dates to allocate pantry stock safely.

The application uses guarded, idempotent schema initialization and a dedicated `mealplan_test` schema for destructive database tests. Production data must never be reset by tests or migrations.

## Proposed architecture

### Recipe metadata

Extend recipe metadata with normalized, persisted tags:

- Mealtime tags: `BREAKFAST`, `LUNCH`, `DINNER`.
- Role tags: `ENTREE`, `SIDE`.

Use join tables rather than comma-separated columns so tags are queryable, deduplicated, and safely extensible. Existing recipes receive the default role `ENTREE` during migration if they have no role metadata. Mealtime tags may initially be empty; the picker then presents the full library without a recommendation signal.

The recipe create/edit modal gains accessible checkbox groups for mealtime and role tags. The existing recipe ID and ingredient replacement behavior remain unchanged.

### Meal-plan persistence

Replace the single recipe assignment representation with normalized meal and component records while preserving the existing table long enough for a guarded migration:

- A meal assignment is uniquely identified by household, date, and fixed slot.
- Each assignment stores one entrée recipe ID, nullable while unassigned.
- Ordered side rows store zero or more side recipe IDs per assignment.

The migration reads existing `meal_plan_entries` rows and creates Dinner assignments with the same household, date, and recipe ID. It must be idempotent and must not delete the source data until the replacement representation has been verified. If compatibility requires retaining the old table, reads/writes must have one canonical path and avoid creating conflicting assignments.

### Day-level editing workflow

The Meal Plan page shows each date with three fixed meal summaries. A **Set meals** action opens a modal/dialog for that date. The dialog contains Breakfast, Lunch, and Dinner sections. Each section contains:

- An entrée recipe picker.
- One initial side picker.
- An **Add another side** action.
- Per-side remove actions.
- Recommendation indicators based on role and mealtime tags without preventing selection.

Save submits the complete day state transactionally. Cancel closes without persistence. The dialog must support Escape/backdrop dismissal consistently with the existing recipe and Settings dialogs. Failed saves keep the dialog open and preserve the entered selections.

The existing direct dropdown workflow is removed or replaced rather than maintained as a second conflicting editing path.

### Grocery generation

The grocery API/domain input becomes a collection of scheduled meal components. Each component retains:

- Household/date.
- Meal slot.
- Component type: entrée or side.
- Recipe identity and recipe name.
- Ingredient requirements.

The existing date-aware pantry allocator consumes all components in chronological order. Grocery item aggregation remains compatible with current store, brand, generic, and provenance rules. Provenance may include meal slot so users can distinguish why an ingredient is needed, but the existing recipe-name provenance must not be lost.

### API boundaries

Add or adapt endpoints for:

- Recipe metadata read/write.
- Day meal-plan read/write for all three slots and ordered sides.
- Grocery generation input mapping from all meal components.

Validate at the API boundary:

- Slot is one of the fixed enum values.
- Recipe IDs exist and belong to the default household.
- Side rows are valid recipe IDs and preserve order.
- No duplicate side recipe IDs within one meal unless explicitly permitted by the final implementation contract; default behavior should reject duplicates to avoid accidental repeated ingredients.
- Malformed JSON, null/array bodies, invalid tags, and invalid component shapes return structured 400 responses.

### Migration and compatibility

- Use `CREATE TABLE IF NOT EXISTS` and guarded `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` only.
- Preserve existing recipe and meal-plan IDs where the new representation can do so.
- Migrate existing daily recipe assignments into Dinner.
- Do not truncate, drop, or recreate user tables.
- Run migration tests against `mealplan_test`; include a public-schema fixture preservation test.
- Verify grocery output for a migrated Dinner assignment before and after migration.

## Error handling and user feedback

- Recipe metadata validation errors identify the invalid group or field.
- Meal editor validation errors remain inside the modal and do not close it.
- Failed transactional saves leave existing persisted data unchanged.
- A missing recipe during a stale picker submission returns a clear error and leaves the editor open.
- Empty meal slots are valid; an entire day may remain unplanned.
- Grocery generation treats all saved components as authoritative and retains existing explicit-regeneration semantics.

## Testing strategy

### Domain and migration tests

- Fixed Breakfast/Lunch/Dinner slot validation.
- Recipe role and mealtime tag normalization/defaults.
- Existing recipe migration to Entrée role.
- Existing one-recipe-per-day assignment migration to Dinner.
- Idempotent migration rerun.
- Multiple sides preserve order and contribute ingredients.
- Empty slots do not create grocery demand.
- Date-aware pantry expiry allocation across multiple components.
- Public production fixture survives destructive test setup.

### API tests

- Read/write complete day assignments transactionally.
- Create/edit recipe metadata.
- Invalid tags, slots, IDs, duplicate sides, malformed JSON, null bodies, and missing recipes.
- Rollback behavior on transaction failure.
- Existing recipe edit/delete behavior remains intact.

### UI/browser tests

- Recipe modal shows accessible mealtime and role controls.
- Meal Plan shows three slots per day.
- Set meals dialog opens for a date and can select an entrée.
- One side appears initially; Add another side adds a new picker; removal works.
- Recommendation styling does not prevent selecting an untagged or differently tagged recipe.
- Cancel leaves persisted data unchanged.
- Save refreshes the day summary and grocery data.
- Mobile and desktop layouts have no horizontal overflow.
- Escape and backdrop dismissal work.

### Verification gates

Run, in the isolated test environment:

```text
npm test -- --run
npm run lint
npm run build
git diff --check
```

Run a production-like build from the feature worktree and perform browser smoke at representative desktop and mobile widths. Confirm `/api/health`, meal editing, grocery generation, and public data preservation.

## Risks and mitigations

- **Migration complexity:** Keep old-to-new conversion guarded and transactional; test reruns and preserve source rows until verified.
- **Duplicate ingredient demand:** Use distinct meal-component rows and deterministic ordering; do not key only by recipe ID.
- **UI complexity:** Use one day-level modal with fixed sections and reusable recipe picker components rather than three unrelated workflows.
- **Tag ambiguity:** Treat tags as recommendations only; preserve the ability to select any recipe.
- **Data loss:** Keep test schema isolation and fail-closed production safeguards; prohibit destructive migration operations.
- **Scope expansion:** Defer configurable meal slots, recipe scaling, meal templates, and external retailer integrations.

## Explicit non-goals for this slice

- Configurable meal slots.
- Automatic side-dish generation or pairing recommendations beyond tag-based visual hints.
- Nutritional balancing.
- Recipe scaling or serving-size optimization across meal components.
- Authentication, sharing, or multi-household support.
- Retailer inventory or price integrations.
