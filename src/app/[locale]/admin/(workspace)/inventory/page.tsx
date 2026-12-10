import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { pickerVariants } from "@/features/catalogue/variant-picker";
import { StockReception } from "@/components/stock-reception";
import Link from "next/link";
import { getPermissions } from "@/lib/permissions";
import { redirect } from "next/navigation";

export default async function InventoryPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ view?: string; q?: string }> }) {
  const [{ locale }, session, query] = await Promise.all([params, auth(), searchParams]);
  if (!session?.user) redirect(`/${locale}/admin/login`);
  const permissions = await getPermissions(session.user.id);
  if (!permissions.has("warehouses.view")) return <><h1>Inventory</h1><p>Access denied.</p></>;
  const viewMovements = query.view === "movements" && permissions.has("inventory.movements.view");
  const modes = ([
    ["receptions", "inventory.receive"], ["dispatches", "inventory.dispatch"], ["transfers", "inventory.transfer"],
  ] as const).filter(([, permission]) => permissions.has(permission));
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const contains = { contains: q, mode: "insensitive" as const };
  const [balances, movements, variants, warehouses] = await Promise.all([
    viewMovements ? [] : prisma.inventoryBalance.findMany({
      where: q ? { variant: { OR: [{ sku: contains }, { barcode: contains }, { product: { OR: [{ nameEn: contains }, { nameFr: contains }, { category: { OR: [{ nameEn: contains }, { nameFr: contains }] } }] } }] } } : {},
      orderBy: [{ warehouse: { name: "asc" } }, { updatedAt: "desc" }], take: 200,
      include: { warehouse: true, variant: { include: { product: { include: { category: true } }, baseUnit: true } } },
    }),
    viewMovements ? prisma.stockMovement.findMany({ orderBy: { occurredAt: "desc" }, take: 30, include: {
      variant: { include: { product: true } }, warehouse: true, createdBy: { select: { firstName: true, lastName: true } },
    } }) : [],
    modes.length ? pickerVariants(locale) : [],
    modes.length ? prisma.warehouse.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const fr=locale==="fr";
  return <><h1>{fr ? "Inventaire" : "Inventory"}</h1>
    <nav className="document-tabs"><Link href={`/${locale}/admin/inventory`} className={!viewMovements ? "selected" : ""}>{fr ? "Stock" : "Stock"}</Link>
      {permissions.has("inventory.movements.view") && <Link href={`/${locale}/admin/inventory?view=movements`} className={viewMovements ? "selected" : ""}>{fr ? "Mouvements" : "Movements"}</Link>}</nav>
    {modes.map(([mode]) => <StockReception key={mode} mode={mode} locale={locale} warehouses={warehouses} variants={variants} />)}
    {permissions.has("inventory.movements.view") && <details className="panel">
      <summary>{fr ? "Télécharger un document de stock" : "Download a stock document"}</summary>
      <form className="employee-filter" action={`/api/admin/document-exports/stock-reception`} method="get">
        <input type="hidden" name="lang" value={locale} />
        <label>{fr ? "Référence" : "Reference"}<input name="ref" required maxLength={100} /></label>
        <button className="button">{fr ? "Réception" : "Reception"}</button>
        <button className="button" formAction="/api/admin/document-exports/stock-transfer">{fr ? "Transfert" : "Transfer"}</button>
        <button className="button" formAction="/api/admin/document-exports/stock-adjustment">{fr ? "Ajustement" : "Adjustment"}</button>
      </form>
    </details>}
    {!viewMovements && <><form className="employee-filter"><label>{fr ? "Rechercher dans le stock" : "Search stock"}<input type="search" name="q" defaultValue={q} placeholder={fr ? "Nom, catégorie, SKU ou code-barres" : "Name, category, SKU or barcode"} /></label><button className="button">{fr ? "Rechercher" : "Search"}</button></form>
    <div className="employee-record-cards">{balances.map((row) => <article className="employee-record-card" key={row.id}><strong>{fr ? row.variant.product.nameFr || row.variant.product.nameEn : row.variant.product.nameEn}</strong><p>{row.warehouse.name} · {row.variant.sku ?? "—"}</p><p>{fr ? "Disponible" : "Available"} · {row.onHandQuantity.sub(row.reservedQuantity).toString()}</p></article>)}</div>
    <section className={balances.length ? "panel employee-desktop-table" : "panel"}><h2>{fr?"Soldes par entrepôt":"Warehouse balances"}</h2><div className="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Warehouse</th><th>On hand</th><th>Reserved</th><th>Available</th><th>Threshold</th><th>Status</th></tr></thead><tbody>{balances.map(b=>{const available=b.onHandQuantity.sub(b.reservedQuantity);const threshold=b.variant.minimumStock;const status=available.lte(0)?"Out of stock":available.lte(threshold)?"Low stock":"In stock";return <tr key={b.id}><td>{b.variant.product.nameEn}{b.variant.nameEn?` · ${b.variant.nameEn}`:""}</td><td>{b.variant.product.category.nameEn}</td><td>{b.warehouse.name}</td><td>{b.onHandQuantity.toString()} {b.variant.baseUnit.nameEn}</td><td>{b.reservedQuantity.toString()}</td><td>{available.toString()}</td><td>{threshold.toString()}</td><td>{status}</td></tr>})}{balances.length===0&&<tr><td colSpan={8}>{fr?"Aucun mouvement de stock enregistré.":"No matching inventory balances."}</td></tr>}</tbody></table></div></section></>}
    {viewMovements && <section className="panel"><h2>{fr?"Mouvements récents":"Recent stock movements"}</h2><div className="table-wrap"><table><thead><tr><th>Reference</th><th>Date</th><th>Product</th><th>Warehouse</th><th>Movement</th><th>Base quantity</th><th>Employee</th></tr></thead><tbody>{movements.map(m=><tr key={m.id}><td>{m.movementRef}</td><td>{m.occurredAt.toLocaleString(fr?"fr-CM":"en-GB",{timeZone:"Africa/Douala"})}</td><td>{m.variant.product.nameEn}</td><td>{m.warehouse.name}</td><td>{m.type}</td><td>{m.direction>0?"+":"−"}{m.baseQuantity.toString()}</td><td>{m.createdBy.firstName} {m.createdBy.lastName}</td></tr>)}</tbody></table></div></section>}</>;
}
