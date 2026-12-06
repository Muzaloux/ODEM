import { describe, expect, it } from "vitest";
import { allocateBatches, convertToBase, priceMetrics, valuationMetrics, weightedAverageCost } from "./math";

describe("packaging conversion", () => {
  it("converts cartons and individual cans to the single base stock balance", () => {
    const received = convertToBase("10", "24", true).baseQuantity;
    const dispatched = convertToBase("2", "24", true).baseQuantity.add(convertToBase("3", "1", true).baseQuantity);
    expect(received.toString()).toBe("240");
    expect(dispatched.toString()).toBe("51");
    expect(received.sub(dispatched).toString()).toBe("189");
  });
  it("rejects zero conversions and fractional countable quantities", () => {
    expect(() => convertToBase("1", "0", true)).toThrow();
    expect(() => convertToBase("0.5", "1", true)).toThrow();
    expect(convertToBase("0.5", "1", false).baseQuantity.toString()).toBe("0.5");
  });
});

describe("pricing and valuation math", () => {
  it("calculates weighted average cost using decimals", () => {
    expect(weightedAverageCost("10", "100", "10", "200")?.toFixed(2)).toBe("150.00");
  });
  it("does not invent values when cost is missing and separates expired stock", () => {
    expect(priceMetrics(null, "100").grossMarginPercent).toBeNull();
    const result = valuationMetrics("20", "4", "10", "3");
    expect(result.sellableValue?.toFixed(2)).toBe("130.00");
    expect(result.expiredValue?.toFixed(2)).toBe("30.00");
    expect(valuationMetrics("5", "5", null, "0").sellableValue).toBeNull();
  });
  it("calculates margins and safely handles zero selling price", () => {
    expect(priceMetrics("80", "100").grossMarginPercent?.toFixed(0)).toBe("20");
    expect(priceMetrics("80", "100").markupPercent?.toFixed(0)).toBe("25");
    expect(priceMetrics("80", "0").grossMarginPercent).toBeNull();
    expect(priceMetrics("0", "100").markupPercent).toBeNull();
  });
});

describe("batch allocation", () => {
  it("allocates earliest expiry first, with FIFO for batches lacking expiry", () => {
    const date = (day: number) => new Date(`2027-01-${String(day).padStart(2, "0")}T00:00:00Z`);
    const batches = [
      { id: "late", remainingQuantity: "8", expiryDate: date(30), receivedAt: date(1), status: "ACTIVE" },
      { id: "early", remainingQuantity: "4", expiryDate: date(10), receivedAt: date(2), status: "ACTIVE" },
      { id: "unknown", remainingQuantity: "10", expiryDate: null, receivedAt: date(3), status: "ACTIVE" },
      { id: "expired", remainingQuantity: "10", expiryDate: date(3), receivedAt: date(1), status: "ACTIVE" },
    ];
    const allocations = allocateBatches("7", batches, date(4));
    expect(allocations.map((a) => [a.batchId, a.quantity.toString()])).toEqual([["early", "4"], ["late", "3"]]);
  });
  it("rejects requests exceeding eligible batch stock", () => {
    expect(() => allocateBatches("3", [{ id: "one", remainingQuantity: "2", expiryDate: null, receivedAt: new Date(), status: "ACTIVE" }])).toThrow();
  });
});
