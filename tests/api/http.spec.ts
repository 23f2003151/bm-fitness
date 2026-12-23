// The HTTP contract of POST /api/inquiry, against a running server.
// Start the server in demo mode on the test database first (BACKEND.md, "Running the tests"), then run
// BASE_URL=http://localhost:3000 TEST_DATABASE_URL=... ENQUIRY_LIMIT_PER_10_MIN=<same as the server> npm run test:api
import { expect, test, type APIRequestContext } from "@playwright/test";
import { closeDb, db, hasTestDb, request, skipReason } from "./db";

test.skip(!hasTestDb || !process.env.BASE_URL, `${skipReason} Also set BASE_URL to a server running in demo mode on that database.`);
test.afterAll(closeDb);

const ip = () => `203.0.113.${1 + Math.floor(Math.random() * 250)}-${Math.random().toString(36).slice(2, 8)}`;
const post = (api: APIRequestContext, data: unknown, headers: Record<string, string> = {}) =>
  api.post("/api/inquiry", { data, headers: { "content-type": "application/json", "x-real-ip": ip(), ...headers } });

test.beforeAll(async ({ request: api }) => {
  // the server must be in demo mode, or every test below would only see "enquiries_disabled"
  const r = await post(api, request());
  test.skip(r.status() === 503, "the server is not saving enquiries (ENQUIRY_MODE=off or no database)");
});

test("201 Created: the enquiry is in the database and the answer carries only the reference", async ({ request: api }) => {
  const body = request();
  const r = await post(api, body);
  expect(r.status()).toBe(201);
  expect(r.headers()["cache-control"]).toBe("no-store");
  expect(r.headers()["content-type"]).toMatch(/application\/json/);
  const json = await r.json();
  expect(json).toEqual({ ok: true, data: { reference: expect.stringMatching(/^BM-/), receivedAt: expect.any(String), duplicate: false, demo: true } });
  const row = await db().enquiry.findUnique({ where: { idempotencyKey: body.idempotencyKey } });
  expect(row?.reference).toBe(json.data.reference);
  expect(row?.email).toBe(body.email);
});

test("200 OK with duplicate: true when the same request arrives again", async ({ request: api }) => {
  const body = request();
  const headers = { "x-real-ip": ip() };
  const a = await (await post(api, body, headers)).json();
  const r = await post(api, body, headers);
  expect(r.status()).toBe(200);
  expect((await r.json()).data).toMatchObject({ reference: a.data.reference, duplicate: true });
});

test("422 with a message per field", async ({ request: api }) => {
  const r = await post(api, request({ name: " ", email: "nope", message: "short", equipment: "rowing-machine" }));
  expect(r.status()).toBe(422);
  const { error } = await r.json();
  expect(error.code).toBe("validation_failed");
  expect(Object.keys(error.fields).sort()).toEqual(["email", "equipment", "message", "name"]);
});

test("400, 403, 413 and 415 for requests the form would never send", async ({ request: api }) => {
  const bad = await api.post("/api/inquiry", { data: "{not json", headers: { "content-type": "application/json" } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error.code).toBe("invalid_json");

  const cross = await post(api, request(), { origin: "https://someone-else.example" });
  expect(cross.status()).toBe(403);
  expect((await cross.json()).error.code).toBe("forbidden_origin");

  const huge = await post(api, { ...request(), message: "x".repeat(20_000) });
  expect(huge.status()).toBe(413);

  const text = await api.post("/api/inquiry", { data: "name=Asha", headers: { "content-type": "application/x-www-form-urlencoded" } });
  expect(text.status()).toBe(415);
});

test("429 with Retry-After once one address sends too many", async ({ request: api }) => {
  // the server's per-address limit: pass the same ENQUIRY_LIMIT_PER_10_MIN to the tests as to the server
  const limit = Number(process.env.ENQUIRY_LIMIT_PER_10_MIN) || 5;
  const headers = { "x-real-ip": ip() };
  for (let i = 0; i < limit; i++) expect((await post(api, request(), headers)).status()).toBe(201);
  const r = await post(api, request(), headers);
  expect(r.status()).toBe(429);
  expect(Number(r.headers()["retry-after"])).toBeGreaterThan(0);
  expect((await r.json()).error).toMatchObject({ code: "rate_limited", retryAfterSeconds: expect.any(Number) });
});

test("stored enquiries cannot be read back: only POST exists", async ({ request: api }) => {
  for (const method of ["GET", "PUT", "PATCH", "DELETE"] as const) {
    const r = await api.fetch("/api/inquiry", { method });
    expect(r.status(), method).toBe(405);
  }
  const r = await api.get("/api/inquiry?id=1");
  expect(await r.text()).not.toMatch(/@example\.com/);
});

test("error answers never include stack traces or database details", async ({ request: api }) => {
  for (const r of [await post(api, request({ email: "x" })), await api.post("/api/inquiry", { data: "{", headers: { "content-type": "application/json" } })]) {
    const text = await r.text();
    expect(Object.keys(JSON.parse(text))).toEqual(["ok", "error"]);
    expect(text).not.toMatch(/prisma|postgres|stack|\bat \w+ \(|node_modules/i);
  }
});
