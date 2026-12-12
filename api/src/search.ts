import { pool } from "./db";
import { embedOne } from "./embed";

export type Hit = {
  id: string;
  documentId: string;
  docName: string;
  page: number;
  content: string;
  sim: number;
  keywordHit: boolean;
  score: number;
};

export async function searchChunks(
  userId: string,
  query: string,
  limit = 6
): Promise<Hit[]> {
  const vec = `[${(await embedOne(query)).join(",")}]`;

  const r = await pool.query(
    `WITH v AS (
       SELECT c.id,
              1 - (c.embedding <=> $1::vector) AS sim,
              row_number() OVER (ORDER BY c.embedding <=> $1::vector) AS r
       FROM chunks c JOIN documents d ON d.id = c.document_id
       WHERE c.user_id = $2 AND d.user_id = $2
         AND d.is_active AND d.status = 'ready'
       ORDER BY c.embedding <=> $1::vector
       LIMIT 20
     ),
     k AS (
       SELECT c.id,
              row_number() OVER (ORDER BY ts_rank(c.tsv, q) DESC) AS r
       FROM chunks c JOIN documents d ON d.id = c.document_id,
            plainto_tsquery('english', $3) q
       WHERE c.user_id = $2 AND d.user_id = $2
         AND d.is_active AND d.status = 'ready'
         AND c.tsv @@ q
       LIMIT 20
     )
     SELECT c.id, c.document_id, d.name AS doc_name, c.page, c.content,
            COALESCE(v.sim, 0) AS sim,
            (k.id IS NOT NULL) AS keyword_hit,
            COALESCE(1.0 / (60 + v.r), 0) + COALESCE(1.0 / (60 + k.r), 0) AS score
     FROM chunks c
     JOIN documents d ON d.id = c.document_id
     LEFT JOIN v ON v.id = c.id
     LEFT JOIN k ON k.id = c.id
     WHERE c.user_id = $2 AND (v.id IS NOT NULL OR k.id IS NOT NULL)
     ORDER BY score DESC
     LIMIT $4`,
    [vec, userId, query, limit]
  );

  const hits: Hit[] = r.rows.map((x) => ({
    id: x.id,
    documentId: x.document_id,
    docName: x.doc_name,
    page: x.page,
    content: x.content,
    sim: Number(x.sim),
    keywordHit: x.keyword_hit,
    score: Number(x.score),
  }));

  // Also include the opening chunk of each active document (newest 5):
  // names, titles and parties usually live there and rank poorly in search.
  const openers = await pool.query(
    `SELECT * FROM (
       SELECT DISTINCT ON (c.document_id)
              c.id, c.document_id, d.name AS doc_name, c.page, c.content,
              d.created_at
       FROM chunks c JOIN documents d ON d.id = c.document_id
       WHERE c.user_id = $1 AND d.user_id = $1
         AND d.is_active AND d.status = 'ready'
       ORDER BY c.document_id, c.idx
     ) o
     ORDER BY o.created_at DESC
     LIMIT 5`,
    [userId]
  );

  const seen = new Set(hits.map((h) => h.id));
  for (const x of openers.rows) {
    if (seen.has(x.id)) continue;
    hits.push({
      id: x.id,
      documentId: x.document_id,
      docName: x.doc_name,
      page: x.page,
      content: x.content,
      sim: 0,
      keywordHit: false,
      score: 0,
    });
  }

  return hits;
}