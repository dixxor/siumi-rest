# SIUMI REST

A React + TypeScript hotel website and Express API for SIUMI REST in Nallathanniya.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- PostgreSQL 14 or newer for online availability and reservation requests

## Local setup

1. Copy `apps/api/.env.example` to `apps/api/.env` and set a private PostgreSQL connection string.
2. Copy `apps/web/.env.example` to `apps/web/.env` if you need to change the API URL.
3. From this folder, run `npm install`, then `npm run install:apps`.
4. Create a PostgreSQL database and run `npm run db:migrate`.
5. Set `ADMIN_EMAIL` and a private `ADMIN_INITIAL_PASSWORD` (at least 12 characters) in `apps/api/.env`, then run `npm run admin:create`. Remove the password from that file after the owner account is created. Never use the example password.
6. Sign in at <http://localhost:5174/admin> and add verified room information before expecting live room choices.
7. Run `npm run dev`. Open <http://localhost:5174>; the API health route is <http://localhost:4000/api/health>.

Run `npm run build` to build both applications. The reservation form checks live confirmed availability when the database is configured. When Meta WhatsApp credentials are set, the API can send an approved template notification to the hotel and records whether Meta accepted the request. Otherwise, it opens a prefilled WhatsApp message for the guest to review and send. An accepted API request does not prove delivery, and the reservation remains pending until staff confirm it.

### Optional hotel WhatsApp notifications

To enable automated hotel notifications, add the Meta access token and WhatsApp Business phone number ID to `apps/api/.env`; keep these values private. In WhatsApp Manager, create and get approval for the template named by `WHATSAPP_TEMPLATE_NAME` (default `siumi_reservation_request`) in the language set by `WHATSAPP_TEMPLATE_LANGUAGE` (default `en`). Its body must contain nine text placeholders in this order: booking reference, guest name, guest phone, email, room, guest count, check-in, check-out, and special requests. Set `WHATSAPP_TO` to the hotel's recipient number in international format. The integration uses Meta's versioned Graph API messages endpoint and requires an approved template for template messages. See Meta's [WhatsApp Business Platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) and [template message guidance](https://developers.facebook.com/docs/whatsapp/api/messages/message-templates/interactive-message-templates/).

## Architecture

- `apps/web` — React, Vite, TypeScript, Tailwind, React Router, Motion, and Lucide icons.
- `apps/api` — Express REST API with Helmet, CORS, Zod validation, rate limiting, password hashing, sessions, and PostgreSQL.
- `apps/api/migrations` — versioned PostgreSQL schema migrations for rooms, reservations, admin accounts, offers, gallery, and editable site content.

Reservation requests remain pending until a hotel administrator confirms them. A PostgreSQL exclusion constraint prevents overlapping confirmed stays for the same room. Pending requests do not block a room; availability is checked again during confirmation. Admin sessions use HTTP-only, same-site cookies and store only hashed session tokens. Guest details and admin actions require authenticated routes.

Gallery and room image fields currently accept image URLs. File uploads and cloud storage are planned for the integrations phase. Destination photography is credited in `apps/web/public/IMAGE-CREDITS.md`; room and dining mood images are clearly labeled and must be replaced with SIUMI REST photographs before launch.

Never commit `.env` files or paste production secrets into source code.


