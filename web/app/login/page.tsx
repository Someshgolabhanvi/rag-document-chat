"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "mt-1 w-full rounded-md border border-rule bg-surface px-3 py-2 text-ink placeholder:text-muted/70";

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-ink p-12 text-white lg:flex">
        <p className="font-serif text-xl">Ask your documents</p>

        <div className="max-w-md">
          <h2 className="font-serif text-4xl leading-tight">
            Ask in plain language. Check every answer against the page.
          </h2>
          <p className="mt-3 text-white/70">
            Upload contracts, policies or reports, then ask questions instead of
            searching through them.
          </p>

          <div className="mt-8 space-y-3" aria-label="Example conversation">
            <p className="text-xs text-white/50">Example with a rental agreement</p>

            <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-white/10 px-3 py-2 text-sm">
              Can I cancel my rental agreement early?
            </p>

            <div className="rounded-lg bg-surface p-4 text-ink">
              <p className="font-serif text-lg leading-snug">
                Yes. You need to give 60 days' written notice and pay an early
                cancellation fee of two months' rent.
              </p>
              <p className="mt-4 border-l-2 border-ink pl-3 font-serif text-sm leading-relaxed text-muted">
                ...the Tenant may end this agreement early by giving{" "}
                <mark className="bg-marker px-0.5 text-ink">
                  sixty (60) days written notice
                </mark>{" "}
                and paying{" "}
                <mark className="bg-marker px-0.5 text-ink">
                  an early termination fee equal to two months rent
                </mark>
                ...
              </p>
            </div>
          </div>
        </div>

        <p className="text-sm text-white/60">
          Your documents are private to your account.
        </p>
      </section>

      <section className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm">
          <p className="mb-8 font-serif text-xl lg:hidden">Ask your documents</p>
          <h1 className="font-serif text-3xl">
            {mode === "login" ? "Log in" : "Create your account"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {mode === "login"
              ? "Pick up where you left off."
              : "Upload a document and start asking questions."}
          </p>

          <label className="mt-6 block text-sm font-medium">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
            />
          </label>
          <label className="mt-4 block text-sm font-medium">
            Password
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className={input}
            />
          </label>

          {error && (
            <p role="alert" className="mt-4 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-6 w-full rounded-md bg-ink px-3 py-2.5 font-medium text-white transition-colors hover:bg-ink/90 disabled:opacity-50"
          >
            {busy ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError("");
            }}
            className="mt-4 w-full text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            {mode === "login"
              ? "New here? Create an account"
              : "Already have an account? Log in"}
          </button>
        </form>
      </section>
    </main>
  );
}