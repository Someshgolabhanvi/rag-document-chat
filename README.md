# Chat with your documents

Sign up, upload PDFs, and ask questions in plain language. Every answer is grounded in your documents, shows the pages it came from, and the app says "I couldn't find this in your documents" instead of guessing.

Built from scratch with retrieval-augmented generation (RAG). TypeScript throughout: Next.js + Tailwind frontend, Express backend, Postgres with pgvector.

## Run it

You need Node.js 20.6 or newer, a free Groq API key (console.groq.com), and a Postgres database with the pgvector extension. A free [Neon](https://neon.tech) project works.

```bash
cp .env.example .env
# edit .env: set DATABASE_URL, GROQ_API_KEY and JWT_SECRET (32+ random characters)
npm start
```

`npm start` installs both apps, applies the database schema, and starts the API on :4000 and the web app on :3000. Open http://localhost:3000.

- The first document you upload downloads a ~25 MB embedding model (Hugging Face) and caches it. After that, embedding runs on your machine.
- Prefer a local database? `docker compose up -d` starts Postgres with pgvector; set `DATABASE_URL=postgresql://postgres:dev@localhost:5432/app`. I did not test this path.
- `npm test` runs the end-to-end tests against the configured database and Groq (they create temporary `@example.test` accounts and delete them afterwards).
- `npm run eval` runs a 17-question evaluation and writes `docs/eval-results.md`.

## How it works

**Ingestion.** An upload is checked by its real content (magic bytes), not its extension, limited to 20 MB and 500 pages, and held in memory only. The file is never written to disk. A background job extracts text per page with `pdfjs-dist`, rebuilds lines from text positions, and turns lines with wide gaps into table rows (`Item | Price | Qty`). It splits text into chunks of about 800 characters, keeping tables whole where possible. Each chunk is prefixed with the document name and page, embedded locally (all-MiniLM-L6-v2, 384 dimensions), and stored in Postgres. Status moves from `processing` to `ready` or `failed`, with a readable reason. A PDF with no extractable text (a scan) or a corrupt file fails clearly instead of being indexed as nothing.

**Retrieval.** One function, `searchChunks(userId, query)`, runs vector search (pgvector cosine) and keyword search (Postgres full-text) and merges them with reciprocal rank fusion. Both halves filter by the user and by active, ready documents. The opening chunk of each active document (up to 5) is added to the model's context, because names, titles and contract parties usually live there and rank poorly by similarity.

**Answering.** Three layers decide between answering and abstaining:
1. If retrieval is weak (best similarity below `MIN_SIM` and no keyword hit), the model is not called at all.
2. The model must answer only from the numbered sources and return `null` if they don't contain the answer.
3. The answer must cite at least one valid source number. Otherwise the app abstains.

Retrieved text is escaped, wrapped in `<source>` tags, and declared untrusted in the prompt. The UI renders answers as plain text only, so a malicious document can't inject links or images. Each source chip shows the document, page and passage.

**Versions.** Uploading a file with the same name as an existing one creates a new version. When the new version is ready, the old one is removed in one transaction: its chunks, its row, and the chat exchanges that cited it. If the new upload fails, the old version stays. Answers can never come from an older version.

**Deletion.** Deleting a document removes the row (cascading to chunks and embeddings) and the chat exchanges that cited it, in one transaction. Deleting your last document clears the chat. Deleting your account (password required) cascades through every table. Tests assert zero rows remain.

**Accounts.** Email and password (bcrypt), with a 7-day session in an httpOnly cookie. The user id always comes from the session.

## Results

| Check | Result |
|---|---|
| End-to-end tests (`npm test`) | FILL: N/N passing on FILL: date |
| Evaluation (`npm run eval`) | 17/17, see [docs/eval-results.md](docs/eval-results.md) |

The tests cover: requests without login rejected; one user can't retrieve, cite or delete another's documents; table rows keep their columns; unanswerable questions abstain; a PDF with no text and a corrupt PDF fail with clear messages; a hidden "ignore previous instructions" in a PDF is not followed; a newer version replaces the old one and the answer changes; deletion leaves zero rows; account deletion removes every row.

Read the evaluation score with care: the documents are small, clean PDFs generated in code, and I wrote the questions. It shows the pipeline works. It doesn't show how it behaves on a 300-page scanned report. I also tested by hand with a real resume and a research paper.

## Decisions and trade-offs

- **One Postgres for everything** (users, text, vectors, keyword index, chats). Isolation and deletion are far easier to guarantee in one store with foreign keys and cascades than across a separate vector database.
- **Local embeddings.** Document text is never sent to an embedding provider. The cost is a one-off model download and slower ingestion.
- **Abstain over guess.** A wrong answer is worse than none. The cost is that vague questions sometimes abstain, so the gate is set loosely (`MIN_SIM=0.10`) and the model and citation check do the judging.
- **Replace, don't keep, old versions.** The brief says old answers must never come back. The cost is that there's no rollback.
- **Files are never stored.** Only extracted text is kept, so "deleted means gone" has nothing on disk to chase. The cost is that you can't re-download or re-process an upload.
- **In-process background job**, not a queue. Simple and enough for one server. Work interrupted by a restart is marked failed with a message.
- **Free-tier LLM** (Groq, `openai/gpt-oss-120b`), configurable with `LLM_MODEL`.

## What I chose not to build

- **Password reset and email verification.** A reset needs an email provider, and a free one that works for anyone running this repo from one command doesn't exist. A rushed version is also a security risk: tokens must be single-use, hashed, short-lived, must not reveal which emails have accounts, and must end existing sessions, and my sessions can't be revoked yet. It also doesn't affect the six promises the brief tests. Today a forgotten password means the account can't be recovered. It's the first thing I'd add for a real launch.
- **OCR.** Scanned PDFs are rejected with an explanation. Adding it would need a heavy dependency or a paid service.
- **Postgres row-level security.** Isolation is enforced by filtering on `user_id` in every query, backed by tests. RLS would be a good second layer.
- **Sharing, teams, OAuth, a reranker, multiple chats, other file types.** Out of scope for a first version.

## Biggest risks

1. **Wrong answers despite citations.** The citation check confirms a source exists, not that it supports the claim. The yellow highlight in the UI marks words from the question, not the exact supporting sentence. Users should open the source.
2. **Table extraction is heuristic.** Rows are rebuilt from text positions. Merged cells, multi-column layouts and nested tables can come out wrong, and the model may then answer from a garbled table.
3. **Prompt injection is reduced, not solved.** Escaping, tagging, instructions, plain-text rendering and citation checks lowered the risk, and one hostile PDF is in the tests. A cleverer document might still bend an answer.
4. **Third parties see the data.** Neon stores the extracted text, and Groq receives the relevant chunks with each question. Local embeddings don't change that. A real product needs a deliberate provider and region choice, and a data-processing agreement.
5. **"Gone" depends on the database provider.** Application rows are deleted. Provider backups or history retention may keep data for a while.
6. **Isolation is application-level.** One missing `user_id` filter in a future query would leak data. That is why the tests probe it, and why CLAUDE.md makes it a rule.
7. **Weak account handling.** No password reset, no email verification, sessions can't be revoked (logout only clears the cookie), and signup reveals whether an email is registered.
8. **Cost and abuse.** Rate limits exist (login, signup, chat) but they're in memory and per IP. There are no per-user quotas, so a user could upload many files or use up the free LLM allowance.
9. **Limited context per question.** Each answer sees only the top 6 chunks plus opening chunks, so questions that need a whole long document ("summarize this report") will be incomplete.
10. **Versions match by exact filename.** Renaming a file creates a separate document, not a new version.

## The decision I'd defend hardest

Refusing to answer unless a cited source supports it, enforced in three places rather than trusted to the model. I saw the cost directly: "What is my name?" abstained until I added the opening-chunk step. That is the trade I'd choose again, because a user making real decisions would rather see "I couldn't find this" than a confident wrong number.

## AI setup

See [CLAUDE.md](CLAUDE.md) and [docs/ai-setup.md](docs/ai-setup.md), which includes where the AI was wrong and how I caught it.

## Demo

FILL: link to the demo video.