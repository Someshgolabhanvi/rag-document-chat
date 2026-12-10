import { readFileSync } from "node:fs";
import { pool } from "./db";

const sql = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");

try {
  await pool.query(sql);
  console.log("Migration complete.");
} catch (err) {
  console.error("Migration failed:", err);
  process.exitCode = 1;
} finally {
  await pool.end();
}