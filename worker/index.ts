import { httpServerHandler } from "cloudflare:node";
import { env } from "cloudflare:workers";
import * as process from "node:process";

if (typeof env.WEB_ORIGIN === "string") process.env.WEB_ORIGIN = env.WEB_ORIGIN;
if (typeof env.DATABASE_URL === "string") process.env.DATABASE_URL = env.DATABASE_URL;
if (typeof env.DATABASE_SSL === "string") process.env.DATABASE_SSL = env.DATABASE_SSL;
if (typeof env.COOKIE_SECURE === "string") process.env.COOKIE_SECURE = env.COOKIE_SECURE;

const { default: server } = await import("../apps/api/src/index");

export default httpServerHandler(server);
