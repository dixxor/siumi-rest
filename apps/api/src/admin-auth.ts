import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { db } from "./db.js";

export type AdminIdentity = { id: string; email: string; role: "owner" | "manager" | "content" };
const cookieName = "siumi_admin";
const allowedOrigin = process.env.WEB_ORIGIN ?? "http://localhost:5174";
export function configuredWebsiteOrigin() { return allowedOrigin; }
export function isAllowedWebsiteOrigin(origin?: string, referer?: string) {
  let candidate = origin;
  if (!candidate && referer) {
    try { candidate = new URL(referer).origin; } catch { return false; }
  }
  if (candidate === allowedOrigin) return true;
  if (process.env.NODE_ENV === "production" || !candidate) return false;
  try { const url = new URL(candidate); const localHost = url.hostname === "localhost" || url.hostname === "127.0.0.1"; const port = Number(url.port); return url.protocol === "http:" && localHost && port >= 5173 && port <= 5199; } catch { return false; }
}
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function writeAdminCookie(response: Parameters<RequestHandler>[1], token: string) {
  const secure = process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true" ? "; Secure" : "";
  response.setHeader("Set-Cookie", `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=43200${secure}`);
}
export function clearAdminCookie(response: Parameters<RequestHandler>[1]) {
  const secure = process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true" ? "; Secure" : "";
  response.setHeader("Set-Cookie", `${cookieName}=; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=0${secure}`);
}
function sessionToken(request: Parameters<RequestHandler>[0]) {
  const cookies = request.headers.cookie?.split(";") ?? [];
  const pair = cookies.map((entry) => entry.trim()).find((entry) => entry.startsWith(`${cookieName}=`));
  return pair?.slice(cookieName.length + 1);
}

export const requireAdmin: RequestHandler = async (request, response, next) => {
  if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS" && !isAllowedWebsiteOrigin(request.headers.origin, request.headers.referer)) {
    response.status(403).json({ error: "Admin requests must come from the SIUMI REST website." }); return;
  }
  if (!db) { response.status(503).json({ error: "Admin database is not configured." }); return; }
  const token = sessionToken(request);
  if (!token || token.length < 40) { clearAdminCookie(response); response.status(401).json({ error: "Admin sign-in required." }); return; }
  try {
    const result = await db.query(
      `SELECT u.id, u.email, u.role FROM admin_sessions s JOIN admin_users u ON u.id = s.admin_user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active = true`,
      [hashToken(token)],
    );
    if (!result.rowCount) { clearAdminCookie(response); response.status(401).json({ error: "Admin session expired. Sign in again." }); return; }
    response.locals.admin = result.rows[0] as AdminIdentity;
    next();
  } catch (error) {
    console.error("Admin session validation failed:", error);
    response.status(503).json({ error: "Admin sign-in could not be checked." });
  }
};

export function allowRoles(...roles: AdminIdentity["role"][]): RequestHandler {
  return (_request, response, next) => {
    const admin = response.locals.admin as AdminIdentity | undefined;
    if (!admin || !roles.includes(admin.role)) { response.status(403).json({ error: "Your admin role cannot perform this action." }); return; }
    next();
  };
}

export function hashAdminToken(token: string) { return hashToken(token); }
export { cookieName };



