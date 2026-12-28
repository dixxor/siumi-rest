# SIUMI REST: free Supabase setup

Supabase gives this website a hosted PostgreSQL database and a dashboard for viewing tables. The SIUMI REST website's **`/admin` page** is still where you manage reservations and hotel content; Supabase Studio is mainly for database setup and troubleshooting.

Supabase currently offers a Free plan with a 500 MB database. Free projects can pause after a week of low activity, so you may need to resume the project in Supabase before the website can use it again. Check the current limits before relying on the free tier for real hotel bookings.

## One-time setup

1. Create a project in the [Supabase Dashboard](https://supabase.com/dashboard) and choose the Free plan. Save the database password somewhere private. This is separate from both your Supabase website login and the SIUMI REST admin sign-in password.
2. When the project is ready, click **Connect**. If the page shows `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE`, you are viewing a frontend framework/API snippet; those are not what this site's current backend needs. In the Connect window, choose the **Connection string** tab or option, select **Session pooler**, and copy its PostgreSQL URI. Use Session pooler because the direct database connection timed out on this computer. Replace `[YOUR-PASSWORD]` with the database password you set. Keep this whole connection string private. See Supabase's [PostgreSQL connection instructions](https://supabase.com/docs/guides/database/connecting-to-postgres).
3. In this project, copy `apps/api/.env.example` to `apps/api/.env`.
4. In `apps/api/.env`, replace `DATABASE_URL` with the full Supabase connection string. Keep `WEB_ORIGIN=http://localhost:5174`. Set `ADMIN_EMAIL` to the email you want for the SIUMI REST admin account and `ADMIN_INITIAL_PASSWORD` to a private password of at least 12 characters.
5. From the project folder, run these commands:

   ```powershell
   npm run db:migrate
   npm run admin:create
   ```

6. Remove the `ADMIN_INITIAL_PASSWORD` value from `apps/api/.env` after the owner account has been created.
7. Start the site with `npm run dev`, then sign in at `http://localhost:5174/admin` using the email and password from step 4.

If database commands say `password authentication failed`, reset the **database password** in the Supabase Connect dialog or Database Settings → Database access → Password access. Update the password in the `DATABASE_URL` connection string, then retry `npm run db:migrate`. If the password contains characters such as `@`, `#`, `?`, or spaces, URL-encode them in the connection string.

`.env` is ignored by Git. Do not share or commit the database connection string or admin password. If Supabase shows a password placeholder in its connection string, replace that placeholder locally; do not paste the finished string into chat.

## What you use each dashboard for

- **SIUMI REST `/admin`:** reservations, room information and room photo paths, gallery drafts and publishing, offers, website text, enquiry text, and dining menu.
- **Supabase Dashboard / Studio:** create or resume the database project, check database status and usage, and inspect tables if setup needs troubleshooting. You do not need to edit tables for normal website content updates.
