import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "./db";
import {
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
} from "./auth";

export const authRouter = Router();

const creds = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(100),
});

authRouter.post("/signup", async (req, res) => {
  const parsed = creds.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email and a password of 8+ characters required" });
    return;
  }
  const { email, password } = parsed.data;
  try {
    const hash = await bcrypt.hash(password, 12);
    const r = await pool.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id",
      [email, hash]
    );
    setSessionCookie(res, r.rows[0].id);
    res.status(201).json({ id: r.rows[0].id, email });
  } catch (err: any) {
    if (err.code === "23505") {
      res.status(409).json({ error: "Email already registered" });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Signup failed" });
  }
});

authRouter.post("/login", async (req, res) => {
  const parsed = creds.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email or password" });
    return;
  }
  const { email, password } = parsed.data;
  try {
    const r = await pool.query(
      "SELECT id, password_hash FROM users WHERE email = $1",
      [email]
    );
    const user = r.rows[0];
    const ok = user && (await bcrypt.compare(password, user.password_hash));
    if (!ok) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    setSessionCookie(res, user.id);
    res.json({ id: user.id, email });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
});

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const r = await pool.query("SELECT id, email FROM users WHERE id = $1", [
    req.userId,
  ]);
  if (!r.rows[0]) {
    res.status(401).json({ error: "Account no longer exists" });
    return;
  }
  res.json(r.rows[0]);
});

authRouter.delete("/account", requireAuth, async (req, res) => {
  const pw = z.object({ password: z.string().min(1).max(100) }).safeParse(req.body);
  if (!pw.success) {
    res.status(400).json({ error: "Password is required to delete your account" });
    return;
  }
  try {
    const r = await pool.query("SELECT password_hash FROM users WHERE id = $1", [
      req.userId,
    ]);
    const ok = r.rows[0] && (await bcrypt.compare(pw.data.password, r.rows[0].password_hash));
    if (!ok) {
      res.status(401).json({ error: "Wrong password" });
      return;
    }
    // Cascades to documents, chunks, conversations, messages
    await pool.query("DELETE FROM users WHERE id = $1", [req.userId]);
    clearSessionCookie(res);
    res.json({ deleted: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not delete account" });
  }
});