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
    expect(clientQuery).toHaveBeenNthCalledWith(1, expect.stringContaining("UPDATE recipes"), ["Updated Soup", 6, " Stir well ", null, null, "recipe-1"]);
    expect(clientQuery).toHaveBeenNthCalledWith(2, "DELETE FROM ingredients WHERE recipe_id = $1", ["recipe-1"]);
    expect(clientQuery).toHaveBeenNthCalledWith(3, expect.stringContaining("INSERT INTO ingredients"), ["ingredient-generated", "recipe-1", "Carrots", 2, "cups", true, null, "ALDI"]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("FROM recipes"), ["recipe-1"]);
  });

  const validPayload = { name: "Soup", servings: 2, instructions: "", ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] };

  it.each([
    ["malformed JSON", "{", "Invalid JSON body."],
    ["null body", "null", "Recipe must be an object."],
    ["array body", "[]", "Recipe must be an object."],
    ["missing ingredients", JSON.stringify({ name: "Soup", servings: 2 }), "Please correct the highlighted fields."],
    ["non-array ingredients", JSON.stringify({ ...validPayload, ingredients: {} }), "Ingredients must be an array."],
    ["null ingredient", JSON.stringify({ ...validPayload, ingredients: [null] }), "Please correct the highlighted fields."],
    ["invalid store", JSON.stringify({ ...validPayload, ingredients: [{ ...validPayload.ingredients[0], defaultStore: "TARGET" }] }), "Invalid store code: TARGET"],
    ["invalid allowGeneric", JSON.stringify({ ...validPayload, ingredients: [{ ...validPayload.ingredients[0], allowGeneric: "yes" }] }), "allowGeneric must be a boolean."],
  ])("returns structured 400 for %s", async (_label, body, error) => {
    const response = await PATCH(new Request("http://localhost/api/recipes/recipe-1", { method: "PATCH", body }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error });
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it("returns 404 when the recipe does not exist", async () => {
    withTransaction.mockResolvedValue(false);
    const response = await PATCH(new Request("http://localhost/api/recipes/recipe-1", { method: "PATCH", body: JSON.stringify(validPayload) }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Recipe not found." });
    expect(query).not.toHaveBeenCalled();
  });

  it("propagates transaction errors so the database wrapper can roll back", async () => {
    const failure = new Error("insert failed");
    withTransaction.mockRejectedValue(failure);
    await expect(PATCH(new Request("http://localhost/api/recipes/recipe-1", { method: "PATCH", body: JSON.stringify(validPayload) }), { params: Promise.resolve({ id: "recipe-1" }) })).rejects.toBe(failure);
    expect(query).not.toHaveBeenCalled();
  });
});
