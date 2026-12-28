import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db } from "./db.js";

if (!db) throw new Error("DATABASE_URL is required to apply migrations.");
const folder = resolve(process.cwd(), "migrations");
const files = (await readdir(folder)).filter((file) => file.endsWith(".sql")).sort();
await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (migration_name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
for (const file of files) {
  const { rowCount } = await db.query("SELECT 1 FROM schema_migrations WHERE migration_name = $1", [file]);
  if (rowCount) { console.log(`Skip ${file} (already applied)`); continue; }
  const sql = await readFile(resolve(folder, file), "utf8");
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (migration_name) VALUES ($1)", [file]);
    await client.query("COMMIT");
    console.log(`Applied ${file}`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
await db.end();
