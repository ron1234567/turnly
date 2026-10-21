// Prepares an isolated database, builds the app and serves it for Playwright.
import { execSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";

const port = process.argv[2] ?? "3100";
const env = { ...process.env, DATABASE_URL: "file:./prisma/e2e.db", APP_URL: `http://localhost:${port}` };
const run = (command) => execSync(command, { env, stdio: "inherit" });

for (const suffix of ["", "-journal"]) rmSync(`prisma/e2e.db${suffix}`, { force: true });
run("npx prisma migrate deploy");
run("npx prisma db seed");
run("npx next build");

const server = spawn("npx", ["next", "start", "-p", port], { env, stdio: "inherit", shell: true });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
