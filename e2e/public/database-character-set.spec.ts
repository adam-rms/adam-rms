import { execFileSync } from "child_process";
import path from "path";
import { test, expect } from "@playwright/test";
import { APP_ENV, PHP_BINARY } from "../env";
import { dbQuery } from "../tenants";

/** Issue #874: every table has to hold any character, including emoji, whatever the database server's default is */

test("every column is utf8mb4", () => {
  const others = dbQuery(
    "SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND CHARACTER_SET_NAME <> 'utf8mb4'",
  );
  expect(others).toEqual([]);
});

test("the migration converts a table left in latin1, keeping what's in it", () => {
  dbQuery("DROP TABLE IF EXISTS e2e_latin1");
  dbQuery("CREATE TABLE e2e_latin1 (id INT PRIMARY KEY, value VARCHAR(50)) CHARACTER SET latin1");
  try {
    dbQuery("INSERT INTO e2e_latin1 VALUES (1, ?)", ["Café £5"]);
    dbQuery("DELETE FROM phinxlog WHERE version = 20261227130000");
    execFileSync(PHP_BINARY, ["vendor/bin/phinx", "migrate", "-q"], { cwd: path.resolve(__dirname, "../.."), env: { ...process.env, ...APP_ENV } });

    dbQuery("INSERT INTO e2e_latin1 VALUES (2, ?)", ["Beyoncé 🎤 東京"]);
    expect(dbQuery("SELECT value FROM e2e_latin1 ORDER BY id")).toEqual([{ value: "Café £5" }, { value: "Beyoncé 🎤 東京" }]);
    const [{ collation }] = dbQuery<{ collation: string }>("SELECT TABLE_COLLATION AS collation FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'e2e_latin1'");
    expect(collation).toBe("utf8mb4_0900_ai_ci");
  } finally {
    dbQuery("DROP TABLE e2e_latin1");
  }
});
