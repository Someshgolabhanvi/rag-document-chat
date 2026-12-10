import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { pool } from "./db";
import { authRouter } from "./routes-auth";
import { documentsRouter } from "./routes-documents";

const app = express();

app.use(cors({ origin: process.env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/auth", authRouter);
app.use("/documents", documentsRouter);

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