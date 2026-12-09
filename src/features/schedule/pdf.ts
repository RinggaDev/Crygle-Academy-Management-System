import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ScheduleSessionRow } from "./queries";

export interface SchedulePdfSection {
  classGroupId: string;
  classGroupName: string;
  programName: string;
  mentorName: string;
  paymentWindowLabel: string | null;
  sessions: ScheduleSessionRow[];
}

export interface SchedulePdfModel {
  month: string; // YYYY-MM
  periodLabel: string;
  selectionLabel: string;
  companyName: string;
  companyAddress: string;
  sections: SchedulePdfSection[];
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

export async function generateSchedulePdfBytes(
  model: SchedulePdfModel
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const blue = rgb(0.1373, 0.3725, 0.6118);
  const ink = rgb(0.16, 0.18, 0.22);
  const muted = rgb(0.45, 0.47, 0.52);
  const border = rgb(0.84, 0.87, 0.91);

  let page = doc.addPage([595, 842]);
  let y = 785;

  const drawHeader = () => {
    page.drawText(sanitizePdfText(model.companyName), {
      x: 44,
      y: 788,
      size: 18,
      font: fontBold,
      color: blue,
    });
    page.drawText(sanitizePdfText(model.companyAddress), {
      x: 44,
      y: 772,
      size: 8.5,
      font: fontRegular,
      color: muted,
    });
    page.drawText(
      sanitizePdfText(`JADWAL KELAS - ${model.periodLabel}`),
      {
        x: 44,
        y: 744,
        size: 12,
        font: fontBold,
        color: ink,
      }
    );
    page.drawText(
      sanitizePdfText(
        `Seluruh waktu dalam WIB | Filter: ${model.selectionLabel}`
      ),
      {
        x: 44,
        y: 728,
        size: 8.5,
        font: fontRegular,
        color: muted,
      }
    );
    y = 702;
  };

  drawHeader();

  if (model.sections.length === 0) {
    page.drawText("Belum ada jadwal kelas pada pilihan ini.", {
      x: 44,
      y,
      size: 10,
      font: fontRegular,
      color: muted,
    });
    return doc.save();
  }

  for (const section of model.sections) {
    if (y < 120) {
      page = doc.addPage([595, 842]);
      drawHeader();
    }

    page.drawText(
      sanitizePdfText(`${section.classGroupName} (${section.programName})`),
      {
        x: 44,
        y,
        size: 11,
        font: fontBold,
        color: blue,
      }
    );
    y -= 14;

    page.drawText(
      sanitizePdfText(
        `Mentor: ${section.mentorName}${
          section.paymentWindowLabel
            ? ` | Jadwal pembayaran: ${section.paymentWindowLabel}`
            : ""
        }`
      ),
      {
        x: 44,
        y,
        size: 8.5,
        font: fontRegular,
        color: muted,
      }
    );
    y -= 16;

    if (section.sessions.length === 0) {
      page.drawText("Belum ada jadwal pertemuan pada periode ini.", {
        x: 44,
        y,
        size: 8.5,
        font: fontRegular,
        color: muted,
      });
      y -= 18;
      continue;
    }

    for (const s of section.sessions) {
      if (y < 60) {
        page = doc.addPage([595, 842]);
        drawHeader();
      }
      page.drawRectangle({
        x: 44,
        y: y - 4,
        width: 507,
        height: 18,
        borderColor: border,
        borderWidth: 0.4,
      });
      const modeText = s.mode === "online" ? "Online" : "Offline";
      const statusText = s.state === "cancelled" ? "Dibatalkan" : "Terjadwal";
      const roomText = s.room ? ` (${s.room})` : "";
      page.drawText(sanitizePdfText(s.sessionDate), {
        x: 50,
        y: y + 2,
        size: 8.5,
        font: fontBold,
        color: ink,
      });
      page.drawText(sanitizePdfText(`${s.startTime}-${s.endTime} WIB`), {
        x: 130,
        y: y + 2,
        size: 8.5,
        font: fontRegular,
        color: ink,
      });
      page.drawText(sanitizePdfText(`${modeText}${roomText}`).slice(0, 42), {
        x: 240,
        y: y + 2,
        size: 8.5,
        font: fontRegular,
        color: ink,
      });
      page.drawText(sanitizePdfText(statusText), {
        x: 485,
        y: y + 2,
        size: 8.5,
        font: fontBold,
        color: s.state === "cancelled" ? rgb(0.7, 0.28, 0.32) : blue,
      });
      y -= 19;
    }

    y -= 12;
  }

  return doc.save();
}
