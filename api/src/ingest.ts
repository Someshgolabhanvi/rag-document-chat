import { pool } from "./db";
import { extractPages } from "./pdf-extract";
import { layoutPages } from "./pdf-layout";
import { chunkPages } from "./chunk";
import { embedBatch } from "./embed";
import { deleteExchangesCiting } from "./chat-cleanup";

const MAX_CHUNKS = 3000;

class UserError extends Error {}

function friendlyError(err: unknown): string {
  if (err instanceof UserError) return err.message;
  const e = err as { name?: string; message?: string };
  if (e?.name === "PasswordException") return "This PDF is password protected.";
  if (e?.message?.startsWith("PDF has ")) return e.message;
  return "Could not read this PDF (it may be corrupt or unsupported).";
}

export async function ingest(
  docId: string,
  userId: string,
  name: string,
  buffer: Buffer
) {
  try {
    const raw = await extractPages(buffer);
    const pages = layoutPages(raw);

    const totalChars = pages.reduce((n, p) => n + p.text.length, 0);
    if (totalChars < 50) {
      throw new UserError(
        "No extractable text (this looks like a scanned PDF; OCR is not supported)."
      );
    }

    const chunks = chunkPages(name, pages);
    if (chunks.length > MAX_CHUNKS) {
      throw new UserError(`Document is too large (over ${MAX_CHUNKS} sections).`);
    }

    const vectors = await embedBatch(chunks.map((c) => c.content));

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const v = await client.query(
        "SELECT version FROM documents WHERE id = $1 AND user_id = $2",
        [docId, userId]
      );
      if (!v.rows[0]) throw new UserError("Document was deleted during processing.");
      const version: number = v.rows[0].version;

      for (let i = 0; i < chunks.length; i += 200) {
        const slice = chunks.slice(i, i + 200);
        await client.query(
          `INSERT INTO chunks (user_id, document_id, page, idx, content, embedding)
           SELECT $1::uuid, $2::uuid, t.page, t.idx, t.content, t.emb::vector
           FROM unnest($3::int[], $4::text[], $5::text[], $6::int[])
                AS t(page, content, emb, idx)`,
          [
            userId,
            docId,
            slice.map((c) => c.page),
            slice.map((c) => c.content),
            vectors.slice(i, i + 200).map((vec) => `[${vec.join(",")}]`),
            slice.map((_, j) => i + j),
          ]
        );
      }

      // Older versions of the same file: delete their chunks and deactivate
            // Older versions of the same file: remove them completely
      const old = await client.query(
        `SELECT id FROM documents
         WHERE user_id = $1 AND name = $2 AND version < $3`,
        [userId, name, version]
      );
      const oldIds: string[] = old.rows.map((r) => r.id);
      for (const oid of oldIds) {
        // chat answers that quoted the old version
        await deleteExchangesCiting(client, userId, oid);
      }
      if (oldIds.length > 0) {
        // cascades to the old chunks and embeddings
        await client.query(
          `DELETE FROM documents WHERE user_id = $1 AND id = ANY($2::uuid[])`,
          [userId, oldIds]
        );
      }
      await client.query(
        `UPDATE documents SET is_active = true, status = 'ready', error = NULL
         WHERE id = $1 AND user_id = $2`,
        [docId, userId]
      );

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("Ingest failed:", err);
    await pool
      .query(
        `UPDATE documents SET status = 'failed', error = $3
         WHERE id = $1 AND user_id = $2`,
        [docId, userId, friendlyError(err)]
      )
      .catch(console.error);
  }
}