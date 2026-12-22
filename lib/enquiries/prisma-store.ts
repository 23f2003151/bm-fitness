// The EnquiryStore backed by PostgreSQL through Prisma. Kept apart from lib/server/db.ts so tests
// can hand it their own client.
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { UniqueViolation, type EnquiryStore, type NewEnquiry, type StoredEnquiry } from "./service";

const select = {
  id: true,
  reference: true,
  contentHash: true,
  isDemo: true,
  status: true,
  notificationStatus: true,
  createdAt: true,
} as const;

/** Which unique column a P2002 error is about. Prisma 7 driver adapters report it in a few shapes. */
function uniqueField(e: unknown): UniqueViolation["field"] | null {
  const err = e as { code?: string; meta?: unknown };
  if (err?.code !== "P2002") return null;
  const where = JSON.stringify(err.meta ?? {}) + String((e as Error).message ?? "");
  if (/idempotency/i.test(where)) return "idempotencyKey";
  if (/reference/i.test(where)) return "reference";
  return "unknown";
}

export function prismaStore(prisma: PrismaClient): EnquiryStore {
  return {
    findByIdempotencyKey: (key) => prisma.enquiry.findUnique({ where: { idempotencyKey: key }, select }) as Promise<StoredEnquiry | null>,

    findRecentByContentHash: (hash, since) =>
      prisma.enquiry.findFirst({
        where: { contentHash: hash, createdAt: { gte: since } },
        orderBy: { createdAt: "asc" },
        select,
      }) as Promise<StoredEnquiry | null>,

    async create(data: NewEnquiry) {
      try {
        return (await prisma.enquiry.create({ data, select })) as StoredEnquiry;
      } catch (e) {
        const field = uniqueField(e);
        if (field) throw new UniqueViolation(field);
        throw e;
      }
    },

    // one statement, so two requests at the same moment cannot both read the old count
    async hitRateLimit(key, windowStart) {
      const rows = await prisma.$queryRaw<{ count: number }[]>`
        INSERT INTO "rate_limit_buckets" ("key", "window_start", "count")
        VALUES (${key}, ${windowStart}, 1)
        ON CONFLICT ("key", "window_start") DO UPDATE SET "count" = "rate_limit_buckets"."count" + 1
        RETURNING "count"`;
      return Number(rows[0]?.count ?? 1);
    },

    async pruneRateLimits(before) {
      await prisma.rateLimitBucket.deleteMany({ where: { windowStart: { lt: before } } });
    },
  };
}
