import type { RawPage, TextItem } from "./pdf-extract";

export type PageText = {
  page: number;
  text: string;
};

type Line = {
  y: number;
  cells: string[];
  isTableRow: boolean;
};

const LINE_TOLERANCE = 3; // pieces within 3 units of height share a line
const CELL_GAP = 15; // a gap wider than this starts a new table cell

function buildLines(items: TextItem[]): Line[] {
  // Top of page first (y grows upward in PDFs), then left to right
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);

  const rows: TextItem[][] = [];
  let currentY: number | null = null;
  for (const it of sorted) {
    if (currentY === null || Math.abs(it.y - currentY) > LINE_TOLERANCE) {
      rows.push([it]);
      currentY = it.y;
    } else {
      rows[rows.length - 1].push(it);
    }
  }

  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);

    // Split the row into cells wherever there is a wide gap
    const cells: string[] = [];
    let current = row[0].text;
    let prevEnd = row[0].x + row[0].width;
    for (let i = 1; i < row.length; i++) {
      const it = row[i];
      if (it.x - prevEnd > CELL_GAP) {
        cells.push(current.trim());
        current = it.text;
      } else {
        const needsSpace = it.x - prevEnd > 1 && !current.endsWith(" ");
        current += (needsSpace ? " " : "") + it.text;
      }
      prevEnd = it.x + it.width;
    }
    cells.push(current.trim());

    return { y: row[0].y, cells, isTableRow: cells.length >= 3 };
  });
}

export function layoutPages(pages: RawPage[]): PageText[] {
  return pages.map(({ page, items }) => {
    if (items.length === 0) return { page, text: "" };

    const lines = buildLines(items);
    const out: string[] = [];
    let prev: Line | null = null;

    for (const line of lines) {
      const text = line.isTableRow ? line.cells.join(" | ") : line.cells.join(" ");

      if (prev) {
        const gap = prev.y - line.y;
        const bothTable = prev.isTableRow && line.isTableRow;
        // Blank line between paragraphs, but never inside a table
        if (!bothTable && gap > 20) out.push("");
      }
      out.push(text);
      prev = line;
    }

    return { page, text: out.join("\n").trim() };
  });
}