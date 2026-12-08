import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { InventoryError } from "@/features/inventory/errors";
import type { z } from "zod";
import { brandSchema, categorySchema, measurementUnitSchema, packagingUpdateSchema, priceUpdateSchema, productCreateSchema, productUpdateSchema, variantCreateSchema, variantUpdateSchema } from "./validation";

type ProductInput = z.infer<typeof productCreateSchema>;
type VariantInput = ProductInput["variants"][number];
type Db = Prisma.TransactionClient;

function slugify(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

export async function addPrice(tx: Db, input: z.infer<typeof priceUpdateSchema>, userId: string) {
  const variant = await tx.productVariant.findUnique({ where: { id: input.variantId }, include: { product: true, baseUnit: true } });
  if (!variant) throw new InventoryError("VARIANT_NOT_FOUND", "Product variant not found.", 404);
  const amount = new Prisma.Decimal(input.amount);
  const minimumQuantity = new Prisma.Decimal(input.minimumQuantity);
  if (amount.lt(0) || minimumQuantity.lte(0)) throw new InventoryError("INVALID_PRICE", "Price must be non-negative and minimum quantity must be positive.");
  let unitId: string | null = variant.baseUnitId;
  if (input.packagingId) {
    const packaging = await tx.productPackaging.findUnique({ where: { id: input.packagingId } });
    if (!packaging || packaging.variantId !== variant.id || !packaging.active) throw new InventoryError("INVALID_PACKAGING", "Packaging configuration does not belong to this variant.");
    unitId = packaging.unitId;
  }
  const effectiveFrom = input.effectiveFrom ?? new Date();
  if (input.expiresAt && input.expiresAt <= effectiveFrom) throw new InventoryError("INVALID_PRICE_DATES", "Price expiry must be after its effective date.");
  const prior = await tx.productPrice.findFirst({ where: { variantId: variant.id, packagingId: input.packagingId ?? null, type: input.type, effectiveFrom: { lte: effectiveFrom }, OR: [{ expiresAt: null }, { expiresAt: { gt: effectiveFrom } }] }, orderBy: { effectiveFrom: "desc" } });
  if (prior) await tx.productPrice.update({ where: { id: prior.id }, data: { expiresAt: effectiveFrom } });
  const price = await tx.productPrice.create({ data: { variantId: variant.id, packagingId: input.packagingId ?? null, type: input.type, amount, minimumQuantity, effectiveFrom, expiresAt: input.expiresAt ?? null } });
  await tx.productPriceHistory.create({ data: { variantId: variant.id, packagingId: input.packagingId ?? null, unitId, type: input.type, previousAmount: prior?.amount ?? null, newAmount: amount, effectiveFrom, expiresAt: input.expiresAt ?? null, reason: input.reason, modifiedById: userId } });
  return price;
}

async function createVariant(tx: Db, productId: string, variant: VariantInput, userId: string) {
  const unit = await tx.measurementUnit.findUnique({ where: { code: variant.baseUnitCode.toLowerCase() } });
  if (!unit?.active) throw new InventoryError("UNIT_NOT_FOUND", `Active measurement unit '${variant.baseUnitCode}' was not found.`);
  const created = await tx.productVariant.create({ data: { productId, nameEn: variant.nameEn, nameFr: variant.nameFr, sku: variant.sku || null, barcode: variant.barcode || null, attributes: variant.attributes, baseUnitId: unit.id, countable: variant.countable, trackBatch: variant.trackBatch, trackExpiry: variant.trackExpiry, minimumStock: new Prisma.Decimal(variant.minimumStock), minimumSellingQuantity: new Prisma.Decimal(variant.minimumSellingQuantity), isDefault: variant.isDefault || false } });
  for (const item of variant.packaging) {
    const packagingUnit = await tx.measurementUnit.findUnique({ where: { code: item.unitCode.toLowerCase() } });
    if (!packagingUnit?.active) throw new InventoryError("UNIT_NOT_FOUND", `Active measurement unit '${item.unitCode}' was not found.`);
    const factor = new Prisma.Decimal(item.unitsPerPackage);
    if (!factor.gt(0) || (variant.countable && !factor.isInteger())) throw new InventoryError("INVALID_CONVERSION", "Countable products require a positive whole-number packaging conversion.");
    const packaging = await tx.productPackaging.create({ data: { variantId: created.id, unitId: packagingUnit.id, nameEn: item.nameEn, nameFr: item.nameFr, unitsPerPackage: factor, barcode: item.barcode || null } });
    for (const input of item.prices) await addPrice(tx, { ...input, packagingId: packaging.id, variantId: created.id, reason: input.reason || "Initial product setup" }, userId);
  }
  const basePrices = variant.prices.filter((p) => !p.packagingId);
  for (const input of basePrices) await addPrice(tx, { ...input, variantId: created.id, reason: input.reason || "Initial product setup" }, userId);
  return created;
}

export async function createProduct(userId: string, input: ProductInput) {
  return prisma.$transaction(async (tx) => {
    const category = await tx.productCategory.findUnique({ where: { id: input.categoryId } });
    if (!category?.active) throw new InventoryError("CATEGORY_UNAVAILABLE", "Select an active product category.");
    if (input.brandId) { const brand = await tx.brand.findUnique({ where: { id: input.brandId } }); if (!brand?.active) throw new InventoryError("BRAND_UNAVAILABLE", "Select an active brand."); }
    const slug = input.slug || slugify(input.nameEn);
    const product = await tx.product.create({ data: { nameEn: input.nameEn, nameFr: input.nameFr || null, slug, descriptionEn: input.descriptionEn || null, descriptionFr: input.descriptionFr || null, internalNotes: input.internalNotes || null, categoryId: input.categoryId, brandId: input.brandId || null, status: input.status, publication: "DRAFT", publiclyVisible: false, countryOfOrigin: input.countryOfOrigin || null, weightKg: input.weightKg ? new Prisma.Decimal(input.weightKg) : null, lengthCm: input.lengthCm ? new Prisma.Decimal(input.lengthCm) : null, widthCm: input.widthCm ? new Prisma.Decimal(input.widthCm) : null, heightCm: input.heightCm ? new Prisma.Decimal(input.heightCm) : null, taxClassification: input.taxClassification || null, createdById: userId, updatedById: userId } });
    const variants = [];
    for (const variant of input.variants) variants.push(await createVariant(tx, product.id, { ...variant, isDefault: input.variants.length === 1 || variant.isDefault }, userId));
    if (variants.length > 1 && variants.filter((variant) => variant.isDefault).length !== 1) throw new InventoryError("DEFAULT_VARIANT_REQUIRED", "Choose exactly one default sellable variant when a product has multiple variants.");
    return { ...product, variants };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function updateProduct(userId: string, id: string, input: z.infer<typeof productUpdateSchema>) {
  const current = await prisma.product.findUnique({ where: { id }, include: { variants: { where: { active: true }, select: { id: true } } } });
  if (!current) throw new InventoryError("PRODUCT_NOT_FOUND", "Product not found.", 404);
  if (input.categoryId) { const category = await prisma.productCategory.findUnique({ where: { id: input.categoryId }, select: { active: true } }); if (!category?.active) throw new InventoryError("CATEGORY_UNAVAILABLE", "Select an active product category."); }
  if (input.brandId) { const brand = await prisma.brand.findUnique({ where: { id: input.brandId }, select: { active: true } }); if (!brand?.active) throw new InventoryError("BRAND_UNAVAILABLE", "Select an active brand."); }
  if (input.status === "ACTIVE" && current.variants.length === 0) throw new InventoryError("SELLABLE_VARIANT_REQUIRED", "Add a sellable variant before activating this product.");
  const shouldPublish = input.publication === "PUBLISHED";
  if (shouldPublish && ((input.status ?? current.status) !== "ACTIVE" || current.variants.length === 0 || !(input.publiclyVisible ?? current.publiclyVisible))) throw new InventoryError("PUBLICATION_REQUIREMENTS", "A product must be active, have a sellable variant and be publicly visible before publication.");
  return prisma.product.update({ where: { id }, data: { nameEn: input.nameEn, nameFr: input.nameFr, slug: input.slug ? slugify(input.slug) : undefined, descriptionEn: input.descriptionEn, descriptionFr: input.descriptionFr, internalNotes: input.internalNotes, categoryId: input.categoryId, brandId: input.brandId, status: input.status, publication: input.publication, publiclyVisible: input.publiclyVisible, publicPriceEnabled: input.publicPriceEnabled, publicAvailabilityEnabled: input.publicAvailabilityEnabled, countryOfOrigin: input.countryOfOrigin, taxClassification: input.taxClassification, weightKg: input.weightKg !== undefined ? (input.weightKg ? new Prisma.Decimal(input.weightKg) : null) : undefined, lengthCm: input.lengthCm !== undefined ? (input.lengthCm ? new Prisma.Decimal(input.lengthCm) : null) : undefined, widthCm: input.widthCm !== undefined ? (input.widthCm ? new Prisma.Decimal(input.widthCm) : null) : undefined, heightCm: input.heightCm !== undefined ? (input.heightCm ? new Prisma.Decimal(input.heightCm) : null) : undefined, updatedById: userId } });
}

export async function saveCategory(input: z.infer<typeof categorySchema>, id?: string) {
  const { parentId, ...data } = input;
  if (parentId) {
    let ancestorId: string | null = parentId; let depth = 0;
    while (ancestorId && depth++ < 100) {
      if (ancestorId === id) throw new InventoryError("CATEGORY_PARENT_CYCLE", "A category cannot be placed beneath one of its descendants.");
      const ancestor: { parentId: string | null } | null = await prisma.productCategory.findUnique({ where: { id: ancestorId }, select: { parentId: true } });
      if (!ancestor) throw new InventoryError("CATEGORY_PARENT_NOT_FOUND", "Parent category not found.", 404);
      ancestorId = ancestor.parentId;
    }
  }
  if (id) return prisma.productCategory.update({ where: { id }, data: { ...data, parentId } });
  return prisma.productCategory.create({ data: { ...data, parentId } });
}

export async function saveBrand(input: z.infer<typeof brandSchema>, id?: string) {
  const normalizedName = input.name.normalize("NFKC").trim().toLocaleLowerCase("en");
  if (id) return prisma.brand.update({ where: { id }, data: { name: input.name.trim(), normalizedName, slug: input.slug || slugify(input.name), description: input.description, active: input.active } });
  return prisma.brand.create({ data: { name: input.name.trim(), normalizedName, slug: input.slug || slugify(input.name), description: input.description, active: input.active } });
}

export async function setPrice(userId: string, raw: unknown) {
  const input = priceUpdateSchema.parse(raw);
  const value = await prisma.$transaction((tx) => addPrice(tx, input, userId), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return { id: value.id, amount: value.amount.toString(), currency: value.currency, type: value.type, effectiveFrom: value.effectiveFrom, expiresAt: value.expiresAt };
}

export async function archiveProduct(userId: string, id: string) {
  const history = await prisma.stockMovement.count({ where: { variant: { productId: id } } });
  const remaining = await prisma.inventoryBalance.aggregate({ where: { variant: { productId: id } }, _sum: { onHandQuantity: true } });
  if (remaining._sum.onHandQuantity?.gt(0)) throw new InventoryError("PRODUCT_HAS_STOCK", "Move or dispose of all remaining stock before archiving this product.", 409);
  await prisma.product.update({ where: { id }, data: { status: "ARCHIVED", publication: "ARCHIVED", publiclyVisible: false, updatedById: userId } });
  return { archived: true, historicalMovements: history };
}

export async function addVariantToProduct(productId: string, raw: unknown, userId: string) {
  const input = variantCreateSchema.parse(raw);
  const product = await prisma.product.findUnique({ where: { id: productId }, include: { variants: { select: { isDefault: true } } } });
  if (!product || product.status === "ARCHIVED") throw new InventoryError("PRODUCT_NOT_FOUND", "Active product not found.", 404);
  if (input.isDefault && product.variants.some((variant) => variant.isDefault)) throw new InventoryError("DEFAULT_VARIANT_EXISTS", "This product already has a default sellable variant.", 409);
  const isDefault = input.isDefault || product.variants.length === 0;
  return prisma.$transaction((tx) => createVariant(tx, productId, { ...input, isDefault }, userId), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function updateVariant(id: string, raw: unknown) {
  const input = variantUpdateSchema.parse(raw);
  const variant = await prisma.productVariant.findUnique({ where: { id }, include: { balances: true } });
  if (!variant) throw new InventoryError("VARIANT_NOT_FOUND", "Product variant not found.", 404);
  const hasMovements = await prisma.stockMovement.count({ where: { variantId: id } });
  const unitChanged = input.baseUnitCode && input.baseUnitCode.toLowerCase() !== (await prisma.measurementUnit.findUniqueOrThrow({ where: { id: variant.baseUnitId }, select: { code: true } })).code;
  if (unitChanged && hasMovements > 0) throw new InventoryError("BASE_UNIT_LOCKED", "The base unit cannot change after stock movements exist.", 409);
  const trackingChanged = (input.countable !== undefined && input.countable !== variant.countable) || (input.trackBatch !== undefined && input.trackBatch !== variant.trackBatch) || (input.trackExpiry !== undefined && input.trackExpiry !== variant.trackExpiry);
  if (trackingChanged && hasMovements > 0) throw new InventoryError("TRACKING_LOCKED", "Inventory tracking rules cannot change after stock movements exist.", 409);
  if (input.active === false && variant.balances.some((balance) => balance.onHandQuantity.gt(0))) throw new InventoryError("VARIANT_HAS_STOCK", "A variant with on-hand stock cannot be deactivated.", 409);
  const nextBatch = input.trackBatch ?? variant.trackBatch; const nextExpiry = input.trackExpiry ?? variant.trackExpiry;
  if (nextExpiry && !nextBatch) throw new InventoryError("EXPIRY_REQUIRES_BATCH", "Expiry tracking requires batch tracking.");
  const baseUnit = input.baseUnitCode ? await prisma.measurementUnit.findUnique({ where: { code: input.baseUnitCode.toLowerCase() } }) : null;
  if (input.baseUnitCode && !baseUnit?.active) throw new InventoryError("UNIT_NOT_FOUND", "Select an active base measurement unit.", 404);
  return prisma.productVariant.update({ where: { id }, data: { nameEn: input.nameEn, nameFr: input.nameFr, sku: input.sku, barcode: input.barcode, attributes: input.attributes === null ? Prisma.JsonNull : input.attributes, baseUnitId: baseUnit?.id, countable: input.countable, trackBatch: input.trackBatch, trackExpiry: input.trackExpiry, minimumStock: input.minimumStock ? new Prisma.Decimal(input.minimumStock) : undefined, minimumSellingQuantity: input.minimumSellingQuantity ? new Prisma.Decimal(input.minimumSellingQuantity) : undefined, active: input.active } });
}

export async function addPackaging(variantId: string, raw: unknown) {
  const input = packagingUpdateSchema.parse(raw);
  const variant = await prisma.productVariant.findUnique({ where: { id: variantId }, select: { countable: true, active: true } });
  if (!variant?.active) throw new InventoryError("VARIANT_NOT_FOUND", "Active product variant not found.", 404);
  const unit = await prisma.measurementUnit.findUnique({ where: { code: input.unitCode.toLowerCase() } });
  if (!unit?.active) throw new InventoryError("UNIT_NOT_FOUND", "Select an active measurement unit.", 404);
  const factor = new Prisma.Decimal(input.unitsPerPackage);
  if (!factor.gt(0) || (variant.countable && !factor.isInteger())) throw new InventoryError("INVALID_CONVERSION", "Countable products require a positive whole-number packaging conversion.");
  return prisma.productPackaging.create({ data: { variantId, unitId: unit.id, nameEn: input.nameEn, nameFr: input.nameFr, unitsPerPackage: factor, barcode: input.barcode || null } });
}

export async function updatePackaging(id: string, raw: unknown) {
  const input = packagingUpdateSchema.parse(raw);
  const packaging = await prisma.productPackaging.findUnique({ where: { id }, include: { variant: true } });
  if (!packaging) throw new InventoryError("PACKAGING_NOT_FOUND", "Packaging option not found.", 404);
  const factor = new Prisma.Decimal(input.unitsPerPackage);
  if (!factor.gt(0) || (packaging.variant.countable && !factor.isInteger())) throw new InventoryError("INVALID_CONVERSION", "Countable products require a positive whole-number packaging conversion.");
  if (!factor.equals(packaging.unitsPerPackage)) {
    const [movements, adjustments, transfers] = await Promise.all([prisma.stockMovement.count({ where: { packagingId: id } }), prisma.stockAdjustmentItem.count({ where: { packagingId: id } }), prisma.stockTransferItem.count({ where: { packagingId: id } })]);
    if (movements + adjustments + transfers > 0) throw new InventoryError("CONVERSION_LOCKED", "A packaging conversion used by a stock transaction cannot be changed. Add a new packaging option instead.", 409);
  }
  const unit = await prisma.measurementUnit.findUnique({ where: { code: input.unitCode.toLowerCase() } });
  if (!unit?.active) throw new InventoryError("UNIT_NOT_FOUND", "Select an active measurement unit.", 404);
  return prisma.productPackaging.update({ where: { id }, data: { unitId: unit.id, nameEn: input.nameEn, nameFr: input.nameFr, unitsPerPackage: factor, barcode: input.barcode || null, active: input.active } });
}

export async function saveMeasurementUnit(input: z.infer<typeof measurementUnitSchema>, id?: string) {
  if (id) return prisma.measurementUnit.update({ where: { id }, data: input });
  return prisma.measurementUnit.create({ data: input });
}
