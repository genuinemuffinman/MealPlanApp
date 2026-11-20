import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { newId, query } from "@/lib/db";
import { normalizeManualGroceryItem } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  try {
    const item = normalizeManualGroceryItem(await request.json());
    const id = newId();
    await query("INSERT INTO grocery_list_items (id, household_id, name, quantity, unit, store, note) VALUES ($1,'default',$2,$3,$4,$5,$6)", [id, item.name, item.quantity, item.unit, item.store === "UNASSIGNED" ? null : item.store, item.note]);
    return NextResponse.json({ id, ...item, purchased: false, source: "manual" }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid grocery item." }, { status: 400 });
  }
}
