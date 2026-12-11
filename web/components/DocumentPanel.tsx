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

const badge: Record<Doc["status"], string> = {
  processing: "bg-yellow-100 text-yellow-800",
  ready: "bg-green-100 text-green-800",
  failed: "bg-red-100 text-red-800",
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


  const load = useCallback(async () => {
    try {
      setDocs(await api<Doc[]>("/documents"));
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
      await api(`/documents/${d.id}`, { method: "DELETE" });
      await load();
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <section className="flex h-full flex-col gap-3">
      <div>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf"
          onChange={onPick}
          className="hidden"
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50"
        >
          {uploading ? "Uploading..." : "Upload PDF"}
        </button>
        <p className="mt-1 text-xs text-gray-500">
          PDF only, up to 20 MB. Scanned PDFs are not supported.
        </p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <ul className="flex-1 space-y-2 overflow-y-auto">
        {docs.length === 0 && (
          <li className="text-sm text-gray-500">No documents yet.</li>
        )}
        {docs.map((d) => (
          <li key={d.id} className="rounded border border-gray-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-gray-900" title={d.name}>
                  {d.name}
                </p>
                <p className="text-xs text-gray-500">
                  v{d.version}
                  {d.status === "ready" && !d.is_active && " · replaced by a newer version"}
                </p>
              </div>
              <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${badge[d.status]}`}>
                {d.status}
              </span>
            </div>
            {d.status === "failed" && d.error && (
              <p className="mt-1 text-xs text-red-600">{d.error}</p>
            )}
            <button
              onClick={() => setDialog({ kind: "delete", doc: d })}
              className="mt-2 text-xs text-red-600 hover:underline"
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