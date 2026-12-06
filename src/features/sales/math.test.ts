import { describe, expect, it } from "vitest";
import { calculateCommercialLine, calculateCommercialTotals } from "./math";

describe("commercial document calculations", () => {
  it("uses decimal arithmetic and rounds tax to currency precision", () => {
    const line = calculateCommercialLine("2", "100.01", "7.5");
    expect(line.subtotal.toFixed(2)).toBe("200.02");
    expect(line.tax.toFixed(2)).toBe("15.00");
    expect(line.total.toFixed(2)).toBe("215.02");
  });
  it("sums already-rounded line values without introducing a browser total", () => {
    const totals = calculateCommercialTotals([{ subtotal: "10.01", tax: "0.75" }, { subtotal: "20.02", tax: "1.50" }]);
    expect(totals.subtotal.toFixed(2)).toBe("30.03");
    expect(totals.tax.toFixed(2)).toBe("2.25");
    expect(totals.total.toFixed(2)).toBe("32.28");
  });
  it("rejects invalid quantities, negative prices and rates outside the configured range", () => {
    expect(() => calculateCommercialLine("0", "4")).toThrow("INVALID_COMMERCIAL_LINE");
    expect(() => calculateCommercialLine("1", "-1")).toThrow("INVALID_COMMERCIAL_LINE");
    expect(() => calculateCommercialLine("1", "1", "100.01")).toThrow("INVALID_COMMERCIAL_LINE");
  });
});
