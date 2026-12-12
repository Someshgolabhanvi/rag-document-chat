import { app } from "./app";
import { pool } from "./db";

// Uploads left half-done by a crash must not stay stuck on "processing"
await pool
  .query(
    `UPDATE documents SET status = 'failed',
     error = 'Interrupted by a server restart. Please upload again.'
     WHERE status = 'processing'`
  )
  .catch(console.error);

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`API listening on :${port}`));