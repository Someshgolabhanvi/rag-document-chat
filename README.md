# Chat with your documents

Sign up, upload PDFs, and ask questions in plain language. Every answer is grounded in your documents and shows the pages it came from. When the documents don't contain the answer, the app says "I couldn't find this in your documents" instead of guessing.

Built from scratch with retrieval-augmented generation (RAG). TypeScript throughout: Next.js + Tailwind frontend, Express backend, Postgres with pgvector.

## Live demo

https://rag-document-chat-three.vercel.app

It runs on free tiers (Vercel, Render, Neon, Groq, Cloudflare), so:
- After about 15 minutes idle, the API sleeps and the first request can take around a minute.
- I verified that the deployment starts, serves the app and logs in. After switching the API to a compiled build (see Deployment), I did **not** stress-test long or very large PDFs on the free instance. A long PDF may be slow or fail there. The one-command local run below is the reference setup, and it is the one covered by the automated tests.

## Run it locally

You need Node.js 20.6 or newer and three free accounts:
- A Postgres database with the pgvector extension. [Neon](https://neon.tech) works.
- [Groq](https://console.groq.com) for answers (API key).
- [Cloudflare](https://dash.cloudflare.com) for embeddings (account ID and a Workers AI API token).

```bash
cp .env.example .env
# edit .env (see the table below)
npm start
```

`npm start` installs both apps, applies the database schema, and starts the API on :4000 and the web app on :3000. Open http://localhost:3000.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `JWT_SECRET` | 32+ random characters (session signing) |
| `GROQ_API_KEY` | Free key from Groq |
| `LLM_MODEL` | Answer model, default `openai/gpt-oss-120b` |
| `CF_ACCOUNT_ID`, `CF_AI_TOKEN` | Cloudflare Workers AI embeddings |
| `MIN_SIM` | Abstain gate threshold (default 0.10 in `.env.example`) |
| `WEB_ORIGIN`, `PORT` | CORS origin and API port |

Prefer a local database? `docker compose up -d` starts Postgres with pgvector; set `DATABASE_URL=postgresql://postgres:dev@localhost:5432/app`. I did not test this path, and embeddings still need the Cloudflare keys.

- `npm test` runs 17 end-to-end tests against the configured database, Groq and Cloudflare. They create temporary `@example.test` accounts and delete them afterwards.
- `npm run eval` asks 17 questions over three generated PDFs and writes `docs/eval-results.md`.

## How it works

**Ingestion.** An upload is checked by its real content (magic bytes), not its extension, limited to 20 MB and 500 pages, and held in memory only. It is never written to disk. A background job extracts text per page with `pdfjs-dist`, rebuilds lines from text positions, and turns lines with wide gaps into table rows (`Item | Price | Qty`). Text is split into chunks of about 800 characters, with tables kept whole where possible. Each chunk is prefixed with the document name and page, embedded with Cloudflare Workers AI (`bge-small-en-v1.5`, 384 dimensions), and stored in Postgres with its position in the document. Status moves from `processing` to `ready` or `failed`, with a readable reason. A PDF with no extractable text (a scan) or a corrupt file fails clearly instead of being indexed as nothing. Uploads are processed one at a time, and the queue refuses new files when it is full.

**Retrieval.** One function, `searchChunks(userId, query)`, runs vector search (pgvector cosine) and keyword search (Postgres full-text) and merges them with reciprocal rank fusion. Both halves filter by the user and by active, ready documents. The opening chunk of each active document (up to 5) is added to the model's context, because names, titles and contract parties usually sit there and rank poorly by similarity.

**Answering.** Three layers decide between answering and abstaining:
1. If retrieval is weak (best similarity below `MIN_SIM` and no keyword hit), the model is not called at all.
2. The model must answer only from the numbered sources and return `null` if they don't contain the answer.
3. The answer must cite at least one valid source number. Otherwise the app abstains.

Retrieved text is escaped, wrapped in `<source>` tags, and declared untrusted in the prompt. The UI shows answers as plain text only, so a malicious document can't inject links or images. Each source chip shows the document, page and passage.

**Versions.** Uploading a file with the same name as an existing one creates a new version. When the new version is ready, the old one is removed in one transaction: its chunks, its row, and the chat exchanges that cited it. If the new upload fails, the old version stays. Answers can never come from an older version.

**Deletion.** Deleting a document removes the row (cascading to chunks and embeddings) and the chat exchanges that cited it, in one transaction. Deleting your last document clears the chat. Deleting your account (password required) cascades through every table. Automated tests assert that zero rows remain.

**Accounts.** Email and password (bcrypt), with a 7-day session in an httpOnly cookie. The user id always comes from the session. API responses are marked `no-store`.

## Results

| Check | Result |
|---|---|
| End-to-end tests (`npm test`) | 17/17 passing on 2026-12-12 |
| Evaluation (`npm run eval`) | 17/17, see [docs/eval-results.md](docs/eval-results.md) |

The tests cover: requests without login rejected; one user can't retrieve, cite or delete another's documents; table rows keep their columns; unanswerable questions abstain; a PDF with no text and a corrupt