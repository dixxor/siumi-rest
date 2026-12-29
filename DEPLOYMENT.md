# SIUMI REST online deployment

The repository contains a React website and an Express API. The Cloudflare Worker entry point in `worker/index.ts` connects the API to the Worker runtime. Static website assets are served from `apps/web/dist`.

## Cloudflare build settings

Use the repository root as the root directory.

- Build command: `npm run build:cloudflare`
- Deploy command: `npx wrangler deploy`
- Worker name: `siumi-rest` (as set in `wrangler.jsonc`)

The build command installs the API and website dependencies and builds the website. Commit the source files and both application lockfiles to the branch used by Cloudflare. The production website uses the same origin for API requests unless `VITE_API_BASE_URL` is set to another address.

## Before accepting bookings

The Worker still needs a working production database integration. The existing API uses a PostgreSQL connection through `DATABASE_URL`. Cloudflare Workers may require an adapted connection using Hyperdrive and runtime bindings. The current adapter has not been verified against a live database. The deployment operator must complete and verify the database integration and existing migrations before using the admin and booking features.

Check the deployed website, the `/admin` page and `/api/health` after deployment. A healthy endpoint alone does not confirm that reservations or admin changes persist.

## Local development

The existing local API and website commands remain available in the root package scripts.
