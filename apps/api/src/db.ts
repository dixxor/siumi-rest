import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
export const db = connectionString
  ? new Pool({
      connectionString,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    })
  : null;

if (db) db.on("error", (error) => console.error("PostgreSQL pool error:", error));
