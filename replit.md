# ComfiDental Patient Experience Hub

Website, live online booking and staff appointment system for ComfiDental (Comfidental Inc.), a family dental practice in Belleville, St Michael, Barbados.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080 in Replit)
- `pnpm --filter @workspace/comfidental run dev` — run the website (needs `PORT`, `BASE_PATH`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/db run push` — apply DB schema changes (runs automatically after merges)
- `pnpm --filter @workspace/api-server run test` — API tests (needs a **separate, disposable** `DATABASE_URL`; tests wipe all tables)
- `pnpm --filter @workspace/api-server run create-admin -- owner@example.com "Dr Name"` — create/reset an owner account; prints a temporary password
- `pnpm --filter @workspace/api-server run jobs` — run the automation once (also runs every 15 min inside the API)
- Required env: `DATABASE_URL`, `INTAKE_ENCRYPTION_KEY` (for online health forms; `openssl rand -base64 32`, back it up). First deploy: `ADMIN_BOOTSTRAP_EMAIL` + `ADMIN_BOOTSTRAP_PASSWORD` (remove after first sign-in). Optional: `PUBLIC_SITE_URL`, `ALLOWED_ORIGINS`, `NOTIFY_PROVIDER`, `DISABLE_JOBS=1`.
- See `docs/OPERATIONS.md` for go-live, backups and security notes.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5, helmet, express-rate-limit, cookie sessions (server-side)
- DB: PostgreSQL + Drizzle ORM
- Web: React 19 + Vite + Tailwind 4 + TanStack Query, react-router
- Validation: Zod schemas shared between web and API in `lib/contracts`
- Tests: Vitest + Supertest

## Where things live

- `lib/db/src/schema/index.ts` — all tables (source of truth for the DB)
- `lib/contracts/src` — shared Zod schemas, API types, website content defaults, Barbados time helpers, slot algorithm (`availability.ts`)
- `artifacts/api-server/src/routes` — `public.ts` (website/booking), `auth.ts`, `admin/*` (staff area)
- `artifacts/api-server/src/lib` — booking logic (`appointments.ts`), availability, notifications, settings/seed, audit, crypto
- `artifacts/comfidental/src/pages` — public website; `src/admin` — staff area (lazy-loaded bundle at `/admin`)
- `artifacts/comfidental/src/hooks/use-site.ts` — public content/hours/types from `/api/public/site`
- Brand assets: `artifacts/comfidental/src/assets/brand`

## Architecture decisions

- Website and API share one origin (Replit routes `/api` to the API). No CORS by default; staff cookies are HttpOnly + SameSite=Strict, and POSTs must be JSON (CSRF defence).
- Bookings take a Postgres advisory lock per practice-local date and re-check availability inside the transaction, so two patients can never get the same slot.
- Barbados is UTC-4 all year (no DST), so local⇄UTC conversion uses a fixed offset (`lib/contracts/src/time.ts`).
- Patients manage bookings with a random link token stored only as a SHA-256 hash; "find my booking" (reference + phone) issues a fresh token.
- Notifications go through `lib/notifications.ts`. With no provider configured every message is stored with status `disabled`; adding WhatsApp/email later means implementing a provider, not changing booking code.
- Intake answers are health data: stored only as AES-256-GCM ciphertext (`lib/intake.ts`), never logged, never shown back to the patient; staff views are audited.
- Automation (`lib/jobs.ts`) is idempotent via outbox dedupe keys: attendance requests (48h before), feedback requests (on completion), recall reminders, waiting-list offers and expiry. With no messaging provider the messages appear under Staff → Patient messages for copy-and-send.
- Waiting-list matches are computed live from availability, so they are always current.
- Editable website text lives in `site_settings.content` (validated by `contentSchema`); defaults are in `lib/contracts/src/content.ts`.

## Product

- Public site: home, services, about, contact, privacy; live booking with real availability; confirmation with reference, private manage link and calendar (.ics) download; manage page to reschedule/cancel; find-my-booking.
- Release 2: online health questionnaire, attendance confirmation, waiting list (public + staff) with automatic matching, feedback requests and follow-up, routine recalls, patient message queue, advanced operational reports.
- Staff area: today dashboard, day/week calendar, appointment actions (confirm, check-in, complete, no-show, move, cancel, notes), new bookings (with override), patients and history, availability (hours, closures, booking rules, appointment types), website content editor, reports + CSV export, staff accounts and activity log (owner only).

## User preferences

- Brand name is written **ComfiDental**; legal name Comfidental Inc. Tagline: "Comfort. Confidence. Care."
- WhatsApp and email are out of scope until the user approves them — do not add messaging integrations.
- No orthodontics content.

## Gotchas

- Tests truncate every table — never point the test run at the live database.
- The web build needs `PORT` and `BASE_PATH` set (Replit provides them).
- Changing opening hours does not move existing appointments.
- Service pages and the hero render from content defaults until `/api/public/site` responds.
