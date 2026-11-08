# MealPlan Web Alpha

A self-hosted, no-login household alpha for defining recipes, tracking pantry inventory, and planning the next ten days of meals.

## Current alpha scope

- Recipe creation with ingredients, servings, and instructions
- Pantry inventory with quantity, unit, location, and optional expiry date
- Ten consecutive meal-plan days populated from saved recipes
- PostgreSQL persistence through Docker Compose
- No authentication yet; this is intentionally a private single-household instance

## Run locally with Docker

1. Install Docker Engine and the Docker Compose plugin.
2. Copy the example environment file:

   ```bash
   cp .env.example .env
   ```

3. Change `POSTGRES_PASSWORD` in `.env`.
4. Start the stack:

   ```bash
   docker compose up -d --build
   ```

5. Open `http://SERVER_IP:3000`.
6. Check health with `curl http://SERVER_IP:3000/api/health`.

Ubuntu VM deployment details, backups, upgrades, firewall notes, and the security warning are in [`docs/SELF_HOSTING_UBUNTU.md`](docs/SELF_HOSTING_UBUNTU.md).

Alpha test checklist: [`docs/ALPHA_TESTING.md`](docs/ALPHA_TESTING.md).
