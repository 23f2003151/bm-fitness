// `npm run enquiries:smoke`: runs the whole enquiry workflow once against the configured database
// (DATABASE_URL, the connection the site uses) with made-up data, checks every answer, then
// deletes what it created. Email is never sent, whatever the settings. No secret is printed.
//
//   npm run enquiries:smoke                    the workflow, through the same code the API uses
//   npm run enquiries:smoke -- --http          also through the running site (npm run dev or start);
//                                              BASE_URL defaults to http://localhost:3000
//   npm run enquiries:smoke -- --keep          leave the made-up rows in place to look at them
import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "../lib/generated/prisma/client";
import { readConfig } from "../lib/enquiries/config";
import { pgAdapter } from "../lib/enquiries/pg";
import { prismaStore } from "../lib/enquiries/prisma-store";
import { submitEnquiry, type Outcome } from "../lib/enquiries/service";
import { scrub } from "./db-safe";

const args = new Set(process.argv.slice(2));
const urls = [process.env.DATABASE_URL, process.env.DIRECT_URL];
const run = randomBytes(3).toString("hex");
const created = new Set<string>();
let failures = 0;

const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const status = (o: Outcome) => (o.kind === "saved" ? `${o.status}${o.duplicate ? " duplicate" : ""}` : `${o.status} ${o.code}`);

const body = (over: Record<string, string> = {}) => ({
  name: "Smoke Test",
  email: `smoke.${run}@example.com`,
  phone: "+91 90000 00000",
  equipment: "smart-squat-rack",
  category: "showroom_visit",
  message: `[smoke ${run}] Synthetic enquiry from npm run enquiries:smoke. Safe to delete.`,
  idempotencyKey: randomUUID(),
  company: "",
  ...over,
});

async function main() {
  const base = readConfig();
  if (base.mode === "off") {
    console.log(`ENQUIRY_MODE is ${base.requested}${base.problems.length ? ` but ${base.problems.join("; ")}` : ""}. Set ENQUIRY_MODE=demo and DATABASE_URL first.`);
    process.exit(1);
  }
  if (base.mode === "live" && !args.has("--live-ok")) {
    console.log("ENQUIRY_MODE is live. The smoke test writes (and then deletes) made-up rows; add -- --live-ok to run it anyway.");
    process.exit(1);
  }
  // email off whatever the settings; a private hashing key and small limits, so the rate-limit check is quick and isolated
  const config = { ...base, notify: null, hashSecret: randomBytes(24).toString("hex"), limits: { ...base.limits, perClient10Min: 100, perClientDay: 100 } };
  const prisma = new PrismaClient({ adapter: pgAdapter(base.databaseUrl!, { connectionTimeoutMillis: 15_000 }) });
  const store = prismaStore(prisma);
  const deps = { store, config, clientAddress: `smoke-${run}` };
  console.log(`\nEnquiry workflow against the ${base.mode} database (run ${run}; no secrets are printed)\n`);

  try {
    // 1 save
    const first = body();
    const a = await submitEnquiry(first, deps);
    check("a valid enquiry is saved", a.kind === "saved" && a.status === 201, status(a));
    if (a.kind !== "saved") throw new Error("the first enquiry was not saved; stopping");
    created.add(a.enquiry.id);
    check("it gets a reference like BM-XXXXXX", /^BM-[0-9A-HJKMNP-TV-Z]{6}$/.test(a.enquiry.reference), a.enquiry.reference);

    // 2 read it back
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: a.enquiry.id } });
    check(
      "every field is stored as sent",
      row.name === first.name && row.email === first.email && row.phone === first.phone && row.equipmentSlug === first.equipment && row.message === first.message && row.category === "SHOWROOM_VISIT",
    );
    check("marked as demo data", row.isDemo === (base.mode === "demo"), `is_demo ${row.isDemo}`);
    check("status NEW, no email owed", row.status === "NEW" && row.notificationStatus === "NOT_REQUIRED", `${row.status}, ${row.notificationStatus}`);
    const age = Date.now() - row.createdAt.getTime();
    check("created_at is now, in UTC", Math.abs(age) < 120_000, `${Math.round(age / 1000)} s ago`);
    check("updated_at matches created_at (no time-zone shift)", Math.abs(row.updatedAt.getTime() - row.createdAt.getTime()) < 5000);

    // 3 duplicates
    const b = await submitEnquiry(first, deps);
    check("the same request again is not saved twice", b.kind === "saved" && b.duplicate && b.enquiry.id === a.enquiry.id, status(b));
    const c = await submitEnquiry({ ...first, idempotencyKey: randomUUID() }, deps);
    check("the same text from a fresh page points to the first", c.kind === "saved" && c.duplicate && c.enquiry.id === a.enquiry.id, status(c));
    const d = await submitEnquiry({ ...first, message: `[smoke ${run}] Different text with the same key.` }, deps);
    check("a reused key with different text is refused", d.kind === "error" && d.status === 409, status(d));

    // 4 three copies at once
    const race = body({ message: `[smoke ${run}] Three copies sent at the same moment.` });
    const raced = await Promise.all([submitEnquiry(race, deps), submitEnquiry(race, deps), submitEnquiry(race, deps)]);
    raced.forEach((r) => r.kind === "saved" && created.add(r.enquiry.id));
    const raceRows = await prisma.enquiry.count({ where: { idempotencyKey: race.idempotencyKey } });
    check("three identical requests at once make one row", raceRows === 1, `${raceRows} row(s)`);

    // 5 invalid, optional fields, spam
    const before = await prisma.enquiry.count();
    const bad = await submitEnquiry(body({ name: "", email: "not-an-email", message: "hi" }), deps);
    check("an invalid enquiry is refused with field errors", bad.kind === "error" && bad.status === 422 && !!bad.fields?.email, status(bad));
    check("and nothing is written", (await prisma.enquiry.count()) === before);
    const minimal = await submitEnquiry(body({ phone: "", equipment: "", message: `[smoke ${run}] No phone, no station: optional fields left empty.` }), deps);
    if (minimal.kind === "saved") created.add(minimal.enquiry.id);
    const minRow = minimal.kind === "saved" ? await prisma.enquiry.findUnique({ where: { id: minimal.enquiry.id } }) : null;
    check("optional phone and station can be left empty", !!minRow && minRow.phone === null && minRow.equipmentSlug === null, status(minimal));
    const spam = await submitEnquiry(body({ company: "Acme SEO", message: `[smoke ${run}] Filled the hidden field, like a bot.` }), deps);
    if (spam.kind === "saved") created.add(spam.enquiry.id);
    const spamRow = spam.kind === "saved" ? await prisma.enquiry.findUnique({ where: { id: spam.enquiry.id } }) : null;
    check("a bot submission is kept but marked SPAM", spamRow?.status === "SPAM", spamRow?.status ?? status(spam));

    // 6 rate limit: a visitor of its own, allowed 2 enquiries in 10 minutes
    const rl = { ...deps, clientAddress: `smoke-${run}-limit`, config: { ...config, limits: { ...config.limits, perClient10Min: 2 } } };
    const tries: Outcome[] = [];
    for (let i = 1; i <= 3; i++) tries.push(await submitEnquiry(body({ message: `[smoke ${run}] Rate limit check, enquiry ${i} of 3.` }), rl));
    tries.forEach((r) => r.kind === "saved" && created.add(r.enquiry.id));
    const third = tries[2];
    check("the limit lets 2 through, then answers 429 with a retry time", tries[0].kind === "saved" && tries[1].kind === "saved" && third.kind === "error" && third.status === 429 && (third.retryAfterSeconds ?? 0) > 0, tries.map(status).join(", "));

    // 7 through the running site
    if (args.has("--http")) {
      const url = `${(process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "")}/api/inquiry`;
      console.log(`\n  Through the running site (${url.replace(/\/\/[^/]+/, "//<site>")})`);
      const post = (data: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      try {
        const h = body({ message: `[smoke ${run}] Sent through POST /api/inquiry.` });
        const r1 = await post(h);
        const j1 = (await r1.json()) as { ok: boolean; data?: { reference: string; demo: boolean } };
        check("POST /api/inquiry saves it: 201 with a reference", r1.status === 201 && !!j1.data?.reference, String(r1.status));
        if (j1.data) {
          const r = await prisma.enquiry.findUnique({ where: { reference: j1.data.reference } });
          if (r) created.add(r.id);
          check("the row is in the database", !!r);
        }
        const r2 = await post(h);
        check("sending it again answers 200 duplicate", r2.status === 200, String(r2.status));
        const r3 = await post(body({ email: "nope" }));
        check("an invalid enquiry answers 422", r3.status === 422, String(r3.status));
        const r4 = await fetch(url);
        check("stored enquiries cannot be read: GET answers 405", r4.status === 405, String(r4.status));
      } catch (e) {
        check("the site answers", false, `${scrub(e instanceof Error ? e.message : String(e), urls)}. Is npm run dev running?`);
      }
    }
  } catch (e) {
    check("the workflow ran to the end", false, scrub(e instanceof Error ? e.message : String(e), urls));
  } finally {
    if (args.has("--keep")) console.log(`\n  Kept ${created.size} made-up enquiries (their messages start with [smoke ${run}]).`);
    else if (created.size) {
      const { count } = await prisma.enquiry.deleteMany({ where: { id: { in: [...created] }, email: `smoke.${run}@example.com` } });
      console.log(`\n  Cleaned up: deleted the ${count} made-up enquiries this run created.`);
    }
    await prisma.$disconnect();
  }
  console.log(failures ? `\n${failures} check(s) failed.\n` : "\nResult: every check passed.\n");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(`enquiries:smoke failed: ${scrub(e instanceof Error ? e.message : String(e), urls)}`);
  process.exit(1);
});
