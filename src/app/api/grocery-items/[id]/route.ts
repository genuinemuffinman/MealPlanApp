import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { normalizeManualGroceryItem } from "@/lib/domain";
import { getGroceryListResponse } from "@/app/api/grocery-list/route";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, { params }: Params) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  try {
    const { id } = await params;
    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Grocery item must be an object.");
    const value = input as Record<string, unknown>;
    if (value.source === "generated" || value.generated === true) {
      if (typeof value.purchased !== "boolean" || !id) throw new Error("Generated purchased state must be a boolean.");
      const current = await getGroceryListResponse();
      const generated = current.items.find(item => item.source === "generated" && item.key === id);
      if (!generated) return NextResponse.json({ error: "Generated grocery item not found." }, { status: 404 });
      await query("INSERT INTO grocery_item_states (household_id, item_key, purchased, cleared, updated_at) VALUES ('default',$1,$2,FALSE,NOW()) ON CONFLICT (household_id,item_key) DO UPDATE SET purchased=EXCLUDED.purchased, cleared=FALSE, updated_at=NOW()", [id, value.purchased]);
      return NextResponse.json({ id, key: id, source: "generated", purchased: value.purchased });
    }
    const current = await query<{ name: string; quantity: number | string; unit: string; store: string | null; note: string; purchased: boolean }>("SELECT name, quantity, unit, store, note, purchased FROM grocery_list_items WHERE id=$1 AND household_id='default'", [id]);
    if (!current.rows[0]) return NextResponse.json({ error: "Grocery item not found." }, { status: 404 });
    const row = current.rows[0];
    const item = normalizeManualGroceryItem({
      name: value.name === undefined ? row.name : value.name,
      quantity: value.quantity === undefined ? Number(row.quantity) : value.quantity,
      unit: value.unit === undefined ? row.unit : value.unit,
      store: value.store === undefined ? row.store : value.store,
      note: value.note === undefined ? row.note : value.note,
    });
    const purchased = value.purchased === undefined ? row.purchased : value.purchased;
    if (typeof purchased !== "boolean") throw new Error("Purchased must be a boolean.");
    await query("UPDATE grocery_list_items SET name=$2, quantity=$3, unit=$4, store=$5, note=$6, purchased=$7, updated_at=NOW() WHERE id=$1 AND household_id='default'", [id, item.name, item.quantity, item.unit, item.store === "UNASSIGNED" ? null : item.store, item.note, purchased]);
    return NextResponse.json({ id, ...item, purchased, source: "manual" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid grocery item." }, { status: 400 });
  }
}
export async function DELETE(_request: Request, { params }: Params) {
  const unauthorized = await requireSession(_request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const result = await query("DELETE FROM grocery_list_items WHERE id=$1 AND household_id='default'", [id]);
  if (!result.rowCount) return NextResponse.json({ error: "Grocery item not found." }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}
