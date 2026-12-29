import { httpServerHandler } from "cloudflare:node";
import { env as workerEnv } from "cloudflare:workers";
import * as process from "node:process";
import { setPhotoStorage } from "../apps/api/src/photo-storage";

type WorkerEnv = {
  SUPABASE_URL?: string;
  SUPABASE_STORAGE_KEY?: string;
  SUPABASE_PHOTO_BUCKET?: string;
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
    const globalEnv = workerEnv as WorkerEnv;
    setPhotoStorage({
      url: env.SUPABASE_URL ?? globalEnv.SUPABASE_URL,
      key: env.SUPABASE_STORAGE_KEY ?? globalEnv.SUPABASE_STORAGE_KEY,
      bucket: env.SUPABASE_PHOTO_BUCKET ?? globalEnv.SUPABASE_PHOTO_BUCKET,
      worker: true,
    });
    applyBindings(env);
    applyBindings(workerEnv as WorkerEnv);
    if (new URL(request.url).pathname === "/api/__bindings") {
      const { configuredWebsiteOrigin } = await import("../apps/api/src/admin-auth.js");
      return Response.json({
        envDatabaseUrl: typeof env.DATABASE_URL,
        envWebOrigin: typeof env.WEB_ORIGIN,
        globalDatabaseUrl: typeof (workerEnv as WorkerEnv).DATABASE_URL,
        globalWebOrigin: typeof (workerEnv as WorkerEnv).WEB_ORIGIN,
        processDatabaseUrl: typeof process.env.DATABASE_URL,
        processWebOrigin: typeof process.env.WEB_ORIGIN,
        envSupabaseUrl: typeof env.SUPABASE_URL,
        envSupabaseKey: typeof env.SUPABASE_STORAGE_KEY,
        envSupabaseBucket: typeof env.SUPABASE_PHOTO_BUCKET,
        globalSupabaseUrl: typeof globalEnv.SUPABASE_URL,
        globalSupabaseKey: typeof globalEnv.SUPABASE_STORAGE_KEY,
        globalSupabaseBucket: typeof globalEnv.SUPABASE_PHOTO_BUCKET,
        supabaseUrlValue: env.SUPABASE_URL ?? globalEnv.SUPABASE_URL,
        supabaseBucketValue: env.SUPABASE_PHOTO_BUCKET ?? globalEnv.SUPABASE_PHOTO_BUCKET,
        envWebOriginValue: typeof env.WEB_ORIGIN === "string" ? env.WEB_ORIGIN : undefined,
        processWebOriginValue: process.env.WEB_ORIGIN,
        apiAllowedOrigin: configuredWebsiteOrigin(),
      });
    }
    if (!handler) {
      const { default: server } = await import("../apps/api/src/index");
      handler = httpServerHandler(server) as WorkerHandler;
    }
    return handler.fetch(request, env, ctx);
  },
};
