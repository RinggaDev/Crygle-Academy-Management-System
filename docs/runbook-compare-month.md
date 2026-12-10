# Month Comparison Runbook — Spreadsheet vs Crygle Academy

Use this guide when comparing one past/closed month from the legacy spreadsheet against Crygle Academy (`/dashboard/finance` and `/dashboard/payments`).

## 1. Exact definitions in Crygle Academy

| Metric | System source & rule | Common reason for spreadsheet difference |
| --- | --- | --- |
| **Billed (`Total tagihan`)** | `SUM(bills.amount)` where `bills.month = YYYY-MM-01` (includes `Reguler` + `Saldo awal` if in that month). | Spreadsheet omitted dropped/unbilled students or edited a bill without updating the sheet. |
| **Received (`Pendapatan diterima`)** | `SUM(payments.amount)` where `payments.voided_at IS NULL` and `payments.paid_on` is in `YYYY-MM` (WIB). | **Payment date vs invoice month:** a payment received on `2026-11-03` for an October bill counts in **November** `received`, not October. Voided payments are excluded. |
| **Unpaid (`Sisa tagihan`)** | `SUM(GREATEST(0, bill_balances.balance))` for `bills.month = YYYY-MM-01`. | Partial payments or voided mistakes reopen `balance`. |
| **Expenses (`Total pengeluaran`)** | `SUM(expenses.amount)` where `expenses.cancelled_at IS NULL` and `expenses.spent_on` is in `YYYY-MM`. | Cancelled expenses are excluded; spreadsheet may still show struck-through/deleted rows. |
| **Honor mentor** | Active expenses in `YYYY-MM` with category `Honor mentor`. | Category spelling or expense moved to another month's `spent_on`. |
| **Net cash (`Hasil bersih kas`)** | `received - expenses_total` for `YYYY-MM`. | Cash surplus for the month (not accrual profit). |

---

## 2. Worked example (Fake Data — Oktober 2026)

Suppose the legacy October 2026 spreadsheet shows:
- Spreadsheet Billed: `Rp 4.000.000` (10 fake students @ Rp 400.000)
- Spreadsheet Checklist Paid ("Lunas"): `Rp 3.600.000` (9 students checked)
- Spreadsheet Expenses: `Rp 1.500.000` (`Rp 1.000.000` Honor mentor + `Rp 500.000` Operasional, plus `Rp 200.000` duplicate entry later cancelled)

In Crygle Academy for `2026-10` (`/dashboard/finance?month=2026-10`):
- **Total tagihan (`billed`)**: `Rp 4.000.000` (matches spreadsheet)
- **Pendapatan diterima (`received`)**: `Rp 3.200.000`
  - Why `Rp 400.000` lower? Student #9 transferred on `2026-11-02`, so `paid_on` is in November (`2026-11`). That `Rp 400.000` appears in November `received`, while October `unpaid` for Student #9's October bill becomes `Rp 0` once paid.
- **Total pengeluaran (`expenses_total`)**: `Rp 1.500.000`
  - Why not `Rp 1.700.000`? The `Rp 200.000` duplicate was cancelled (`cancelled_at IS NOT NULL`) with reason `"Duplikat"`, so it remains visible with badge `Dibatalkan` but is excluded from totals.
- **Hasil bersih kas (`net_cash`)**: `Rp 3.200.000 - Rp 1.500.000 = Rp 1.700.000`.

## 3. Resolution steps if numbers still differ

1. Open `/dashboard/payments?month=YYYY-MM` and check `voided` payments (`Koreksi`) and `paid_on` dates.
2. Open `/dashboard/finance?month=YYYY-MM` and filter `Dibatalkan` expenses to verify exclusions.
3. Open `/dashboard/audit` filtered by the month to inspect `bill.edit_amount`, `payment.void`, and `expense.*` reasons.
4. Once reconciled, open `/dashboard/exports?month=YYYY-MM` and click **Bekukan ringkasan bulan** to lock the historical snapshot.
