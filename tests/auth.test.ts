import { describe, expect, it } from "vitest";
import {
  createPasswordHash,
  createSessionToken,
  hashSessionToken,
  verifyPassword,
} from "../src/lib/auth";

describe("authentication primitives", () => {
  it("verifies a password hash without accepting a different password", async () => {
    const hash = await createPasswordHash("correct horse battery staple");

    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true);
    expect(await verifyPassword("wrong password", hash)).toBe(false);
  });

  it("rejects malformed password hashes", async () => {
    expect(await verifyPassword("anything", "not-a-scrypt-hash")).toBe(false);
  });

  it("creates opaque session tokens and stores only their digest", () => {
    const first = createSessionToken();
    const second = createSessionToken();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(hashSessionToken(first)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashSessionToken(first)).not.toBe(first);
  });
});
