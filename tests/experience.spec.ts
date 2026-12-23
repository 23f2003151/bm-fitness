import { expect, test, type Page } from "@playwright/test";

// ?trace makes the canvas player report the frame it last drew (window.__bmPresented)
const ready = async (page: Page, path = "/?trace") => {
  await page.goto(path);
  await expect(page.locator("#experience")).toHaveAttribute("data-mode", /video|stills/, { timeout: 90_000 });
};

type Win = Window & { __bmTimeline: { progressAt: (t: number) => number }; __bmPresented?: [number, number] };

const scrollToTime = (page: Page, t: number) =>
  page.evaluate((time) => {
    const el = document.getElementById("experience")!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + (window as unknown as Win).__bmTimeline.progressAt(time) * (el.offsetHeight - window.innerHeight));
  }, t);

/** Film time of the frame on screen, whichever engine is drawing it. */
const shownTime = (page: Page) =>
  page.evaluate(() => {
    const el = document.getElementById("experience")!;
    if (el.dataset.engine === "canvas") return (window as unknown as Win).__bmPresented?.[1] ?? -1;
    return el.querySelector("video")!.currentTime;
  });

test("scroll position drives the footage forward and backward", async ({ page }) => {
  await ready(page);
  test.skip((await page.getAttribute("#experience", "data-mode")) !== "video", "device fell back to stills");
  for (const t of [12.5, 40, 6]) {
    await scrollToTime(page, t);
    await expect.poll(() => shownTime(page), { timeout: 8_000 }).toBeCloseTo(t, 0);
  }
});

test("desktop draws the film on a canvas with WebCodecs", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones use the portrait video");
  await ready(page);
  await expect(page.locator("#experience")).toHaveAttribute("data-engine", "canvas");
  const size = await page.locator("#experience canvas").evaluate((c: HTMLCanvasElement) => [c.width, c.height, c.clientWidth]);
  expect(size[0]).toBeGreaterThanOrEqual(size[2]);
});

test("the film can be switched off and back on", async ({ page, isMobile }) => {
  test.skip(isMobile, "the switch sits in the desktop rail");
  await ready(page);
  await page.getByRole("switch", { name: "Film" }).click();
  await expect(page.getByText("The showroom film is off.")).toBeVisible();
  // the visitor stays at the showroom instead of landing further down the page
  await expect(page.locator("#experience")).toBeInViewport();
  await page.getByRole("switch", { name: "Film" }).click();
  await expect(page.locator("#experience")).toHaveAttribute("data-mode", "video", { timeout: 30_000 });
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

test("inquiry form validates and answers honestly in any mode", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-real-ip": `192.0.2.${Math.floor(Math.random() * 250)}-${Date.now()}` });
  await ready(page);
  await page.locator("#contact").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await page.fill("input[name=name]", "Test Person");
  await page.fill("input[name=email]", "test@example.com");
  await page.fill("textarea[name=message]", "I would like to book a showroom visit.");
  await page.getByRole("button", { name: "Send inquiry" }).click();
  // off: nothing was sent or saved; demo: saved to the demo; live: enquiry received; a repeat: already received
  await expect(page.getByText(/nothing was sent or saved|Saved to the demo\.|Enquiry received\.|Already received\./).first()).toBeVisible();
});

test("reduced motion gets the still version with no footage download", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const videos: string[] = [];
  page.on("request", (r) => r.url().includes("showroom-") && r.url().endsWith(".mp4") && videos.push(r.url()));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Strength/ })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Film" })).toHaveAttribute("aria-checked", "false");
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
