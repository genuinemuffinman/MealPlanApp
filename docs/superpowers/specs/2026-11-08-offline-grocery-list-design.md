# Offline Grocery List and Default Store Design

## Goal
Add grocery-list generation to the MealPlan web alpha without live retailer price, inventory, or API integrations. Users can define generic/brand constraints and a preferred store per ingredient; the app generates an itemized list from the ten-day meal plan, subtracts compatible pantry inventory, groups items by store, and allows per-item store overrides.

## Scope

### Included
- Ingredient-level `allowGeneric`, `requiredBrand`, and `defaultStore` fields.
- Household default stores for Kroger, Aldi, Walmart, Costco, and Sam's Club.
- Grocery-list generation from assigned ten-day meal-plan recipes.
- Duplicate ingredient aggregation.
- Conservative pantry subtraction with exact normalized name/unit matching.
- Recipe provenance for each generated item.
- Store grouping and per-item store override.
- Unassigned-item group.
- API/domain/UI tests and production build verification.

### Excluded
- Live prices, coupons, loyalty prices, inventory, availability, retailer APIs, scraping, route optimization, automatic substitutions, and price comparison.

## Data model

Extend recipe ingredients with:

- `allow_generic BOOLEAN NOT NULL DEFAULT TRUE`
- `required_brand TEXT NULL`
- `default_store TEXT NULL`

Add household store preferences with a fixed supported-store enum represented as text:

- `KROGER`
- `ALDI`
- `WALMART`
- `COSTCO`
- `SAMS_CLUB`

Generated grocery items are computed dynamically from current meal-plan, recipe, and pantry data. They are not persisted in this phase.

## Behavior

1. Read meal-plan entries with recipes.
2. Expand each recipe ingredient by the recipe serving multiplier.
3. Normalize names case-insensitively by trimming and collapsing whitespace.
4. Aggregate only compatible items: same normalized name, unit, brand requirement, generic policy, and store preference.
5. Subtract pantry quantities only when normalized name and unit match and the pantry item is compatible with the ingredient constraint.
6. Omit fully satisfied items; retain positive remainders.
7. Preserve recipe names as provenance.
8. Assign each item to its ingredient default store, then household default store, otherwise `UNASSIGNED`.
9. Permit an item-level store override in the generated-list UI without changing the recipe definition.
10. Never substitute a generic item for a required brand.

## UI

- Recipe ingredient rows gain generic checkbox, required-brand field, and store selector.
- A household store-default panel provides one default store per supported retailer.
- A Grocery List tab displays items grouped by store.
- Each item shows quantity, unit, brand requirement, generic policy, and recipe sources.
- Each item has a store override selector.
- A clear offline/no-live-prices notice is shown.

## API

- Existing recipe POST/GET accepts and returns ingredient constraints.
- Add `GET /api/grocery-list` to return the computed list.
- Add `GET/POST /api/store-preferences` for household defaults.
- No price or retailer network calls are made.

## Error handling

- Invalid store values are rejected.
- Required-brand fields are trimmed and ignored only when generic substitutions are allowed; if generic substitutions are disallowed, a blank required brand is valid as a strict non-generic requirement but is displayed as such.
- Invalid quantities and units continue to use existing validation rules.
- Database/API failures use the existing error notice pattern.

## Testing

- Domain tests cover ingredient validation, store validation, normalization, aggregation, serving scaling, pantry subtraction, brand constraints, and store precedence.
- API tests are covered through domain-level deterministic functions where the repository has no database test harness.
- Build and existing test suite must pass.
- Final completed coding work receives independent Gemini review before being reported finished.
