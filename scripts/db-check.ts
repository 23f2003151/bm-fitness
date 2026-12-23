// `npm run db:check`: checks the database settings and connections without changing anything,
// and without printing any secret. Run it before and after `npm run db:migrate`.
//
// It connects twice: with DATABASE_URL exactly as the site does (pooled on Neon), and with the
// connection the Prisma CLI uses for migrations (DIRECT_URL). For each it reports the server
// version, the session time zone and whether a timestamp survives the round trip unchanged.
// Then it compares the migrations in prisma/migrations with the ones the database has applied.
import "dotenv/config";
import { readdirSync } from "node:fs";
import { PrismaClient } from "../lib/generated/prisma/client";
import { readConfig } from "../lib/enquiries/config";
import { pgAdapter } from "../lib/enquiries/pg";
import { describeUrl, scrub } from "./db-safe";

const env = process.env;
const appUrl = env.DATABASE_URL;
const cliUrl = env.DIRECT_URL || env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
const urls = [env.DATABASE_URL, env.DIRECT_URL, env.DATABASE_URL_UNPOOLED];
const problems: string[] = [];
const notes: string[] = [];
const line = (label: string, value: string) => console.log(`  ${label ? label.padEnd(26, ".") : " ".repeat(26)} ${value}`);

async function probe(label: string, url: string) {
  const prisma = new PrismaClient({ adapter: pgAdapter(url, { max: 1, connectionTimeoutMillis: 15_000 }) });
  const t0 = Date.now();
  try {
    const sent = new Date(Math.floor(Date.now() / 1000) * 1000);
    const [row] = await prisma.$queryRaw<{ version: string; tz: string; back: Date; db_now: Date }[]>`
      SELECT current_setting('server_version') AS version, current_setting('TimeZone') AS tz, ${sent}::timestamptz AS back, now() AS db_now`;
    const ms = Date.now() - t0;
    const drift = row.back.getTime() - sent.getTime();
    const clock = Math.abs(row.db_now.getTime() - Date.now());
    line(label, `connected in ${ms} ms · PostgreSQL ${row.version.split(" ")[0]} · session time zone ${row.tz}`);
    if (drift !== 0) problems.push(`${label}: a timestamp came back ${Math.round(drift / 60000)} minutes off. The session is not running in UTC.`);
    else line("", "timestamps round-trip unchanged");
    if (clock > 120_000) notes.push(`${label}: this computer's clock and the database's differ by ${Math.round(clock / 1000)} s.`);
    if (ms > 3000) notes.push(`${label}: the first connection took ${ms} ms. Neon wakes a sleeping database on the first connection; a second run is faster.`);
    return prisma;
  } catch (e) {
    line(label, "could not connect");
    problems.push(`${label}: ${scrub(e instanceof Error ? e.message : String(e), urls)}`);
    await prisma.$disconnect().catch(() => {});
    return null;
  }
}

async function main() {
  console.log("\nBM Fitness database check (no passwords, users or hosts are printed)\n");
  const config = readConfig();
  console.log("Settings");
  line("ENQUIRY_MODE", `${config.requested}${config.mode !== config.requested ? ` (running as ${config.mode}: ${config.problems.join("; ")})` : ""}`);
  const app = describeUrl(appUrl);
  const direct = describeUrl(env.DIRECT_URL || env.DATABASE_URL_UNPOOLED);
  line("DATABASE_URL (the site)", app.summary);
  line("DIRECT_URL (migrations)", direct.set ? direct.summary : "not set: migrations would use DATABASE_URL");
  line("Email notifications", config.notify ? "ON (RESEND_API_KEY, ENQUIRY_NOTIFY_FROM and ENQUIRY_NOTIFY_TO are set)" : "off");
  line("ENQUIRY_HASH_SECRET", env.ENQUIRY_HASH_SECRET ? `set (${env.ENQUIRY_HASH_SECRET.length} characters)` : "not set (fine in demo mode; required in live)");

  if (!app.set || !app.valid) problems.push("DATABASE_URL is missing or not a postgresql:// connection string.");
  if (app.pooled && (!direct.set || direct.pooled)) problems.push("Migrations would go through the pooler. Set DIRECT_URL to the connection string without -pooler.");
  if (direct.set && !direct.pooled && app.provider === "Neon" && !app.pooled) notes.push("DATABASE_URL is a direct connection. The site works, but Neon's pooled string (-pooler) copes better with many visitors.");
  for (const f of [app, direct]) if (f.set && f.provider !== "local" && f.valid && !f.sslmode) problems.push("A hosted connection string has no sslmode. Add ?sslmode=require.");

  let prisma: PrismaClient | null = null;
  if (app.valid) {
    console.log("\nConnection the site uses (DATABASE_URL)");
    prisma = await probe("connection", appUrl!);
  }
  if (cliUrl && cliUrl !== appUrl && describeUrl(cliUrl).valid) {
    console.log("\nConnection migrations use (DIRECT_URL)");
    const p = await probe("connection", cliUrl);
    await p?.$disconnect();
  }

  if (prisma) {
    console.log("\nSchema");
    const local = readdirSync("prisma/migrations", { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    const [{ has }] = await prisma.$queryRaw<{ has: boolean }[]>`SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS has`;
    const applied = has
      ? await prisma.$queryRaw<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]>`
          SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at`
      : [];
    const done = applied.filter((m) => m.finished_at && !m.rolled_back_at).map((m) => m.migration_name);
    const failed = applied.filter((m) => !m.finished_at && !m.rolled_back_at).map((m) => m.migration_name);
    const pending = local.filter((m) => !done.includes(m));
    line("migrations in the repo", String(local.length));
    line("applied to the database", `${done.length}${done.length ? ` (${done.join(", ")})` : ""}`);
    if (failed.length) problems.push(`A migration started but did not finish: ${failed.join(", ")}. See BACKEND.md, Migrations.`);
    if (pending.length) problems.push(`Not applied yet: ${pending.join(", ")}. Run npm run db:migrate.`);
    const [t] = await prisma.$queryRaw<{ e: boolean; r: boolean }[]>`
      SELECT to_regclass('public.enquiries') IS NOT NULL AS e, to_regclass('public.rate_limit_buckets') IS NOT NULL AS r`;
    if (t.e) {
      const total = await prisma.enquiry.count();
      const demo = await prisma.enquiry.count({ where: { isDemo: true } });
      line("enquiries table", `present · ${total} rows (${demo} demo)`);
    } else line("enquiries table", "not created yet");
    line("rate_limit_buckets table", t.r ? "present" : "not created yet");
    await prisma.$disconnect();
  }

  console.log("");
  for (const n of notes) console.log(`  note: ${n}`);
  if (problems.length) {
    console.log("Problems:");
    for (const p of problems) console.log(`  - ${p}`);
    console.log("");
    process.exit(1);
  }
  console.log("Result: the database is ready.\n");
}

main().catch((e) => {
  console.error(`db:check failed: ${scrub(e instanceof Error ? e.message : String(e), urls)}`);
  process.exit(1);
});
