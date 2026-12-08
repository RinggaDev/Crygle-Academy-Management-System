import type { SessionMode } from "@/features/admissions/constants";

export type { SessionMode };

export type SessionState = "scheduled" | "cancelled";

export const SESSION_STATE_LABELS: Record<SessionState, string> = {
  scheduled: "Terjadwal",
  cancelled: "Dibatalkan",
};

export const WEEKDAY_OPTIONS: readonly { value: number; shortLabel: string; label: string }[] = [
  { value: 1, shortLabel: "Sen", label: "Senin" },
  { value: 2, shortLabel: "Sel", label: "Selasa" },
  { value: 3, shortLabel: "Rab", label: "Rabu" },
  { value: 4, shortLabel: "Kam", label: "Kamis" },
  { value: 5, shortLabel: "Jum", label: "Jumat" },
  { value: 6, shortLabel: "Sab", label: "Sabtu" },
  { value: 0, shortLabel: "Min", label: "Minggu" },
];
