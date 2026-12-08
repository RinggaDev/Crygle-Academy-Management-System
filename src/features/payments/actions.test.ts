import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/auth-guards";

const requireActionPermissionMock = vi.fn();
const requirePagePermissionMock = vi.fn();
const rpcMock = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  AuthorizationError,
  requireActionPermission: (...args: unknown[]) =>
    requireActionPermissionMock(...args),
  requirePagePermission: (...args: unknown[]) =>
    requirePagePermissionMock(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: rpcMock,
  }),
}));

import {
  changeBillAmountAction,
  generateMonthlyBillsAction,
  recordPaymentAction,
  upsertOpeningBalanceAction,
  upsertOpeningBillAction,
  upsertPaymentWindowAction,
  voidPaymentAction,
} from "./actions";
import { listPaymentsWorkspace } from "./queries";

const BILL_ID = "b5000000-0000-4000-8000-000000000001";
const PAYMENT_ID = "a5000000-0000-4000-8000-000000000001";
const GROUP_ID = "30000000-0000-4000-8000-000000000001";
const ENROLLMENT_ID = "60000000-0000-4000-8000-000000000004";

describe("Payments server actions, concurrency lock & role guards (T5-1, T5-2, T5-6)", () => {
  beforeEach(() => {
    requireActionPermissionMock.mockReset();
    requirePagePermissionMock.mockReset();
    rpcMock.mockReset();
  });

  it("T5-6 refuses Mentor on payments workspace and every money action on the server", async () => {
    const forbidden = new AuthorizationError(
      "Anda tidak memiliki izin untuk mengakses fitur ini.",
      "FORBIDDEN"
    );

    requirePagePermissionMock.mockRejectedValueOnce(forbidden);
    await expect(listPaymentsWorkspace({})).rejects.toThrowError(
      AuthorizationError
    );

    requireActionPermissionMock.mockRejectedValue(forbidden);

    const genFd = new FormData();
    genFd.set("month", "2026-12");
    expect((await generateMonthlyBillsAction({ ok: false, error: null }, genFd)).ok).toBe(false);

    const payFd = new FormData();
    payFd.set("billId", BILL_ID);
    payFd.set("amount", "100000");
    payFd.set("paidOn", "2026-12-07");
    payFd.set("requestId", "c5000000-0000-4000-8000-000000000001");
    expect((await recordPaymentAction({ ok: false, error: null }, payFd)).ok).toBe(false);

    const voidFd = new FormData();
    voidFd.set("paymentId", PAYMENT_ID);
    voidFd.set("reason", "Salah input");
    expect((await voidPaymentAction({ ok: false, error: null }, voidFd)).ok).toBe(false);

    const editFd = new FormData();
    editFd.set("billId", BILL_ID);
    editFd.set("newAmount", "400000");
    editFd.set("reason", "Penyesuaian");
    expect((await changeBillAmountAction({ ok: false, error: null }, editFd)).ok).toBe(false);

    const winFd = new FormData();
    winFd.set("classGroupId", GROUP_ID);
    winFd.set("month", "2026-12");
    winFd.set("windowStart", "2026-12-01");
    winFd.set("windowEnd", "2026-12-10");
    expect((await upsertPaymentWindowAction({ ok: false, error: null }, winFd)).ok).toBe(false);

    const cashFd = new FormData();
    cashFd.set("effectiveMonth", "2026-12");
    cashFd.set("openingCash", "3400000");
    expect((await upsertOpeningBalanceAction({ ok: false, error: null }, cashFd)).ok).toBe(false);

    const openBillFd = new FormData();
    openBillFd.set("enrollmentId", ENROLLMENT_ID);
    openBillFd.set("cutoverMonth", "2026-12");
    openBillFd.set("amount", "450000");
    expect((await upsertOpeningBillAction({ ok: false, error: null }, openBillFd)).ok).toBe(false);

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("T5-6 refuses Admin from voiding a payment or setting opening cash balance", async () => {
    requireActionPermissionMock.mockImplementation(async (action: string) => {
      if (action === "payments:void" || action === "finance:manage") {
        throw new AuthorizationError(
          "Anda tidak memiliki izin untuk mengakses fitur ini.",
          "FORBIDDEN"
        );
      }
      return { id: "u-admin", role: "admin" };
    });

    const voidFd = new FormData();
    voidFd.set("paymentId", PAYMENT_ID);
    voidFd.set("reason", "Koreksi");
    const voidRes = await voidPaymentAction({ ok: false, error: null }, voidFd);
    expect(voidRes.ok).toBe(false);
    expect(voidRes.error).toContain("tidak memiliki izin");

    const cashFd = new FormData();
    cashFd.set("effectiveMonth", "2026-12");
    cashFd.set("openingCash", "3400000");
    const cashRes = await upsertOpeningBalanceAction(
      { ok: false, error: null },
      cashFd
    );
    expect(cashRes.ok).toBe(false);
    expect(cashRes.error).toContain("tidak memiliki izin");

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("T5-1 & T5-2 two concurrent payments for one bill cannot overpay, and duplicate request_id saves once", async () => {
    requireActionPermissionMock.mockResolvedValue({
      id: "u-admin",
      role: "admin",
    });

    // Simulate Postgres row lock (`select ... for update`) on bill (amount 300,000)
    let lockedQueue = Promise.resolve();
    let paidAmount = 0;
    const seenRequests = new Set<string>();

    rpcMock.mockImplementation(
      (
        fnName: string,
        args: { p_amount: number; p_request_id: string }
      ) => {
        if (fnName !== "record_payment") return Promise.resolve({ data: null, error: null });

        const run = lockedQueue.then(async () => {
          if (seenRequests.has(args.p_request_id)) {
            return { data: { noop: true, paid_amount: paidAmount }, error: null };
          }
          if (args.p_amount > 300_000 - paidAmount) {
            return {
              data: null,
              error: { message: "Nominal pembayaran melebihi sisa tagihan." },
            };
          }
          seenRequests.add(args.p_request_id);
          paidAmount += args.p_amount;
          return { data: { noop: false, paid_amount: paidAmount }, error: null };
        });

        lockedQueue = run.then(
          () => undefined,
          () => undefined
        );
        return run;
      }
    );

    const fd1 = new FormData();
    fd1.set("billId", BILL_ID);
    fd1.set("amount", "200000");
    fd1.set("paidOn", "2026-12-07");
    fd1.set("requestId", "c5000000-0000-4000-8000-000000000011");

    const fd2 = new FormData();
    fd2.set("billId", BILL_ID);
    fd2.set("amount", "200000");
    fd2.set("paidOn", "2026-12-07");
    fd2.set("requestId", "c5000000-0000-4000-8000-000000000012");

    // Two concurrent payments of 200,000 against a 300,000 bill: first succeeds, second is refused
    const [r1, r2] = await Promise.all([
      recordPaymentAction({ ok: false, error: null }, fd1),
      recordPaymentAction({ ok: false, error: null }, fd2),
    ]);

    expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
    expect([r1.ok, r2.ok].filter((ok) => !ok)).toHaveLength(1);
    expect(paidAmount).toBe(200_000);

    // T5-2: Repeating fd1 with the same requestId returns noop without adding to paidAmount
    const retryRes = await recordPaymentAction({ ok: false, error: null }, fd1);
    expect(retryRes.ok).toBe(true);
    expect(retryRes.noop).toBe(true);
    expect(paidAmount).toBe(200_000);
  });
});
