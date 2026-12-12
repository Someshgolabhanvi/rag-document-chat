"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function DeleteAccountDialog({ onCancel }: { onCancel: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/auth/account", {
        method: "DELETE",
        body: JSON.stringify({ password }),
      });
        onCancel(); // close the dialog
      window.location.replace("/login"); // full reload clears all in-memory state
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete account");
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      onClick={onCancel}
    >
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="del-title"
        className="dialog-in max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-lg border border-rule bg-surface p-5 shadow-xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="del-title" className="font-serif text-xl">
          Delete your account?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Your documents, their extracted text and your chat history will be
          permanently deleted. This cannot be undone. Enter your password to
          confirm.
        </p>
        <label className="mt-4 block text-sm font-medium">
          Password
          <input
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-rule bg-surface px-3 py-2 text-ink"
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-rule px-3 py-3 text-sm hover:bg-paper sm:py-2"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !password}
            className="rounded-md bg-bad px-3 py-3 text-sm font-medium text-white hover:bg-bad/90 disabled:opacity-50 sm:py-2"
          >
            {busy ? "Deleting..." : "Delete account"}
          </button>
        </div>
      </form>
    </div>
  );
}