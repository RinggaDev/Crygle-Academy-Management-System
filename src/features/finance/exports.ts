import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { AttendanceRecapRow } from "@/features/teaching/rules";
import { formatRupiah, type MonthlySummaryNumbers } from "./rules";

export interface MonthlyExportPayload {
  month: string; // YYYY-MM
  periodLabel: string;
  companyName: string;
  companyAddress: string;
  founderName: string;
  isFrozen: boolean;
  registrationsCount: number;
  summary: MonthlySummaryNumbers;
  payments: {
    invoiceNumber: string;
    studentName: string;
    classGroupName: string;
    paidOn: string;
    amount: number;
    method: string;
  }[];
  expenses: {
    spentOn: string;
    name: string;
    categoryName: string;
    amount: number;
  }[];
  bills: {
    invoiceNumber: string;
    studentName: string;
    classGroupName: string;
    billType: string;
    amount: number;
    paidAmount: number;
    balance: number;
    status: string;
  }[];
}

function sanitizePdfText(value: string): string {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[—–]/g, "-")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function buildMonthlyReportPdfBytes(
  data: MonthlyExportPayload
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const blue = rgb(0.1373, 0.3725, 0.6118);
  const ink = rgb(0.16, 0.18, 0.22);
  const muted = rgb(0.45, 0.47, 0.52);
  const border = rgb(0.84, 0.87, 0.91);

  page.drawText(sanitizePdfText(data.companyName), {
    x: 44,
    y: 785,
    size: 18,
    font: fontBold,
    color: blue,
  });
  page.drawText(sanitizePdfText(data.companyAddress), {
    x: 44,
    y: 768,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });

  page.drawText(
    sanitizePdfText(`LAPORAN KEUANGAN BULANAN - ${data.periodLabel}`),
    {
      x: 44,
      y: 738,
      size: 12,
      font: fontBold,
      color: ink,
    }
  );
  page.drawText(
    sanitizePdfText(
      `Status ringkasan: ${data.isFrozen ? "Dibekukan (Permanen)" : "Live"} | Pendaftaran baru: ${data.registrationsCount}`
    ),
    {
      x: 44,
      y: 722,
      size: 9,
      font: fontRegular,
      color: muted,
    }
  );

  let y = 696;
  const rows: [string, string][] = [
    ["Total tagihan bulan ini (Billed)", formatRupiah(data.summary.billed)],
    ["Sisa tagihan (Unpaid)", formatRupiah(data.summary.unpaid)],
    ["Pendapatan diterima (Received)", formatRupiah(data.summary.received)],
    ["Honor mentor", formatRupiah(data.summary.mentorHonor)],
    ["Total pengeluaran aktif", formatRupiah(data.summary.expensesTotal)],
    ["Hasil bersih kas (Net cash)", formatRupiah(data.summary.netCash)],
    ["Saldo awal bulan", formatRupiah(data.summary.openingCash)],
    ["Saldo akhir bulan", formatRupiah(data.summary.closingCash)],
  ];

  for (const [label, value] of rows) {
    page.drawRectangle({
      x: 44,
      y: y - 4,
      width: 507,
      height: 20,
      borderColor: border,
      borderWidth: 0.5,
    });
    page.drawText(sanitizePdfText(label), {
      x: 52,
      y: y + 2,
      size: 9.5,
      font: fontRegular,
      color: ink,
    });
    const valClean = sanitizePdfText(value);
    const valW = fontBold.widthOfTextAtSize(valClean, 9.5);
    page.drawText(valClean, {
      x: 543 - valW,
      y: y + 2,
      size: 9.5,
      font: fontBold,
      color: ink,
    });
    y -= 22;
  }

  y -= 16;
  page.drawText(
    sanitizePdfText(`Rincian Pengeluaran Aktif (${data.expenses.length} item)`),
    {
      x: 44,
      y,
      size: 10.5,
      font: fontBold,
      color: blue,
    }
  );
  y -= 18;

  for (const exp of data.expenses.slice(0, 18)) {
    const line = `${exp.spentOn} | ${exp.categoryName} | ${exp.name}`;
    page.drawText(sanitizePdfText(line).slice(0, 68), {
      x: 44,
      y,
      size: 8.5,
      font: fontRegular,
      color: ink,
    });
    const amt = sanitizePdfText(formatRupiah(exp.amount));
    const amtW = fontRegular.widthOfTextAtSize(amt, 8.5);
    page.drawText(amt, {
      x: 545 - amtW,
      y,
      size: 8.5,
      font: fontRegular,
      color: ink,
    });
    y -= 14;
    if (y < 60) break;
  }

  page.drawText(
    sanitizePdfText(`Disiapkan untuk Founder: ${data.founderName}`),
    {
      x: 44,
      y: 34,
      size: 8,
      font: fontRegular,
      color: muted,
    }
  );

  return doc.save();
}

export async function buildMonthlyReportXlsxBuffer(
  data: MonthlyExportPayload
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = data.companyName;

  // Sheet 1: Ringkasan
  const sSummary = wb.addWorksheet("Ringkasan");
  sSummary.columns = [
    { header: "Komponen", key: "label", width: 34 },
    { header: "Nilai", key: "value", width: 24 },
  ];
  sSummary.addRows([
    { label: "Periode", value: data.month },
    { label: "Status", value: data.isFrozen ? "Dibekukan" : "Live" },
    { label: "Pendaftaran baru", value: data.registrationsCount },
    { label: "Total tagihan (Billed)", value: data.summary.billed },
    { label: "Sisa tagihan (Unpaid)", value: data.summary.unpaid },
    { label: "Pendapatan diterima (Received)", value: data.summary.received },
    { label: "Honor mentor", value: data.summary.mentorHonor },
    { label: "Total pengeluaran", value: data.summary.expensesTotal },
    { label: "Hasil bersih kas (Net cash)", value: data.summary.netCash },
    { label: "Saldo awal", value: data.summary.openingCash },
    { label: "Saldo akhir", value: data.summary.closingCash },
  ]);

  // Sheet 2: Pembayaran
  const sPay = wb.addWorksheet("Pembayaran");
  sPay.columns = [
    { header: "Nomor Invoice", key: "invoiceNumber", width: 22 },
    { header: "Siswa", key: "studentName", width: 26 },
    { header: "Kelompok Kelas", key: "classGroupName", width: 22 },
    { header: "Tanggal Bayar", key: "paidOn", width: 14 },
    { header: "Metode", key: "method", width: 16 },
    { header: "Nominal", key: "amount", width: 16 },
  ];
  sPay.addRows(data.payments);

  // Sheet 3: Pengeluaran
  const sExp = wb.addWorksheet("Pengeluaran");
  sExp.columns = [
    { header: "Tanggal", key: "spentOn", width: 14 },
    { header: "Kategori", key: "categoryName", width: 18 },
    { header: "Keterangan", key: "name", width: 34 },
    { header: "Nominal", key: "amount", width: 16 },
  ];
  sExp.addRows(data.expenses);

  // Sheet 4: Tagihan
  const sBills = wb.addWorksheet("Tagihan");
  sBills.columns = [
    { header: "Nomor Invoice", key: "invoiceNumber", width: 22 },
    { header: "Siswa", key: "studentName", width: 26 },
    { header: "Kelompok Kelas", key: "classGroupName", width: 22 },
    { header: "Jenis", key: "billType", width: 14 },
    { header: "Nominal", key: "amount", width: 15 },
    { header: "Dibayar", key: "paidAmount", width: 15 },
    { header: "Sisa", key: "balance", width: 15 },
    { header: "Status", key: "status", width: 14 },
  ];
  sBills.addRows(data.bills);

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

function escapeCsvCell(v: string | number): string {
  const s = String(v).replace(/^[=+@-]/, "'$&").replaceAll('"', '""');
  return `"${s}"`;
}

export function buildAttendanceRecapCsv(
  rows: readonly AttendanceRecapRow[]
): string {
  const header = [
    "Nama",
    "Kelompok kelas",
    "Hadir",
    "Izin",
    "Sakit",
    "Alfa",
    "Pertemuan tercatat",
    "Persentase hadir",
    "Pantauan",
  ];
  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.studentName,
        r.classGroupName,
        r.present,
        r.excused,
        r.sick,
        r.absent,
        r.total,
        `${r.percentage}%`,
        r.concern ? "Perlu perhatian" : "Terpantau",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];
  return `\ufeff${lines.join("\r\n")}`;
}
