import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ query }));

import { POST as login } from "@/app/api/auth/login/route";
import { GET as recipes } from "@/app/api/recipes/route";
import { createPasswordHash } from "@/lib/auth";

const password = "correct horse battery staple";
let passwordHash = "";

beforeAll(async () => {
  passwordHash = await createPasswordHash(password);
  process.env.MEALPLAN_ADMIN_USERNAME = "admin";
  process.env.MEALPLAN_ADMIN_PASSWORD_HASH = passwordHash;
  process.env.MEALPLAN_SESSION_SECRET = "test-session-secret";
});

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [], rowCount: 1 });
});

describe("authentication route boundary", () => {
  it("rejects invalid credentials without setting a session cookie", async () => {
    const response = await login(new Request("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "admin", password: "wrong" }),
      headers: { "content-type": "application/json" },
    }));

    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });

  it("sets an HTTP-only session cookie for valid credentials", async () => {
    query.mockResolvedValue({ rows: [], rowCount: 1 });
    const response = await login(new Request("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "admin", password }),
      headers: { "content-type": "application/json" },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(/mealplan_session=/);
    expect(response.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(response.headers.get("set-cookie")).toMatch(/SameSite=lax/i);
    expect(query.mock.calls[0]?.[0]).toContain("INSERT INTO auth_sessions");
  });

  it("rejects an unauthenticated household API request before reading recipes", async () => {
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    const response = await recipes(new Request("http://localhost/api/recipes"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Authentication required." });
    expect(query).not.toHaveBeenCalled();
  });
});
