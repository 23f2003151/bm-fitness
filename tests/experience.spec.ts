import { expect, test, type Page } from "@playwright/test";

const ready = async (page: Page) => {
  await page.goto("/");
  await expect(page.locator("#experience")).toHaveAttribute("data-mode", /video|stills/, { timeout: 90_000 });
};

const scrollToTime = (page: Page, t: number) =>
  page.evaluate((time) => {
    const el = document.getElementById("experience")!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + (time / 50) * (el.offsetHeight - window.innerHeight));
  }, t);

test("scroll position drives the footage forward and backward", async ({ page }) => {
  await ready(page);
  test.skip((await page.getAttribute("#experience", "data-mode")) !== "video", "device fell back to stills");
  const video = page.locator("#experience video");
  for (const t of [12.5, 40, 6]) {
    await scrollToTime(page, t);
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 8_000 }).toBeCloseTo(t, 0);
  }
});

test("a chapter marker jumps to its station and opens the product drawer", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "Go to Cable training" }).click();
  const details = page.getByRole("button", { name: "View details" }).first();
  await expect(details).toBeVisible({ timeout: 10_000 });
  await details.click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("skip takes the visitor past the film", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: /^Skip/ }).first().click();
  await expect(page.locator("#lab")).toBeInViewport({ timeout: 10_000 });
});

test("inquiry form validates and is honest about demo mode", async ({ page }) => {
  await ready(page);
  await page.locator("#contact").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await page.fill("input[name=name]", "Test Person");
  await page.fill("input[name=email]", "test@example.com");
  await page.fill("textarea[name=message]", "I would like to book a showroom visit.");
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByText(/Demo mode: nothing was sent|Message received/)).toBeVisible();
});

test("reduced motion gets the still version with no footage download", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const videos: string[] = [];
  page.on("request", (r) => r.url().includes("showroom-") && r.url().endsWith(".mp4") && videos.push(r.url()));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Strength/ })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await page.locator("#experience video").count()).toBe(0);
  expect(videos).toEqual([]);
  await ctx.close();
});

test("no horizontal overflow", async ({ page }) => {
  await ready(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
