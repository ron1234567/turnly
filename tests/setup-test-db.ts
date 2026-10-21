import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

/** Builds a fresh SQLite database for integration tests from the committed migrations. */
export default function setup() {
  for (const suffix of ["", "-journal"]) rmSync(`prisma/test.db${suffix}`, { force: true });
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: "file:./prisma/test.db" },
    stdio: "ignore",
  });
}
