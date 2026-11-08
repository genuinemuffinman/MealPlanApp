# Alpha testing checklist

## Recipes

- [ ] Open the Recipes section.
- [ ] Create a recipe with a name, servings, at least one ingredient, and instructions.
- [ ] Confirm it appears in the recipe library after saving.
- [ ] Reload the page and confirm it remains visible.

## Pantry

- [ ] Add an item with a decimal quantity, unit, location, and optional expiry date.
- [ ] Add items to at least two locations.
- [ ] Confirm the inventory groups items by location.
- [ ] Reload the page and confirm items remain visible.

## Ten-day plan

- [ ] Open 10-day plan.
- [ ] Confirm exactly ten consecutive days are shown.
- [ ] Assign saved recipes to several days.
- [ ] Reload the page and confirm assignments remain.
- [ ] Change one assignment and confirm the new recipe is shown.

## Persistence and deployment

- [ ] Run `curl http://VM_IP:3000/api/health` and receive a healthy response.
- [ ] Run `docker compose restart`.
- [ ] Confirm recipes, pantry items, and assignments remain after restart.
- [ ] Run the backup script and confirm a `.sql.gz` file is created.

## Known alpha limitations

- There is no login or user/household authorization.
- The current UI focuses on creation and assignment; editing/deleting records is planned next.
- The app should stay on a trusted LAN/VPN until authentication is implemented.
- Full offline synchronization and native mobile apps are not included in this alpha.
