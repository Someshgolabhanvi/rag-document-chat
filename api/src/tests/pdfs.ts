import { PDFDocument, StandardFonts } from "pdf-lib";
import type { PDFFont } from "pdf-lib";

// A block is a paragraph (string) or one table row (list of cells)
export type Block = string | string[];

function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && font.widthOfTextAtSize(next, size) > max) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export async function makePdf(pages: Block[][]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const blocks of pages) {
    const page = pdf.addPage([595, 842]);
    let y = 790;
    let prevRow = false;
    for (const b of blocks) {
      if (Array.isArray(b)) {
        b.forEach((cell, i) =>
          page.drawText(cell, { x: 50 + i * 170, y, size: 11, font })
        );
        y -= 18;
        prevRow = true;
      } else {
        if (prevRow) y -= 8;
        for (const line of wrap(b, font, 11, 495)) {
          page.drawText(line, { x: 50, y, size: 11, font });
          y -= 14;
        }
        y -= 12;
        prevRow = false;
      }
    }
  }
  return pdf.save();
}

export async function blankPdf(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  return pdf.save();
}

export function corruptPdf(): Uint8Array {
  return new TextEncoder().encode("%PDF-1.4\nthis is not a real pdf\n%%EOF");
}