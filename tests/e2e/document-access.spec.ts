import { expect, test } from "@playwright/test";

test("commercial documents, statement export and template settings require authorization", async ({ request }) => {
  expect((await request.get("/api/admin/commercial-documents/example/pdf?lang=fr")).status()).toBe(401);
  expect((await request.get("/api/portal/documents/example/pdf?lang=fr")).status()).toBe(403);
  expect((await request.get("/api/portal/statement-pdf?lang=fr")).status()).toBe(403);
  expect((await request.get("/api/admin/document-exports/finance?lang=fr")).status()).toBe(401);
  expect((await request.post("/api/admin/document-templates/preview", { data: {} })).status()).toBe(401);
});
