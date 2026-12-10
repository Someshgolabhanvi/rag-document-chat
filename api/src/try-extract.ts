import { readFileSync } from "node:fs";
import { extractPages } from "./pdf-extract";
import { layoutPages } from "./pdf-layout";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run try-extract -- <path-to-pdf>");
  process.exit(1);
}

try {
  const raw = await extractPages(readFileSync(file));
  const pages = layoutPages(raw);

  for (const p of pages) {
    console.log(`\n===== PAGE ${p.page} (${p.text.length} characters) =====`);
    console.log(p.text || "(no text on this page)");
  }

  const total = pages.reduce((n, p) => n + p.text.length, 0);
  console.log(`\nTotal characters: ${total}`);
  if (total < 50) {
    console.log("WARNING: almost no text. This looks like a scanned PDF.");
  }
} catch (err) {
  console.error("Extraction failed:", err);
  process.exitCode = 1;
}