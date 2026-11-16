import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ query, newId: vi.fn() }));
vi.mock("@/lib/domain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/domain")>()),
  tenDates: () => ["2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24"],
}));

import { GET, POST } from "@/app/api/meal-plan/route";
import { runMultiMealDataMigrations } from "@/lib/migrations";
import { MEAL_SLOTS, normalizeMealComponents, normalizeMealSlot } from "@/lib/domain";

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
    expect(query.mock.calls[0][0]).toContain("meal_assignments");
    expect(query.mock.calls[0][0]).toContain("'DINNER'");
    expect(query.mock.calls[0][0]).not.toContain("FROM meal_plan_entries");
  });

  it("writes Dinner assignments without mutating the preserved legacy table", async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: "recipe-1" }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [] });
    const response = await POST(new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({ date: "2026-11-15", recipeId: "recipe-1" }),
    }));
    expect(response.status).toBe(200);
    expect(query.mock.calls[1][0]).toContain("meal_assignments");
    expect(query.mock.calls[1][0]).not.toContain("meal_plan_entries");
  });

  it("keeps meal-plan slots fixed and preserves ordered component positions", () => {
    expect(MEAL_SLOTS).toEqual(["BREAKFAST", "LUNCH", "DINNER"]);
    expect(normalizeMealSlot(" dinner ")).toBe("DINNER");
    expect(normalizeMealComponents([
      { recipeId: "entree" },
      { recipeId: "side-a", role: "SIDE", position: 5 },
      { recipeId: "side-b", role: "SIDE" },
    ])).toEqual([
      { recipeId: "entree", role: "ENTREE", position: 0 },
      { recipeId: "side-a", role: "SIDE", position: 5 },
      { recipeId: "side-b", role: "SIDE", position: 2 },
    ]);
  });

  it("rejects invalid meal component positions and duplicate sides at the meal-plan boundary", () => {
    expect(() => normalizeMealComponents([{ recipeId: "side", role: "SIDE", position: -1 }] as never))
      .toThrow(/position/i);
    expect(() => normalizeMealComponents([{ recipeId: "side", role: "SIDE", position: 1.5 }] as never))
      .toThrow(/position/i);
    expect(() => normalizeMealComponents([
      { recipeId: "side", role: "SIDE" },
      { recipeId: "side", role: "SIDE" },
    ])).toThrow(/duplicate side/i);
  });

  it("defines an additive, idempotent Dinner migration for legacy rows", async () => {
    await runMultiMealDataMigrations(query);
    const migrationSql = query.mock.calls.map(([sql]) => sql).join("\n");
    expect(migrationSql).toContain("INSERT INTO recipe_roles");
    expect(migrationSql).toContain("ON CONFLICT (recipe_id, role) DO NOTHING");
    expect(migrationSql).toContain("INSERT INTO meal_assignments");
    expect(migrationSql).toContain("'DINNER'");
    expect(migrationSql).toContain("ON CONFLICT (household_id, plan_date, meal_slot)");
    expect(migrationSql).toContain("meal_assignments.entree_recipe_id");
    expect(migrationSql).toContain("legacy_entry_id");
    expect(query.mock.calls.map(([sql]) => sql)).toEqual(expect.arrayContaining(["BEGIN", "COMMIT"]));
  });
});
