export const DEFAULT_EXPENSE_CATEGORIES = [
  "Honor mentor",
  "Operasional",
  "Lainnya",
] as const;

export const EXPENSE_STATUS_FILTERS = [
  { value: "all", label: "Semua" },
  { value: "active", label: "Aktif" },
  { value: "cancelled", label: "Dibatalkan" },
] as const;

export const EXPENSE_HISTORY_ACTION_LABELS: Record<
  "edit" | "cancel" | "restore",
  string
> = {
  edit: "Perubahan",
  cancel: "Pembatalan",
  restore: "Pemulihan",
};

export const MAX_EXPENSE_NAME_LENGTH = 200;
export const MAX_CATEGORY_NAME_LENGTH = 80;
export const MAX_FINANCE_REASON_LENGTH = 500;
export const MAX_EXPENSE_RUPIAH = 1_000_000_000;
