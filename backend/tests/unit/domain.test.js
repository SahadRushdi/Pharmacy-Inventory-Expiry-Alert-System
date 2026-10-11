import { describe, it, expect } from "vitest";
import {
  allocate,
  businessDate,
  addDays,
  daysBetween,
  total,
  stockStatus,
  validDate,
} from "../../src/utils/domain.js";
import { medicine, receipt, sale } from "../../src/utils/validation.js";
import { csvCell, csvReport } from "../../src/modules/reports/csv.js";
import { loadEnv } from "../../src/config/env.js";
const batch = (
  id,
  quantity,
  expiryDate = "2026-11-01",
  receivedDate = "2026-01-01",
) => ({
  id,
  remainingQuantity: quantity,
  expiryDate,
  receivedDate,
  batchNumber: `B${id}`,
});
describe("FEFO", () => {
  it("allocates across batches in deterministic expiry, receipt, ID order", () => {
    const result = allocate(
      [
        batch("4", 20),
        batch("2", 5),
        batch("1", 0),
        batch("3", 2, "2026-10-30"),
      ],
      8,
      "2026-10-04",
    );
    expect(result.map((a) => [a.batchId, a.quantity])).toEqual([
      ["3", 2],
      ["2", 5],
      ["4", 1],
    ]);
  });
  it("uses receipt date before batch ID", () =>
    expect(
      allocate(
        [batch("1", 5, "2026-11-01", "2026-02-01"), batch("2", 5)],
        1,
        "2026-10-04",
      )[0].batchId,
    ).toBe("2"));
  it("rejects partial stock and excludes today, past and depleted batches", () =>
    expect(() =>
      allocate(
        [
          batch("1", 8, "2026-10-04"),
          batch("2", 10, "2026-10-03"),
          batch("3", 0),
          batch("4", 1),
        ],
        2,
        "2026-10-04",
      ),
    ).toThrow("Not enough"));
});
describe("dates, stock and money", () => {
  it("switches Colombo date at 18:30 UTC", () => {
    expect(businessDate("Asia/Colombo", new Date("2026-10-04T18:29:59Z"))).toBe(
      "2026-10-04",
    );
    expect(businessDate("Asia/Colombo", new Date("2026-10-04T18:30:00Z"))).toBe(
      "2026-10-05",
    );
  });
  it("uses calendar arithmetic and rejects invalid dates", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
      expect(validDate("2026-02-29")).toBe(false);
      expect(validDate("0000-01-01")).toBe(false);
    expect(validDate("2026-10")).toBe(false);
  });
  it("includes equality and zero in low stock", () => {
    expect(stockStatus(5, 5)).toBe("LOW_STOCK");
    expect(stockStatus(0, 0)).toBe("OUT_OF_STOCK");
    expect(stockStatus(6, 5)).toBe("IN_STOCK");
  });
  it("calculates exact decimal totals including large quantities", () => {
    expect(total("0.10", 3)).toBe("0.30");
    expect(total("99999999.99", 100000000)).toBe("9999999999000000.00");
  });
});
describe("validation and CSV", () => {
  it("rejects mass assignment, fractions, zero quantities and bad prices", () => {
    expect(sale.safeParse({ medicineId: "1", quantity: 1.5 }).success).toBe(
      false,
    );
    expect(
      sale.safeParse({ medicineId: "1", quantity: 1, cashierId: "1" }).success,
    ).toBe(false);
    expect(
      receipt.safeParse({
        batchNumber: "A",
        receivedDate: "2026-10-04",
        expiryDate: "2026-10",
        quantity: 0,
      }).success,
    ).toBe(false);
    expect(medicine.shape.sellingPrice.safeParse("0.001").success).toBe(false);
    expect(medicine.shape.sellingPrice.safeParse("0").success).toBe(false);
  });
  it("escapes quotes and neutralizes spreadsheet expressions", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell(" =1+2")).toBe('"\' =1+2"');
    expect(csvCell("\t@SUM(A1)")).toContain("'");
  });
  it("refuses oversized exports rather than silently truncating", () =>
    expect(() => csvReport({ data: [], meta: { total: 50001 } }, {})).toThrow(
      "50,000",
    ));
  it("rejects insecure production configuration", () =>
    expect(() => loadEnv({ NODE_ENV: "production" })).toThrow(
      "Invalid configuration",
    ));
});
