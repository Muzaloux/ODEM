import { expect, test } from "@playwright/test";

test("public home is available in English and French", async ({ page }) => {
  const english = await page.goto("/en");
  await expect(page.getByRole("heading", { name: /Reliable supply, shaped around your business/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Customer login" })).toBeVisible();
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
