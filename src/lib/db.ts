import { Pool, type QueryResultRow } from "pg";
import { runMultiMealDataMigrations } from "@/lib/migrations";

const DEFAULT_TEST_SCHEMA = "mealplan_test";
const UNSAFE_SCHEMA_NAMES = new Set(["", "public", "pg_catalog", "information_schema"]);
const SAFE_SCHEMA_NAME = /^[a-z_][a-z0-9_]*$/;

type DatabaseEnvironment = Pick<NodeJS.ProcessEnv, "NODE_ENV"> & { TEST_DATABASE_SCHEMA?: string };

export function getDatabaseSchema(environment: DatabaseEnvironment = process.env) {
  if (environment.NODE_ENV !== "test") return "public";

  const schema = environment.TEST_DATABASE_SCHEMA ?? DEFAULT_TEST_SCHEMA;
  if (!SAFE_SCHEMA_NAME.test(schema) || UNSAFE_SCHEMA_NAMES.has(schema) || schema.startsWith("pg_")) {
    throw new Error(`Refusing unsafe test database schema: ${schema || "(empty)"}`);
  }
  return schema;
}

const isTestRuntime = process.env.NODE_ENV === "test";
const databaseSchema = getDatabaseSchema();
const connectionString = process.env.DATABASE_URL ?? (
  isTestRuntime
    ? `postgresql://${process.env.USER ?? "postgres"}@/mealplan?host=/var/run/postgresql`
    : "postgres://mealplan:***@localhost:5432/mealplan"
);

function getPoolConnectionString(value: string) {
  if (!isTestRuntime) return value;
  const queryStart = value.indexOf("?");
  if (queryStart < 0) return value;
  const query = new URLSearchParams(value.slice(queryStart + 1));
  query.delete("options");
  const base = value.slice(0, queryStart);
  const sanitizedQuery = query.toString();
  return sanitizedQuery ? `${base}?${sanitizedQuery}` : base;
}

const pool = new Pool({
  connectionString: getPoolConnectionString(connectionString),
  options: `-c search_path=${databaseSchema}`,
});
let schemaReady: Promise<void> | undefined;

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      if (isTestRuntime) {
        await pool.query(`CREATE SCHEMA IF NOT EXISTS "${databaseSchema}"`);
      }
      const schemaCheck = await pool.query<{ current_schema: string }>("SELECT current_schema()");
      if (schemaCheck.rows[0]?.current_schema !== databaseSchema) {
        throw new Error(`Refusing database access outside resolved schema: expected ${databaseSchema}, got ${schemaCheck.rows[0]?.current_schema ?? "(none)"}`);
      }
      await pool.query(`
        CREATE TABLE IF NOT EXISTS recipes (
          id TEXT PRIMARY KEY,
          household_id TEXT NOT NULL DEFAULT 'default',
          name TEXT NOT NULL,
          servings INTEGER NOT NULL DEFAULT 4,
          instructions TEXT NOT NULL DEFAULT '',
          prep_time_minutes INTEGER,
          cook_time_minutes INTEGER,
          calories_per_serving NUMERIC,
          carbs_per_serving NUMERIC,
          fat_per_serving NUMERIC,
          protein_per_serving NUMERIC,
          sodium_per_serving NUMERIC,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS ingredients (
          id TEXT PRIMARY KEY,
          recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          quantity NUMERIC NOT NULL DEFAULT 1,
          unit TEXT NOT NULL DEFAULT '',
          allow_generic BOOLEAN NOT NULL DEFAULT TRUE,
          required_brand TEXT,
          default_store TEXT
        );
        ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS allow_generic BOOLEAN NOT NULL DEFAULT TRUE;
        ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS required_brand TEXT;
        ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS default_store TEXT;
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS prep_time_minutes INTEGER;
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS cook_time_minutes INTEGER;
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS calories_per_serving NUMERIC;
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS carbs_per_serving NUMERIC;
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS fat_per_serving NUMERIC;
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS protein_per_serving NUMERIC;
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS sodium_per_serving NUMERIC;
        CREATE TABLE IF NOT EXISTS household_store_preferences (
          household_id TEXT PRIMARY KEY,
          defaults JSONB NOT NULL DEFAULT '{}'::jsonb
        );
        CREATE TABLE IF NOT EXISTS pantry_items (
          id TEXT PRIMARY KEY,
          household_id TEXT NOT NULL DEFAULT 'default',
          name TEXT NOT NULL,
          quantity NUMERIC NOT NULL DEFAULT 1,
          unit TEXT NOT NULL DEFAULT '',
          location TEXT NOT NULL DEFAULT 'PANTRY',
          expiry_date DATE,
          allow_generic BOOLEAN NOT NULL DEFAULT TRUE,
          required_brand TEXT
        );
        ALTER TABLE pantry_items ADD COLUMN IF NOT EXISTS allow_generic BOOLEAN NOT NULL DEFAULT TRUE;
        ALTER TABLE pantry_items ADD COLUMN IF NOT EXISTS required_brand TEXT;
        CREATE TABLE IF NOT EXISTS meal_plan_entries (
          id TEXT PRIMARY KEY,
          household_id TEXT NOT NULL DEFAULT 'default',
          plan_date DATE NOT NULL,
          recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
          UNIQUE(household_id, plan_date)
        );
        CREATE TABLE IF NOT EXISTS auth_sessions (
          token_hash TEXT PRIMARY KEY,
          household_id TEXT NOT NULL DEFAULT 'default',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        );
        CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx ON auth_sessions (expires_at);
        CREATE TABLE IF NOT EXISTS recipe_tags (
          recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
          tag TEXT NOT NULL CHECK (tag IN ('BREAKFAST', 'LUNCH', 'DINNER')),
          PRIMARY KEY (recipe_id, tag)
        );
        CREATE INDEX IF NOT EXISTS recipe_tags_tag_idx ON recipe_tags(tag);
        CREATE TABLE IF NOT EXISTS recipe_roles (
          recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK (role IN ('ENTREE', 'SIDE')),
          PRIMARY KEY (recipe_id, role)
        );
        CREATE INDEX IF NOT EXISTS recipe_roles_role_idx ON recipe_roles(role);
        CREATE TABLE IF NOT EXISTS meal_assignments (
          id TEXT PRIMARY KEY,
          legacy_entry_id TEXT,
          household_id TEXT NOT NULL DEFAULT 'default',
          plan_date DATE NOT NULL,
          meal_slot TEXT NOT NULL CHECK (meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER')),
          entree_recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
          UNIQUE (household_id, plan_date, meal_slot)
        );
        ALTER TABLE meal_assignments ADD COLUMN IF NOT EXISTS legacy_entry_id TEXT;
        CREATE UNIQUE INDEX IF NOT EXISTS meal_assignments_legacy_entry_idx ON meal_assignments(household_id, legacy_entry_id) WHERE legacy_entry_id IS NOT NULL;
        CREATE INDEX IF NOT EXISTS meal_assignments_date_idx ON meal_assignments(household_id, plan_date);
        CREATE TABLE IF NOT EXISTS meal_sides (
          meal_assignment_id TEXT NOT NULL REFERENCES meal_assignments(id) ON DELETE CASCADE,
          position INTEGER NOT NULL CHECK (position >= 0),
          recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
          PRIMARY KEY (meal_assignment_id, position),
          UNIQUE (meal_assignment_id, recipe_id)
        );
        ALTER TABLE meal_sides ALTER COLUMN recipe_id DROP NOT NULL;
        ALTER TABLE meal_sides DROP CONSTRAINT IF EXISTS meal_sides_recipe_id_fkey;
        ALTER TABLE meal_sides ADD CONSTRAINT meal_sides_recipe_id_fkey FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS meal_sides_recipe_idx ON meal_sides(recipe_id);
        CREATE TABLE IF NOT EXISTS grocery_list_items (
          id TEXT PRIMARY KEY,
          household_id TEXT NOT NULL DEFAULT 'default',
          name TEXT NOT NULL,
          quantity NUMERIC NOT NULL DEFAULT 1,
          unit TEXT NOT NULL DEFAULT '',
          store TEXT,
          note TEXT NOT NULL DEFAULT '',
          purchased BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS grocery_item_states (
          household_id TEXT NOT NULL DEFAULT 'default',
          item_key TEXT NOT NULL,
          purchased BOOLEAN NOT NULL DEFAULT FALSE,
          cleared BOOLEAN NOT NULL DEFAULT FALSE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (household_id, item_key)
        );
        ALTER TABLE grocery_item_states ADD COLUMN IF NOT EXISTS cleared BOOLEAN NOT NULL DEFAULT FALSE;
      `);
      const migrationClient = await pool.connect();
      try {
        await runMultiMealDataMigrations(migrationClient.query.bind(migrationClient));
      } finally {
        migrationClient.release();
      }
    })().catch((error) => { schemaReady = undefined; throw error; });
  }
  return schemaReady;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []) {
  await ensureSchema();
  return pool.query<T>(text, values);
}

export async function withTransaction<T>(work: (client: { query: typeof pool.query }) => Promise<T>) {
  await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export function newId() { return crypto.randomUUID(); }
