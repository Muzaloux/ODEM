import { expect, test } from "@playwright/test";

test("public home is available in English and French", async ({ page }) => {
  const english = await page.goto("/en");
  await expect(page.getByRole("heading", { name: /Reliable supply, shaped around your business/ })).toBeVisible();
  await expect(page.locator('header .desktop-nav a[href="/en/login"]')).toBeVisible();
  await expect(page.getByRole("link", { name: "Open account" })).toBeVisible();
  expect(english?.headers()["content-security-policy"]).toContain("object-src 'none'");
  expect(english?.headers()["x-content-type-options"]).toBe("nosniff");
  await page.goto("/fr");
  await expect(page.getByRole("link", { name: "À propos d’ODEM" })).toBeVisible();
});

test("customer and employee sign-in pages are separate", async ({ page }) => {
  await page.goto("/en/login");
  await expect(page.getByRole("heading", { name: /Your business account/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /employee|staff/i })).toBeVisible();
  await page.goto("/en/admin/login");
  await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
});

test("public visitors cannot read the private product catalogue or media", async ({ page }) => {
  await page.goto("/en/products");
  await expect(page).toHaveURL(/\/en\/login\?/);
  const catalogue = await page.request.get("/api/catalog/products");
  expect(catalogue.status()).toBe(401);
  const productMedia = await page.request.get("/api/portal/media/mentos-roll.jpeg");
  expect(productMedia.status()).toBe(401);
  const adminApi = await page.request.get("/api/admin/products");
  expect(adminApi.status()).toBe(401);
});
