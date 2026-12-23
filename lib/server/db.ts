// The app's single Prisma client. "server-only" makes the build fail if a client component ever
// imports this file, so the connection string and the client cannot end up in the browser.
import "server-only";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { pgAdapter } from "@/lib/enquiries/pg";

const globalForPrisma = globalThis as unknown as { bmPrisma?: PrismaClient; bmPrismaUrl?: string };

/**
 * One client per process. In development, Next.js reloads modules on every change; keeping the
 * client on globalThis stops each reload from opening another connection pool.
 */
export function getPrisma(databaseUrl: string): PrismaClient {
  if (globalForPrisma.bmPrisma && globalForPrisma.bmPrismaUrl === databaseUrl) return globalForPrisma.bmPrisma;
  // a small pool suits a form endpoint; fail fast instead of hanging when the database is away
  const adapter = pgAdapter(databaseUrl, { max: Number(process.env.DATABASE_POOL_MAX) || 5 });
  const client = new PrismaClient({ adapter });
  globalForPrisma.bmPrisma = client;
  globalForPrisma.bmPrismaUrl = databaseUrl;
  return client;
}
