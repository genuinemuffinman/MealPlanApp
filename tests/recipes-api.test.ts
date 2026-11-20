import { describe, expect, it, vi, beforeEach } from "vitest";

const { query, withTransaction, newId } = vi.hoisted(() => ({
  query: vi.fn(),
  withTransaction: vi.fn(),
  newId: vi.fn(() => "ingredient-generated"),
}));

vi.mock("@/lib/db", () => ({ query, withTransaction, newId }));
vi.mock("@/lib/auth", () => ({ requireSession: vi.fn(async () => null) }));

import { DELETE, PATCH } from "@/app/api/recipes/[id]/route";
import { GET, POST } from "@/app/api/recipes/route";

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

  it("round-trips SIDE roles from a returned recipe through PATCH", async () => {
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: "recipe-1" }] })
      .mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    query.mockResolvedValue({ rows: [{ id: "recipe-1", name: "Salad", roles: ["SIDE"], tags: ["DINNER"], ingredients: [] }] });
    const response = await PATCH(new Request("http://localhost/api/recipes/recipe-1", {
      method: "PATCH", body: JSON.stringify({ name: "Salad", servings: 2, instructions: "", ingredients: [{ name: "Lettuce", quantity: 1, unit: "head" }], roles: ["SIDE"], tags: ["DINNER"] }),
    }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(response.status).toBe(200);
    expect((await response.json()).roles).toEqual(["SIDE"]);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["recipe-1", "SIDE"]);
  });

  it("round-trips multiple roles and accepts legacy singular role input", async () => {
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: "recipe-1" }] })
      .mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    query.mockResolvedValue({ rows: [{ id: "recipe-1", roles: ["ENTREE", "SIDE"], tags: [], ingredients: [] }] });
    const response = await PATCH(new Request("http://localhost/api/recipes/recipe-1", {
      method: "PATCH", body: JSON.stringify({ name: "Combo", servings: 2, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }], roles: ["ENTREE", "SIDE"] }),
    }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(response.status).toBe(200);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["recipe-1", "ENTREE"]);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["recipe-1", "SIDE"]);

    clientQuery.mockClear();
    await PATCH(new Request("http://localhost/api/recipes/recipe-1", {
      method: "PATCH", body: JSON.stringify({ name: "Side", servings: 2, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }], role: "SIDE" }),
    }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["recipe-1", "SIDE"]);
  });

  it("replaces an explicitly empty PATCH roles array with the entree default", async () => {
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: "recipe-1" }] })
      .mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    query.mockResolvedValue({ rows: [{ id: "recipe-1", roles: ["ENTREE"], tags: [], ingredients: [] }] });
    const response = await PATCH(new Request("http://localhost/api/recipes/recipe-1", {
      method: "PATCH", body: JSON.stringify({ name: "Soup", servings: 2, roles: [], ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }),
    }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(response.status).toBe(200);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["recipe-1", "ENTREE"]);
    expect((await response.json()).roles).toEqual(["ENTREE"]);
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
    ["non-array roles", JSON.stringify({ ...validPayload, roles: "SIDE" }), "Recipe roles must be an array."],
    ["duplicate roles", JSON.stringify({ ...validPayload, roles: ["SIDE", "SIDE"] }), "Duplicate recipe roles are not allowed."],
    ["invalid role", JSON.stringify({ ...validPayload, roles: ["SNACK"] }), "Invalid recipe role: SNACK"],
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

  it("updates supplied nutrition values while preserving omitted values for legacy edits", async () => {
    const clientQuery = vi.fn().mockResolvedValueOnce({ rowCount: 1, rows: [{ id: "recipe-1" }] }).mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    query.mockResolvedValue({ rows: [{ id: "recipe-1", ingredients: [], tags: [], roles: ["ENTREE"] }] });
    await PATCH(new Request("http://localhost/api/recipes/recipe-1", { method: "PATCH", body: JSON.stringify({ name: "Soup", servings: 2, caloriesPerServing: 350, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }) }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(clientQuery).toHaveBeenNthCalledWith(1, expect.stringContaining("calories_per_serving = $6"), ["Soup", 2, "", null, null, 350, "recipe-1"]);
    clientQuery.mockClear();
    await PATCH(new Request("http://localhost/api/recipes/recipe-1", { method: "PATCH", body: JSON.stringify({ name: "Soup", servings: 2, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }) }), { params: Promise.resolve({ id: "recipe-1" }) });
    expect(clientQuery).toHaveBeenNthCalledWith(1, expect.not.stringContaining("calories_per_serving"), ["Soup", 2, "", null, null, "recipe-1"]);
  });
});

describe("recipe metadata API", () => {
  beforeEach(() => {
    query.mockReset();
    withTransaction.mockReset();
    newId.mockReset().mockReturnValue("generated-id");
  });

  it("persists optional per-serving nutrition values when creating a recipe", async () => {
    const clientQuery = vi.fn().mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    const response = await POST(new Request("http://localhost/api/recipes", {
      method: "POST",
      body: JSON.stringify({ name: "Nutrition Soup", servings: 4, caloriesPerServing: 320, carbsPerServing: 28.5, fatPerServing: 12, proteinPerServing: 24, sodiumPerServing: 680, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }),
    }));

    expect(response.status).toBe(201);
    expect(clientQuery).toHaveBeenCalledWith(expect.stringContaining("calories_per_serving"), ["generated-id", "Nutrition Soup", 4, "", null, null, 320, 28.5, 12, 24, 680]);
  });

  it("rejects negative nutrition values before entering a transaction", async () => {
    const response = await POST(new Request("http://localhost/api/recipes", {
      method: "POST", body: JSON.stringify({ name: "Soup", servings: 2, caloriesPerServing: -1, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }),
    }));
    expect(response.status).toBe(400);
    expect((await response.json()).fieldErrors).toHaveProperty("caloriesPerServing");
    expect(withTransaction).not.toHaveBeenCalled();
  });
  it("creates a recipe with deduplicated tags and the default entree role", async () => {
    const clientQuery = vi.fn().mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    const response = await POST(new Request("http://localhost/api/recipes", {
      method: "POST",
      body: JSON.stringify({ name: "Soup", servings: 2, instructions: "", tags: [" lunch ", "LUNCH"], ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }),
    }));

    expect(response.status).toBe(201);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_tags (recipe_id, tag) VALUES ($1, $2)", ["generated-id", "LUNCH"]);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["generated-id", "ENTREE"]);
  });

  it("creates SIDE and multiple roles using the canonical roles array", async () => {
    const clientQuery = vi.fn().mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    await POST(new Request("http://localhost/api/recipes", {
      method: "POST", body: JSON.stringify({ name: "Combo", servings: 2, roles: ["ENTREE", "SIDE"], ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }),
    }));
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["generated-id", "ENTREE"]);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["generated-id", "SIDE"]);
  });

  it("persists the entree default when roles is explicitly empty", async () => {
    const clientQuery = vi.fn().mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));
    const response = await POST(new Request("http://localhost/api/recipes", {
      method: "POST", body: JSON.stringify({ name: "Soup", servings: 2, roles: [], ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }] }),
    }));
    expect(response.status).toBe(201);
    expect(clientQuery).toHaveBeenCalledWith("INSERT INTO recipe_roles (recipe_id, role) VALUES ($1, $2)", ["generated-id", "ENTREE"]);
  });

  it("lists tags and roles in the recipe aggregate", async () => {
    query.mockResolvedValue({ rows: [{ id: "recipe-1", tags: ["DINNER"], roles: ["ENTREE"], ingredients: [] }] });
    const response = await GET();
    expect(await response.json()).toEqual([{ id: "recipe-1", tags: ["DINNER"], roles: ["ENTREE"], ingredients: [] }]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("recipe_tags"));
    expect(query).toHaveBeenCalledWith(expect.stringContaining("recipe_roles"));
  });

  it.each([
    ["malformed JSON", "{", "Invalid JSON body."],
    ["null body", "null", "Recipe must be an object."],
    ["array body", "[]", "Recipe must be an object."],
    ["invalid tag", JSON.stringify({ name: "Soup", servings: 2, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }], tags: ["SNACK"] }), "Invalid mealtime tag: SNACK"],
    ["non-array tags", JSON.stringify({ name: "Soup", servings: 2, ingredients: [{ name: "Salt", quantity: 1, unit: "tsp" }], tags: {} }), "Mealtime tags must be an array."],
  ])("rejects %s before entering a transaction", async (_label, body, error) => {
    const response = await POST(new Request("http://localhost/api/recipes", { method: "POST", body }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error });
    expect(withTransaction).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/recipes/[id]", () => {
  beforeEach(() => {
    query.mockReset();
    withTransaction.mockReset();
  });

  it("confirms the default-household recipe before detaching side assignments", async () => {
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: "side-recipe" }] })
      .mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    const response = await DELETE(new Request("http://localhost/api/recipes/side-recipe", { method: "DELETE" }), { params: Promise.resolve({ id: "side-recipe" }) });

    expect(response.status).toBe(204);
    expect(clientQuery).toHaveBeenNthCalledWith(1, "SELECT id FROM recipes WHERE id = $1 AND household_id = 'default'", ["side-recipe"]);
    expect(clientQuery).toHaveBeenNthCalledWith(2, "DELETE FROM meal_sides s WHERE s.recipe_id = $1 AND EXISTS (SELECT 1 FROM meal_assignments a WHERE a.id = s.meal_assignment_id AND a.household_id = 'default')", ["side-recipe"]);
    expect(clientQuery).toHaveBeenNthCalledWith(3, "DELETE FROM recipes WHERE id = $1 AND household_id = 'default'", ["side-recipe"]);
    expect(clientQuery).not.toHaveBeenCalledWith(expect.stringContaining("DELETE FROM meal_assignments"), expect.anything());
    expect(clientQuery).not.toHaveBeenCalledWith(expect.stringContaining("DELETE FROM meal_plan_entries"), expect.anything());
  });

  it("deletes only the household recipe in a transaction and returns 204", async () => {
    const clientQuery = vi.fn().mockResolvedValue({ rowCount: 1, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    const response = await DELETE(new Request("http://localhost/api/recipes/recipe-1", { method: "DELETE" }), { params: Promise.resolve({ id: "recipe-1" }) });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(clientQuery).toHaveBeenCalledWith("DELETE FROM recipes WHERE id = $1 AND household_id = 'default'", ["recipe-1"]);
    expect(clientQuery).not.toHaveBeenCalledWith(expect.stringMatching(/TRUNCATE|DELETE FROM recipes\\s*$/i), expect.anything());
    expect(query).not.toHaveBeenCalled();
  });

  it("returns 404 when the household recipe does not exist", async () => {
    const clientQuery = vi.fn().mockResolvedValue({ rowCount: 0, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    const response = await DELETE(new Request("http://localhost/api/recipes/missing", { method: "DELETE" }), { params: Promise.resolve({ id: "missing" }) });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Recipe not found." });
    expect(clientQuery).toHaveBeenCalledWith("SELECT id FROM recipes WHERE id = $1 AND household_id = 'default'", ["missing"]);
    expect(clientQuery).not.toHaveBeenCalledWith("DELETE FROM meal_sides WHERE recipe_id = $1", ["missing"]);
    expect(clientQuery).not.toHaveBeenCalledWith("DELETE FROM recipes WHERE id = $1 AND household_id = 'default'", ["missing"]);
  });

  it("returns 404 for a non-default recipe without detaching its side assignments", async () => {
    const clientQuery = vi.fn().mockResolvedValue({ rowCount: 0, rows: [] });
    withTransaction.mockImplementation(async (work: (client: { query: typeof clientQuery }) => unknown) => work({ query: clientQuery }));

    const response = await DELETE(new Request("http://localhost/api/recipes/other-household-recipe", { method: "DELETE" }), { params: Promise.resolve({ id: "other-household-recipe" }) });

    expect(response.status).toBe(404);
    expect(clientQuery).toHaveBeenCalledTimes(1);
    expect(clientQuery).toHaveBeenCalledWith("SELECT id FROM recipes WHERE id = $1 AND household_id = 'default'", ["other-household-recipe"]);
  });
});
