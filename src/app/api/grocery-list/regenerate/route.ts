import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { getGroceryListResponse, type QueryExecutor } from "@/app/api/grocery-list/route";

export const dynamic = "force-dynamic";

export async function PATCH(request?: Request) {
  const unauthorized = await requireSession(request ?? new Request("http://localhost/api/grocery-list/regenerate"));
  if (unauthorized) return unauthorized;
  await withTransaction(async client => {
    const runQuery = ((text: string, values?: unknown[]) => client.query(text, values)) as QueryExecutor;
    const before = await getGroceryListResponse(runQuery, true);
    const generatedKeys = before.items.filter(item => item.source === "generated").map(item => item.key);
    await client.query("DELETE FROM grocery_list_items WHERE household_id='default' AND purchased=TRUE");
    await client.query("UPDATE grocery_item_states SET cleared=TRUE, updated_at=NOW() WHERE household_id='default' AND purchased=TRUE AND item_key = ANY($1::text[])", [generatedKeys]);
    if (generatedKeys.length) await client.query("DELETE FROM grocery_item_states WHERE household_id='default' AND NOT (item_key = ANY($1::text[]))", [generatedKeys]);
    else await client.query("DELETE FROM grocery_item_states WHERE household_id='default'");
  });
  return NextResponse.json(await getGroceryListResponse());
}
