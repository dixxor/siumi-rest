import { httpServerHandler } from "cloudflare:node";
import * as process from "node:process";

type WorkerEnv = {
  WEB_ORIGIN?: unknown;
  DATABASE_URL?: unknown;
  DATABASE_SSL?: unknown;
  COOKIE_SECURE?: unknown;
};

type WorkerHandler = {
  fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response>;
};

let handler: WorkerHandler | undefined;

function applyBindings(env: WorkerEnv) {
  if (typeof env.WEB_ORIGIN === "string") process.env.WEB_ORIGIN = env.WEB_ORIGIN;
  if (typeof env.DATABASE_URL === "string") process.env.DATABASE_URL = env.DATABASE_URL;
  if (typeof env.DATABASE_SSL === "string") process.env.DATABASE_SSL = env.DATABASE_SSL;
  if (typeof env.COOKIE_SECURE === "string") process.env.COOKIE_SECURE = env.COOKIE_SECURE;
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    applyBindings(env);
    if (!handler) {
      const { default: server } = await import("../apps/api/src/index");
      handler = httpServerHandler(server) as WorkerHandler;
    }
    return handler.fetch(request, env, ctx);
  },
};
