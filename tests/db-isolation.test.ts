import { describe, expect, it } from "vitest";
import { query, getDatabaseSchema } from "@/lib/db";

describe("database test isolation", () => {
  it("uses the dedicated test schema for database-backed tests", async () => {
    const result = await query<{ current_schema: string; search_path: string }>(
      "SELECT current_schema(), current_setting('search_path') AS search_path",
    );

    expect(result.rows[0].current_schema).toBe("mealplan_test");
    expect(result.rows[0].search_path.split(",")[0]).toBe("mealplan_test");
  });

  it("does not let the test reset target production tables", async () => {
    const before = await query<{ id: string; name: string }>("SELECT id, name FROM public.recipes ORDER BY id");
    await query("TRUNCATE recipes, ingredients CASCADE");
    const after = await query<{ id: string; name: string }>("SELECT id, name FROM public.recipes ORDER BY id");

    expect(after.rows).toEqual(before.rows);
  });

  it("fails closed for unsafe test schema overrides", () => {
    expect(() => getDatabaseSchema({ NODE_ENV: "test", TEST_DATABASE_SCHEMA: "public" })).toThrow(/unsafe/i);
    expect(() => getDatabaseSchema({ NODE_ENV: "test", TEST_DATABASE_SCHEMA: "mealplan_test; DROP SCHEMA public" })).toThrow(/unsafe/i);
    expect(getDatabaseSchema({ NODE_ENV: "production", TEST_DATABASE_SCHEMA: "public" })).toBe("public");
  });
});
