import { apiError, requireApiPermission } from "@/lib/api-security";
import { commercialReadPermission } from "@/features/sales/document-display";
import { getPermissions, hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const userId = await requireApiPermission("dashboard.view");
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (query.length < 2 || query.length > 80) return Response.json({ query, groups: [] });
    const [canProducts, canCustomers, allCustomers, canSuppliers, allSuppliers, canLeads, allLeads, canOpportunities, allOpportunities] = await Promise.all([
      hasPermission(userId, "products.view"), hasPermission(userId, "customers.view"), hasPermission(userId, "customers.viewAll"),
      hasPermission(userId, "suppliers.view"), hasPermission(userId, "suppliers.viewAll"), hasPermission(userId, "leads.view"),
      hasPermission(userId, "leads.viewAll"), hasPermission(userId, "opportunities.view"), hasPermission(userId, "opportunities.viewAll"),
    ]);
    const permissions = await getPermissions(userId);
    const documentTypes = (Object.keys(commercialReadPermission) as Array<keyof typeof commercialReadPermission>).filter((type) => permissions.has(commercialReadPermission[type] ?? ""));
    const [products, customers, suppliers, leads, opportunities, documents, payments] = await Promise.all([
      canProducts ? prisma.product.findMany({ where: { OR: [{ nameEn: { contains: query, mode: "insensitive" } }, { nameFr: { contains: query, mode: "insensitive" } }, { variants: { some: { OR: [{ sku: { contains: query, mode: "insensitive" } }, { barcode: { contains: query, mode: "insensitive" } }] } } }] }, take: 5, select: { id: true, nameEn: true, nameFr: true, variants: { take: 2, select: { sku: true, barcode: true } } } }) : [],
      canCustomers ? prisma.customer.findMany({ where: { ...(allCustomers ? {} : { assignedToId: userId }), OR: [{ reference: { contains: query, mode: "insensitive" } }, { registeredName: { contains: query, mode: "insensitive" } }, { tradingName: { contains: query, mode: "insensitive" } }] }, take: 5, select: { id: true, reference: true, registeredName: true, tradingName: true } }) : [],
      canSuppliers ? prisma.supplier.findMany({ where: { ...(allSuppliers ? {} : { assignedToId: userId }), OR: [{ reference: { contains: query, mode: "insensitive" } }, { registeredName: { contains: query, mode: "insensitive" } }, { tradingName: { contains: query, mode: "insensitive" } }] }, take: 5, select: { id: true, reference: true, registeredName: true, tradingName: true } }) : [],
      canLeads ? prisma.lead.findMany({ where: { ...(allLeads ? {} : { assignedToId: userId }), OR: [{ reference: { contains: query, mode: "insensitive" } }, { name: { contains: query, mode: "insensitive" } }] }, take: 5, select: { id: true, reference: true, name: true } }) : [],
      canOpportunities ? prisma.commercialOpportunity.findMany({ where: { ...(allOpportunities ? {} : { assignedToId: userId }), title: { contains: query, mode: "insensitive" } }, take: 5, select: { id: true, title: true, customer: { select: { registeredName: true } } } }) : [],
      documentTypes.length ? prisma.commercialDocument.findMany({
        where: { type: { in: documentTypes }, reference: { contains: query, mode: "insensitive" } },
        select: { id: true, reference: true, type: true }, orderBy: { createdAt: "desc" }, take: 5,
      }) : [],
      permissions.has("payments.manage") ? prisma.customerPayment.findMany({
        where: { reference: { contains: query, mode: "insensitive" } },
        select: { id: true, reference: true }, orderBy: { createdAt: "desc" }, take: 5,
      }) : [],
    ]);
    const groups = [
      { type: "product", items: products.map((item) => ({ id: item.id, label: item.nameEn, detail: item.variants.map((v) => v.sku ?? v.barcode).filter(Boolean).join(" · "), href: `/admin/products/${item.id}` })) },
      { type: "customer", items: customers.map((item) => ({ id: item.id, label: item.registeredName, detail: item.reference, href: `/admin/customers/${item.id}` })) },
      { type: "supplier", items: suppliers.map((item) => ({ id: item.id, label: item.registeredName, detail: item.reference, href: `/admin/suppliers/${item.id}` })) },
      { type: "lead", items: leads.map((item) => ({ id: item.id, label: item.name, detail: item.reference, href: `/admin/leads?search=${encodeURIComponent(item.name)}` })) },
      { type: "opportunity", items: opportunities.map((item) => ({ id: item.id, label: item.title, detail: item.customer?.registeredName ?? "", href: `/admin/opportunities?search=${encodeURIComponent(item.title)}` })) },
      { type: "document", items: documents.map((item) => ({ id: item.id, label: item.reference, detail: item.type.replaceAll("_", " "), href: item.type === "DELIVERY_NOTE" ? "/admin/deliveries" : `/admin/sales/${item.id}?type=${item.type}` })) },
      { type: "payment", items: payments.map((item) => ({ id: item.id, label: item.reference, detail: "", href: "/admin/payments" })) },
    ].filter((group) => group.items.length);
    return Response.json({ query, groups });
  } catch (error) { return apiError(error); }
}
