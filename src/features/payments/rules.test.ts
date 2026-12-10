import { describe, expect, it } from "vitest";
import {
  buildInvoiceMessage,
  buildInvoiceModel,
  buildInvoiceNumber,
  buildReminderMessage,
  buildWhatsappUrl,
  checkOpeningBillsReconciliation,
  defaultDueDateForMonth,
  deriveBillStatus,
  isEnrollmentEligibleForMonthlyBill,
  isMonthLocked,
  isValidInvoiceNumber,
  monthInputToDate,
  normalizeWhatsAppNumber,
  terbilang,
  validateChangeBillAmountInput,
  validateOpeningBalanceInput,
  validateOpeningBillInput,
  validatePaymentWindowInput,
  validateRecordPaymentInput,
  validateVoidPaymentInput,
} from "./rules";

const BILL_ID = "b5000000-0000-4000-8000-000000000001";
const PAYMENT_ID = "a5000000-0000-4000-8000-000000000001";
const REQUEST_ID = "c5000000-0000-4000-8000-000000000001";
const GROUP_ID = "30000000-0000-4000-8000-000000000001";
const ENROLLMENT_ID = "60000000-0000-4000-8000-000000000004";

describe("payments & billing business rules", () => {
  it("PAY-2 checks monthly bill eligibility and INV-YYYYMM-<8 chars> format", () => {
    expect(
      isEnrollmentEligibleForMonthlyBill(
        {
          status: "active",
          classGroupId: GROUP_ID,
          monthlyFee: 450000,
          startMonth: "2026-11-01",
        },
        "2026-12"
      )
    ).toBe(true);

    // Skips no fee, pending, inactive, or future-start
    expect(
      isEnrollmentEligibleForMonthlyBill(
        {
          status: "active",
          classGroupId: GROUP_ID,
          monthlyFee: 0,
          startMonth: "2026-11-01",
        },
        "2026-12"
      )
    ).toBe(false);
    expect(
      isEnrollmentEligibleForMonthlyBill(
        {
          status: "pending",
          classGroupId: GROUP_ID,
          monthlyFee: 450000,
          startMonth: "2026-11-01",
        },
        "2026-12"
      )
    ).toBe(false);
    expect(
      isEnrollmentEligibleForMonthlyBill(
        {
          status: "graduated",
          classGroupId: GROUP_ID,
          monthlyFee: 450000,
          startMonth: "2026-11-01",
        },
        "2026-12"
      )
    ).toBe(false);
    expect(
      isEnrollmentEligibleForMonthlyBill(
        {
          status: "active",
          classGroupId: GROUP_ID,
          monthlyFee: 450000,
          startMonth: "2027-01-01",
        },
        "2026-12"
      )
    ).toBe(false);

    const inv = buildInvoiceNumber("2026-12", ENROLLMENT_ID, false);
    expect(inv).toBe("INV-202612-60000000");
    expect(isValidInvoiceNumber(inv)).toBe(true);
    expect(defaultDueDateForMonth("2026-12")).toBe("2026-12-28");
    expect(monthInputToDate("2026-12")).toBe("2026-12-01");
  });

  it("PAY-4 validates payment window date order and derives bill status", () => {
    const bad = validatePaymentWindowInput({
      classGroupId: GROUP_ID,
      month: "2026-12",
      windowStart: "2026-12-15",
      windowEnd: "2026-12-10",
    });
    expect(bad.ok).toBe(false);

    const good = validatePaymentWindowInput({
      classGroupId: GROUP_ID,
      month: "2026-12",
      windowStart: "2026-12-28",
      windowEnd: "2027-01-03",
    });
    expect(good.ok).toBe(true);

    expect(deriveBillStatus(400000, 0)).toBe("unpaid");
    expect(deriveBillStatus(400000, 150000)).toBe("partial");
    expect(deriveBillStatus(400000, 400000)).toBe("paid");
  });

  it("T11 checks opening bills reconciliation against expected cutover unpaid total", () => {
    const matched = checkOpeningBillsReconciliation(
      [{ amount: 5_000_000 }, { amount: 10_450_000 }],
      15_450_000
    );
    expect(matched.isMatched).toBe(true);
    expect(matched.difference).toBe(0);

    const mismatched = checkOpeningBillsReconciliation(
      [{ amount: 5_000_000 }],
      15_450_000
    );
    expect(mismatched.isMatched).toBe(false);
    expect(mismatched.difference).toBe(-10_450_000);
  });

  it("PAY-5 / PAY-6 / PAY-10 validates payment amount, overpayment, and Asia/Jakarta month lock", () => {
    const overpay = validateRecordPaymentInput(
      {
        billId: BILL_ID,
        amount: 250000,
        paidOn: "2026-12-07",
        method: "Transfer bank",
        requestId: REQUEST_ID,
      },
      {
        remainingBalance: 200000,
        nowIso: "2026-12-07T10:00:00Z",
      }
    );
    expect(overpay.ok).toBe(false);

    const lockedMonth = validateRecordPaymentInput(
      {
        billId: BILL_ID,
        amount: 100000,
        paidOn: "2026-11-15",
        requestId: REQUEST_ID,
      },
      {
        remainingBalance: 200000,
        nowIso: "2026-12-07T10:00:00Z",
      }
    );
    expect(lockedMonth.ok).toBe(false);

    // Reopened month allows recording payment
    const reopened = validateRecordPaymentInput(
      {
        billId: BILL_ID,
        amount: 100000,
        paidOn: "2026-11-15",
        requestId: REQUEST_ID,
      },
      {
        remainingBalance: 200000,
        nowIso: "2026-12-07T10:00:00Z",
        reopenedMonths: ["2026-11"],
      }
    );
    expect(reopened.ok).toBe(true);

    // 23:30 UTC on 2026-11-30 is 2026-12-01 06:30 WIB -> 2026-11 is locked!
    expect(isMonthLocked("2026-11", "2026-11-30T23:30:00Z")).toBe(true);
    expect(isMonthLocked("2026-12", "2026-11-30T23:30:00Z")).toBe(false);
  });

  it("PAY-8 / PAY-9 / PAY-11 validates void reason, bill amount edit >= paid, and cutover opening inputs", () => {
    expect(
      validateVoidPaymentInput({ paymentId: PAYMENT_ID, reason: "   " }).ok
    ).toBe(false);
    expect(
      validateVoidPaymentInput({
        paymentId: PAYMENT_ID,
        reason: "Salah nominal transfer",
      }).ok
    ).toBe(true);

    expect(
      validateChangeBillAmountInput(
        {
          billId: BILL_ID,
          newAmount: 150000,
          reason: "Penyesuaian",
          updateMonthlyFee: true,
        },
        { paidAmount: 200000, billMonth: "2026-12", nowIso: "2026-12-07T00:00:00Z" }
      ).ok
    ).toBe(false);

    expect(
      validateChangeBillAmountInput(
        {
          billId: BILL_ID,
          newAmount: 350000,
          reason: "Penyesuaian tarif",
          updateMonthlyFee: true,
        },
        { paidAmount: 200000, billMonth: "2026-12", nowIso: "2026-12-07T00:00:00Z" }
      ).ok
    ).toBe(true);

    expect(
      validateOpeningBalanceInput({
        effectiveMonth: "2026-12",
        openingCash: 3_400_000,
      }).ok
    ).toBe(true);

    expect(
      validateOpeningBillInput({
        enrollmentId: ENROLLMENT_ID,
        cutoverMonth: "2026-12",
        amount: 450_000,
      }).ok
    ).toBe(true);
  });

  it("T5-4 / PAY-12 blocks invoice model until fully paid and computes terbilang & WIB settled time", () => {
    expect(() =>
      buildInvoiceModel({
        billId: BILL_ID,
        invoiceNumber: "INV-202612-60000000",
        studentName: "Citra Wijaya",
        guardianName: "Hadi Wijaya",
        programName: "UI/UX Design",
        classGroupName: "UI/UX Evening B",
        month: "2026-12-01",
        amount: 450000,
        paidAmount: 200000,
        isOpening: false,
        createdAt: "2026-12-01T02:00:00Z",
        settledAt: null,
        paymentDates: ["2026-12-02"],
        paymentMethods: ["Transfer bank"],
        settings: {},
      })
    ).toThrow(/lunas/i);

    const model = buildInvoiceModel({
      billId: BILL_ID,
      invoiceNumber: "INV-202612-60000000",
      studentName: "Citra Wijaya",
      guardianName: "Hadi Wijaya",
      programName: "UI/UX Design",
      classGroupName: "UI/UX Evening B",
      month: "2026-12-01",
      amount: 450000,
      paidAmount: 450000,
      isOpening: false,
      createdAt: "2026-12-01T02:00:00Z",
      settledAt: "2026-12-03T14:44:55Z",
      paymentDates: ["2026-12-02", "2026-12-03"],
      paymentMethods: ["Transfer bank", "QRIS"],
      settings: {
        courseName: "Crygle Academy",
        phone: "085283812211",
      },
    });

    expect(model.settledLabel).toBe("3 Desember 2026 pukul 21:44:55 WIB");
    expect(model.words).toBe("Empat Ratus Lima Puluh Ribu Rupiah");
    expect(terbilang(0)).toBe("Nol Rupiah");
    expect(terbilang(1_115_000)).toBe(
      "Satu Juta Seratus Lima Belas Ribu Rupiah"
    );
  });

  it("T5-5 / PAY-13 cleans guardian WhatsApp numbers and builds encoded wa.me URLs for reminder & invoice", () => {
    expect(normalizeWhatsAppNumber("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsAppNumber("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizeWhatsAppNumber("81234567890")).toBe("6281234567890");
    expect(normalizeWhatsAppNumber("6281234567890")).toBe("6281234567890");
    expect(normalizeWhatsAppNumber("0812")).toBe("");

    const reminder = buildReminderMessage({
      invoiceNumber: "INV-202612-60000000",
      studentName: "Citra Wijaya",
      month: "2026-12-01",
      amount: 450000,
      paidAmount: 150000,
      paymentStart: "2026-12-05",
      paymentEnd: "2026-12-10",
    });
    expect(reminder).toContain("INV-202612-60000000");
    expect(reminder).toContain("Citra Wijaya");
    expect(reminder).toContain("Desember 2026");
    expect(reminder).toContain("300.000");
    expect(reminder).toContain("5–10 Desember 2026");

    const url = buildWhatsappUrl("0812-3456-7890", reminder);
    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://wa.me");
    expect(parsed.pathname).toBe("/6281234567890");
    expect(parsed.searchParams.get("text")).toBe(reminder);

    const invMsg = buildInvoiceMessage({
      invoiceNumber: "INV-202612-60000000",
      studentName: "Citra Wijaya",
      month: "2026-12-01",
      amount: 450000,
    });
    expect(invMsg).toContain("LUNAS");
    expect(invMsg).toContain("INV-202612-60000000");
    expect(buildWhatsappUrl("invalid", invMsg)).toBe("");
  });
});
