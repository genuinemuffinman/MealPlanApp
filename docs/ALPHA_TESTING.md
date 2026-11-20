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

- [ ] Copy `.env.example` to `.env`, generate the administrator hash/session secret, and set a strong PostgreSQL password.
- [ ] Open `/login` and confirm the configured administrator can sign in.
- [ ] Confirm a household API request without a session returns `401`.
- [ ] Run `curl http://VM_IP:3000/api/health` and receive a healthy response.
- [ ] Access the application through the configured HTTPS reverse-proxy URL and sign in with the administrator credentials.
- [ ] Run `docker compose restart`.
- [ ] Confirm recipes, pantry items, and assignments remain after restart.
- [ ] Sign out and confirm the application returns to `/login`.
- [ ] Run the backup script and confirm a `.sql.gz` file is created.

## Known alpha limitations

- The current release provides one configured administrator for one household; Google/OIDC and multi-household authorization are future work.
- The current UI focuses on creation and assignment; editing/deleting records is planned next.
- The app should stay on a trusted LAN/VPN unless it is placed behind HTTPS and a hardened reverse proxy.
- Full offline synchronization and native mobile apps are not included in this alpha.
