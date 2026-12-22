// Prisma CLI configuration (Prisma ORM 7). The CLI does not read .env on its own, so dotenv loads it.
// DATABASE_URL is read directly rather than with env(), so `prisma generate` also works where no
// database is configured (a fresh clone, CI, ENQUIRY_MODE=off). Migrate commands still need it.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
