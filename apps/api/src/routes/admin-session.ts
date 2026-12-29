import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { clearAdminCookie, hashAdminToken, isAllowedWebsiteOrigin, requireAdmin, writeAdminCookie } from "../admin-auth.js";
import { db } from "../db.js";

const router = Router();
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 6, standardHeaders: true, legacyHeaders: false });
const Credentials = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) });
const origin = process.env.WEB_ORIGIN ?? "http://localhost:5174";

router.post("/session", loginLimit, async (request, response) => {
  if (!isAllowedWebsiteOrigin(request.headers.origin, request.headers.referer)) return response.status(403).json({ error: "Sign-in must start from the SIUMI REST website." });
  const parsed = Credentials.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Enter a valid email address and password." });
  if (!db) return response.status(503).json({ error: "Admin sign-in is not configured." });
  const email = parsed.data.email.toLowerCase();
  try {
    const result = await db.query("SELECT id, email, password_hash, role FROM admin_users WHERE email = $1 AND is_active = true", [email]);
    const user = result.rows[0] as { id: string; email: string; password_hash: string; role: string } | undefined;
    if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) return response.status(401).json({ error: "Email or password is incorrect." });
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
    await db.query("INSERT INTO admin_sessions (token_hash, admin_user_id, expires_at) VALUES ($1, $2, $3)", [hashAdminToken(token), user.id, expiresAt]);
    await db.query("UPDATE admin_users SET last_login_at = now() WHERE id = $1", [user.id]);
    writeAdminCookie(response, token);
    return response.json({ admin: { id: user.id, email: user.email, role: user.role }, expiresAt });
  } catch (error) {
    console.error("Admin sign-in failed:", error);
    return response.status(503).json({ error: "Admin sign-in could not be completed." });
  }
});

router.get("/session", requireAdmin, (_request, response) => response.json({ admin: response.locals.admin }));
router.delete("/session", requireAdmin, async (request, response) => {
  const token = request.headers.cookie?.split(";").map((entry) => entry.trim()).find((entry) => entry.startsWith("siumi_admin="))?.slice("siumi_admin=".length);
  if (token && db) await db.query("DELETE FROM admin_sessions WHERE token_hash = $1", [hashAdminToken(token)]).catch((error) => console.error("Could not clear admin session:", error));
  clearAdminCookie(response);
  return response.status(204).end();
});

export { router as adminSessionRouter };



