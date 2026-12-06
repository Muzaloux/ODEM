import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { InventoryError } from "@/features/inventory/errors";
import type { z } from "zod";
import { customerSchema, leadSchema, opportunitySchema, supplierSchema } from "./validation";

export async function nextBusinessReference(tx: Prisma.TransactionClient, key: string, fallbackPrefix: string) {
  const setting = await tx.systemSetting.findUnique({ where: { key: `${key}ReferencePrefix` } });
  const prefix = typeof setting?.value === "string" && /^[A-Z0-9-]{2,12}$/.test(setting.value) ? setting.value : fallbackPrefix;
  const counter = await tx.referenceCounter.upsert({ where: { key }, create: { key, prefix, nextValue: 2 }, update: { nextValue: { increment: 1 }, prefix } });
  return `${counter.prefix}-${String(counter.nextValue - 1).padStart(6, "0")}`;
}

export async function createCustomer(userId: string, data: z.infer<typeof customerSchema>) {
  return prisma.$transaction(async (tx) => {
    if (data.categoryId && !(await tx.customerCategory.findFirst({ where: { id: data.categoryId, active: true } }))) throw new InventoryError("CUSTOMER_CATEGORY_INVALID", "Choose an active customer category.");
    if (data.assignedToId && !(await tx.user.findFirst({ where: { id: data.assignedToId, active: true } }))) throw new InventoryError("ASSIGNEE_INVALID", "Choose an active employee.");
    const reference = await nextBusinessReference(tx, "customer", "CUS");
    const customer = await tx.customer.create({ data: { ...data, reference, createdById: userId } });
    await tx.auditLog.create({ data: { userId, action: "customer.created", entity: "Customer", entityId: customer.id, metadata: { reference, entityType: customer.entityType } } });
    return customer;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function createSupplier(userId: string, data: z.infer<typeof supplierSchema>) {
  return prisma.$transaction(async (tx) => {
    if (data.categoryId && !(await tx.supplierCategory.findFirst({ where: { id: data.categoryId, active: true } }))) throw new InventoryError("SUPPLIER_CATEGORY_INVALID", "Choose an active supplier category.");
    if (data.assignedToId && !(await tx.user.findFirst({ where: { id: data.assignedToId, active: true } }))) throw new InventoryError("ASSIGNEE_INVALID", "Choose an active employee.");
    const reference = await nextBusinessReference(tx, "supplier", "SUP");
    const supplier = await tx.supplier.create({ data: { ...data, minimumOrder: data.minimumOrder ? new Prisma.Decimal(data.minimumOrder) : null, reference, createdById: userId, status: "PENDING_VERIFICATION" } });
    await tx.auditLog.create({ data: { userId, action: "supplier.created", entity: "Supplier", entityId: supplier.id, metadata: { reference } } });
    return supplier;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function createLead(userId: string, data: z.infer<typeof leadSchema>) {
  return prisma.$transaction(async (tx) => {
    const reference = await nextBusinessReference(tx, "lead", "LEAD");
    const lead = await tx.lead.create({ data: { ...data, estimatedValue: data.estimatedValue ? new Prisma.Decimal(data.estimatedValue) : null, reference, createdById: userId, assignedToId: data.assignedToId ?? userId } });
    await tx.auditLog.create({ data: { userId, action: "lead.created", entity: "Lead", entityId: lead.id, metadata: { reference } } });
    return lead;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function createOpportunity(userId: string, data: z.infer<typeof opportunitySchema>) {
  return prisma.$transaction(async (tx) => {
    if (!(await tx.opportunityStage.findFirst({ where: { id: data.stageId, active: true } }))) throw new InventoryError("STAGE_INVALID", "Choose an active opportunity stage.");
    if (data.customerId && !(await tx.customer.findUnique({ where: { id: data.customerId }, select: { id: true } }))) throw new InventoryError("CUSTOMER_NOT_FOUND", "Customer not found.", 404);
    if (data.leadId && !(await tx.lead.findUnique({ where: { id: data.leadId }, select: { id: true } }))) throw new InventoryError("LEAD_NOT_FOUND", "Lead not found.", 404);
    const reference = await nextBusinessReference(tx, "opportunity", "OPP");
    const value = await tx.commercialOpportunity.create({ data: { ...data, estimatedValue: data.estimatedValue ? new Prisma.Decimal(data.estimatedValue) : null, reference, assignedToId: data.assignedToId ?? userId, createdById: userId } });
    await tx.opportunityStageHistory.create({ data: { opportunityId: value.id, toStageId: data.stageId, changedById: userId } });
    await tx.auditLog.create({ data: { userId, action: "opportunity.created", entity: "CommercialOpportunity", entityId: value.id, metadata: { reference, estimatedValue: data.estimatedValue ?? null } } });
    return value;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function convertLead(userId: string, leadId: string, categoryId?: string) {
  return prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new InventoryError("LEAD_NOT_FOUND", "Lead not found.", 404);
    if (lead.convertedCustomerId || lead.status === "CONVERTED") throw new InventoryError("LEAD_ALREADY_CONVERTED", "This prospect has already been converted.", 409);
    if (categoryId && !(await tx.customerCategory.findFirst({ where: { id: categoryId, active: true } }))) throw new InventoryError("CUSTOMER_CATEGORY_INVALID", "Choose an active customer category.");
    const reference = await nextBusinessReference(tx, "customer", "CUS");
    const customer = await tx.customer.create({ data: { reference, entityType: lead.entityType, registeredName: lead.name, categoryId, status: "PROSPECT", primaryContactName: lead.contactName, telephone: lead.telephone, email: lead.email, city: lead.location, industry: lead.sector, acquisitionSource: lead.source, assignedToId: lead.assignedToId ?? userId, createdById: userId, internalNotes: lead.notes } });
    await tx.lead.update({ where: { id: lead.id }, data: { status: "CONVERTED", convertedCustomerId: customer.id } });
    await tx.auditLog.create({ data: { userId, action: "lead.converted", entity: "Lead", entityId: lead.id, metadata: { customerId: customer.id, customerReference: customer.reference } } });
    return customer;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function resolveCustomerPrice(input: { customerId: string; variantId: string; packagingId?: string; quantity: string; at?: Date }) {
  const at = input.at ?? new Date();
  const [customer, variant, agreements] = await Promise.all([
    prisma.customer.findUnique({ where: { id: input.customerId } }),
    prisma.productVariant.findUnique({ where: { id: input.variantId } }),
    prisma.customerPricingAgreement.findMany({ where: { customerId: input.customerId, variantId: input.variantId, status: "APPROVED", effectiveFrom: { lte: at }, AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: at } }] }, input.packagingId ? { OR: [{ packagingId: input.packagingId }, { packagingId: null }] } : { packagingId: null }] }, orderBy: [{ effectiveFrom: "desc" }] }),
  ]);
  if (!customer || !variant || !variant.active) throw new InventoryError("PRICE_CONTEXT_NOT_FOUND", "Customer or product variant not found.", 404);
  const quantity = new Prisma.Decimal(input.quantity);
  if (!quantity.gt(0)) throw new InventoryError("INVALID_QUANTITY", "Quantity must be greater than zero.");
  const matchingAgreements = agreements.filter((agreement) => quantity.gte(agreement.minimumQuantity));
  const fixed = matchingAgreements.filter((agreement) => agreement.type === "FIXED_PRICE");
  if (fixed.length > 1 && fixed[0].packagingId === fixed[1].packagingId && fixed[0].effectiveFrom.getTime() === fixed[1].effectiveFrom.getTime()) throw new InventoryError("AMBIGUOUS_PRICE", "More than one approved customer price applies. Review the overlapping agreements.", 409);
  if (fixed[0]) return { amount: fixed[0].amount.toString(), currency: fixed[0].currency, source: "CUSTOMER_AGREEMENT_FIXED", agreementId: fixed[0].id, discountStacked: false };
  const baseType = customer.pricingTier === "DISTRIBUTOR" ? "DISTRIBUTOR" : customer.pricingTier === "WHOLESALE" ? "WHOLESALE" : "RETAIL";
  const prices = await prisma.productPrice.findMany({ where: { variantId: variant.id, packagingId: input.packagingId ?? null, effectiveFrom: { lte: at }, OR: [{ expiresAt: null }, { expiresAt: { gt: at } }] }, orderBy: { effectiveFrom: "desc" } });
  const promo = prices.find((price) => price.type === "PROMOTIONAL" && quantity.gte(price.minimumQuantity));
  const tier = prices.find((price) => price.type === baseType && quantity.gte(price.minimumQuantity));
  const selected = promo ?? tier;
  let source = promo ? "PROMOTIONAL" : `TIER_${baseType}`;
  if (!selected) throw new InventoryError("SELLING_PRICE_NOT_FOUND", "No current authorized selling price applies to this product.", 404);
  let amount = selected.amount;
  const discount = matchingAgreements.find((agreement) => agreement.type !== "FIXED_PRICE");
  if (discount) {
    amount = discount.type === "PERCENT_DISCOUNT" ? amount.mul(new Prisma.Decimal(1).sub(discount.amount.div(100))) : amount.sub(discount.amount);
    source = "CUSTOMER_AGREEMENT_DISCOUNT";
  } else if (customer.discountPercent && customer.discountPercent.gt(0)) {
    amount = amount.mul(new Prisma.Decimal(1).sub(customer.discountPercent.div(100)));
    source = "CUSTOMER_DEFAULT_DISCOUNT";
  }
  if (amount.lt(0)) throw new InventoryError("INVALID_DISCOUNT", "The customer discount exceeds the selling price.", 409);
  return { amount: amount.toFixed(2), currency: selected.currency, source, agreementId: discount?.id ?? null, discountStacked: false };
}
