# Operations

Installation steps per OS and the systemd/Caddy examples are in the top-level
[`README.md`](../README.md#prerequisites--installation). This page collects the facts an operator or
maintainer needs on top of that.

## Environment variables

`next start` / `next dev` read `.env.local` automatically. **`drizzle-kit`, the seed/reset scripts and the
tests do not** — load it into the shell first: `set -a && . ./.env.local && set +a`.

| Variable | Default when unset | Used by | Notes |
|---|---|---|---|
| `DATABASE_URL` | `postgresql://virtus:virtus_dev_pass@localhost:5432/virtusapp` | `src/db/index.ts`, `drizzle.config.ts` | |
| `PG_POOL_MAX` | `15` | `src/db/index.ts` | Max connections in the pool. |
| `SESSION_SECRET` | `virtusms-local-session-secret` | `hashSessionToken()` | **Must** be a long random value in production (`openssl rand -hex 32`). Changing it signs everyone out. |
| `COOKIE_SECURE` | on when `NODE_ENV=production` | `sessionCookieSecure()` | Set `"false"` only when users reach the app over plain HTTP; otherwise browsers drop the cookie. |
| `NODE_ENV` | — | cookie flag, CM template caching | The CM report template is re-read from disk on every request outside production. |
| `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_SECURE` (`"true"`/other), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | empty → Sandbox Outbox | `getSmtpConfig()` | Each field is overridden by **Settings → SMTP** (`app_settings.smtp_config`) when saved there. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` (≥ 8 chars), `ADMIN_NAME` | — | `src/db/seed.ts` | First Super Admin; only used when the `users` table is empty. |
| `CONFIRM_RESET` | — | `src/db/reset.ts` | Must be `yes` to drop all tables. |
| `TEST_BASE_URL` | `http://127.0.0.1:3000` | `tests/api-and-rbac.test.ts` | |
| `TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD` | — | `tests/api-and-rbac.test.ts` | A Super Admin the suite signs in as. |

## Package scripts

| Script | Command | Notes |
|---|---|---|
| `dev` | `next dev --port 3000` | Uses the same `.next` folder and port as production. |
| `build` / `start` | `next build` / `next start --port 3000` | `build` overwrites `.next` — on a box that is also the live server, this replaces what is being served. |
| `typecheck` | `tsc --noEmit` | Safe anywhere. The main guard against API/UI drift. |
| `lint` | `next lint` | |
| `db:push` | `drizzle-kit push` | Applies `schema.ts` to `DATABASE_URL`. Interactive for destructive changes. |
| `db:generate` / `db:migrate` | drizzle-kit | Not used by the project's workflow (no `drizzle/` folder is committed). |
| `db:seed` | `tsx src/db/seed.ts` | Upserts the 5 system roles by slug; creates the first Super Admin only if there are no users. Safe to re-run. |
| `db:setup` | push + seed | First install. |
| `db:reset` | reset + `push --force` + seed | **Drops every table.** Requires `CONFIRM_RESET=yes`. |
| `test` | `tsx --test tests/*.test.ts` | The API suite needs a running server (see below). |

Calling the binaries directly (`./node_modules/.bin/tsc --noEmit`) skips pnpm's dependency check.

## Health check

`GET /api/health` (no auth):

```json
{ "ok": true, "database": "postgresql", "schedulerActive": true,
  "schedulerLastBeat": "2026-12-08T03:14:00.000Z", "timestamp": "..." }
```

- `ok: false` + HTTP 500 → the database query `SELECT 1` failed.
- `schedulerActive: false` → the instrumentation hook didn't start (e.g. not running under Node runtime).
- `schedulerLastBeat` older than ~2 minutes → the loop is stuck or the process is overloaded.

## Deploying an update

Follow README → *Deploying updates*. The order that keeps the live app safe:

1. Back up: `pg_dump "$DATABASE_URL" -Fc -f ~/virtusapp-backups/virtusapp-$(date +%F-%H%M).dump`
   (use the `pg_dump` matching the server major version; an older client refuses a newer server).
2. If `src/db/schema.ts` changed **additively**: `pnpm db:push` first — the running old build keeps working
   with extra columns.
3. `pnpm build`, then `systemctl --user restart virtusapp`, then check `/api/health`.
4. If the schema change is **not additive** (drops/renames): stop → backup → build → migrate → start, because
   the old build can't run on the new schema. Roll back with `pg_restore --clean --if-exists
   --single-transaction` plus restoring the previous `.next`.

Keep a copy of the previous `.next` (e.g. a tarball) so a bad build can be rolled back without rebuilding.

## Backups and restore

- Data lives only in PostgreSQL (including CM report PDFs, `bytea`). `.env.local` holds secrets and is not in git.
- Restore into a scratch database: `pg_restore --no-owner --no-acl -d <scratch-url> backup.dump`.
- The Recycle Bin keeps deleted records for 30 days; it is not a backup.

## Testing

### Suites

| File | Needs | What it checks |
|---|---|---|
| `tests/service-rules.test.ts` | nothing | `addMonthsUtc`, status from End Date, Service Type mapping, price breakdown, visit spreading, current visit. |
| `tests/cm-report.test.ts` | nothing | CM report completeness rules, placeholder detection, rich text, text wrapping, PNG decoding, PDF structure. |
| `tests/api-and-rbac.test.ts` | a running server + Super Admin credentials | All UI routes return 200; auth boundaries; RBAC across Viewer / Field Engineer / Super Admin; CRUD of every module; Corrective tabs, SLA, resolve → reopen → close; multi-ticket problems; CM report → PDF; Preventive planning; Implementations; POC; Service Numbers; CM Option Unlimited; session timeout; Products/Targets/Teams/Recog. |

```bash
./node_modules/.bin/tsx --test tests/service-rules.test.ts tests/cm-report.test.ts
```

```bash
TEST_BASE_URL=http://127.0.0.1:3101 TEST_ADMIN_EMAIL=admin@example.com TEST_ADMIN_PASSWORD='...' \
  ./node_modules/.bin/tsx --test tests/api-and-rbac.test.ts
```

The API suite **creates and deletes real data** (customers, users, tickets…) and changes settings such as
the session timeout. Never point it at production.

### Testing against a throwaway database

When the checkout you work in is also the live server, don't build or migrate in place. Instead:

1. Copy the repo to a scratch folder (exclude `.git`, `.next`, `node_modules`, `.env.local`) and symlink
   `node_modules` from the original.
2. Start a scratch PostgreSQL cluster (`initdb` + `pg_ctl` on a spare port).
3. `DATABASE_URL=<scratch> ./node_modules/.bin/drizzle-kit push --force`, then seed with `ADMIN_EMAIL` /
   `ADMIN_PASSWORD`.
4. `next build && next start --port 3101` with `DATABASE_URL`, `SESSION_SECRET` and `COOKIE_SECURE=false`.
5. Run the API suite against `TEST_BASE_URL=http://127.0.0.1:3101`.

To test on real data, restore a `pg_dump` of production into the scratch cluster. **Before starting the
scratch server on a copy of production data, delete `app_settings` row `smtp_config` and pass no `SMTP_*`
variables** — the scheduler starts within 8 seconds and would otherwise email real customers and staff.
Seeding won't add an admin when users exist; insert one with an scrypt hash
(`salt:hex(scryptSync(password, salt, 64))`).

### What can't be tested automatically

There is no browser or DOM test harness. UI changes are verified by type-check, build, and manual use (or
a server-side render with mocked providers).

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Sign-in works but every page bounces back to login over HTTP | Cookie is `Secure` but the site is plain HTTP → set `COOKIE_SECURE=false`. |
| Everyone signed out at once | `SESSION_SECRET` changed, or the idle timeout was lowered in Settings → Session. |
| Emails show "Simulated" in Events → Outbox | No SMTP host configured (Sandbox Outbox mode). |
| Emails show "Failed" | SMTP error; the message is in `email_alert_logs.error_message` and the record's Activity History. |
| Reminders/alerts stopped | Check `/api/health` `schedulerLastBeat`; the process must stay running (systemd). |
| `drizzle-kit push` hangs | It's waiting for an interactive answer; run it in a terminal. |
| `db:push` wants to drop NOT NULL constraints on PG18 | drizzle-kit < 0.31. |
| "Can't delete: … is still used by …" | A FK without cascade/set-null (e.g. a role with members). Move the dependants first. |
| "Can't restore …: its customer no longer exists" | Restore the parent from the Recycle Bin first. |
