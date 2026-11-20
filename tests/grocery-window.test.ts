import { afterEach, describe, expect, it, vi } from "vitest";
import { getGroceryListResponse } from "@/app/api/grocery-list/route";

describe("grocery list planning window", () => {
  afterEach(() => vi.useRealTimers());

  it("limits meal assignments to the same ten-day window as the meal plan", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
    const calls: Array<{ text: string; values?: unknown[] }> = [];
    const runQuery = async <T extends Record<string, unknown>>(text: string, values?: unknown[]) => {
      calls.push({ text, values });
      return { rows: [] as T[] };
    };

    await getGroceryListResponse(runQuery);

    expect(calls[0]?.text).toContain("c.plan_date BETWEEN $1 AND $2");
    expect(calls[0]?.values).toEqual(["2026-11-20", "2026-11-29"]);
  });
});
