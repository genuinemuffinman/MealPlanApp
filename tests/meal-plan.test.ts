import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ query, newId: vi.fn() }));
vi.mock("@/lib/domain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/domain")>()),
  tenDates: () => ["2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24"],
}));

import { GET } from "@/app/api/meal-plan/route";

describe("meal plan date mapping", () => {
  const originalTimezone = process.env.TZ;

  beforeEach(() => {
    query.mockReset();
    process.env.TZ = "Pacific/Auckland";
  });

  afterEach(() => {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  });

  it("maps a PostgreSQL date-only Date to its local calendar date", async () => {
    query.mockResolvedValue({
      rows: [{ plan_date: new Date(2026, 10, 15, 0, 0, 0), recipe_id: "recipe-1", name: "Soup" }],
    });

    const response = await GET();
    const entries = await response.json();

    expect(entries[0]).toMatchObject({ date: "2026-11-15", recipeId: "recipe-1", recipeName: "Soup" });
  });
});
