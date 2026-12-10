import type { PageText } from "./pdf-layout";

export type Chunk = { page: number; content: string };

const MAX_CHARS = 800;
const KEEP_WHOLE = 1200; // tables up to this size stay in one piece

function splitLong(block: string): string[] {
  if (block.length <= KEEP_WHOLE) return [block];
  const parts: string[] = [];
  let buf = "";
  for (const line of block.split("\n")) {
    if (line.length > MAX_CHARS) {
      if (buf) parts.push(buf);
      buf = "";
      for (let i = 0; i < line.length; i += MAX_CHARS) {
        parts.push(line.slice(i, i + MAX_CHARS));
      }
      continue;
    }
    if (buf && buf.length + line.length + 1 > MAX_CHARS) {
      parts.push(buf);
      buf = "";
    }
    buf += (buf ? "\n" : "") + line;
  }
  if (buf) parts.push(buf);
  return parts;
}

export function chunkPages(docName: string, pages: PageText[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const { page, text } of pages) {
    if (!text.trim()) continue;
    let buf = "";
    const flush = () => {
      if (buf.trim()) {
        chunks.push({ page, content: `[${docName} p.${page}]\n${buf.trim()}` });
      }
      buf = "";
    };
    const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    for (const block of blocks) {
      for (const part of splitLong(block)) {
        if (buf && buf.length + part.length + 2 > MAX_CHARS) flush();
        buf += (buf ? "\n\n" : "") + part;
      }
    }
    flush();
  }
  return chunks;
}