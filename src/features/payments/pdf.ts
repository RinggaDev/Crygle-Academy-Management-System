import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { InvoiceModel } from "./rules";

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

function wrapText(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  size: number
): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && font.widthOfTextAtSize(next, size) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateInvoicePdfBytes(
  model: InvoiceModel
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4 portrait

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const blue = rgb(0.1373, 0.3725, 0.6118); // #235F9C
  const ink = rgb(0.18, 0.2, 0.24);
  const muted = rgb(0.45, 0.47, 0.52);
  const greenBg = rgb(0.9, 0.96, 0.92);
  const greenText = rgb(0.12, 0.45, 0.3);
  const panelBg = rgb(0.925, 0.955, 0.985);
  const border = rgb(0.84, 0.87, 0.91);

  const drawRight = (
    xRight: number,
    y: number,
    text: string,
    size: number,
    font = fontRegular,
    color = ink
  ) => {
    const clean = sanitizePdfText(text);
    const w = font.widthOfTextAtSize(clean, size);
    page.drawText(clean, { x: xRight - w, y, size, font, color });
  };

  // Header: Academy name & contact from app_settings
  page.drawText(sanitizePdfText(model.company.name), {
    x: 44,
    y: 778,
    size: 20,
    font: fontBold,
    color: blue,
  });

  drawRight(551, 792, model.company.name, 11, fontBold, blue);
  let hy = 776;
  for (const line of wrapText(model.company.address, 260, fontRegular, 8)) {
    drawRight(551, hy, line, 8, fontRegular, muted);
    hy -= 11;
  }
  drawRight(
    551,
    hy - 2,
    `${model.company.phone} | ${model.company.email}`,
    8,
    fontRegular,
    muted
  );

  // Title + LUNAS badge
  page.drawText("BUKTI PEMBAYARAN KURSUS", {
    x: 44,
    y: 716,
    size: 9,
    font: fontBold,
    color: blue,
  });
  page.drawText("Invoice pembayaran", {
    x: 44,
    y: 688,
    size: 23,
    font: fontBold,
    color: ink,
  });
  page.drawText(sanitizePdfText(model.invoiceNumber), {
    x: 44,
    y: 669,
    size: 10,
    font: fontRegular,
    color: muted,
  });

  page.drawRectangle({
    x: 466,
    y: 688,
    width: 85,
    height: 28,
    color: greenBg,
  });
  page.drawText("LUNAS", {
    x: 489,
    y: 698,
    size: 11,
    font: fontBold,
    color: greenText,
  });

  // Summary box
  page.drawRectangle({
    x: 44,
    y: 562,
    width: 507,
    height: 78,
    color: panelBg,
  });
  page.drawText("Total dibayarkan", {
    x: 58,
    y: 620,
    size: 9,
    font: fontRegular,
    color: muted,
  });
  page.drawText(sanitizePdfText(model.amountLabel), {
    x: 58,
    y: 586,
    size: 22,
    font: fontBold,
    color: blue,
  });

  page.drawText("Tanggal pelunasan", {
    x: 310,
    y: 620,
    size: 9,
    font: fontBold,
    color: blue,
  });
  let sy = 602;
  for (const line of wrapText(model.settledLabel, 225, fontBold, 10)) {
    page.drawText(line, {
      x: 310,
      y: sy,
      size: 10,
      font: fontBold,
      color: ink,
    });
    sy -= 13;
  }
  page.drawText("Waktu input pelunasan oleh admin", {
    x: 310,
    y: 572,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  // Participant & payment metadata columns
  const infoTop = 530;
  page.drawText("Data peserta", {
    x: 44,
    y: infoTop,
    size: 11,
    font: fontBold,
    color: blue,
  });
  page.drawText("Detail pembayaran", {
    x: 306,
    y: infoTop,
    size: 11,
    font: fontBold,
    color: blue,
  });

  const leftRows: [string, string][] = [
    ["Nama siswa", model.studentName],
    ["Wali siswa", model.guardianName],
    ["Program", model.programLabel],
    ["Periode", model.periodLabel],
  ];
  const rightRows: [string, string][] = [
    ["Nomor invoice", model.invoiceNumber],
    ["Tanggal tagihan", model.issuedLabel],
    ["Tanggal bayar", model.paymentDateLabel],
    ["Metode", model.methodsLabel],
  ];

  const drawMetaRows = (x: number, items: [string, string][]) => {
    let y = infoTop - 22;
    for (const [label, value] of items) {
      page.drawText(sanitizePdfText(label), {
        x,
        y,
        size: 8.5,
        font: fontRegular,
        color: muted,
      });
      const wrapped = wrapText(value, 148, fontBold, 9);
      wrapped.forEach((line, idx) => {
        page.drawText(line, {
          x: x + 92,
          y: y - idx * 12,
          size: 9,
          font: fontBold,
          color: ink,
        });
      });
      y -= Math.max(1, wrapped.length) * 12 + 7;
    }
    return y;
  };

  const leftBottom = drawMetaRows(44, leftRows);
  const rightBottom = drawMetaRows(306, rightRows);
  const tableTop = Math.min(leftBottom, rightBottom) - 18;

  // Rincian table
  page.drawText("Rincian pembayaran", {
    x: 44,
    y: tableTop + 14,
    size: 11,
    font: fontBold,
    color: blue,
  });
  page.drawRectangle({
    x: 44,
    y: tableTop - 24,
    width: 507,
    height: 24,
    color: blue,
  });
  page.drawText("Deskripsi", {
    x: 54,
    y: tableTop - 16,
    size: 9,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText("Jumlah", {
    x: 374,
    y: tableTop - 16,
    size: 9,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText("Total", {
    x: 500,
    y: tableTop - 16,
    size: 9,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  const descLines = wrapText(model.description, 300, fontRegular, 10);
  const rowHeight = Math.max(40, descLines.length * 14 + 18);
  descLines.forEach((line, idx) => {
    page.drawText(line, {
      x: 54,
      y: tableTop - 44 - idx * 14,
      size: 10,
      font: fontRegular,
      color: ink,
    });
  });
  page.drawText("1 bulan", {
    x: 374,
    y: tableTop - 44,
    size: 10,
    font: fontRegular,
    color: ink,
  });
  drawRight(541, tableTop - 44, model.amountLabel, 10, fontRegular, ink);

  let y = tableTop - 24 - rowHeight;
  page.drawLine({
    start: { x: 44, y },
    end: { x: 551, y },
    thickness: 0.6,
    color: border,
  });

  drawRight(428, y - 24, "Total dibayarkan", 11, fontBold, ink);
  drawRight(541, y - 24, model.amountLabel, 12, fontBold, blue);
  y -= 52;

  for (const line of wrapText(`Terbilang: ${model.words}`, 507, fontItalic, 9)) {
    page.drawText(line, {
      x: 44,
      y,
      size: 9,
      font: fontItalic,
      color: ink,
    });
    y -= 13;
  }

  y -= 16;
  page.drawLine({
    start: { x: 44, y },
    end: { x: 551, y },
    thickness: 0.6,
    color: border,
  });

  y -= 22;
  page.drawText("Catatan", {
    x: 44,
    y,
    size: 10,
    font: fontBold,
    color: blue,
  });
  y -= 16;

  const notes = [
    `Pembayaran telah dikonfirmasi dan tercatat lunas oleh ${model.company.name}.`,
    "Tanggal pembayaran mengikuti transaksi yang diinput admin. Waktu pencatatan lunas menunjukkan saat status tagihan menjadi lunas di sistem.",
    ...(model.settledAt
      ? []
      : ["Waktu input pelunasan untuk data ini tidak tersedia."]),
    `Untuk pertanyaan mengenai invoice, hubungi ${model.company.phone}.`,
  ];

  for (const note of notes) {
    for (const line of wrapText(note, 507, fontRegular, 9)) {
      page.drawText(line, {
        x: 44,
        y,
        size: 9,
        font: fontRegular,
        color: muted,
      });
      y -= 13;
    }
    y -= 4;
  }

  y -= 20;
  for (const line of wrapText(
    `Terima kasih atas kepercayaan Anda kepada ${model.company.name}.`,
    310,
    fontItalic,
    9
  )) {
    page.drawText(line, {
      x: 44,
      y,
      size: 9,
      font: fontItalic,
      color: muted,
    });
    y -= 13;
  }

  drawRight(551, y + 13, model.company.founder, 10, fontBold, ink);
  drawRight(551, y - 3, model.company.founderRole, 9, fontRegular, blue);

  return doc.save();
}
