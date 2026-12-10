import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

export type TextItem = {
  text: string;
  x: number; // distance from the left edge
  y: number; // distance from the bottom edge
  width: number;
};

export type RawPage = {
  page: number; // 1-based page number
  items: TextItem[];
};

const MAX_PAGES = 500;

export async function extractPages(buffer: Buffer): Promise<RawPage[]> {
  // pdfjs needs a plain Uint8Array copy; it takes ownership of the memory
  const data = new Uint8Array(buffer);

  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true, // safer: no eval() for untrusted PDFs
    disableFontFace: true,
  });

  const doc = await loadingTask.promise;
  try {
    if (doc.numPages > MAX_PAGES) {
      throw new Error(`PDF has ${doc.numPages} pages (max ${MAX_PAGES})`);
    }

    const pages: RawPage[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const items: TextItem[] = [];

      for (const it of content.items) {
        if (!("str" in it)) continue; // skip non-text markers
        const text = it.str;
        if (!text.trim()) continue;
        items.push({
          text,
          x: it.transform[4],
          y: it.transform[5],
          width: it.width,
        });
      }

      pages.push({ page: p, items });
      page.cleanup();
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}