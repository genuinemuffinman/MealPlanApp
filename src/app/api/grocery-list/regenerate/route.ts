import { NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";
import { getGroceryListResponse } from "@/app/api/grocery-list/route";

export const dynamic = "force-dynamic";

export async function PATCH() {
  const before = await getGroceryListResponse();
  const generatedKeys = before.items.filter(item => item.source === "generated").map(item => item.key);
  await withTransaction(async client => {
    await client.query("DELETE FROM grocery_list_items WHERE household_id='default' AND purchased=TRUE");
    await client.query("DELETE FROM grocery_item_states WHERE household_id='default' AND purchased=TRUE");
    if (generatedKeys.length) await client.query("DELETE FROM grocery_item_states WHERE household_id='default' AND NOT (item_key = ANY($1::text[]))", [generatedKeys]);
    else await client.query("DELETE FROM grocery_item_states WHERE household_id='default'");
  });
  return NextResponse.json(await getGroceryListResponse());
}
