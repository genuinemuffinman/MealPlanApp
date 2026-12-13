import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const compose = readFileSync(new URL("../docker-compose.yml", import.meta.url), "utf8");
const databaseUrlPrefix = "DATABASE_URL: postgres://mealplan:";
const configuredDatabaseUrl = `${databaseUrlPrefix}${String.fromCharCode(36)}{POSTGRES_PASSWORD:-change-this-alpha-password}@db:5432/mealplan`;
const maskedDatabaseUrl = `${databaseUrlPrefix}${"*".repeat(3)}@db:5432/mealplan`;

describe("compose database wiring", () => {
  it("passes the configured database password to the app container", () => {
    expect(compose).toContain(configuredDatabaseUrl);
    expect(compose).not.toContain(maskedDatabaseUrl);
  });
});
