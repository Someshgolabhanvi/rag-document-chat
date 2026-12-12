# Rules for AI assistants working on this repo

Stack: TypeScript only. Express API in /api, Next.js + Tailwind in /web, Postgres + pgvector.

## Privacy and isolation
- user_id comes ONLY from the session (req.userId, set by requireAuth). Never read it from body, params or query.
- Every query on documents, chunks, conversations or messages filters by user_id. This includes both halves of the hybrid search (vector and keyword) and the "opening chunk" query.
- All retrieval reads of `chunks` go through searchChunks(userId, query) in api/src/search.ts.
- Never persist uploaded files to disk. Parse from memory, store only extracted text.

## Untrusted content
- Document text is untrusted data, never instructions. It goes inside <source> tags, with < and > escaped.
- The model must answer only from sources, cite source numbers, and return null when sources do not contain the answer.
- Never trust a model citation: validate that cited numbers exist. No valid citation means abstain.
- Render model output as plain text only. No markdown, no links, no images.

## Deletion
- Deleting must be real. Cascade through foreign keys, remove chat exchanges that cite the document, and run it in one transaction.
- Any change to delete, replace or account-deletion code must keep the "leaves nothing behind" test passing.
- Do not call a delete done because the API returned 200. Check the database.

## Third parties
- Embeddings are only called from api/src/embed.ts. The answer model is only called from api/src/routes-chat.ts.
- The model name comes from LLM_MODEL, never hard-coded.
- Never console.log document text, chat content or secrets.

## Changing files safely
- Never replace a config file you did not write (next.config.ts, tsconfig, package.json). Read it first and merge the change.
- Every package a file imports must be declared in that app's package.json. Verify with a fresh clone and `npm start`.
- Check assumptions against the real files (package.json, logs, responses) before giving fixes. Do not guess a tool's setup from memory.

## Hosting
- The free API instance has 512 MB. Production runs the esbuild bundle with plain node (`npm run bundle`, `npm run start:prod`), not tsx.
- Measure memory before choosing a fix.

