import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { normalizeManualGroceryItem } from "@/lib/domain";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  const input = await request.json();
  try {
    if (input?.source === "generated" || input?.generated === true) {
      if (typeof input.purchased !== "boolean" || !id) throw new Error("Generated purchased state must be a boolean.");
      await query("INSERT INTO grocery_item_states (household_id, item_key, purchased, updated_at) VALUES ('default',$1,$2,NOW()) ON CONFLICT (household_id,item_key) DO UPDATE SET purchased=EXCLUDED.purchased, updated_at=NOW()", [id, input.purchased]);
      return NextResponse.json({ id, key: id, source: "generated", purchased: input.purchased });
    }
    const current = await query<{ name: string; quantity: number | string; unit: string; store: string | null; note: string; purchased: boolean }>("SELECT name, quantity, unit, store, note, purchased FROM grocery_list_items WHERE id=$1 AND household_id='default'", [id]);
    if (!current.rows[0]) {
      if (typeof input?.purchased === "boolean" && id) {
        await query("INSERT INTO grocery_item_states (household_id, item_key, purchased, updated_at) VALUES ('default',$1,$2,NOW()) ON CONFLICT (household_id,item_key) DO UPDATE SET purchased=EXCLUDED.purchased, updated_at=NOW()", [id, input.purchased]);
        return NextResponse.json({ id, key: id, source: "generated", purchased: input.purchased });
      }
      return NextResponse.json({ error: "Grocery item not found." }, { status: 404 });
    }
    const row = current.rows[0];
    const item = normalizeManualGroceryItem({ name: input.name ?? row.name, quantity: input.quantity ?? Number(row.quantity), unit: input.unit ?? row.unit, store: input.store ?? row.store, note: input.note ?? row.note });
    const purchased = input.purchased === undefined ? row.purchased : input.purchased;
    if (typeof purchased !== "boolean") throw new Error("Purchased must be a boolean.");
    await query("UPDATE grocery_list_items SET name=$2, quantity=$3, unit=$4, store=$5, note=$6, purchased=$7, updated_at=NOW() WHERE id=$1 AND household_id='default'", [id, item.name, item.quantity, item.unit, item.store === "UNASSIGNED" ? null : item.store, item.note, purchased]);
    return NextResponse.json({ id, ...item, purchased, source: "manual" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid grocery item." }, { status: 400 });
  }
}
export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  const result = await query("DELETE FROM grocery_list_items WHERE id=$1 AND household_id='default'", [id]);
  if (!result.rowCount) return NextResponse.json({ error: "Grocery item not found." }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}
