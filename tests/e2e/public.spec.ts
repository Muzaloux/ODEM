import { expect, test } from "@playwright/test";
test("public home is available in English and French",async({page})=>{
  const english=await page.goto("/en");await expect(page.getByRole("heading",{name:/Reliable supply and distribution/})).toBeVisible();
  expect(english?.headers()["content-security-policy"]).toContain("object-src 'none'");
  expect(english?.headers()["x-content-type-options"]).toBe("nosniff");
  await page.goto("/fr");await expect(page.getByRole("link",{name:"À propos d’ODEM"})).toBeVisible();
});
