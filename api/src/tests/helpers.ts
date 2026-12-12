import type { AddressInfo } from "node:net";
import { pool } from "../db";
import { app } from "../app";

// Tests create many accounts and questions quickly
process.env.DISABLE_RATE_LIMIT = "1";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

export async function count(sql: string, params: unknown[] = []): Promise<number> {
  const r = await pool.query(sql, params);
  return Number(r.rows[0].n);
}

export function startServer(): Promise<string> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    });
  });
}

export type Res = { status: number; data: any };

export class Client {
  cookie = "";
  userId = "";
  email = "";
  constructor(private base: string) {}

  async req(method: string, path: string, body?: unknown): Promise<Res> {
    const headers: Record<string, string> = {};
    if (this.cookie) headers.cookie = this.cookie;
    let payload: BodyInit | undefined;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(this.base + path, { method, headers, body: payload });
    const setCookies: string[] = (res.headers as any).getSetCookie?.() ?? [];
    for (const c of setCookies) {
      const pair = c.split(";")[0];
      if (pair.startsWith("session=")) this.cookie = pair === "session=" ? "" : pair;
    }
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  }

  upload(name: string, bytes: Uint8Array): Promise<Res> {
    const form = new FormData();
    form.append("file", new Blob([bytes as unknown as BlobPart]), name);
    return this.req("POST", "/documents", form);
  }
}

// Waits until background processing finishes (ready or failed)
export async function waitDone(c: Client, id: string, timeoutMs = 180_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const r = await c.req("GET", "/documents");
    const d = (r.data as any[]).find((x) => x.id === id);
    if (d && d.status !== "processing") return d;
    await sleep(1500);
  }
  throw new Error(`Timed out waiting for document ${id}`);
}

// Asks a question; retries if the free AI service is rate limited
export async function ask(c: Client, question: string): Promise<Res> {
  for (let attempt = 1; ; attempt++) {
    const r = await c.req("POST", "/chat", { question });
    if ((r.status === 502 || r.status === 429) && attempt < 4) {
      await sleep(10_000);
      continue;
    }
    await sleep(1200);
    return r;
  }
}