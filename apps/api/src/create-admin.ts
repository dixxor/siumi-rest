import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "./db.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_INITIAL_PASSWORD;
if (!db) throw new Error("DATABASE_URL is required.");
if (!email || !password || password.length < 12) throw new Error("Set ADMIN_EMAIL and a temporary ADMIN_INITIAL_PASSWORD of at least 12 characters in apps/api/.env.");
const passwordHash = await bcrypt.hash(password, 12);
try {
  await db.query("INSERT INTO admin_users (email, password_hash, role) VALUES ($1, $2, 'owner')", [email, passwordHash]);
  console.log(`Created the owner account for ${email}. Remove ADMIN_INITIAL_PASSWORD from apps/api/.env now.`);
} finally { await db.end(); }
