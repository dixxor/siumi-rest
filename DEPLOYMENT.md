# SIUMI REST online deployment

The repository contains a React website and an Express API. The Cloudflare Worker entry point in `worker/index.ts` connects the API to the Worker runtime. Static website assets are served from `apps/web/dist`.

## Cloudflare build settings

Use the repository root as the root directory.

- Build command: `npm run build:cloudflare`
- Deploy command: `npx wrangler deploy`
- Worker name: `siumi-rest` (as set in `wrangler.jsonc`)

The build command installs the API and website dependencies and builds the website. Commit the source files and both application lockfiles to the branch used by Cloudflare. The production website uses the same origin for API requests unless `VITE_API_BASE_URL` is set to another address.

## Configure admin sign-in and bookings

The Worker does not read `apps/api/.env`. It needs its own database secret and website-origin variable. If these are missing, `/admin` can show **“Admin database is not configured”** or **“Sign-in must start from the SIUMI REST website.”**

### 1. Create a PostgreSQL database

Create a PostgreSQL database with a connection endpoint that allows connections from Cloudflare Workers. If using Supabase, follow [SUPABASE-SETUP.md](./SUPABASE-SETUP.md) to get its PostgreSQL connection string. Keep the connection string private.

### 2. Add the database settings locally and prepare the database

From the project folder, run this PowerShell command:

```powershell
Copy-Item .\apps\api\.env.example .\apps\api\.env
```

In VS Code, open `apps/api/.env` and fill in:

- `DATABASE_URL` — the private PostgreSQL connection string.
- `WEB_ORIGIN` — keep `http://localhost:5174` for these setup commands.
- `ADMIN_EMAIL` — the email you want to use to sign in to `/admin`.
- `ADMIN_INITIAL_PASSWORD` — a private temporary password of at least 12 characters.

Then open a terminal in the project folder and run:

```powershell
npm run db:migrate
npm run admin:create
```

These commands create the database tables and the first admin account. After they succeed, remove the value of `ADMIN_INITIAL_PASSWORD` from `apps/api/.env`. Do not put that password in Cloudflare.

### 3. Add the database secret in Cloudflare

1. Sign in to the [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Open **Workers & Pages**, then select the `siumi-rest` Worker.
3. Open **Settings** and find **Variables and Secrets**.
4. Add a **Secret** named `DATABASE_URL`. Paste the same PostgreSQL connection string used in `apps/api/.env`, then save.

Do not put the database connection string in `wrangler.jsonc`, commit it, or send it in chat. The project currently reads `DATABASE_URL` directly; creating a Hyperdrive binding by itself will not connect it.

### 4. Allow sign-in from your live website

1. In the same Worker's **Settings → Variables and Secrets** section, add a **Variable** named `WEB_ORIGIN`.
2. Set its value to your live website's origin: the protocol and domain only, with no path or trailing slash. For example, if the admin page is `https://siumi-rest.example/admin`, enter `https://siumi-rest.example`.
3. Select **Deploy** to apply the setting. Do not use `http://localhost:5174` here; that value is only for local development.

The website's origin is the address shown in the browser when you open `/admin`. The configured Worker compatibility date makes these settings available to the API.

### 5. Redeploy and test

Redeploy `siumi-rest` after applying the Worker settings. Open `https://YOUR-WEBSITE-DOMAIN/api/health` and confirm it returns a healthy response. Then open `https://YOUR-WEBSITE-DOMAIN/admin` and sign in using the email and password from step 2.

If sign-in still fails, confirm that `DATABASE_URL` points to the same database you migrated, `WEB_ORIGIN` exactly matches the website origin, and the database endpoint is reachable from Cloudflare Workers. A healthy `/api/health` response alone does not confirm database connectivity or persistence.

Cloudflare recommends Hyperdrive for PostgreSQL connection pooling. This project has not yet integrated a Hyperdrive binding, so verify the chosen PostgreSQL endpoint and connection behavior before accepting real bookings.

## Local development

The existing local API and website commands remain available in the root package scripts.
