# MealPlan

MealPlan is a self-hosted web application for managing household recipes, pantry inventory, and a ten-day meal plan.

This repository is now **web-first**. The previous Android implementation has been removed from `main` so development can focus on the web application.

## Alpha status

The current alpha supports:

- Creating recipes with servings, ingredients, quantities, units, and instructions
- Tracking pantry, fridge, and freezer inventory
- Recording decimal quantities, units, and optional expiry dates
- Assigning saved recipes across exactly ten consecutive meal-plan days
- Generating an offline grocery list grouped by store, with recipe ingredient constraints and household store defaults
- PostgreSQL persistence
- Docker Compose deployment for an Ubuntu Server VM

The alpha intentionally has **no authentication**. It is designed for a trusted homelab LAN or VPN only. Anyone who can reach the application can modify the household data.

## Architecture

- **Frontend:** Next.js App Router, React, TypeScript, responsive CSS
- **API:** Next.js route handlers under `src/app/api/`
- **Database:** PostgreSQL accessed through the `pg` package
- **Deployment:** Docker Compose with separate application and PostgreSQL containers
- **Future direction:** Google authentication and household authorization, followed by an Expo/React Native mobile client

The current alpha uses a server-side `default` household ID. The data model is intentionally household-oriented so authentication can be added later without replacing the core recipe, pantry, and meal-plan concepts.

## Self-hosted deployment

The supported deployment target is an Ubuntu Server VM with Docker Engine and the Docker Compose plugin.

```bash
cp .env.example .env
chmod 600 .env
# Edit .env and set a strong POSTGRES_PASSWORD
nano .env
docker compose up -d --build
docker compose ps
curl http://YOUR_VM_IP:3000/api/health
```

Open the application at `http://YOUR_VM_IP:3000` on the trusted network.

Read the complete deployment guide before exposing the service:

- [`docs/SELF_HOSTING_UBUNTU.md`](docs/SELF_HOSTING_UBUNTU.md)
- [`docs/ALPHA_TESTING.md`](docs/ALPHA_TESTING.md)

The deployment guide includes VM prerequisites, firewall rules, upgrades, backups, restores, troubleshooting, and the no-login security warning.

## Local development

Node.js 22 or newer is recommended.

```bash
npm install
npm run dev
```

A PostgreSQL instance is required for the API routes. Set `DATABASE_URL` in `.env` or run the database service through Docker Compose.

For a production build:

```bash
npm run build
npm start
```

## Tests and quality checks

```bash
npm test -- --run
npm run build
```

The tests cover the core validation rules and ten-day date generation. The Docker-backed API and persistence flow should be verified on the Ubuntu VM using the alpha checklist.

## Useful routes

- `/` — recipe, pantry, and ten-day plan interface
- `/api/health` — database/application health check
- `/api/recipes` — recipe list/create API
- `/api/pantry` — pantry list/create API
- `/api/meal-plan` — ten-day plan list/assignment API
- `/api/grocery-list` — generated grocery items from planned recipes and pantry stock (`livePrices: false`)
- `/api/store-preferences` — household store-default preferences

The grocery list is intentionally offline in this alpha: it does not fetch live prices, inventory, or retailer data. Per-item store overrides in the interface are presentation-only and do not modify recipe or database data.

## Backup

The backup helper creates a compressed PostgreSQL dump:

```bash
./scripts/backup-db.sh /opt/mealplan-backups
```

Do not run `docker compose down -v` unless you intentionally want to delete the alpha database volume.

## Repository layout

```text
src/app/page.tsx                 Main alpha interface
src/app/api/                      Recipe, pantry, meal-plan, and health endpoints
src/lib/domain.ts                 Validation and calendar-domain rules
src/lib/db.ts                     PostgreSQL connection and schema initialization
scripts/backup-db.sh              PostgreSQL backup helper
docs/SELF_HOSTING_UBUNTU.md      Ubuntu VM deployment guide
docs/ALPHA_TESTING.md             Manual acceptance checklist
```

## Planned next steps

1. Add edit and delete flows for recipes and pantry items.
2. Add a dark mode theme with a user-selectable light/dark preference.
3. Add strict API schemas and controlled database migrations.
4. Add Google authentication and household authorization.
5. Add live grocery price checks (not yet implemented).
6. Add an Expo/React Native mobile client using the same backend and domain rules.
