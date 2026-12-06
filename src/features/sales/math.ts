import { Prisma } from "@/generated/prisma/client";

type Amount = string | number | Prisma.Decimal;
const decimal = (value: Amount) => new Prisma.Decimal(value);
export function calculateCommercialLine(quantityValue: Amount, unitPriceValue: Amount, taxRatePercentValue: Amount = 0) {
  const quantity = decimal(quantityValue); const unitPrice = decimal(unitPriceValue); const rate = decimal(taxRatePercentValue);
  if (!quantity.gt(0) || unitPrice.lt(0) || rate.lt(0) || rate.gt(100)) throw new Error("INVALID_COMMERCIAL_LINE");
  const subtotal = quantity.mul(unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const tax = subtotal.mul(rate).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  return { subtotal, tax, total: subtotal.add(tax) };
}

export function calculateCommercialTotals(lines: { subtotal: Amount; tax: Amount }[]) {
  const subtotal = lines.reduce((sum, line) => sum.add(decimal(line.subtotal)), new Prisma.Decimal(0)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const tax = lines.reduce((sum, line) => sum.add(decimal(line.tax)), new Prisma.Decimal(0)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  return { subtotal, tax, total: subtotal.add(tax) };
}
