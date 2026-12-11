"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import DocumentPanel from "@/components/DocumentPanel";

export default function Home() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    api<{ email: string }>("/auth/me")
      .then((u) => setEmail(u.email))
      .catch(() => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  if (!email) return <p className="p-6 text-gray-600">Loading...</p>;

  return (
    <div className="flex h-screen flex-col bg-gray-50">
      <header className="flex items-center justify-between border-b bg-white px-4 py-2">
        <h1 className="font-semibold text-gray-900">Chat with your documents</h1>
        <div className="flex items-center gap-3 text-sm text-gray-600">
          <span>{email}</span>
          <button onClick={logout} className="rounded border px-2 py-1">
            Log out
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="w-80 shrink-0 border-r bg-gray-50 p-4">
          <DocumentPanel />
        </aside>
        <main className="flex flex-1 items-center justify-center text-gray-500">
          Chat goes here (next step)
        </main>
      </div>
    </div>
  );
}