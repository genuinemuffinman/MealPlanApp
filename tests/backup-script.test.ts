import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readScript = (name: string) => readFileSync(new URL(`../scripts/${name}`, import.meta.url), "utf8");
const backupScript = readScript("backup-db.sh");
const verifyScript = readScript("verify-backup.sh");
const restoreScript = readScript("restore-db.sh");

describe("backup and recovery scripts", () => {
  it("writes and validates backups atomically with restrictive permissions", () => {
    expect(backupScript).toContain("mktemp");
    expect(backupScript).toContain("gzip -t");
    expect(backupScript).toContain("RAW_FILE");
    expect(backupScript).toContain("pg_dump");
    expect(backupScript).toContain("pg_restore --list");
    expect(backupScript).toContain("mv");
    expect(backupScript).toContain("chmod 600");
    expect(backupScript).toContain("trap");
    expect(backupScript).toContain("-Fc");
  });

  it("provides a separate compressed-dump integrity check", () => {
    expect(verifyScript).toContain("gzip -t");
    expect(verifyScript).toContain("docker compose exec -T db pg_restore --list");
    expect(verifyScript).toContain("meal_plan_entries");
    expect(verifyScript).toContain("auth_sessions");
  });

  it("requires explicit confirmation before destructive restore", () => {
    expect(restoreScript).toContain('CONFIRM_RESTORE:-');
    expect(restoreScript).toContain('!= "YES"');
    expect(restoreScript).toContain("--clean --if-exists");
  });
});
