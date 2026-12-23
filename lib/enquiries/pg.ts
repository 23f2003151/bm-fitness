// The PostgreSQL driver adapter for Prisma, set up the same way for the app, the scripts and the tests.
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * pg 8 already treats sslmode=prefer, require and verify-ca as verify-full (it checks the server's
 * certificate), and warns that v9 will weaken them to libpq's meaning. Saying verify-full
 * outright keeps today's checks after that upgrade and silences the warning. Neon, Supabase and
 * other hosts serve certificates that pass it.
 */
const strictSsl = (url: string) => url.replace(/([?&])sslmode=(prefer|require|verify-ca)(?=&|$)/, "$1sslmode=verify-full");

export function pgAdapter(connectionString: string, over: { max?: number; connectionTimeoutMillis?: number } = {}) {
  return new PrismaPg({
    connectionString: strictSsl(connectionString),
    // Every session in UTC. The driver adapter sends dates without an offset, so a server whose
    // time zone is not UTC (a local install in India defaults to Asia/Kolkata) would otherwise
    // store @updatedAt values hours off.
    options: "-c TimeZone=UTC",
    max: over.max ?? 5,
    connectionTimeoutMillis: over.connectionTimeoutMillis ?? 5_000,
    idleTimeoutMillis: 30_000,
  });
}
