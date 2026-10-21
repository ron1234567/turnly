import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["src/**/*.test.ts"],
    env: { DATABASE_URL: "file:./prisma/test.db" },
    globalSetup: ["./tests/setup-test-db.ts"],
    // Integration tests share one SQLite file.
    fileParallelism: false,
  },
});
