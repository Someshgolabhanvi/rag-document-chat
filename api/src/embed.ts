import { pipeline } from "@huggingface/transformers";

let extractor: any;

async function getExtractor() {
  extractor ??= await (pipeline as any)(
    "feature-extraction",
    "Xenova/all-MiniLM-L6-v2"
  );
  return extractor;
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  const ext = await getExtractor();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 16) {
    const t = await ext(texts.slice(i, i + 16), {
      pooling: "mean",
      normalize: true,
    });
    out.push(...(t.tolist() as number[][]));
  }
  return out;
}

export async function embedOne(text: string): Promise<number[]> {
  return (await embedBatch([text]))[0];
}