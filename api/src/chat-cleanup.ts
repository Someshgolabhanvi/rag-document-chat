import type { Pool, PoolClient } from "pg";

// Removes each answer that cited the document, plus the question that led to it.
export async function deleteExchangesCiting(
  db: Pool | PoolClient,
  userId: string,
  docId: string
) {
  await db.query(
    `WITH cited AS (
       SELECT id, conversation_id, created_at FROM messages
       WHERE user_id = $1 AND role = 'assistant'
         AND sources @> jsonb_build_array(jsonb_build_object('documentId', $2::text))
     ),
     questions AS (
       SELECT (SELECT u.id FROM messages u
               WHERE u.conversation_id = c.conversation_id
                 AND u.role = 'user' AND u.created_at < c.created_at
               ORDER BY u.created_at DESC LIMIT 1) AS id
       FROM cited c
     )
     DELETE FROM messages
     WHERE id IN (SELECT id FROM cited)
        OR id IN (SELECT id FROM questions WHERE id IS NOT NULL)`,
    [userId, docId]
  );
}