import { describe,expect,it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { agingBucket,allocateLandedCost,availableBalance,budgetVariance,invoiceOutstanding,summarizeCashFlow } from "./math";
const D=(v:string)=>new Prisma.Decimal(v);
describe("financial calculations",()=>{
 it("checks transfers including fees without currency mixing",()=>{expect(availableBalance("100000","80000","2000").remaining.toString()).toBe("18000");expect(availableBalance("100000","100000","1").canTransfer).toBe(false);});
 it("calculates payables from confirmed allocations only",()=>{const result=invoiceOutstanding("90000",[D("25000"),D("10000")]);expect(result.paid.toString()).toBe("35000");expect(result.outstanding.toString()).toBe("55000");expect(result.overpaid).toBe(false);});
 it("places invoices in deterministic due-date buckets",()=>{const now=new Date("2026-12-05T12:00:00Z");expect(agingBucket(null,now)).toBe("notDue");expect(agingBucket(new Date("2026-12-05T12:00:00Z"),now)).toBe("notDue");expect(agingBucket(new Date("2026-11-05T12:00:00Z"),now)).toBe("days1to30");expect(agingBucket(new Date("2026-08-01T12:00:00Z"),now)).toBe("over90");});
 it("allocates landed cost with exact currency rounding",()=>{const rows=allocateLandedCost("1000",[D("1"),D("2"),D("3")]);expect(rows.map(x=>x.toFixed(2))).toEqual(["166.67","333.33","500.00"]);expect(rows.reduce((s,x)=>s.add(x),D("0")).toFixed(2)).toBe("1000.00");});
 it("handles zero budget and reports currency-separated cash flows",()=>{expect(budgetVariance("0","10").utilizationPercent).toBeNull();const rows=summarizeCashFlow([{currency:"XAF",direction:1,amount:"150"},{currency:"XAF",direction:-1,amount:"25"},{currency:"EUR",direction:1,amount:"5"}]);expect(rows.find(x=>x.currency==="XAF")?.net.toString()).toBe("125");expect(rows.find(x=>x.currency==="EUR")?.outflow.toString()).toBe("0");});
});
