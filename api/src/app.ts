import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { pool } from "./db";
import { authRouter } from "./routes-auth";
import { documentsRouter } from "./routes-documents";
import { chatRouter } from "./routes-chat";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 0));
app.use(cors({ origin: process.env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  next();
});

const limiter = (max: number, windowMin: number) =>
  rateLimit({
    windowMs: windowMin * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please slow down." },
    skip: () => process.env.DISABLE_RATE_LIMIT === "1", // only the test runner sets this
  });

app.use("/auth/login", limiter(10, 15));
app.use("/auth/signup", limiter(10, 60));
app.use("/auth", authRouter);
app.use("/documents", documentsRouter);
app.use("/chat", limiter(20, 1), chatRouter);

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, db: "up" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, db: "down" });
  }
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number })?.status ?? 500;
  if (status >= 500) console.error(err);
  res
    .status(status)
    .json({ error: status === 400 ? "Bad request" : "Something went wrong" });
});