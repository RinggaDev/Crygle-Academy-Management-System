import {
  ENROLLMENT_STATUS_LABELS,
  PROGRAMS,
  type EnrollmentStatus,
  type ProgramName,
} from "@/features/admissions/constants";
import {
  MAX_FEE_RUPIAH,
  cleanPhone,
  isValidPhone,
  monthInputToFirstOfMonthDate,
  normalizeText,
} from "@/features/admissions/rules";

export {
  ENROLLMENT_STATUS_LABELS,
  MAX_FEE_RUPIAH,
  PROGRAMS,
  cleanPhone,
  isValidPhone,
  monthInputToFirstOfMonthDate,
  normalizeText,
  type EnrollmentStatus,
  type ProgramName,
};

export type EnrollmentSource = "registration" | "manual" | "import";

export const ALL_ENROLLMENT_STATUSES: readonly EnrollmentStatus[] = [
  "pending",
  "active",
  "rejected",
  "graduated",
  "stopped",
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const ALLOWED_STATUS_TRANSITIONS: Record<
  EnrollmentStatus,
  readonly EnrollmentStatus[]
> = {
  pending: ["active", "rejected"],
  active: ["graduated", "stopped"],
  rejected: [],
  graduated: [],
  stopped: [],
};

export function isEnrollmentStatus(value: unknown): value is EnrollmentStatus {
  return (
    value === "pending" ||
    value === "active" ||
    value === "rejected" ||
    value === "graduated" ||
    value === "stopped"
  );
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const dt = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return false;
  }
  return dt.toISOString().slice(0, 10) === value;
}

export function canTransitionEnrollmentStatus(
  fromStatus: EnrollmentStatus | null,
  toStatus: EnrollmentStatus
): boolean {
  if (!fromStatus || fromStatus === toStatus) {
    return true;
  }
  return ALLOWED_STATUS_TRANSITIONS[fromStatus].includes(toStatus);
}

export function getAllowedNextStatuses(
  currentStatus: EnrollmentStatus | null
): EnrollmentStatus[] {
  if (!currentStatus) {
    return [...ALL_ENROLLMENT_STATUSES];
  }
  return [currentStatus, ...ALLOWED_STATUS_TRANSITIONS[currentStatus]];
}

export function isTerminalEnrollmentStatus(status: EnrollmentStatus): boolean {
  return status === "rejected" || status === "graduated" || status === "stopped";
}

export function resolveDefaultFinishDate(input: {
  previousStatus: EnrollmentStatus | null;
  nextStatus: EnrollmentStatus;
  previousFinishedOn: string | null;
  providedFinishedOn?: string | null;
  today: string;
}): string | null {
  const provided = String(input.providedFinishedOn ?? "").trim();
  if (provided) {
    return provided;
  }

  if (!isTerminalEnrollmentStatus(input.nextStatus)) {
    return null;
  }

  if (input.previousFinishedOn) {
    return input.previousFinishedOn;
  }

  if (input.previousStatus !== input.nextStatus) {
    return input.today;
  }

  return null;
}

export function isEnrollmentNeedingReview(input: {
  status: EnrollmentStatus;
  monthlyFee: number;
  classGroupId: string | null;
}): boolean {
  return (
    input.status === "active" &&
    (input.monthlyFee === 0 || !input.classGroupId)
  );
}

export function hasEnrollmentParticipated(
  historyToStatuses: readonly EnrollmentStatus[],
  currentStatus?: EnrollmentStatus
): boolean {
  if (currentStatus === "active" || currentStatus === "graduated") {
    return true;
  }
  return historyToStatuses.some(
    (status) => status === "active" || status === "graduated"
  );
}

export function hasDuplicateNameInClassGroup(
  candidate: {
    enrollmentId?: string | null;
    fullName: string;
    classGroupId: string | null;
  },
  existingEnrollments: readonly {
    enrollmentId: string;
    fullName: string;
    classGroupId: string | null;
  }[]
): boolean {
  const groupId = String(candidate.classGroupId ?? "").trim();
  const normalizedCandidate = normalizeText(candidate.fullName);
  if (!groupId || !normalizedCandidate) {
    return false;
  }

  return existingEnrollments.some(
    (item) =>
      item.classGroupId === groupId &&
      item.enrollmentId !== candidate.enrollmentId &&
      normalizeText(item.fullName) === normalizedCandidate
  );
}

export interface DurationEnrollmentInput {
  status: EnrollmentStatus;
  startMonth: string; // YYYY-MM or YYYY-MM-DD
  courseStartedOn: string | null;
  finishedOn: string | null;
  hasParticipated: boolean;
}

/**
 * Pure duration calculation matching SPEC.md section 2 ("Duration shown in the list")
 * and reference/prototype/crygle-academy/app/student-lifecycle.ts.
 * Always pass `today` (YYYY-MM-DD in Asia/Jakarta) from the caller.
 */
export function formatEnrollmentDuration(
  enrollment: DurationEnrollmentInput,
  today: string
): string {
  if (
    enrollment.status === "pending" ||
    (enrollment.status === "rejected" &&
      !enrollment.hasParticipated &&
      !enrollment.courseStartedOn)
  ) {
    return "Belum mengikuti kelas";
  }

  const stopped = isTerminalEnrollmentStatus(enrollment.status);
  const endDate = enrollment.finishedOn || (stopped ? "" : today);
  if (!endDate) {
    return "Tanggal selesai belum diisi";
  }

  if (!enrollment.courseStartedOn) {
    const ym = String(enrollment.startMonth ?? "").trim().slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) {
      return "Tanggal mulai belum diisi";
    }
    const endYm = endDate.slice(0, 7);
    if (endYm < ym) {
      return "Tanggal selesai mendahului tanggal mulai";
    }
    const startYear = Number(ym.slice(0, 4));
    const startMonth = Number(ym.slice(5, 7));
    const endYear = Number(endYm.slice(0, 4));
    const endMonth = Number(endYm.slice(5, 7));
    const months = (endYear - startYear) * 12 + (endMonth - startMonth) + 1;
    return `${Math.max(0, months)} bulan kalender (berdasarkan bulan mulai)`;
  }

  const startDate = enrollment.courseStartedOn;
  if (endDate < startDate) {
    return "Tanggal selesai mendahului tanggal mulai";
  }

  const start = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  let months =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth());

  const anniversary = (offsetMonths: number) => {
    const first = new Date(
      Date.UTC(
        start.getUTCFullYear(),
        start.getUTCMonth() + offsetMonths,
        1,
        12
      )
    );
    const lastDay = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0, 12)
    ).getUTCDate();
    return new Date(
      Date.UTC(
        first.getUTCFullYear(),
        first.getUTCMonth(),
        Math.min(start.getUTCDate(), lastDay),
        12
      )
    );
  };

  if (anniversary(months) > end) {
    months -= 1;
  }

  const days = Math.round(
    (end.getTime() - anniversary(months).getTime()) / 86_400_000
  );

  return `${months} bulan${days ? ` ${days} hari` : ""}`;
}

export interface ExistingEnrollmentContext {
  enrollmentId: string;
  source: EnrollmentSource;
  status: EnrollmentStatus;
  monthlyFee: number;
  classGroupId: string | null;
  finishedOn: string | null;
}

export interface ValidatedStudentEnrollmentInput {
  enrollmentId: string | null;
  fullName: string;
  guardianName: string;
  phone: string;
  grade: string | null;
  programId: string | null;
  classGroupId: string | null;
  monthlyFee: number;
  startMonth: string;
  startMonthDate: string;
  status: EnrollmentStatus;
  registeredOn: string | null;
  courseStartedOn: string | null;
  finishedOn: string | null;
}

function parseWholeRupiah(raw: unknown): number | null {
  if (raw === "" || raw === null || raw === undefined) {
    return 0;
  }
  const parsed =
    typeof raw === "number"
      ? raw
      : /^-?\d+$/.test(String(raw).trim())
        ? Number(String(raw).trim())
        : Number.NaN;

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 0 ||
    parsed > MAX_FEE_RUPIAH
  ) {
    return null;
  }
  return parsed;
}

function parseOptionalDate(
  raw: unknown,
  fieldLabel: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (!isValidIsoDate(trimmed)) {
    return { ok: false, error: `${fieldLabel} tidak valid.` };
  }
  return { ok: true, value: trimmed };
}

export function validateStudentEnrollmentInput(
  raw: {
    enrollmentId?: unknown;
    fullName: unknown;
    guardianName: unknown;
    phone: unknown;
    grade?: unknown;
    programId?: unknown;
    classGroupId?: unknown;
    monthlyFee?: unknown;
    startMonth?: unknown;
    status: unknown;
    registeredOn?: unknown;
    courseStartedOn?: unknown;
    finishedOn?: unknown;
  },
  options: {
    today: string;
    existing?: ExistingEnrollmentContext | null;
  }
):
  | { ok: true; data: ValidatedStudentEnrollmentInput }
  | { ok: false; error: string } {
  const existing = options.existing ?? null;
  const rawEnrollmentId = String(raw.enrollmentId ?? "").trim();
  const enrollmentId = rawEnrollmentId || existing?.enrollmentId || null;

  if (enrollmentId && !UUID_REGEX.test(enrollmentId)) {
    return { ok: false, error: "ID data keikutsertaan siswa tidak valid." };
  }

  const fullName = String(raw.fullName ?? "").trim();
  if (!fullName) {
    return { ok: false, error: "Nama lengkap siswa wajib diisi." };
  }
  if (fullName.length > 200) {
    return { ok: false, error: "Nama lengkap siswa maksimal 200 karakter." };
  }

  const guardianName = String(raw.guardianName ?? "").trim();
  if (!guardianName) {
    return { ok: false, error: "Nama wali wajib diisi." };
  }
  if (guardianName.length > 200) {
    return { ok: false, error: "Nama wali maksimal 200 karakter." };
  }

  const phone = cleanPhone(String(raw.phone ?? ""));
  if (!isValidPhone(phone)) {
    return {
      ok: false,
      error: "Nomor WhatsApp harus berisi 9 sampai 15 angka.",
    };
  }

  const gradeRaw = String(raw.grade ?? "").trim();
  if (gradeRaw.length > 100) {
    return { ok: false, error: "Kelas / sekolah maksimal 100 karakter." };
  }
  const grade = gradeRaw || null;

  if (!isEnrollmentStatus(raw.status)) {
    return { ok: false, error: "Status keikutsertaan siswa tidak valid." };
  }
  const status = raw.status;

  if (existing && !canTransitionEnrollmentStatus(existing.status, status)) {
    return {
      ok: false,
      error: `Perubahan status dari ${ENROLLMENT_STATUS_LABELS[existing.status]} ke ${ENROLLMENT_STATUS_LABELS[status]} tidak diizinkan.`,
    };
  }

  const classGroupRaw = String(raw.classGroupId ?? "").trim();
  if (classGroupRaw && !UUID_REGEX.test(classGroupRaw)) {
    return { ok: false, error: "Kelompok kelas yang dipilih tidak valid." };
  }
  const classGroupId = classGroupRaw || null;

  const programRaw = String(raw.programId ?? "").trim();
  if (programRaw && !UUID_REGEX.test(programRaw)) {
    return { ok: false, error: "Program yang dipilih tidak valid." };
  }
  const programId = programRaw || null;

  if (!classGroupId && !programId && !existing) {
    return {
      ok: false,
      error: "Pilih program atau kelompok kelas terlebih dahulu.",
    };
  }

  const monthlyFee = parseWholeRupiah(raw.monthlyFee);
  if (monthlyFee === null) {
    return {
      ok: false,
      error:
        "Biaya bulanan harus berupa rupiah bulat dari 0 sampai Rp 1.000.000.000.",
    };
  }

  const startMonthRaw =
    String(raw.startMonth ?? "").trim() || options.today.slice(0, 7);
  const startMonthDate = monthInputToFirstOfMonthDate(startMonthRaw);
  if (!startMonthDate) {
    return {
      ok: false,
      error: "Bulan mulai wajib diisi dengan format YYYY-MM.",
    };
  }

  // STU-3: Aktif requires classGroupId and monthlyFee > 0, except an unreviewed imported active enrollment.
  const isUnreviewedImportedActive =
    existing !== null &&
    existing.source === "import" &&
    existing.status === "active" &&
    (existing.monthlyFee === 0 || !existing.classGroupId);

  if (status === "active" && !isUnreviewedImportedActive) {
    if (!classGroupId) {
      return {
        ok: false,
        error: "Pilih kelompok kelas terlebih dahulu untuk status Aktif.",
      };
    }
    if (monthlyFee <= 0) {
      return {
        ok: false,
        error: "Biaya bulanan untuk status Aktif harus lebih dari 0.",
      };
    }
  }

  const registeredRes = parseOptionalDate(
    raw.registeredOn,
    "Tanggal pendaftaran"
  );
  if (!registeredRes.ok) return registeredRes;

  const startedRes = parseOptionalDate(
    raw.courseStartedOn,
    "Tanggal mulai mengikuti kelas"
  );
  if (!startedRes.ok) return startedRes;

  const finishedRes = parseOptionalDate(raw.finishedOn, "Tanggal selesai");
  if (!finishedRes.ok) return finishedRes;

  const isHistoricalImportedGraduated =
    existing !== null &&
    existing.source === "import" &&
    existing.status === "graduated" &&
    status === "graduated";

  let finishedOn: string | null = finishedRes.value;

  if (status === "graduated") {
    if (!isHistoricalImportedGraduated) {
      if (!classGroupId) {
        return {
          ok: false,
          error: "Pilih kelompok kelas untuk siswa berstatus Lulus.",
        };
      }
      if (!finishedOn) {
        return {
          ok: false,
          error: "Isi tanggal selesai untuk siswa berstatus Lulus.",
        };
      }
    }
  } else if (status === "rejected" || status === "stopped") {
    finishedOn = resolveDefaultFinishDate({
      previousStatus: existing?.status ?? null,
      nextStatus: status,
      previousFinishedOn: existing?.finishedOn ?? null,
      providedFinishedOn: finishedOn,
      today: options.today,
    });
  }

  // STU-8: Date order checks.
  const registeredOn = registeredRes.value;
  const courseStartedOn = startedRes.value;

  if (courseStartedOn && registeredOn && courseStartedOn < registeredOn) {
    return {
      ok: false,
      error: "Tanggal mulai kelas tidak boleh mendahului tanggal pendaftaran.",
    };
  }

  if (finishedOn && courseStartedOn && finishedOn < courseStartedOn) {
    return {
      ok: false,
      error: "Tanggal selesai tidak boleh mendahului tanggal mulai kelas.",
    };
  }

  if (finishedOn && registeredOn && finishedOn < registeredOn) {
    return {
      ok: false,
      error: "Tanggal selesai tidak boleh mendahului tanggal pendaftaran.",
    };
  }

  return {
    ok: true,
    data: {
      enrollmentId,
      fullName,
      guardianName,
      phone,
      grade,
      programId,
      classGroupId,
      monthlyFee,
      startMonth: startMonthRaw,
      startMonthDate,
      status,
      registeredOn,
      courseStartedOn,
      finishedOn,
    },
  };
}

export interface ValidatedNeedsReviewFixInput {
  enrollmentId: string;
  classGroupId: string;
  monthlyFee: number;
}

export function validateNeedsReviewFixInput(raw: {
  enrollmentId: unknown;
  classGroupId: unknown;
  monthlyFee: unknown;
}):
  | { ok: true; data: ValidatedNeedsReviewFixInput }
  | { ok: false; error: string } {
  const enrollmentId = String(raw.enrollmentId ?? "").trim();
  if (!UUID_REGEX.test(enrollmentId)) {
    return { ok: false, error: "ID data keikutsertaan siswa tidak valid." };
  }

  const classGroupId = String(raw.classGroupId ?? "").trim();
  if (!classGroupId || !UUID_REGEX.test(classGroupId)) {
    return { ok: false, error: "Pilih kelompok kelas terlebih dahulu." };
  }

  const monthlyFee = parseWholeRupiah(raw.monthlyFee);
  if (monthlyFee === null || monthlyFee <= 0) {
    return {
      ok: false,
      error:
        "Biaya bulanan harus berupa rupiah bulat lebih dari 0 (maksimal Rp 1.000.000.000).",
    };
  }

  return {
    ok: true,
    data: {
      enrollmentId,
      classGroupId,
      monthlyFee,
    },
  };
}
