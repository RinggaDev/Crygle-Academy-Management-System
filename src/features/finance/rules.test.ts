import { describe, expect, it } from "vitest";
import {
  computeAllTimeSummary,
  computeMonthlySummary,
  isMonthLockedPure,
  jakartaMonthFromTimestamp,
  validateExpenseCategoryInput,
  validateExpenseInput,
} from "./rules";

describe("Finance & month-lock pure rules (FIN-1..FIN-7, T8-1..T8-2)", () => {
  it("T8-1 computes monthly summary excluding voided payments and cancelled expenses", () => {
    const bills = [
      { month: "2026-11-01", amount: 500_000, balance: 100_000 },
      { month: "2026-10-01", amount: 400_000, balance: 0 },
    ];
    const payments = [
      // Paid in Nov for Oct bill -> counts in Nov received!
      { amount: 400_000, paidOn: "2026-11-02", voidedAt: null },
      // Paid in Nov, later voided -> excluded!
      { amount: 250_000, paidOn: "2026-11-05", voidedAt: "2026-11-06T00:00:00Z" },
      // Paid in Oct -> contributes to Nov openingCash
      { amount: 300_000, paidOn: "2026-10-20", voidedAt: null },
    ];
    const expenses = [
      {
        amount: 200_000,
        spentOn: "2026-11-10",
        categoryName: "Honor mentor",
        cancelledAt: null,
      },
      {
        amount: 50_000,
        spentOn: "2026-11-12",
        categoryName: "Operasional",
        cancelledAt: null,
      },
      // Cancelled -> excluded!
      {
        amount: 999_000,
        spentOn: "2026-11-15",
        categoryName: "Lainnya",
        cancelledAt: "2026-11-16T00:00:00Z",
      },
      // Oct expense -> reduces Nov openingCash
      {
        amount: 100_000,
        spentOn: "2026-10-25",
        categoryName: "Operasional",
        cancelledAt: null,
      },
    ];

    const summary = computeMonthlySummary({
      month: "2026-11",
      bills,
      payments,
      expenses,
      openingBalance: { effectiveMonth: "2026-10-01", openingCash: 3_400_000 },
    });

    expect(summary.billed).toBe(500_000);
    expect(summary.unpaid).toBe(100_000);
    expect(summary.received).toBe(400_000);
    expect(summary.expensesTotal).toBe(250_000);
    expect(summary.mentorHonor).toBe(200_000);
    expect(summary.netCash).toBe(150_000);
    // openingCash = 3,400,000 + (300,000 - 100,000) = 3,600,000
    expect(summary.openingCash).toBe(3_600_000);
    expect(summary.closingCash).toBe(3_750_000);

    const allTime = computeAllTimeSummary({
      bills,
      payments,
      expenses,
      openingBalance: { effectiveMonth: "2026-10-01", openingCash: 3_400_000 },
    });
    expect(allTime.received).toBe(700_000);
    expect(allTime.expensesTotal).toBe(350_000);
    expect(allTime.netCash).toBe(350_000);
    expect(allTime.closingCash).toBe(3_750_000);
  });

  it("FIN-1 refuses duplicate category names ignoring case and validates expense amounts", () => {
    expect(
      validateExpenseCategoryInput("  internet ", ["Honor mentor", "Internet"])
        .ok
    ).toBe(false);
    expect(validateExpenseCategoryInput("Peralatan", ["Honor mentor"]).ok).toBe(
      true
    );

    expect(
      validateExpenseInput({
        name: "Beli Spidol",
        categoryId: "cat-1",
        amount: 0,
        spentOn: "2026-11-10",
      }).ok
    ).toBe(false);
    expect(
      validateExpenseInput({
        name: "Beli Spidol",
        categoryId: "cat-1",
        amount: 15_000.5,
        spentOn: "2026-11-10",
      }).ok
    ).toBe(false);
    expect(
      validateExpenseInput({
        name: "Beli Spidol",
        categoryId: "cat-1",
        amount: 15_000,
        spentOn: "2026-11-10",
        requireReason: true,
        reason: "",
      }).ok
    ).toBe(false);
  });

  it("T8-2 checks month lock and Asia/Jakarta month boundaries", () => {
    // 2026-11-30T17:30:00Z is 2026-12-01 00:30 WIB
    expect(jakartaMonthFromTimestamp("2026-11-30T17:30:00Z")).toBe("2026-12");
    expect(isMonthLockedPure("2026-11", "2026-12", [])).toBe(true);
    expect(isMonthLockedPure("2026-11", "2026-12", ["2026-11"])).toBe(false);
    expect(isMonthLockedPure("2026-12", "2026-12", [])).toBe(false);
  });
});
