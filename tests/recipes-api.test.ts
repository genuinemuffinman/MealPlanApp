import { describe, expect, it, vi, beforeEach } from "vitest";

const { query, withTransaction, newId } = vi.hoisted(() => ({
  query: vi.fn(),
  withTransaction: vi.fn(),
  newId: vi.fn(() => "ingredient-generated"),
}));

vi.mock("@/lib/db", () => ({ query, withTransaction, newId }));

import { PATCH } from "@/app/api/recipes/[id]/route";

describe("PATCH /api/recipes/[id]", () => {
  beforeEach(() => {
    query.mockReset();
    withTransaction.mockReset();
    newId.mockReset().mockReturnValue("ingredient-generated");
  });

  it("normalizes the full payload, replaces ingredients, and returns the updated recipe", async () => {
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: "recipe-1" }] })
      .mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    const updatedRecipe = {
      id: "recipe-1",
      name: "Updated Soup",
      servings: 6,
      instructions: " Stir well ",
      ingredients: [{ id: "ingredient-generated", name: "Carrots", quantity: 2, unit: "cups", allowGeneric: true, requiredBrand: null, defaultStore: "ALDI" }],
    };
    query.mockResolvedValue({ rows: [updatedRecipe] });

    const response = await PATCH(new Request("http://localhost/api/recipes/recipe-1", {
      method: "PATCH",
      body: JSON.stringify({
        name: "  Updated Soup ",
        servings: 6,
        instructions: " Stir well ",
        ingredients: [{ name: "  Carrots ", quantity: 2, unit: " cups ", defaultStore: " ALDI " }],
      }),
    }), { params: Promise.resolve({ id: "recipe-1" }) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(updatedRecipe);
    expect(clientQuery).toHaveBeenNthCalledWith(1, expect.stringContaining("UPDATE recipes"), ["Updated Soup", 6, " Stir well ", "recipe-1"]);
    expect(clientQuery).toHaveBeenNthCalledWith(2, "DELETE FROM ingredients WHERE recipe_id = $1", ["recipe-1"]);
    expect(clientQuery).toHaveBeenNthCalledWith(3, expect.stringContaining("INSERT INTO ingredients"), ["ingredient-generated", "recipe-1", "Carrots", 2, "cups", true, null, "ALDI"]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("FROM recipes"), ["recipe-1"]);
  });
});
