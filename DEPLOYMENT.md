# SIUMI REST online deployment

The Git repository contains two applications. Cloudflare serves the React website from `apps/web`. The Express application in `apps/api` needs its own running server and a Supabase database connection for dynamic hotel features.

## Cloudflare website build

The root `wrangler.jsonc` points Cloudflare Workers Static Assets at the Vite output and enables the single page fallback for routes such as `/admin`.

In the existing Cloudflare Worker, open **Settings → Build → Build Configuration** and use the repository root as the root directory. Set the build command to

```sh
npm run build:cloudflare
```

Keep the Cloudflare root directory at the repository root. The build script enters `apps/web` before installing its locked dependencies and building the site. Ensure `apps/web/package-lock.json` is committed to the branch Cloudflare builds.

Use `npx wrangler deploy` as the deploy command. The Worker name in `wrangler.jsonc` must match the existing Worker name in Cloudflare. Set the build variable `VITE_API_BASE_URL` to the public base address of the running API, with no `/api` suffix. Rebuild after changing it.

## Node API deployment

Run `apps/api` on a hosting service that runs a persistent Node.js 22 server. The API accepts the platform's `PORT` variable. From the repository root, use the following build command

```sh
npm ci --prefix apps/api && npm --prefix apps/api run build
```

Use `npm run start:api` as the start command. The hosting operator must supply the project's database connection privately and initialize the database using the existing migration process. The API health endpoint is `/api/health` on the API's public address.

Once the API is running, set the Cloudflare build variable to that API address and redeploy the website. Production sign-in and reservation handling still need to be verified by the deployment operator before taking guest bookings.

## Deployment status

This configuration publishes the website assets. It does not deploy the Node API or create a Supabase project. The existing Cloudflare Worker must be connected to the intended Git branch for updates to publish.
