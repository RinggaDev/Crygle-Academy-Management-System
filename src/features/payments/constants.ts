export type BillStatus = "unpaid" | "partial" | "paid";

export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
  unpaid: "Belum bayar",
  partial: "Sebagian",
  paid: "Lunas",
};

export const BILL_STATUS_FILTERS: readonly {
  value: "all" | BillStatus;
  label: string;
}[] = [
  { value: "all", label: "Semua status" },
  { value: "unpaid", label: "Belum bayar" },
  { value: "partial", label: "Sebagian" },
  { value: "paid", label: "Lunas" },
];

export type BillTypeFilter = "all" | "regular" | "opening";

export const BILL_TYPE_FILTERS: readonly {
  value: BillTypeFilter;
  label: string;
}[] = [
  { value: "all", label: "Semua jenis" },
  { value: "regular", label: "Tagihan bulanan" },
  { value: "opening", label: "Saldo awal" },
];

export const PAYMENT_METHODS = [
  "Transfer bank",
  "QRIS",
  "Tunai",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
