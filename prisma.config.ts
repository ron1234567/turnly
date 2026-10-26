import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Only the local SQLite file is managed by the Prisma CLI. Deploy builds just run `prisma generate`,
    // which doesn't connect, and have no DATABASE_URL (Turso is migrated by scripts/migrate-turso.mts).
    url: process.env.DATABASE_URL ?? "file:./prisma/dev.db",
  },
});
