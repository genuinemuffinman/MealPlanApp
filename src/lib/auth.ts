import { createHmac, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { query } from "@/lib/db";

const SCRYPT_COST = 16_384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;
const KEY_LENGTH = 64;
const HASH_PREFIX = "scrypt";
export const SESSION_COOKIE = "mealplan_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

function deriveKey(password: string, salt: string, keyLength: number, options: { N: number; r: number; p: number; maxmem: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(Buffer.from(derivedKey));
    });
  });
}

function sessionSecret(): string {
  const secret = process.env.MEALPLAN_SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") throw new Error("MEALPLAN_SESSION_SECRET is required in production.");
  return secret ?? "development-only-session-secret";
}

export function assertAuthConfig(): void {
  if (!process.env.MEALPLAN_ADMIN_USERNAME || !process.env.MEALPLAN_ADMIN_PASSWORD_HASH || !process.env.MEALPLAN_SESSION_SECRET) {
    throw new Error("MEALPLAN_ADMIN_USERNAME, MEALPLAN_ADMIN_PASSWORD_HASH, and MEALPLAN_SESSION_SECRET are required.");
  }
}

export async function createPasswordHash(password: string): Promise<string> {
  const salt = randomBytes(16).toString("base64url");
  const derivedKey = await deriveKey(password, salt, KEY_LENGTH, { N: SCRYPT_COST, r: SCRYPT_BLOCK_SIZE, p: SCRYPT_PARALLELIZATION, maxmem: 32 * 1024 * 1024 });
  return [HASH_PREFIX, SCRYPT_COST, SCRYPT_BLOCK_SIZE, SCRYPT_PARALLELIZATION, salt, derivedKey.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  try {
    const [prefix, n, r, p, salt, encodedKey] = encodedHash.split("$");
    if (prefix !== HASH_PREFIX || !n || !r || !p || !salt || !encodedKey) return false;
    const expected = Buffer.from(encodedKey, "base64url");
    const actual = await deriveKey(password, salt, expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 32 * 1024 * 1024 });
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function createSessionToken(): string {
  return `${randomUUID()}${randomBytes(16).toString("base64url")}`;
}

export function hashSessionToken(token: string): string {
  return createHmac("sha256", sessionSecret()).update(token).digest("hex");
}

function readCookie(request: Request, name: string): string | null {
  const cookies = request.headers.get("cookie")?.split(";") ?? [];
  const value = cookies.map((cookie) => cookie.trim().split("=")).find(([key]) => key === name)?.[1];
  return value ? decodeURIComponent(value) : null;
}

export async function createSession(): Promise<string> {
  const token = createSessionToken();
  await query(
    "INSERT INTO auth_sessions (token_hash, household_id, expires_at) VALUES ($1, 'default', $2)",
    [hashSessionToken(token), new Date(Date.now() + SESSION_TTL_MS)],
  );
  return token;
}

export async function getSession(request: Request): Promise<{ householdId: string } | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const result = await query<{ household_id: string }>(
    "DELETE FROM auth_sessions WHERE token_hash = $1 AND expires_at <= NOW() RETURNING token_hash",
    [hashSessionToken(token)],
  );
  if (result.rowCount) return null;
  const session = await query<{ household_id: string }>(
    "UPDATE auth_sessions SET last_used_at = NOW() WHERE token_hash = $1 AND expires_at > NOW() RETURNING household_id",
    [hashSessionToken(token)],
  );
  return session.rows[0] ? { householdId: session.rows[0].household_id } : null;
}

export async function revokeSession(request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) await query("DELETE FROM auth_sessions WHERE token_hash = $1", [hashSessionToken(token)]);
}

export async function requireSession(request: Request): Promise<Response | null> {
  if (await getSession(request)) return null;
  return Response.json({ error: "Authentication required." }, { status: 401 });
}

export function sessionCookieOptions() {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL_MS / 1000 };
}
