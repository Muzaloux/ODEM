import { Prisma } from "@/generated/prisma/client";
import { InventoryError } from "./errors";

export type DecimalInput = Prisma.Decimal | string | number;

export function decimal(value: DecimalInput, field = "quantity") {
  let parsed: Prisma.Decimal;
  try { parsed = new Prisma.Decimal(value); } catch { throw new InventoryError("INVALID_NUMBER", `${field} must be a valid decimal.`); }
  if (!parsed.isFinite()) throw new InventoryError("INVALID_NUMBER", `${field} must be a valid decimal.`);
  return parsed;
}
const minimum = (a: Prisma.Decimal, b: Prisma.Decimal) => a.lt(b) ? a : b;
const maximum = (a: Prisma.Decimal, b: Prisma.Decimal) => a.gt(b) ? a : b;

export function convertToBase(quantity: DecimalInput, factor: DecimalInput, countable: boolean) {
  const entered = decimal(quantity);
  const conversion = decimal(factor, "conversion factor");
  if (entered.lte(0)) throw new InventoryError("INVALID_QUANTITY", "Quantity must be greater than zero.");
  if (conversion.lte(0)) throw new InventoryError("INVALID_CONVERSION", "Conversion factor must be greater than zero.");
  const baseQuantity = entered.mul(conversion);
  if (countable && !baseQuantity.isInteger()) throw new InventoryError("FRACTIONAL_ITEM", "Countable products cannot have fractional base-unit quantities.");
  return { enteredQuantity: entered, conversionFactor: conversion, baseQuantity };
}

export function weightedAverageCost(existingQuantity: DecimalInput, existingCost: DecimalInput | null, receivedQuantity: DecimalInput, receivedCost: DecimalInput) {
  const parsedOldQuantity = decimal(existingQuantity);
  const oldQuantity = parsedOldQuantity.lt(0) ? new Prisma.Decimal(0) : parsedOldQuantity;
  const newQuantity = decimal(receivedQuantity);
  const oldCost = existingCost === null ? null : decimal(existingCost);
  const newCost = decimal(receivedCost, "purchase cost");
  if (newQuantity.lt(0) || newCost.lt(0)) throw new InventoryError("INVALID_COST", "Received quantity and purchase cost cannot be negative.");
  if (newQuantity.isZero()) return oldCost;
  if (oldQuantity.isZero() || oldCost === null) return newCost;
  return oldQuantity.mul(oldCost).add(newQuantity.mul(newCost)).div(oldQuantity.add(newQuantity));
}

export function priceMetrics(costValue: DecimalInput | null, sellingValue: DecimalInput | null) {
  if (costValue === null || sellingValue === null) return { grossProfit: null, grossMarginPercent: null, markupPercent: null, belowCost: false };
  const cost = decimal(costValue, "cost");
  const selling = decimal(sellingValue, "selling price");
  const profit = selling.sub(cost);
  return {
    grossProfit: profit,
    grossMarginPercent: selling.isZero() ? null : profit.div(selling).mul(100),
    markupPercent: cost.isZero() ? null : profit.div(cost).mul(100),
    belowCost: selling.lt(cost),
  };
}

export function valuationMetrics(onHandValue: DecimalInput, unvaluedValue: DecimalInput, averageUnitCostValue: DecimalInput | null, expiredValue: DecimalInput) {
  const zero = new Prisma.Decimal(0);
  const onHand = maximum(decimal(onHandValue), zero);
  const unvalued = minimum(maximum(decimal(unvaluedValue), zero), onHand);
  const expired = minimum(maximum(decimal(expiredValue), zero), onHand);
  const averageCost = averageUnitCostValue === null ? null : decimal(averageUnitCostValue);
  const valuedQuantity = onHand.sub(unvalued);
  const expiredValuedQuantity = minimum(expired, valuedQuantity);
  const sellableValuedQuantity = valuedQuantity.sub(expiredValuedQuantity);
  return {
    sellableValuedQuantity,
    expiredQuantity: expired,
    unvaluedQuantity: unvalued,
    sellableValue: averageCost === null ? null : sellableValuedQuantity.mul(averageCost),
    expiredValue: averageCost === null ? null : expiredValuedQuantity.mul(averageCost),
  };
}

export type BatchForAllocation = { id: string; remainingQuantity: DecimalInput; expiryDate: Date | null; receivedAt: Date; status: string };
export function allocateBatches(quantity: DecimalInput, batches: BatchForAllocation[], now = new Date()) {
  let needed = decimal(quantity);
  if (needed.lte(0)) throw new InventoryError("INVALID_QUANTITY", "Dispatch quantity must be greater than zero.");
  const eligible = batches.filter((batch) => batch.status === "ACTIVE" && decimal(batch.remainingQuantity).gt(0) && (!batch.expiryDate || batch.expiryDate > now));
  eligible.sort((a, b) => {
    if (a.expiryDate && b.expiryDate) return a.expiryDate.getTime() - b.expiryDate.getTime() || a.receivedAt.getTime() - b.receivedAt.getTime();
    if (a.expiryDate) return -1;
    if (b.expiryDate) return 1;
    return a.receivedAt.getTime() - b.receivedAt.getTime();
  });
  const allocation: { batchId: string; quantity: Prisma.Decimal }[] = [];
  for (const batch of eligible) {
    if (needed.isZero()) break;
    const available = decimal(batch.remainingQuantity);
    const allocated = available.lt(needed) ? available : needed;
    allocation.push({ batchId: batch.id, quantity: allocated });
    needed = needed.sub(allocated);
  }
  if (needed.gt(0)) throw new InventoryError("INSUFFICIENT_STOCK", "There is not enough unexpired batch stock for this dispatch.", 409);
  return allocation;
}

export function canonicalHash(value: unknown) {
  const stable = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(stable);
    if (input && typeof input === "object") return Object.fromEntries(Object.entries(input).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, stable(item)]));
    return input;
  };
  return JSON.stringify(stable(value));
}
