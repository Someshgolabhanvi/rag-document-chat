# AI setup

## How AI was used
The app was built in one long chat session with Claude, one small step at a time. For each step I pasted the code, ran it, and tested it with curl, the browser or the test suite before moving on. The brief's six user quotes were treated as the requirements, and the rules the AI had to follow are in [CLAUDE.md](../CLAUDE.md).

## Main instructions I gave
- Build from the brief's six user quotes, using only free tools, and change nothing the brief doesn't ask for.
- Keep documents private: every query scoped to the logged-in user.
- Prefer abstaining over guessing. Show sources for every answer.
- Go one step at a time, with a clear test after each step, and don't rush.
- When something fails, I paste real logs and responses instead of describing them.
- Keep both a live link and a one-command local run.

## Where the AI was wrong, and how I caught it

### 1. The delete route returned 200 but deleted nothing
While changing delete to also clean up chat history, an edit left the route without the `DELETE FROM documents` query. It still cleaned up messages and returned `{"deleted":true}`, so nothing looked broken.
**Caught by:** the sidebar still listed the document and a query in the database showed the rows were still there. An HTTP 200 proved nothing.
**Fix:** one transaction that cleans chat, deletes the document row, and clears the chat if it was the last document. An automated test now deletes a document and asserts zero rows remain in documents, chunks and messages. A rule in CLAUDE.md says to verify deletes in the database.

### 2. "Opening chunk" ordered by ctid
To make questions like "what is my name?" work, the AI added the first chunk of each document to the model's context, ordered by `ctid` (Postgres's physical row position). That order doesn't match document order, so the chunk it picked started mid-resume.
**Caught by:** a temporary log of retrieved chunks showed the "first" chunk beginning with a sentence from the middle of the document.
**Fix:** store each chunk's position (`idx`) at ingestion and order by it.

### 3. A confident wrong diagnosis
When the name question failed, the AI first said the resume had probably been deleted. The logs showed it was uploaded and its chunks simply weren't retrieved. Lesson: ask for logs before accepting an explanation.

### 4. A retired model name
The AI hard-coded a Groq model that had been retired. Every chat request failed with a generic "service unavailable".
**Caught by:** a direct curl call to the provider's API returned `model_not_found`, and listing the models showed what was available.
**Fix:** the model name is now `LLM_MODEL` in `.env`.

### 5. Library version drift
Code written for an older `pdfjs-dist` used options and methods that no longer exist. TypeScript flagged both, and they were fixed from the compiler errors.

### 6. Chat cleanup was incomplete
Deleting a document removed the answers that cited it but left the questions behind. Found by using the app. Fixed so the whole exchange goes, and a "Clear chat" button was added.

### 7. A dependency that only existed on my machine
The local embedding library was installed but never declared in `api/package.json`. Everything worked for me. A fresh clone, run the way a reviewer would run it, crashed with "Cannot find package".
**Caught by:** cloning into a new folder and running `npm start`. The library was later removed when embeddings moved to Cloudflare.

### 8. Assuming the wrong Tailwind setup
When the deployed site came up unstyled, the AI told me to add a `postcss.config.mjs`, assuming the standard Tailwind v4 setup. My `package.json` actually used a different integration (`@tailwindcss/turbopack`), so that advice was wrong.
**Caught by:** reading the real `package.json` and the CSS the server returned, which still contained raw `@theme` rules. The AI then stopped guessing and asked for evidence.

### 9. An instruction that overwrote a working config
For hosting, the AI told me to replace all of `web/next.config.ts` with a rewrites-only file, which discarded options the project template had put there, and the styling broke in production.
**Fix:** keep the template's options and add only the rewrites function. Lesson, now in CLAUDE.md: merge into config files you didn't write, never replace them.

### 10. A resource limit that only appeared when deployed
Locally everything passed. On a free 512 MB host, a 2 MB PDF crashed the API with "Ran out of memory". The AI's first suggestion, capping the Node heap, did nothing, and I should have measured first.
**Caught by:** measuring on my machine. The TypeScript runner used about 247 MB before any PDF was read (peak about 454 MB). Bundling with esbuild and running plain `node` cut the same job to a peak of about 102 MB.
**Lesson:** measure against the target environment's limits before choosing a fix, and don't stack guesses.