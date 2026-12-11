"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import DocumentPanel from "@/components/DocumentPanel";

type Tab = "docs" | "chat";

export default function Home() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("docs");

  useEffect(() => {
    api<{ email: string }>("/auth/me")
      .then((u) => setEmail(u.email))
      .catch(() => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  if (!email) return <p className="p-6 text-muted">Loading...</p>;

  const tabClass = (t: Tab) =>
    `flex-1 py-3 text-sm font-medium ${
      tab === t ? "border-b-2 border-ink text-ink" : "text-muted"
    }`;

  return (
    <div className="flex h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <header className="flex items-center justify-between gap-3 border-b border-rule bg-surface px-4 py-3 md:px-5">
        <h1 className="truncate font-serif text-lg md:text-xl">Ask your documents</h1>
        <div className="flex shrink-0 items-center gap-3 text-sm">
          <span className="hidden max-w-48 truncate text-muted lg:inline">{email}</span>
          <button
            onClick={logout}
            className="rounded-md border border-rule px-3 py-2 hover:bg-paper"
          >
            Log out
          </button>
        </div>
      </header>

      {/* Tabs: phones only */}
      <div role="tablist" className="flex border-b border-rule bg-surface md:hidden">
        <button
          role="tab"
          aria-selected={tab === "docs"}
          onClick={() => setTab("docs")}
          className={tabClass("docs")}
        >
          Documents
        </button>
        <button
          role="tab"
          aria-selected={tab === "chat"}
          onClick={() => setTab("chat")}
          className={tabClass("chat")}
        >
          Chat
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside
          className={`${
            tab === "docs" ? "block" : "hidden"
          } w-full overflow-y-auto bg-surface p-4 md:block md:w-72 md:shrink-0 md:border-r md:border-rule md:p-5 lg:w-80`}
        >
          <DocumentPanel />
        </aside>
        <main
          className={`${
            tab === "chat" ? "flex" : "hidden"
          } min-w-0 flex-1 items-center justify-center p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:flex`}
        >
          <div className="max-w-sm text-center">
            <p className="font-serif text-2xl">Ask a question about your documents</p>
            <p className="mt-2 text-sm text-muted">
              Upload a PDF first. Answers will appear here with the page they
              came from.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}