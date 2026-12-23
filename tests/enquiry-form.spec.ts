// The enquiry form in the browser: what visitors see in each state. Most answers are mocked with
// page.route, so these run in any mode; one test sends a real enquiry when the server saves them.
import { expect, test, type Page, type Route } from "@playwright/test";

const fill = async (page: Page, message = "I would like to book a showroom visit on Saturday.") => {
  await page.fill("input[name=name]", "Test Person");
  await page.fill("input[name=email]", "test@example.com");
  await page.fill("textarea[name=message]", message);
};

const open = async (page: Page, path = "/") => {
  await page.goto(path);
  await page.locator("#contact").scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Send inquiry" })).toBeVisible();
};

const answer = (status: number, body: unknown, delay = 0) => async (route: Route) => {
  if (delay) await new Promise((r) => setTimeout(r, delay));
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
};

const saved = (over: Record<string, unknown> = {}) => ({ ok: true, data: { reference: "BM-7K3Q9X", receivedAt: new Date().toISOString(), duplicate: false, demo: false, ...over } });
const failure = (code: string, message: string, extra: Record<string, unknown> = {}) => ({ ok: false, error: { code, message, ...extra } });

test("before anyone types, the form says whether it collects anything", async ({ page }) => {
  await open(page);
  const notice = page.locator("#contact form").getByText(/Portfolio demo/);
  // off or demo in a portfolio build; a live build shows a privacy link instead
  if (await notice.count()) await expect(notice).toBeVisible();
  else await expect(page.getByRole("link", { name: "Privacy notice" })).toBeVisible();
});

test("client-side checks name each problem and move focus to the first one", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await expect(page.getByText("Please enter a valid email address.")).toBeVisible();
  await expect(page.locator("input[name=name]")).toBeFocused();
  await expect(page.locator("input[name=name]")).toHaveAttribute("aria-invalid", "true");
  const describedBy = await page.locator("input[name=name]").getAttribute("aria-describedby");
  await expect(page.locator(`[id="${describedBy}"]`)).toHaveText("Please enter your name.");
});

test("while sending: a loading state, and a second click sends nothing more", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/inquiry", async (route) => {
    calls++;
    await answer(201, saved(), 1200)(route);
  });
  await open(page);
  await fill(page);
  const button = page.getByRole("button", { name: "Send inquiry" });
  await button.click();
  await expect(page.getByRole("button", { name: "Sending" })).toBeDisabled();
  await expect(page.locator("#contact form")).toHaveAttribute("aria-busy", "true");
  await page.getByRole("button", { name: "Sending" }).click({ force: true }).catch(() => {});
  await page.locator("#contact form").evaluate((f: HTMLFormElement) => f.requestSubmit());
  await expect(page.getByRole("heading", { name: "Enquiry received." })).toBeVisible();
  expect(calls).toBe(1);
});

test("saved: the reference is shown, focus moves to it, and no appointment is promised", async ({ page }) => {
  let sent: Record<string, unknown> = {};
  await page.route("**/api/inquiry", async (route) => {
    sent = route.request().postDataJSON();
    await answer(201, saved())(route);
  });
  await open(page);
  await fill(page);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  const title = page.getByRole("heading", { name: "Enquiry received." });
  await expect(title).toBeFocused();
  await expect(page.getByText("BM-7K3Q9X")).toBeVisible();
  await expect(page.getByText("We'll reply to test@example.com.")).toBeVisible();
  await expect(page.getByText(/doesn.t book a visit/)).toBeVisible();
  await expect(page.locator("#contact [role=status]")).toBeVisible();
  // what went over the wire
  expect(sent).toMatchObject({ name: "Test Person", email: "test@example.com", category: "showroom_visit", equipment: "", company: "" });
  expect(String(sent.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Send another" }).click();
  await expect(page.locator("input[name=name]")).toHaveValue("");
});

test("demo and duplicate answers are worded as what they are", async ({ page }) => {
  await page.route("**/api/inquiry", answer(201, saved({ demo: true })));
  await open(page);
  await fill(page);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByRole("heading", { name: "Saved to the demo." })).toBeVisible();
  await expect(page.getByText(/nobody will reply/)).toBeVisible();
  await page.getByRole("button", { name: "Send another" }).click();

  await page.unroute("**/api/inquiry");
  await page.route("**/api/inquiry", answer(200, saved({ duplicate: true })));
  await fill(page);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByRole("heading", { name: "Already received." })).toBeVisible();
  await expect(page.getByText(/wasn't saved a second time/)).toBeVisible();
});

test("server field errors appear on the fields", async ({ page }) => {
  await page.route("**/api/inquiry", answer(422, failure("validation_failed", "Please check the highlighted fields.", { fields: { email: "Please enter a valid email address." } })));
  await open(page);
  await fill(page);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.locator("#contact").getByRole("alert")).toHaveText("Please check the highlighted fields.");
  await expect(page.locator("input[name=email]")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("input[name=email]")).toBeFocused();
});

for (const [name, status, body, expected] of [
  ["rate limited", 429, failure("rate_limited", "Too many enquiries from your connection. Please try again in 9 minutes.", { retryAfterSeconds: 540 }), /try again in 9 minutes/],
  ["database down", 503, failure("storage_unavailable", "We couldn't save your enquiry, so nothing was sent. Please try again in a few minutes."), /couldn't save your enquiry/],
  ["server error page", 502, "<html>Bad gateway</html>", /can't tell whether your enquiry was saved/],
] as const) {
  test(`error: ${name} is reported as an alert and the visitor's text is kept`, async ({ page }) => {
    await page.route("**/api/inquiry", (route) =>
      typeof body === "string" ? route.fulfill({ status, contentType: "text/html", body }) : answer(status, body)(route),
    );
    await open(page);
    await fill(page);
    await page.getByRole("button", { name: "Send inquiry" }).click();
    await expect(page.locator("#contact").getByRole("alert")).toHaveText(expected);
    await expect(page.locator("textarea[name=message]")).toHaveValue(/showroom visit/);
    await expect(page.getByRole("button", { name: "Send inquiry" })).toBeEnabled();
  });
}

test("error: offline is reported honestly, and the retry reuses the same key", async ({ page }) => {
  const keys: string[] = [];
  let fail = true;
  await page.route("**/api/inquiry", async (route) => {
    keys.push(route.request().postDataJSON().idempotencyKey);
    if (fail) return route.abort("internetdisconnected");
    await answer(200, saved({ duplicate: true }))(route);
  });
  await open(page);
  await fill(page);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.locator("#contact").getByRole("alert")).toHaveText(/couldn't reach the server/);
  fail = false;
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByRole("heading", { name: "Already received." })).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});

test("a disabled backend is an information note, not an error", async ({ page }) => {
  await page.route("**/api/inquiry", answer(503, failure("enquiries_disabled", "This portfolio demo isn't collecting enquiries, so nothing was sent or saved.")));
  await open(page);
  await fill(page);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.locator("#contact [aria-live=polite]")).toContainText("nothing was sent or saved");
  await expect(page.locator("#contact").getByRole("alert")).toHaveCount(0);
});

test("a product page link preselects its station", async ({ page }) => {
  await open(page, "/?enquire=precision-chest-press");
  await expect(page.locator("select[name=equipment]")).toHaveValue("precision-chest-press");
});

test("the drawer's enquire button preselects its station", async ({ page }) => {
  await page.goto("/");
  await page.locator("#equipment").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "View details" }).first().click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: /Enquire/ }).first().click();
  await expect(page.locator("select[name=equipment]")).not.toHaveValue("");
});

test("a real enquiry is saved, end to end, when the site is built in demo mode", async ({ page }) => {
  // its own address, so repeated runs don't meet the per-address rate limit (the server trusts x-real-ip)
  await page.setExtraHTTPHeaders({ "x-real-ip": `192.0.2.${Math.floor(Math.random() * 250)}-${Date.now()}` });
  await open(page);
  test.skip(!(await page.getByText(/Enquiries are saved to a test database/).count()), "the site was built in another mode");
  await fill(page, `Real end-to-end submission ${Date.now()}`);
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByRole("heading", { name: "Saved to the demo." })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/BM-[0-9A-Z]{6}/)).toBeVisible();
});
