// Prisma CLI configuration (Prisma ORM 7). The CLI does not read .env on its own, so dotenv loads it.
//
// The CLI (migrate, db seed, studio) connects with DIRECT_URL when it is set: on Neon and other
// hosts with a connection pooler, migrations need a direct connection, because the pooler
// (PgBouncer in transaction mode) cannot hold the advisory lock Prisma Migrate takes for the
// length of a migration. The running site keeps using the pooled DATABASE_URL (lib/server/db.ts).
// DATABASE_URL_UNPOOLED is the name Vercel's Neon integration uses for the same thing.
//
// URLs are read directly rather than with env(), so `prisma generate` also works where no
// database is configured (a fresh clone, CI, ENQUIRY_MODE=off).
import "dotenv/config";
import { defineConfig } from "prisma/config";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "";

// warn before a migration goes through a pooler; generate and other commands don't connect
if (/-pooler\./.test(url) && process.argv.some((a) => a === "migrate" || a === "db")) {
  console.warn(
    "\n  The Prisma CLI is about to use a pooled connection (-pooler). Set DIRECT_URL in .env to the\n" +
      "  direct connection string (the same one without -pooler) before running migrations.\n",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url,
  },
});
