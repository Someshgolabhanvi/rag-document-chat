# AI setup

## How AI was used
The app was built in one long chat session with Claude, one small step at a time. For each step I pasted the code, ran it, and tested it with curl, the browser or the test suite before moving on. The brief's six user quotes were treated as the requirements. The rules the AI had to follow are in [CLAUDE.md](../CLAUDE.md).

## Main instructions given
- Build from the brief's six user quotes, using only free tools.
- Keep documents private: every query scoped to the logged-in user.
- Prefer abstaining over guessing. Show sources for every answer.
- Go one step at a time, with a clear test after each step.
- Replace guesswork with evidence: when something failed, I pasted real logs and responses.
- <!-- FILL: paste any other prompts you used that mattered -->

## Where the AI was wrong, and how I caught it

### 1. The delete route returned 200 but deleted nothing (the one to remember)
While changing delete to also clean up chat history, the AI's edit left the route without the `DELETE FROM documents` query. The route still cleaned up messages and returned `{"deleted":true}`, so nothing looked broken.
**How it was caught:** the sidebar still listed the document, and a query in the database showed the rows were still there. An HTTP 200 told me nothing.
**Fix:** one transaction that cleans chat, deletes the document row, and clears the chat if it was the last document. Added an automated test that deletes a document and asserts zero rows remain in documents, chunks and messages. Added a rule in CLAUDE.md to verify deletes against the database.

### 2. "Opening chunk" ordered by ctid
To make questions like "what is my name?" work, the AI added the first chunk of each document to the model's context, ordered by `ctid` (Postgres' physical row position). That order doesn't match document order, so the chunk it picked started mid-resume.
**How it was caught:** a temporary log of retrieved chunks showed the "first" chunk began with a sentence from the middle of the document.
**Fix:** store each chunk's position (`idx`) at ingestion and order by it.

### 3. A confident wrong diagnosis
When the name question failed, the AI first said the resume had probably been deleted. The logs showed it was uploaded and that its chunks were simply not retrieved. Lesson: ask for logs before accepting an explanation.

### 4. A retired model name
The AI hard-coded a Groq model that had been retired. Every chat request failed with a generic "service unavailable".
**How it was caught:** a direct curl call to the provider's API returned `model_not_found`, and listing models showed what was available.
**Fix:** the model name is now `LLM_MODEL` in `.env`.

### 5. Library version drift
Code written for an older `pdfjs-dist` used options and methods that no longer exist. TypeScript flagged both, and they were fixed from the compiler errors.

### 6. Chat cleanup was incomplete
Deleting a document removed the answers that cited it but left the questions behind. Found by using the app. Fixed so the whole exchange goes, and added a "Clear chat" button.