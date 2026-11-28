# ComfiDental — operations guide

## Go-live checklist (Replit)

1. **Database.** Make sure the Replit PostgreSQL database is provisioned (`DATABASE_URL` is set automatically). After pulling this branch, run `pnpm install` and `pnpm --filter @workspace/db run push` (the post-merge script does this for you).
2. **First owner account.** In Replit → Secrets, add:
   - `ADMIN_BOOTSTRAP_EMAIL` — the practice owner's email
   - `ADMIN_BOOTSTRAP_PASSWORD` — a temporary password (12+ characters, letters and numbers)
   - optionally `ADMIN_BOOTSTRAP_NAME`
   Start the app, sign in at `/admin`, choose a new password, then **delete both secrets**. (Alternative: run `pnpm --filter @workspace/api-server run create-admin -- owner@practice.bb "Dr Name"` in the Shell.)
3. **Optional secrets.** `PUBLIC_SITE_URL` (e.g. `https://comfidental.bb`) — used to build manage links inside stored messages. `ALLOWED_ORIGINS` only if another domain must call the API.
4. **Confirm with the practice before launch:** opening hours, address, phone, services copy, privacy notice, booking rules (chairs, minimum notice, change cut-off) and appointment lengths. All are editable in the staff area.
5. **Deploy** both artifacts (website + API Server). Test a real booking end-to-end, then cancel it.
6. **Custom domain.** Point the practice domain at the Replit deployment so the website and `/api` share one origin.

## Backups

- Replit PostgreSQL (Neon) keeps point-in-time history; restore from the Database pane if needed. Check the retention window on your plan.
- For an independent copy, run weekly from the Shell and store the file somewhere private and encrypted:
  `pg_dump "$DATABASE_URL" --no-owner --format=custom -f comfidental-$(date +%F).dump`
  Restore with `pg_restore --clean --no-owner -d "$DATABASE_URL" comfidental-YYYY-MM-DD.dump`.
- Staff can export appointments to CSV from **Appointments** or **Reports** at any time.

## Security summary

- Staff passwords: scrypt hashes; 12+ characters; forced change on first sign-in and after resets; account locks for 15 minutes after 5 failed attempts; sign-in rate-limited.
- Sessions: server-side, HttpOnly, Secure (in production), SameSite=Strict cookie; 12-hour maximum, 2-hour idle timeout; password change signs out other devices; deactivating a user ends their sessions.
- Roles: **owner** (booking rules, appointment types, staff accounts, activity log) and **staff** (everything else).
- Public endpoints are rate-limited; booking has a honeypot; all input validated with Zod.
- Patient manage links are random tokens stored only as hashes. CSV exports neutralise spreadsheet formulas.
- Every staff and patient change is written to the activity log (owner → Activity log).
- No patient data is sent anywhere: notifications are recorded with status `disabled` until a provider is approved.

## Turning on WhatsApp or email later

Implement a provider in `artifacts/api-server/src/lib/notifications.ts`, register it in `providers`, add its credentials as secrets and set `NOTIFY_PROVIDER`. Messages then queue with status `pending` and a sender job delivers them. WhatsApp business-initiated messages need Meta-approved templates first.
