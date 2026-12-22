// The PostgreSQL driver adapter for Prisma, set up the same way for the app, the scripts and the tests.
import { PrismaPg } from "@prisma/adapter-pg";

export function pgAdapter(connectionString: string, over: { max?: number; connectionTimeoutMillis?: number } = {}) {
  return new PrismaPg({
    connectionString,
    // Every session in UTC. The driver adapter sends dates without an offset, so a server whose
    // time zone is not UTC (a local install in India defaults to Asia/Kolkata) would otherwise
    // store @updatedAt values hours off.
    options: "-c TimeZone=UTC",
    max: over.max ?? 5,
    connectionTimeoutMillis: over.connectionTimeoutMillis ?? 5_000,
    idleTimeoutMillis: 30_000,
  });
}
