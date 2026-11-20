#!/usr/bin/env node
import { randomBytes, randomUUID, scryptSync } from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.error("Usage: node scripts/generate-password-hash.mjs 'a-long-password'");
  process.exit(1);
}
if (password.length < 12) {
  console.error("Password must be at least 12 characters long.");
  process.exit(1);
}
const salt = randomBytes(16).toString("base64url");
const derivedKey = scryptSync(password, salt, 64, { N: 16_384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 });
console.log(`MEALPLAN_ADMIN_PASSWORD_HASH=scrypt$16384$8$1$${salt}$${derivedKey.toString("base64url")}`);
console.log(`MEALPLAN_SESSION_SECRET=${randomUUID()}${randomBytes(24).toString("base64url")}`);
