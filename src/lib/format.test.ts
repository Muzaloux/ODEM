import { describe, expect, it } from "vitest";
describe("business locale formatting",()=>{
  it("formats XAF with a locale-aware currency formatter",()=>{
    const result=new Intl.NumberFormat("fr-CM",{style:"currency",currency:"XAF",maximumFractionDigits:0}).format(12500);
    expect(result).toContain("12");
    expect(result).toContain("500");
  });
});
