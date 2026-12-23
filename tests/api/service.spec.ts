// The enquiry workflow against a real PostgreSQL database (TEST_DATABASE_URL).
import { expect, test } from "@playwright/test";
import { prismaStore } from "@/lib/enquiries/prisma-store";
import { DUPLICATE_WINDOW_MS, MESSAGES, submitEnquiry, type EnquiryStore } from "@/lib/enquiries/service";
import { deliverNotification, deliverPendingNotifications } from "@/lib/enquiries/notify";
import { pgAdapter } from "@/lib/enquiries/pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { clientAddress, closeDb, config, db, hasTestDb, request, skipReason } from "./db";

test.skip(!hasTestDb, skipReason);
test.afterAll(closeDb);

const store = () => prismaStore(db());
const notifyConfig = { notify: { apiKey: "re_test", from: "BM Fitness <test@example.com>", to: ["team@example.com"] } };

test("a valid enquiry is saved with every field, and only the fields it needs", async () => {
  const body = request({ phone: "+91 98765 43210", category: "pricing", equipment: "ai-cable-trainer" });
  const out = await submitEnquiry(body, { store: store(), config: config(), clientAddress: clientAddress() });
  expect(out.kind).toBe("saved");
  if (out.kind !== "saved") return;
  expect(out.status).toBe(201);
  expect(out.duplicate).toBe(false);
  expect(out.enquiry.reference).toMatch(/^BM-[0-9A-HJKMNP-TV-Z]{6}$/);

  const row = await db().enquiry.findUniqueOrThrow({ where: { id: out.enquiry.id } });
  expect(row).toMatchObject({
    name: "Asha Demo",
    email: body.email,
    phone: "+91 98765 43210",
    equipmentSlug: "ai-cable-trainer",
    category: "PRICING",
    message: body.message,
    status: "NEW",
    isDemo: true,
    idempotencyKey: body.idempotencyKey,
    notificationStatus: "NOT_REQUIRED",
    notificationAttempts: 0,
  });
  expect(row.contentHash).toMatch(/^[0-9a-f]{64}$/);
  expect(row.createdAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
  // written by the client, so it would be hours off if the session time zone leaked in (see lib/enquiries/pg.ts)
  expect(Math.abs(row.updatedAt.getTime() - row.createdAt.getTime())).toBeLessThan(5_000);
  // nothing about the visitor's connection is stored
  expect(Object.keys(row).sort()).toEqual(
    ["category", "contentHash", "createdAt", "email", "equipmentSlug", "id", "idempotencyKey", "isDemo", "message", "name", "notificationAttempts", "notificationStatus", "notifiedAt", "phone", "reference", "status", "updatedAt"].sort(),
  );
});

test("optional fields are stored as empty (null), not as empty strings", async () => {
  const out = await submitEnquiry(request({ phone: "", equipment: "" }), { store: store(), config: config(), clientAddress: clientAddress() });
  if (out.kind !== "saved") throw new Error(out.code);
  const row = await db().enquiry.findUniqueOrThrow({ where: { id: out.enquiry.id } });
  expect(row.phone).toBeNull();
  expect(row.equipmentSlug).toBeNull();
});

test("live mode saves enquiries as real, demo mode marks them as demo", async () => {
  const live = config({}, { ENQUIRY_MODE: "live", ENQUIRY_HASH_SECRET: "x".repeat(40), NEXT_PUBLIC_PRIVACY_URL: "https://example.com/privacy" });
  expect(live.mode).toBe("live");
  const out = await submitEnquiry(request(), { store: store(), config: live, clientAddress: clientAddress() });
  if (out.kind !== "saved") throw new Error(out.code);
  expect(out.enquiry.isDemo).toBe(false);
});

test("invalid enquiries are refused with field errors and nothing is written", async () => {
  const before = await db().enquiry.count();
  const out = await submitEnquiry(request({ name: "", email: "nope", message: "hi" }), { store: store(), config: config(), clientAddress: clientAddress() });
  expect(out).toMatchObject({ kind: "error", status: 422, code: "validation_failed" });
  if (out.kind === "error") expect(Object.keys(out.fields ?? {}).sort()).toEqual(["email", "message", "name"]);
  expect(await db().enquiry.count()).toBe(before);
});

test("the same request sent twice is saved once, and the second answer points to the first", async () => {
  const body = request();
  const deps = { store: store(), config: config(), clientAddress: clientAddress() };
  const a = await submitEnquiry(body, deps);
  const b = await submitEnquiry(body, deps);
  expect(a).toMatchObject({ kind: "saved", status: 201, duplicate: false });
  expect(b).toMatchObject({ kind: "saved", status: 200, duplicate: true });
  if (a.kind === "saved" && b.kind === "saved") expect(b.enquiry.reference).toBe(a.enquiry.reference);
  expect(await db().enquiry.count({ where: { idempotencyKey: body.idempotencyKey } })).toBe(1);
});

test("two copies arriving at the same moment still make one row", async () => {
  const body = request();
  const deps = { store: store(), config: config(), clientAddress: clientAddress() };
  const results = await Promise.all([submitEnquiry(body, deps), submitEnquiry(body, deps), submitEnquiry(body, deps)]);
  expect(results.every((r) => r.kind === "saved")).toBe(true);
  expect(results.filter((r) => r.kind === "saved" && !r.duplicate)).toHaveLength(1);
  expect(await db().enquiry.count({ where: { idempotencyKey: body.idempotencyKey } })).toBe(1);
});

test("the same enquiry from a fresh page is a duplicate for 15 minutes, then a new enquiry", async () => {
  const first = request();
  const deps = { store: store(), config: config(), clientAddress: clientAddress() };
  const a = await submitEnquiry(first, deps);
  const again = { ...first, idempotencyKey: crypto.randomUUID(), message: `  ${first.message.toUpperCase()} ` };
  const b = await submitEnquiry(again, deps);
  expect(b).toMatchObject({ kind: "saved", status: 200, duplicate: true });
  if (a.kind === "saved" && b.kind === "saved") expect(b.enquiry.id).toBe(a.enquiry.id);
  const later = await submitEnquiry({ ...again, idempotencyKey: crypto.randomUUID() }, { ...deps, now: () => new Date(Date.now() + DUPLICATE_WINDOW_MS + 60_000) });
  expect(later).toMatchObject({ kind: "saved", status: 201, duplicate: false });
});

test("reusing a key for different text is a conflict, not a silent overwrite", async () => {
  const body = request();
  const deps = { store: store(), config: config(), clientAddress: clientAddress() };
  await submitEnquiry(body, deps);
  const out = await submitEnquiry({ ...body, message: "Something else entirely, please." }, deps);
  expect(out).toMatchObject({ kind: "error", status: 409, code: "idempotency_conflict" });
});

test("rate limit: the sixth enquiry from one address within 10 minutes is refused with a retry time", async () => {
  const deps = { store: store(), config: config(), clientAddress: clientAddress() };
  for (let i = 0; i < 5; i++) expect((await submitEnquiry(request(), deps)).kind).toBe("saved");
  const sixth = await submitEnquiry(request(), deps);
  expect(sixth).toMatchObject({ kind: "error", status: 429, code: "rate_limited" });
  if (sixth.kind === "error") {
    expect(sixth.retryAfterSeconds).toBeGreaterThan(0);
    expect(sixth.retryAfterSeconds).toBeLessThanOrEqual(600);
  }
  // another address is not affected
  expect((await submitEnquiry(request(), { ...deps, clientAddress: clientAddress() })).kind).toBe("saved");
});

test("rate limit: the site-wide hourly cap holds even across many addresses", async () => {
  const cfg = config();
  cfg.limits = { ...cfg.limits, siteHour: 3 };
  for (let i = 0; i < 3; i++) expect((await submitEnquiry(request(), { store: store(), config: cfg, clientAddress: clientAddress() })).kind).toBe("saved");
  const out = await submitEnquiry(request(), { store: store(), config: cfg, clientAddress: clientAddress() });
  expect(out).toMatchObject({ kind: "error", status: 429, message: MESSAGES.busy });
});

test("suspected spam is kept for review, marked SPAM and never notified", async () => {
  const deps = { store: store(), config: config(notifyConfig), clientAddress: clientAddress() };
  const bot = await submitEnquiry(request({ company: "Acme SEO" }), deps);
  const links = await submitEnquiry(request({ message: "Great site https://a.example https://b.example https://c.example https://d.example" }), deps);
  for (const out of [bot, links]) {
    if (out.kind !== "saved") throw new Error("not saved");
    expect(out.notify).toBe(false);
    const row = await db().enquiry.findUniqueOrThrow({ where: { id: out.enquiry.id } });
    expect(row.status).toBe("SPAM");
    expect(row.notificationStatus).toBe("NOT_REQUIRED");
  }
});

test("off mode validates but never touches the database", async () => {
  const off = config({}, { ENQUIRY_MODE: "off" });
  const failing = new Proxy({} as EnquiryStore, { get: () => () => Promise.reject(new Error("must not be called")) });
  expect(await submitEnquiry(request(), { store: failing, config: off, clientAddress: null })).toMatchObject({ status: 503, code: "enquiries_disabled" });
  expect(await submitEnquiry(request({ email: "x" }), { store: failing, config: off, clientAddress: null })).toMatchObject({ status: 422 });
});

test("a live mode missing its privacy notice or secret falls back to off", () => {
  const c = config({}, { ENQUIRY_MODE: "live", ENQUIRY_HASH_SECRET: "", NEXT_PUBLIC_PRIVACY_URL: "" });
  expect(c.requested).toBe("live");
  expect(c.mode).toBe("off");
  expect(c.problems.join(" ")).toMatch(/ENQUIRY_HASH_SECRET.*NEXT_PUBLIC_PRIVACY_URL/);
});

test("database down: a plain 503, no internal detail, nothing claimed as saved", async () => {
  const dead = new PrismaClient({ adapter: pgAdapter("postgresql://bm:wrong@127.0.0.1:1/bm_test", { connectionTimeoutMillis: 1500 }) });
  const logs: string[] = [];
  const out = await submitEnquiry(request(), { store: prismaStore(dead), config: config(), clientAddress: clientAddress(), log: (e, d) => logs.push(`${e} ${JSON.stringify(d)}`) });
  expect(out).toMatchObject({ kind: "error", status: 503, code: "storage_unavailable", message: MESSAGES.storage });
  expect(JSON.stringify(out)).not.toMatch(/127\.0\.0\.1|postgres|prisma|ECONNREFUSED/i);
  // the detail goes to the server log instead, without the visitor's data
  expect(logs.join("\n")).toMatch(/enquiry_storage_error/);
  expect(logs.join("\n")).not.toContain("Asha");
  await dead.$disconnect();
});

test("a write that fails half way reports failure rather than success", async () => {
  const s = store();
  const flaky: EnquiryStore = { ...s, create: () => Promise.reject(new Error("connection reset")) };
  const body = request();
  const out = await submitEnquiry(body, { store: flaky, config: config(), clientAddress: clientAddress() });
  expect(out).toMatchObject({ status: 503, code: "storage_unavailable" });
  expect(await db().enquiry.count({ where: { idempotencyKey: body.idempotencyKey } })).toBe(0);
});

test("email: a failed notification leaves the enquiry saved and marked FAILED, and a retry sends it", async () => {
  const out = await submitEnquiry(request(), { store: store(), config: config(notifyConfig), clientAddress: clientAddress() });
  if (out.kind !== "saved") throw new Error("not saved");
  expect(out.notify).toBe(true);
  expect((await db().enquiry.findUniqueOrThrow({ where: { id: out.enquiry.id } })).notificationStatus).toBe("PENDING");

  const down = async () => {
    throw new Error("Resend answered 500");
  };
  expect(await deliverNotification(db(), notifyConfig.notify, out.enquiry.id, down)).toBe("failed");
  const failed = await db().enquiry.findUniqueOrThrow({ where: { id: out.enquiry.id } });
  expect(failed).toMatchObject({ notificationStatus: "FAILED", notificationAttempts: 1, notifiedAt: null });

  const sent: string[] = [];
  expect(await deliverNotification(db(), notifyConfig.notify, out.enquiry.id, async (_c, row) => void sent.push(row.reference))).toBe("sent");
  const done = await db().enquiry.findUniqueOrThrow({ where: { id: out.enquiry.id } });
  expect(done.notificationStatus).toBe("SENT");
  expect(done.notifiedAt).not.toBeNull();
  expect(sent).toEqual([out.enquiry.reference]);
  // once sent, it is never sent again
  expect(await deliverNotification(db(), notifyConfig.notify, out.enquiry.id, async () => void sent.push("again"))).toBe("skipped");
});

test("email: the retry job picks up owed notifications and gives up after five attempts", async () => {
  const out = await submitEnquiry(request(), { store: store(), config: config(notifyConfig), clientAddress: clientAddress() });
  if (out.kind !== "saved") throw new Error("not saved");
  // make it look a few minutes old, so the job does not leave it to the request
  await db().$executeRaw`UPDATE "enquiries" SET "updated_at" = now() - interval '5 minutes' WHERE "id" = ${out.enquiry.id}::uuid`;
  let calls = 0;
  const failing = async (_c: unknown, row: { id: string }) => {
    if (row.id === out.enquiry.id) calls++;
    throw new Error("down");
  };
  for (let i = 0; i < 7; i++) {
    await deliverPendingNotifications(db(), notifyConfig.notify, failing);
    await db().$executeRaw`UPDATE "enquiries" SET "updated_at" = now() - interval '5 minutes' WHERE "id" = ${out.enquiry.id}::uuid`;
  }
  const row = await db().enquiry.findUniqueOrThrow({ where: { id: out.enquiry.id } });
  expect(row.notificationAttempts).toBe(5);
  expect(row.notificationStatus).toBe("FAILED");
  expect(calls).toBe(5);
});

test("the database itself refuses rows that break the rules, even without the API", async () => {
  await expect(
    db().enquiry.create({
      data: { reference: "BM-123456", category: "QUESTION", name: "X", email: "not-an-email", message: "short", idempotencyKey: crypto.randomUUID(), contentHash: "0".repeat(64) },
    }),
  ).rejects.toThrow();
});
