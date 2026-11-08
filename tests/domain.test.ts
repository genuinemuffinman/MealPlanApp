import { describe, expect, it } from "vitest";
import { tenDates, validatePantry, validateRecipe } from "@/lib/domain";

describe("alpha domain rules", () => {
  it("requires a recipe name and ingredient", () => {
    expect(Object.keys(validateRecipe({ name: "", servings: 0, instructions: "", ingredients: [] })).length).toBeGreaterThan(0);
    expect(Object.keys(validateRecipe({ name: "Soup", servings: 4, instructions: "", ingredients: [{ name: "salt", quantity: 1, unit: "tsp" }] }))).toHaveLength(0);
  });
  it("accepts decimal pantry quantities and rejects negatives", () => {
    expect(Object.keys(validatePantry({ name: "rice", quantity: 1.5, unit: "lb", location: "PANTRY" }))).toHaveLength(0);
    expect(validatePantry({ name: "rice", quantity: -1, unit: "lb", location: "PANTRY" })).toHaveProperty("quantity");
  });
  it("generates exactly ten consecutive dates", () => {
    const dates = tenDates(new Date("2026-01-01T12:00:00Z"));
    expect(dates).toHaveLength(10); expect(dates[0]).toBe("2026-01-01"); expect(dates[9]).toBe("2026-01-10");
  });
});
