/**
 * Applies prisma/migrations/* to the Turso database, in order, each exactly once.
 * The Prisma CLI only manages the local SQLite file (it can't migrate a libsql:// URL), so deployed
 * databases are migrated with this script, which records applied migrations in `_turso_migrations`.
 *
 * Usage: npx tsx scripts/migrate-turso.mts   (needs TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the env)
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url || url.startsWith("file:")) throw new Error("Set TURSO_DATABASE_URL (libsql://…) and TURSO_AUTH_TOKEN");

const client = createClient({ url, authToken });
const dir = path.join(import.meta.dirname, "..", "prisma", "migrations");

await client.execute(
  "CREATE TABLE IF NOT EXISTS _turso_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
);
const applied = new Set((await client.execute("SELECT name FROM _turso_migrations")).rows.map((r) => String(r.name)));

// Folder names start with a timestamp, so a plain sort is chronological.
const pending = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !applied.has(d.name))
  .map((d) => d.name)
  .sort();

for (const name of pending) {
  const sql = readFileSync(path.join(dir, name, "migration.sql"), "utf8");
  // One batch per migration, so a failing migration leaves nothing half-applied.
  await client.batch(
    [
      ...splitStatements(sql),
      { sql: "INSERT INTO _turso_migrations (name, applied_at) VALUES (?, ?)", args: [name, new Date().toISOString()] },
    ],
    "write",
  );
  console.log(`applied ${name}`);
}
console.log(pending.length ? `Done: ${pending.length} migration(s) applied.` : "Up to date: no migrations to apply.");
client.close();

/** Prisma's SQLite migrations are plain `;`-terminated statements with `--` comments. */
function splitStatements(sql: string) {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}
