import { Pool, type QueryResultRow } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://mealplan:mealplan@localhost:5432/mealplan" });
let schemaReady: Promise<void> | undefined;

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS recipes (
          id TEXT PRIMARY KEY,
          household_id TEXT NOT NULL DEFAULT 'default',
          name TEXT NOT NULL,
          servings INTEGER NOT NULL DEFAULT 4,
          instructions TEXT NOT NULL DEFAULT '',
          prep_time_minutes INTEGER,
          cook_time_minutes INTEGER,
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
          expiry_date DATE
        );
        CREATE TABLE IF NOT EXISTS meal_plan_entries (
          id TEXT PRIMARY KEY,
          household_id TEXT NOT NULL DEFAULT 'default',
          plan_date DATE NOT NULL,
          recipe_id TEXT REFERENCES recipes(id) ON DELETE SET NULL,
          UNIQUE(household_id, plan_date)
        );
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
