import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { query, withTransaction, newId } = vi.hoisted(() => ({ query: vi.fn(), withTransaction: vi.fn(), newId: vi.fn(() => "assignment-id") }));
vi.mock("@/lib/db", () => ({ query, withTransaction, newId }));
vi.mock("@/lib/auth", () => ({ requireSession: vi.fn(async () => null) }));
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
    withTransaction.mockReset();
    newId.mockReset().mockReturnValue("assignment-id");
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

  it("writes all fixed slots and ordered sides in one transaction", async () => {
    query.mockResolvedValue({ rows: [{ id: "breakfast" }, { id: "lunch" }, { id: "dinner" }, { id: "side-1" }, { id: "side-2" }, { id: "side-3" }], rowCount: 6 });
    const clientQuery = vi.fn().mockResolvedValue({ rows: [], rowCount: 1 });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    const response = await POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({
      date: "2026-11-15",
      meals: {
        BREAKFAST: { entreeRecipeId: "breakfast", sideRecipeIds: ["side-1", "side-2"] },
        LUNCH: { entreeRecipeId: null, sideRecipeIds: [] },
        DINNER: { entreeRecipeId: "dinner", sideRecipeIds: ["side-3"] },
      },
    }) }));
    expect(response.status).toBe(200);
    expect(withTransaction).toHaveBeenCalled();
    expect(clientQuery).toHaveBeenCalledWith(expect.stringContaining("meal_assignments"), expect.any(Array));
    expect(clientQuery).toHaveBeenCalledWith("DELETE FROM meal_sides WHERE meal_assignment_id = $1", expect.any(Array));
    expect(clientQuery).toHaveBeenCalledWith(expect.stringContaining("INSERT INTO meal_sides"), [expect.any(String), 0, "side-1"]);
  });

  it("keeps Dinner compatibility without writing the legacy table", async () => {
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

  it("routes canonical Dinner-only meals through the transaction and clears all slots", async () => {
    query.mockResolvedValue({ rows: [{ id: "dinner" }], rowCount: 1 });
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: "breakfast" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: "lunch" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: "dinner" }] })
      .mockResolvedValueOnce({ rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    const response = await POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({
      date: "2026-11-15",
      meals: {
        BREAKFAST: { entreeRecipeId: null, sideRecipeIds: [] },
        LUNCH: { entreeRecipeId: null, sideRecipeIds: [] },
        DINNER: { entreeRecipeId: "dinner", sideRecipeIds: [] },
      },
    }) }));

    expect(response.status).toBe(200);
    expect(withTransaction).toHaveBeenCalledOnce();
    expect(clientQuery.mock.calls.filter(([sql]) => String(sql).includes("meal_assignments"))).toHaveLength(3);
    expect(clientQuery.mock.calls.filter(([sql]) => String(sql).includes("DELETE FROM meal_sides"))).toHaveLength(3);
  });

  it.each(["2026-02-30", "2025-02-29"])("rejects rollover calendar date %s", async date => {
    const response = await POST(new Request("http://localhost", {
      method: "POST",
      body: JSON.stringify({ date, recipeId: "recipe-1" }),
    }));
    expect(response.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });

  it.each([null, [], "not-json"])("rejects malformed body %j", async body => {
    const request = new Request("http://localhost", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it("propagates a failed side insert so the transaction can roll back", async () => {
    query.mockResolvedValue({ rows: [{ id: "dinner" }, { id: "side" }], rowCount: 2 });
    const failure = new Error("side insert failed");
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: "breakfast" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: "lunch" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: "dinner" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(failure);
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    await expect(POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({
      date: "2026-11-15",
      meals: {
        BREAKFAST: { entreeRecipeId: null, sideRecipeIds: [] },
        LUNCH: { entreeRecipeId: null, sideRecipeIds: [] },
        DINNER: { entreeRecipeId: "dinner", sideRecipeIds: ["side"] },
      },
    }) }))).rejects.toThrow("side insert failed");
  });

  it("accepts mixed-case canonical slot keys after normalization", async () => {
    query.mockResolvedValue({ rows: [{ id: "dinner" }], rowCount: 1 });
    const clientQuery = vi.fn().mockResolvedValue({ rows: [{ id: "slot" }] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    const response = await POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({
      date: "2026-11-15",
      meals: {
        breakfast: { entreeRecipeId: null, sideRecipeIds: [] },
        Lunch: { entreeRecipeId: null, sideRecipeIds: [] },
        DiNnEr: { entreeRecipeId: "dinner", sideRecipeIds: [] },
      },
    }) }));
    expect(response.status).toBe(200);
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
