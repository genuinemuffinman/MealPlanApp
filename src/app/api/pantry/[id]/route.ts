import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { validatePantry } from "@/lib/domain";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  try {
    const input = await request.json();
    const errors = validatePantry(input);
    if (Object.keys(errors).length) return NextResponse.json({ error: "Please correct the highlighted fields.", fieldErrors: errors }, { status: 400 });
    const allowGeneric = input.allowGeneric ?? true;
    const requiredBrand = allowGeneric ? null : input.requiredBrand.trim();
    const result = await query(
      "UPDATE pantry_items SET name=$2, quantity=$3, unit=$4, location=$5, expiry_date=$6, allow_generic=$7, required_brand=$8 WHERE id=$1 AND household_id='default' RETURNING id",
      [id, input.name.trim(), input.quantity, input.unit ?? "", input.location, input.expiryDate || null, allowGeneric, requiredBrand],
    );
    if (!result.rowCount) return NextResponse.json({ error: "Pantry item not found." }, { status: 404 });
    return NextResponse.json({ id });
  } catch {
    return NextResponse.json({ error: "Invalid pantry item." }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const unauthorized = await requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const result = await query("DELETE FROM pantry_items WHERE id=$1 AND household_id='default'", [id]);
  if (!result.rowCount) return NextResponse.json({ error: "Pantry item not found." }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}
