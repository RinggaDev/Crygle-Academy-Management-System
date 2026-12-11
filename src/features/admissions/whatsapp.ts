import { formatMonthLabelId } from "@/lib/dates";
import {
  buildWhatsappUrl,
  formatRupiah,
  normalizeWhatsAppNumber,
} from "@/features/payments/rules";

export interface ApprovedRegistrationWhatsappInput {
  guardianName: string;
  studentName: string;
  phone: string;
  programName: string;
  classGroupName: string;
  monthlyFee: number;
  startMonth: string; // YYYY-MM or YYYY-MM-DD
  courseName?: string;
}

export function isApprovedRegistrationReadyForWhatsapp(row: {
  status: string;
  enrollment: {
    classGroupId: string | null;
    classGroupName: string | null;
    monthlyFee: number;
    startMonth: string;
  } | null;
}): boolean {
  if (row.status !== "active" || !row.enrollment) {
    return false;
  }
  return Boolean(
    row.enrollment.classGroupId &&
      row.enrollment.classGroupName &&
      row.enrollment.monthlyFee > 0 &&
      row.enrollment.startMonth
  );
}

export function buildCourseTechnicalOverviewMessage(
  input: ApprovedRegistrationWhatsappInput
): string {
  const academy = input.courseName?.trim() || "Crygle Academy";
  const startLabel = formatMonthLabelId(input.startMonth.slice(0, 7));
  const feeLabel = formatRupiah(input.monthlyFee);

  return [
    `Halo Bapak/Ibu ${input.guardianName}, pendaftaran *${input.studentName}* di *${academy}* telah disetujui.`,
    "",
    "*Course Technical Overview:*",
    `- Program & Kelas: ${input.programName} (${input.classGroupName})`,
    `- Biaya bulanan: ${feeLabel}`,
    `- Tanggal / Bulan mulai: ${startLabel}`,
    "- Kebutuhan program & perangkat: Laptop/PC dengan koneksi internet stabil dan aplikasi pendukung sesuai program (panduan instalasi akan dibagikan sebelum sesi pertama).",
    "",
    `Terima kasih, tim ${academy}.`,
  ].join("\n");
}

export function buildApprovedRegistrationWhatsappUrl(
  input: ApprovedRegistrationWhatsappInput
): string {
  const normalized = normalizeWhatsAppNumber(input.phone);
  if (!normalized) {
    return "";
  }
  const message = buildCourseTechnicalOverviewMessage(input);
  return buildWhatsappUrl(normalized, message);
}
