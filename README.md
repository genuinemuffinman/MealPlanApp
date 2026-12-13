# MealPlan

MealPlan is a self-hosted web application for managing household recipes, pantry inventory, and a ten-day meal plan.

## Alpha status

The current alpha supports:

- Creating recipes with servings, ingredients, quantities, units, and instructions
- Editing and deleting recipes, including replacing their ingredients and metadata
- Recording optional per-serving nutrition: calories, carbohydrates, fat, protein, and sodium
- Tracking pantry, fridge, and freezer inventory
- Recording decimal quantities, units, and optional expiry dates
- Editing and deleting pantry items with household-scoped mutations
- Assigning saved recipes across exactly ten consecutive meal-plan days
- Generating an offline grocery list grouped by store from only the current ten-day plan window, with recipe ingredient constraints and household store defaults
- Adding manual grocery items with a name, quantity, unit, store, and note
- Marking generated and manual grocery items as purchased, then explicitly regenerating to reconcile purchased state
- Choosing System, Light, or Dark display mode, with the selection retained across reloads
- First-run onboarding for empty households, with a recipe-start action and dismissible local state
- PostgreSQL persistence
- Docker Compose deployment for an Ubuntu Server VM

The alpha uses one administrator-configured username/password and PostgreSQL-backed sessions for the single household. Household APIs require authentication; `/api/health` remains public for monitoring. Use HTTPS for authenticated production access because session cookies are Secure.

## Architecture

- **Frontend:** Next.js App Router, React, TypeScript, responsive CSS
- **API:** Next.js route handlers under `src/app/api/`
- **Database:** PostgreSQL accessed through the `pg` package
- **Deployment:** Docker Compose with separate application and PostgreSQL containers
- **Future direction:** Google/OIDC authentication and multi-household authorization, followed by an Expo/React Native mobile client

The current alpha uses a server-side `default` household ID. The data model is intentionally household-oriented so future multi-household authorization can replace the fixed identity without replacing the core recipe, pantry, and meal-plan concepts.

### Authentication setup

Set `MEALPLAN_ADMIN_USERNAME`, `MEALPLAN_ADMIN_PASSWORD_HASH`, and `MEALPLAN_SESSION_SECRET` in `.env`. Generate both secret values with:

```bash
node scripts/generate-password-hash.mjs 'a-long-administrator-password'
```

Never commit `.env`, plaintext passwords, password hashes, or session secrets. See the Ubuntu deployment guide for credential rotation and revoking active sessions.

## Self-hosted deployment

The supported deployment target is an Ubuntu Server VM with Docker Engine and the Docker Compose plugin.

```bash
cp .env.example .env
chmod 600 .env
# Edit .env and set strong database and administrator credentials
nano .env
docker compose up -d --build
docker compose ps
curl http://YOUR_VM_IP:3000/api/health
```

Use `http://YOUR_VM_IP:3000/api/health` for a local health check. For the authenticated application, terminate HTTPS at a reverse proxy and open its `https://` URL.

Read the complete deployment guide before exposing the service:

- [`docs/SELF_HOSTING_UBUNTU.md`](docs/SELF_HOSTING_UBUNTU.md)
- [`docs/ALPHA_TESTING.md`](docs/ALPHA_TESTING.md)

The deployment guide includes VM prerequisites, firewall rules, upgrades, backups, integrity verification, restores, troubleshooting, authentication setup, and HTTPS requirements.

## Local development

Node.js 22 or newer is recommended.

```bash
npm install
npm run dev
```

A PostgreSQL instance is required for the API routes. Set `DATABASE_URL` in `.env` or run the database service through Docker Compose.

Vitest runs with `NODE_ENV=test` and automatically uses the `mealplan_test` schema in the configured database (or the local peer-authenticated `mealplan` database when `DATABASE_URL` is omitted). The test schema is created and initialized automatically. To use another isolated schema, set `TEST_DATABASE_SCHEMA` to a lowercase PostgreSQL identifier; `public`, empty names, and system schemas are rejected. Never point tests at production tables.

For a production build:

```bash
npm run build
npm start
```

## Tests and quality checks

```bash
npm test -- --run
npm run lint
npm run build
```

The tests cover the core validation rules and ten-day date generation. The Docker-backed API and persistence flow should be verified on the Ubuntu VM using the alpha checklist.

## Useful routes

- `/` — recipe, pantry, and ten-day plan interface
- `/api/health` — database/application health check
- `/login` — administrator sign-in interface
- `/api/auth/login` — create an authenticated session
- `/api/auth/logout` — revoke the current session
- `/api/auth/session` — report current authentication status
- `/api/recipes` — recipe list/create API
- `/api/recipes/[id]` — recipe update/delete API
- `/api/pantry` — pantry list/create API
- `/api/pantry/[id]` — pantry update/delete API
- `/api/meal-plan` — ten-day plan list/assignment API
- `/api/grocery-list` — generated grocery items from planned recipes and pantry stock (`livePrices: false`)
- `/api/grocery-list/regenerate` — reconcile purchased/generated grocery state
- `/api/grocery-items` and `/api/grocery-items/[id]` — manual and generated grocery-item APIs
- `/api/store-preferences` — household store-default preferences

The grocery list is intentionally offline in this alpha: it does not fetch live prices, inventory, or retailer data. Generated-item store overrides in the interface are presentation-only; manual item store values are persisted with the manual item.

### Grocery items

The grocery list combines generated recipe ingredients with manually entered items. To add an item, enter its name and optional quantity, unit, store, and note, then submit the form. Manual items persist across reloads and remain visible after their purchased checkbox is selected. Generated and manual items use the same purchased workflow: check the item, then click **Regenerate** to reconcile the list. Regeneration removes purchased manual rows, omits checked generated items by clearing their current generated keys, and preserves unchecked manual items. Different or newly generated keys remain visible, and the result persists after reload. When a cleared generated key leaves the current calculation, its cleared state is removed so that key is eligible to appear again if it later returns. If the meal plan changes, regenerate again to recompute generated items from the new plan.

This alpha still has no live price or retailer integration. Future price-check adapters can consume each manual item's name, quantity, unit, store, and note; the current application does not fetch or display live prices, inventory, or retailer data.

### Display mode

Use the theme control to select **System**, **Light**, or **Dark**. System follows the operating-system preference; Light and Dark force the corresponding palette. The selected mode is stored in the browser and is restored after reload. Theme selection is local UI state and does not require a database connection.

## Backup

The backup helper creates a compressed PostgreSQL custom-format dump. Custom format allows `pg_restore` to verify and restore the archive safely:

```bash
./scripts/backup-db.sh /opt/mealplan-backups
./scripts/verify-backup.sh /opt/mealplan-backups/mealplan-YYYYMMDD-HHMMSS.dump.gz
```

The backup is written to a temporary file, checked with `gzip -t`, restricted to mode `600`, and renamed into place only after validation. Copy verified backups off the VM periodically and test a restore on a separate database or VM.

To restore the running database, verify the archive first, then explicitly opt in to the destructive restore:

```bash
./scripts/verify-backup.sh /opt/mealplan-backups/mealplan-YYYYMMDD-HHMMSS.dump.gz
CONFIRM_RESTORE=YES ./scripts/restore-db.sh /opt/mealplan-backups/mealplan-YYYYMMDD-HHMMSS.dump.gz
```

The restore helper refuses to run without `CONFIRM_RESTORE=YES`. It uses `pg_restore --clean --if-exists`, so back up the current database before replacing it. Do not run `docker compose down -v` unless you intentionally want to delete the alpha database volume.

## Repository layout

```text
src/app/page.tsx                 Main alpha interface
src/app/api/                      Recipe, pantry, meal-plan, and health endpoints
src/lib/domain.ts                 Validation and calendar-domain rules
src/lib/db.ts                     PostgreSQL connection and schema initialization
scripts/backup-db.sh              PostgreSQL backup helper
scripts/verify-backup.sh          Backup integrity checker
scripts/restore-db.sh             Explicitly confirmed restore helper
docs/SELF_HOSTING_UBUNTU.md      Ubuntu VM deployment guide
docs/ALPHA_TESTING.md             Manual acceptance checklist
```

## Planned next steps

1. Add live grocery price checks (not yet implemented).
2. Add stricter API schemas and a controlled migration/release process.
3. Add Google authentication and household authorization.
4. Add an Expo/React Native mobile client using the same backend and domain rules.
