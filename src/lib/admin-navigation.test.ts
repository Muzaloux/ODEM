import { describe, expect, it } from "vitest";
import { activeDestination, adminNavigation, defaultShortcuts, validShortcuts } from "./admin-navigation";

const permissions = new Set([
  "dashboard.view", "products.view", "categories.manage", "invoices.view", "quotations.manage", "orders.manage",
  "customers.view", "leads.view", "reports.view", "customers.portal.approvals.view", "finance.accounts.view",
  "warehouses.view", "inventory.movements.view", "payments.manage", "website.manage", "pricing.view",
]);
const entries = adminNavigation("en", permissions, (id) => id).flatMap(({ items }) => items);

describe("employee navigation", () => {
  it.each([
    ["Super Administrator", ["products", "pricing", "inventory"]],
    ["General Manager", ["products", "pricing", "inventory"]],
    ["Sales Agent", ["products", "sales", "customers"]],
    ["Stock Manager", ["products", "inventory", "categories"]],
    ["Accountant", ["sales", "payments", "finance"]],
    ["Inventory & Website Manager", ["website", "products", "inventory"]],
  ])("uses the %s defaults", (role, expected) => {
    expect(defaultShortcuts([role], entries)).toEqual(expected);
  });

  it("substitutes authorized sales destinations and drops lost permissions", () => {
    const allowed = entries.filter(({ id }) => id !== "sales");
    expect(defaultShortcuts(["Sales Agent"], allowed)).toEqual(["products", "customers", "leads"]);
    expect(validShortcuts(["sales", "customers", "customers", "overview"], allowed)).toEqual(["customers"]);
    expect(validShortcuts([], allowed)).toEqual([]);
  });

  it("distinguishes invoice, quotation, stock, and nested destinations", () => {
    const active = (path: string, query = "") => activeDestination(entries, path, new URLSearchParams(query))?.id;
    expect(active("/en/admin/sales/record", "type=INVOICE")).toBe("sales");
    expect(active("/en/admin/sales")).toBe("sales");
    expect(active("/en/admin/inventory", "view=movements")).toBe("inventory");
    expect(active("/en/admin/customers/approvals")).toBe("customerApprovals");
    expect(active("/en/admin/products/record")).toBe("products");
  });
});
