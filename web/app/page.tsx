"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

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
    <main className="p-6">
      <p className="text-gray-900">Logged in as {email}</p>
      <button onClick={logout} className="mt-4 rounded border px-3 py-1">
        Log out
      </button>
    </main>
  );
}