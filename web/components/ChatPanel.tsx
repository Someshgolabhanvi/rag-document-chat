"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

type Source = {
  documentId: string;
  doc: string;
  page: number;
  snippet: string;
};
type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: Source[] | null;
};

const SUGGESTIONS = [
  "What deadlines or dates are mentioned?",
  "What fees or costs are listed?",
];

const SKIP = new Set([
  "what", "which", "when", "where", "does", "this", "that", "with",
  "from", "have", "your", "about", "there", "their", "were", "will",
]);

// Highlights words from the question inside the source passage.
function Passage({ text, question }: { text: string; question: string }) {
  const clean = text.replace(/^\[[^\]]*\]\n/, "");
  const words = [
    ...new Set(
      (question.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter(
        (w) => !SKIP.has(w)
      )
    ),
  ];
  if (words.length === 0) return <>{clean}</>;
  const parts = clean.split(new RegExp(`(${words.join("|")})`, "gi"));
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="bg-marker px-0.5 text-ink">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

function Answer({ msg, question }: { msg: Msg; question: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const sources = msg.sources ?? [];
  const abstained = sources.length === 0;

  return (
    <div className="max-w-[92%] md:max-w-[80%]">
      <div
        className={`rounded-lg px-4 py-3 ${
          abstained
            ? "border border-dashed border-rule text-muted"
            : "border border-rule bg-surface"
        }`}
      >
        <p className="whitespace-pre-wrap font-serif text-base leading-relaxed">
          {msg.content}
        </p>
        {abstained && (
          <p className="mt-1 font-sans text-xs">
            Try asking in the words your document uses, or check that the right
            file is uploaded.
          </p>
        )}
      </div>

      {sources.length > 0 && (
        <div className="mt-2">
          <p className="mb-1.5 text-xs text-muted">Sources</p>
          <div className="flex flex-wrap gap-2">
            {sources.map((s, i) => (
              <button
                key={i}
                aria-expanded={open === i}
                onClick={() => setOpen(open === i ? null : i)}
                className={`max-w-full truncate rounded-md border px-2.5 py-2 text-xs ${
                  open === i
                    ? "border-ink bg-ink text-white"
                    : "border-rule bg-surface hover:bg-paper"
                }`}
              >
                {s.doc}, page {s.page}
              </button>
            ))}
          </div>
          {open !== null && sources[open] && (
            <blockquote className="mt-2 whitespace-pre-wrap border-l-2 border-ink bg-surface px-3 py-2 font-serif text-sm leading-relaxed text-muted">
              <Passage text={sources[open].snippet} question={question} />
            </blockquote>
          )}
        </div>
      )}
    </div>
  );
}

export default function ChatPanel({ reloadKey }: { reloadKey: number }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    try {
      setMsgs(await api<Msg[]>("/chat/history"));
    } catch {
      /* the page already redirects to login if the session is gone */
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, reloadKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy]);

async function clearChat() {
    setConfirmClear(false);
    try {
      await api("/chat/history", { method: "DELETE" });
      setMsgs([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not clear chat");
    }
  }

  async function send(text?: string) {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    setError("");
    setInput("");
    setBusy(true);
    setMsgs((m) => [
      ...m,
      { id: `u-${Date.now()}`, role: "user", content: q, sources: null },
    ]);
    try {
      const r = await api<{ answer: string; sources: Source[] }>("/chat", {
        method: "POST",
        body: JSON.stringify({ question: q }),
      });
      setMsgs((m) => [
        ...m,
        { id: `a-${Date.now()}`, role: "assistant", content: r.answer, sources: r.sources },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setInput(q);
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  return (
    <div className="flex h-full w-full flex-col">
    {msgs.length > 0 && (
        <div className="flex justify-end border-b border-rule bg-surface px-4 md:px-6">
          <button
            onClick={() => setConfirmClear(true)}
            className="px-2 py-3 text-xs text-muted underline-offset-4 hover:text-bad hover:underline"
          >
            Clear chat
          </button>
        </div>
      )}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        {msgs.length === 0 && !busy && (
          <div className="mx-auto mt-8 max-w-md text-center">
            <p className="font-serif text-2xl">Ask a question about your documents</p>
            <p className="mt-2 text-sm text-muted">
              Upload a PDF first. Each answer lists the pages it came from.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => setInput(s)}
                  className="rounded-md border border-rule bg-surface px-3 py-3 text-left text-sm hover:bg-paper"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-ink px-4 py-2.5 text-sm text-white">
                {m.content}
              </p>
            </div>
          ) : (
            <Answer
              key={m.id}
              msg={m}
              question={msgs[i - 1]?.role === "user" ? msgs[i - 1].content : ""}
            />
          )
        )}

        {busy && <p className="text-sm text-muted">Searching your documents...</p>}
        <div ref={endRef} />
      </div>

      <div className="border-t border-rule bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:p-4">
        {error && (
          <p role="alert" className="mb-2 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={1000}
            placeholder="Ask about your documents"
            aria-label="Your question"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-md border border-rule bg-surface px-3 py-2.5 text-base text-ink md:text-sm"
          />
          <button
            onClick={() => void send()}
            disabled={busy || !input.trim()}
            className="min-h-11 rounded-md bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-ink/90 disabled:opacity-40"
          >
            Ask
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">
          Answers can be wrong. Open the sources to check them.
        </p>
      </div>
    {confirmClear && (
        <ConfirmDialog
          title="Clear this chat?"
          message="All questions and answers will be permanently deleted. Your documents are not affected."
          confirmLabel="Clear chat"
          danger
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => void clearChat()}
        />
      )}
    </div>
  );
}