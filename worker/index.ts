import { httpServerHandler } from "cloudflare:node";
import { env } from "cloudflare:workers";
import * as process from "node:process";

if (typeof env.WEB_ORIGIN === "string") process.env.WEB_ORIGIN ??= env.WEB_ORIGIN;

const { default: server } = await import("../apps/api/src/index");

export default httpServerHandler(server);
