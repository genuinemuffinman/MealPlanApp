import { describe, expect, it, vi, beforeEach } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ query }));
vi.mock("@/lib/auth", () => ({ requireSession: vi.fn(async () => null) }));

import { DELETE, PATCH } from "@/app/api/pantry/[id]/route";

describe("pantry item editing and deletion", () => {
  beforeEach(() => query.mockReset());

  it("updates quantity and fields only for the default household item", async () => {
    query.mockResolvedValue({ rowCount: 1, rows: [{ id: "pantry-1" }] });
    const response = await PATCH(new Request("http://localhost/api/pantry/pantry-1", {
      method: "PATCH",
      body: JSON.stringify({ name: "Rice", quantity: 3.5, unit: "lb", location: "PANTRY", expiryDate: "2027-01-02", allowGeneric: true, requiredBrand: null }),
      headers: { "content-type": "application/json" },
    }), { params: Promise.resolve({ id: "pantry-1" }) });

    expect(response.status).toBe(200);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("UPDATE pantry_items"), expect.arrayContaining(["pantry-1", 3.5, "Rice"]));
    expect(query.mock.calls[0]?.[0]).toContain("household_id='default'");
  });

  it("deletes only the requested default-household item", async () => {
    query.mockResolvedValue({ rowCount: 1, rows: [] });
    const response = await DELETE(new Request("http://localhost/api/pantry/pantry-1", { method: "DELETE" }), { params: Promise.resolve({ id: "pantry-1" }) });

    expect(response.status).toBe(204);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("DELETE FROM pantry_items"), ["pantry-1"]);
    expect(query.mock.calls[0]?.[0]).toContain("household_id='default'");
  });
});
