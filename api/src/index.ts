import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { pool } from "./db";
import { authRouter } from "./routes-auth";
import { documentsRouter } from "./routes-documents";
import { rateLimit } from "express-rate-limit";
import { chatRouter } from "./routes-chat";

const app = express();

app.use(cors({ origin: process.env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const limiter = (max: number, windowMin: number) =>
  rateLimit({
    windowMs: windowMin * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please slow down." },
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
  } catch {
    res.status(500).json({ ok: false, db: "down" });
  }
});

await pool
  .query(
    `UPDATE documents SET status = 'failed',
     error = 'Interrupted by a server restart. Please upload again.'
     WHERE status = 'processing'`
  )
  .catch(console.error);

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API listening on :${port}`));