import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Local dev and tests set DATABASE_URL to a SQLite file. Deployments have no DATABASE_URL and use the
 * Turso database provisioned by the Vercel Marketplace integration (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN),
 * so a local run can't reach the live database by accident.
 */
export function databaseConfig() {
  const url = process.env.DATABASE_URL ?? process.env.TURSO_DATABASE_URL ?? "file:./prisma/dev.db";
  const authToken = url.startsWith("file:") ? undefined : process.env.TURSO_AUTH_TOKEN;
  return { url, authToken };
}

function createClient() {
  return new PrismaClient({ adapter: new PrismaLibSql(databaseConfig()) });
}

// Reuse one client across hot reloads in development.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
