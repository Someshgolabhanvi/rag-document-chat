import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "node:path";
import { fileTypeFromBuffer } from "file-type";
import { pool } from "./db";
import { requireAuth } from "./auth";

export const documentsRouter = Router();

const MAX_BYTES = 20 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
});

function receiveFile(req: Request, res: Response, next: NextFunction) {
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === "LIMIT_FILE_SIZE"
          ? "File too large (max 20 MB)"
          : "Invalid upload";
      res.status(400).json({ error: msg });
      return;
    }
    if (err) {
      console.error(err);
      res.status(500).json({ error: "Upload failed" });
      return;
    }
    next();
  });
}

documentsRouter.post("/", requireAuth, receiveFile, async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "No file uploaded (field name must be 'file')" });
    return;
  }

  // Check the real content, not the extension
  const type = await fileTypeFromBuffer(file.buffer);
  if (type?.mime !== "application/pdf") {
    res.status(415).json({ error: "Only PDF files are supported" });
    return;
  }

  const name = path.basename(file.originalname).trim().slice(0, 200) || "document.pdf";

  try {
    const r = await pool.query(
      `INSERT INTO documents (user_id, name, version, status)
       VALUES ($1, $2,
         COALESCE((SELECT MAX(version) FROM documents WHERE user_id = $1 AND name = $2), 0) + 1,
         'processing')
       RETURNING id, name, version, status, is_active, created_at`,
      [req.userId, name]
    );
    res.status(202).json(r.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save document" });
  }
});

documentsRouter.get("/", requireAuth, async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT id, name, version, status, is_active, error, created_at
       FROM documents WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.userId]
    );
    res.json(r.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not list documents" });
  }
});