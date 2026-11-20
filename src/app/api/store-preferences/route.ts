import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { validateStorePreferences } from "@/lib/domain";

export const dynamic = "force-dynamic";

const HOUSEHOLD_ID = "default";

export async function GET(request: Request) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  const result = await query<{ defaults: unknown }>(
    "SELECT defaults FROM household_store_preferences WHERE household_id = $1",
    [HOUSEHOLD_ID],
  );
  return NextResponse.json(validateStorePreferences(result.rows[0]?.defaults ?? {}));
}

export async function POST(request: Request) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  try {
    const body = await request.json();
    const defaults = validateStorePreferences(body?.defaults ?? body);
    const result = await query<{ defaults: Record<string, string | null> }>(
      `INSERT INTO household_store_preferences (household_id, defaults)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (household_id) DO UPDATE SET defaults = EXCLUDED.defaults
       RETURNING defaults`,
      [HOUSEHOLD_ID, JSON.stringify(defaults)],
    );
    return NextResponse.json(result.rows[0].defaults);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid store preferences." }, { status: 400 });
  }
}
