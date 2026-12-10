import { Activity, BarChart3, Bell, Building2, CircleUserRound, ClipboardCheck, CreditCard, FileText, Globe, House, ListChecks, Package, ReceiptText, Settings, ShoppingCart, Tags, Target, Truck, Users, Wallet, Warehouse } from "lucide-react";

const groups = [
  ["Overview", "Aperçu", [
    ["overview", "", "dashboard.view", House, "Home", "Accueil"],
    ["profile", "/profile", "dashboard.view", CircleUserRound, "Profile", "Profil"],
    ["notifications", "/notifications", "notifications.view", Bell],
    ["customerApprovals", "/customers/approvals", "customers.portal.approvals.view", ClipboardCheck, "Approvals", "Validations"],
    ["followUps", "/tasks", "crm.tasks.view", ListChecks],
  ]],
  ["Commercial", "Commercial", [
    ["customers", "/customers", "customers.view", Users],
    ["leads", "/leads", "leads.view", Target],
    ["opportunities", "/opportunities", "opportunities.view", Building2],
    ["sales", "/sales", "quotations.manage", ShoppingCart, "Sales", "Ventes"],
    ["payments", "/payments", "payments.manage", CreditCard, "Payments", "Paiements"],
    ["deliveries", "/deliveries", "deliveries.manage", Truck],
  ]],
  ["Products and inventory", "Produits et stocks", [
    ["products", "/products", "products.view", Package],
    ["pricing", "/pricing", "pricing.view", Tags, "Pricing", "Tarifs"],
    ["categories", "/categories", "categories.manage", Tags],
    ["inventory", "/inventory", "warehouses.view", Warehouse, "Stock", "Stock"],
    ["imageReview", "/image-review", "products.update", Package, "Image review", "Contrôle des images"],
  ]],
  ["Procurement", "Achats", [
    ["suppliers", "/suppliers", "suppliers.view", Building2],
  ]],
  ["Finance and documents", "Finance et documents", [
    ["reports", "/receivables", "reports.view", BarChart3, "Reports", "Rapports"],
    ["finance", "/finance", "finance.accounts.view", Wallet, "Finance", "Finance"],
    ["documents", "/documents", "invoices.view", FileText, "Documents", "Documents"],
  ]],
  ["Website", "Site web", [
    ["website", "/website", "website.manage", Globe, "Content", "Contenu"],
    ["enquiries", "/enquiries", "leads.view", ClipboardCheck],
  ]],
  ["Administration", "Administration", [
    ["users", "/users", "users.view", Users],
    ["systemHealth", "/system-health", "system.health.view", Activity],
    ["audit", "/audit", "audit.view", ClipboardCheck],
    ["settings", "/settings", "settings.view", Settings],
    ["tax", "/tax", "settings.manage", ReceiptText],
  ]],
] as const;

export type NavId = (typeof groups)[number][2][number][0];
export type AdminDestination = { id: NavId; href: string; label: string; shortLabel: string };
export type AdminGroup = { title: string; items: AdminDestination[] };

export const adminIcons = Object.fromEntries(groups.flatMap(([, , items]) =>
  items.map(([id, , , Icon]) => [id, Icon] as const),
)) as Record<NavId, typeof House>;

const generalManagerModules = new Set<NavId>([
  "overview", "profile", "notifications", "customerApprovals", "customers", "products", "pricing", "categories", "inventory", "finance", "documents", "website", "enquiries",
]);

export function adminNavigation(locale: string, permissions: Set<string>, translate: (key: string) => string, roles: string[] = []): AdminGroup[] {
  const isGeneralManager = roles.includes("General Manager");
  return groups.map(([english, french, items]) => ({
    title: locale === "fr" ? french : english,
    items: items.flatMap((item) => {
      const [id, path, permission, , en, fr] = item;
      const also = (item as readonly unknown[])[6] as string | undefined;
      const allowed = id === "profile" ? true : id === "sales"
        ? ["quotations.manage", "orders.manage", "invoices.view"].some((key) => permissions.has(key))
        : id === "documents"
          ? ["invoices.view", "quotations.manage", "orders.manage", "deliveries.manage", "payments.manage", "reports.view", "purchases.view"].some((key) => permissions.has(key))
          : id === "finance"
            ? ["finance.accounts.view", "expenses.view"].some((key) => permissions.has(key))
            : permissions.has(permission);
      if (!allowed || (also && !permissions.has(also)) || (isGeneralManager && !generalManagerModules.has(id))) return [];
      const shortLabel = locale === "fr" ? fr : en;
      let translatedLabel: string;
      try {
        translatedLabel = translate(id);
      } catch {
        // Keep the workspace usable if a locale file is missing a navigation key.
        translatedLabel = id.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
      }
      const label = id === "finance" ? shortLabel! : id === "sales" ? (shortLabel ?? "Sales") : translatedLabel;
      const salesType = permissions.has("quotations.manage") ? "QUOTATION" : permissions.has("orders.manage") ? "SALES_ORDER" : "INVOICE";
      const href = id === "sales" ? `/${locale}/admin${path}?type=${salesType}` : `/${locale}/admin${path}`;
      return [{ id, href, label, shortLabel: shortLabel ?? label }];
    }),
  })).filter(({ items }) => items.length);
}

const defaults: Record<string, NavId[]> = {
  "Super Administrator": ["products", "pricing", "inventory"],
  "General Manager": ["products", "pricing", "inventory"],
  "Sales Agent": ["products", "sales", "customers", "leads"],
  "Stock Manager": ["products", "inventory", "categories"],
  Accountant: ["sales", "payments", "finance"],
  "Inventory & Website Manager": ["website", "products", "inventory"],
  "Website Manager": ["website", "products", "enquiries"],
};

export function validShortcuts(value: unknown, entries: AdminDestination[]): NavId[] {
  if (!Array.isArray(value)) return [];
  const eligible = new Set(entries.filter(({ id }) => id !== "overview").map(({ id }) => id));
  return [...new Set(value.filter((id): id is NavId => eligible.has(id)))].slice(0, 3);
}

export function defaultShortcuts(roles: string[], entries: AdminDestination[]) {
  const role = Object.keys(defaults).find((name) => roles.includes(name));
  return validShortcuts(role ? defaults[role] : ["products", "customers", "inventory"], entries);
}

export function activeDestination(entries: AdminDestination[], pathname: string, search: URLSearchParams) {
  return entries.filter(({ id, href }) => {
    const [path, query] = href.split("?");
    if (id === "overview") return path === pathname;
    if (pathname !== path && !pathname.startsWith(path + "/")) return false;
    const expected = new URLSearchParams(query);
    if (id === "sales") return true;
    return [...expected].every(([key, value]) => search.get(key) === value);
  }).sort((a, b) => b.href.length - a.href.length)[0];
}
