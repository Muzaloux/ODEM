import { expect, test } from "@playwright/test";

const email = process.env.ODEM_E2E_EMPLOYEE_EMAIL;
const password = process.env.ODEM_E2E_EMPLOYEE_PASSWORD;

test("employee pages and exports require an employee session", async ({ page, request }) => {
  await page.goto("/en/admin/products");
  await expect(page).toHaveURL(/\/en\/admin\/login/);
  const pdf = await request.get("/api/admin/commercial-documents/example/pdf");
  expect(pdf.status()).toBe(401);
  const preferences = await request.put("/api/admin/navigation-preferences", { data: { shortcuts: ["products"] } });
  expect(preferences.status()).toBe(403);
});

test("employee navigation and major modules stay usable at mobile widths", async ({ page }, info) => {
  test.skip(!email || !password, "Provide an employee test login to verify authenticated routes.");
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/admin/login");
  await page.locator('input[name="email"]').fill(email!);
  await page.locator('input[name="password"]').fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/admin\/?$/, { timeout: 20_000 });
  const nav = page.getByRole("navigation", { name: "Primary employee navigation" });
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  for (const width of [320, 360, 375, 390, 412, 430, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(nav).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Administration navigation" })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await nav.getByRole("link").count()).toBeLessThanOrEqual(4);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ style: "nextjs-portal { display: none !important; }", path: info.outputPath("employee-dashboard.png") });
  const drawer = page.getByRole("dialog");
  await expect(async () => {
    if (!(await drawer.isVisible())) await nav.getByRole("button", { name: "More" }).click();
    await expect(drawer).toBeVisible({ timeout: 600 });
  }).toPass({ timeout: 10000 });
  await page.screenshot({ style: "nextjs-portal { display: none !important; }", path: info.outputPath("employee-more-menu.png") });
  await drawer.getByRole("button", { name: "Edit navigation shortcuts" }).click();
  await expect(drawer.getByRole("heading", { name: "Navigation shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(nav.getByRole("button", { name: "More" })).toBeFocused();

  await page.getByRole("button", { name: "Open menu" }).click();
  await drawer.getByRole("searchbox", { name: "Filter modules" }).fill("products");
  await expect(drawer.getByRole("link", { name: "Products", exact: true })).toBeVisible();
  await drawer.getByRole("link", { name: "Products", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/en\/admin\/products/);

  for (const [name, route] of [["products", "products"], ["invoices", "sales?type=INVOICE"], ["customers", "customers"], ["inventory", "inventory"], ["finance", "finance"]]) {
    const response = await page.goto("/en/admin/" + route);
    expect(response?.ok()).toBe(true);
    await expect(page.locator("#employee-main h1").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ style: "nextjs-portal { display: none !important; }", path: info.outputPath(`employee-${name}.png`) });
  }

  await page.goto("/fr/admin");
  await expect(page.getByRole("button", { name: "Plus", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("navigation", { name: "Navigation d’administration" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Plus", exact: true })).toBeHidden();
});
