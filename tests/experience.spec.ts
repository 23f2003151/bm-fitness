import { expect, test } from "@playwright/test";

const ready = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await expect(page.getByRole("status").first()).toHaveText(/Floor loaded/, { timeout: 30_000 });
};

test("frames reach the canvas and follow the scroll", async ({ page }) => {
  await ready(page);
  const canvas = page.locator("#experience canvas");
  await expect(canvas).toHaveAttribute("data-frame", /s01-entrance\/\d+/);
  await page.evaluate(() => {
    const el = document.getElementById("experience")!;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + (el.offsetHeight - window.innerHeight) * 0.25);
  });
  await expect(canvas).toHaveAttribute("data-frame", /s02-cable\/\d+/, { timeout: 10_000 });
});

test("station card opens the product drawer and Escape closes it", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "Next station" }).last().click();
  const card = page.getByRole("button", { name: "Explore product" }).first();
  await expect(card).toBeVisible({ timeout: 10_000 });
  await card.click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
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

test("no horizontal overflow", async ({ page }) => {
  await ready(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
