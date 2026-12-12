"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import ConfirmDialog from "./ConfirmDialog";

export type Doc = {
  id: string;
  name: string;
  version: number;
  status: "processing" | "ready" | "failed";
  is_active: boolean;
  error: string | null;
  created_at: string;
};

const statusLabel: Record<Doc["status"], string> = {
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};
const statusStyle: Record<Doc["status"], string> = {
  processing: "bg-warn-soft text-warn",
  ready: "bg-ok-soft text-ok",
  failed: "bg-bad-soft text-bad",
};
const statusDot: Record<Doc["status"], string> = {
  processing: "bg-warn animate-pulse",
  ready: "bg-ok",
  failed: "bg-bad",
};

export default function DocumentPanel({ onChange }: { onChange?: () => void }) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<
    | { kind: "replace"; file: File; existing: Doc }
    | { kind: "delete"; doc: Doc }
    | null
  >(null);


  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const list = await api<Doc[]>("/documents");
      if (seq === loadSeq.current) setDocs(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load documents");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Poll every 2 seconds while anything is still processing
  const anyProcessing = docs.some((d) => d.status === "processing");
  useEffect(() => {
    if (!anyProcessing) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [anyProcessing, load]);

  // Tell the parent when processing finishes (so chat can refresh if needed)
  const wasProcessing = useRef(false);
  useEffect(() => {
    if (wasProcessing.current && !anyProcessing) onChange?.();
    wasProcessing.current = anyProcessing;
  }, [anyProcessing, onChange]);

  async function upload(file: File) {
    setError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await api("/documents", { method: "POST", body: form });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const existing = docs.find((d) => d.name === file.name && d.is_active);
    if (existing) {
      setDialog({ kind: "replace", file, existing });
    } else {
      void upload(file);
    }
  }

    async function remove(d: Doc) {
    setError("");
    try {
      console.log("Deleting", d.id);
      await api(`/documents/${d.id}`, { method: "DELETE" });
      loadSeq.current++; // discard any list request still in flight
      console.log("Delete OK, reloading list");
      setDocs((cur) => cur.filter((x) => x.id !== d.id));
      await load();
      onChange?.();
    } catch (err) {
      console.error("Delete failed", err);
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <section className="flex h-full flex-col gap-4">
      <div>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf"
          onChange={onPick}
          className="hidden"
        />
        <h2 className="font-serif text-lg">Documents</h2>
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="mt-3 w-full rounded-md bg-ink px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-ink/90 disabled:opacity-50"
        >
          {uploading ? "Uploading..." : "Upload a PDF"}
        </button>
        <p className="mt-2 text-xs text-muted">
          Up to 20 MB. Scanned PDFs without selectable text can't be read.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}

      <ul className="flex-1 divide-y divide-rule overflow-y-auto border-t border-rule">
        {docs.length === 0 && (
          <li className="py-4 text-sm text-muted">
            Nothing here yet. Upload a PDF to get started.
          </li>
        )}
        {docs.map((d) => (
          <li key={d.id} className="py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={d.name}>
                  {d.name}
                </p>
                <p className="mt-0.5 text-xs text-muted">Version {d.version}</p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${statusStyle[d.status]}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusDot[d.status]}`} />
                {statusLabel[d.status]}
              </span>
            </div>
            {d.status === "failed" && d.error && (
              <p className="mt-2 text-xs text-bad">{d.error}</p>
            )}
            <button
              onClick={() => setDialog({ kind: "delete", doc: d })}
                className="mt-1 -ml-2 px-2 py-2.5 text-xs text-muted underline-offset-4 hover:text-bad hover:underline"
            >
              Delete
            </button>
          </li>
        ))}
      </ul>

      {dialog?.kind === "replace" && (
        <ConfirmDialog
          title="Replace existing document?"
          message={`You already have "${dialog.file.name}" (version ${dialog.existing.version}). Uploading creates a new version and permanently replaces the old one. Answers will come only from the new version.`}
          confirmLabel="Upload and replace"
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            const f = dialog.file;
            setDialog(null);
            void upload(f);
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <ConfirmDialog
          title="Delete this document?"
          message={`"${dialog.doc.name}" (v${dialog.doc.version}) will be permanently removed, along with any answers that cited it. This cannot be undone.`}
          confirmLabel="Delete"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            const d = dialog.doc;
            setDialog(null);
            void remove(d);
          }}
        />
      )}
    </section>
  );
}