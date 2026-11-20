import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { newId, query } from "@/lib/db";
import { validatePantry } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function GET(request: Request) { const unauthorized = await requireSession(request); if (unauthorized) return unauthorized; const result = await query("SELECT * FROM pantry_items WHERE household_id = 'default' ORDER BY name"); return NextResponse.json(result.rows); }
export async function POST(request: Request) {
  const unauthorized = await requireSession(request); if (unauthorized) return unauthorized;
  const input = await request.json(); const errors = validatePantry(input);
  if (Object.keys(errors).length) return NextResponse.json({ error: "Please correct the highlighted fields.", fieldErrors: errors }, { status: 400 });
  const id = newId(); await query("INSERT INTO pantry_items (id,name,quantity,unit,location,expiry_date) VALUES ($1,$2,$3,$4,$5,$6)", [id, input.name.trim(), input.quantity, input.unit ?? "", input.location, input.expiryDate || null]);
  return NextResponse.json({ id }, { status: 201 });
}
