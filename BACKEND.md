# Enquiry backend

The showroom's enquiry form saves product enquiries and showroom visit requests to PostgreSQL. It is part of the Next.js app, so there is no separate service: one route handler, a small workflow module and a Prisma schema.

Released in `v1.2.0-fullstack` on 23 Dec 2026, merged into `main` from the branch `backend-integration`, which was built on `v1.1.0-desktop`.

## At a glance

- **Endpoint:** `POST /api/inquiry`. There is no route that reads enquiries back.
- **Storage:** PostgreSQL through Prisma ORM 7.10 and its `pg` driver adapter.
- **Modes:** `off` (the default: nothing is collected), `demo` (saved, marked as demo data) and `live` (real enquiries).
- **Protection:**
  - validation on both sides, with matching database checks
  - duplicate protection with an idempotency key and a content hash
  - rate limits per visitor and for the whole site
  - a honeypot field and a link-count spam check
  - an origin check and a body size limit
- **Email:** optional, through Resend. It is sent only after the row is saved, and a failed email is retried. The database is the record.
- **No new runtime dependencies beyond the database driver:**
  - runtime: `@prisma/client`, `@prisma/adapter-pg`, `pg`, `server-only`
  - development: `prisma`, `dotenv`, `tsx`
  - no validation library, no email SDK and no rate-limit service

## How a request flows

```
form (ContactSection) ── POST /api/inquiry, JSON + idempotencyKey
  │
  ▼
app/api/inquiry/route.ts       origin check, JSON only, ≤ 16 KB, never cached
  │
  ▼
lib/enquiries/service.ts       1 parse and validate (lib/enquiries/validation.ts)
  │                            2 mode off? answer 503, touch nothing
  │                            3 same idempotency key seen? answer with that enquiry (200)
  │                            4 rate limits: visitor 10 min, visitor 1 day, site 1 hour (429)
  │                            5 same content in the last 15 min? answer with that enquiry (200)
  │                            6 save (201); spam is saved as SPAM and never emailed
  ▼
lib/enquiries/prisma-store.ts  PostgreSQL (enquiries, rate_limit_buckets)
  │
  └─ after the response ─► lib/enquiries/notify.ts  email through Resend (optional)
                           failed? row stays FAILED; npm run enquiries:notify retries it
```

`service.ts` does not import Next.js or Prisma. The route passes it a store, so the tests can run the same workflow against the real database or against a store that fails on purpose.

## Modes

| `ENQUIRY_MODE` | Needs | What the visitor sees | What is stored |
|---|---|---|---|
| `off` (default) | nothing | A note above the form: it isn't collecting enquiries, so don't enter real details. Submitting still runs the checks, then says nothing was sent or saved. | nothing |
| `demo` | `DATABASE_URL` | A note: enquiries go to a test database, nobody replies, use made-up details. The answer shows a reference. | the enquiry, with `is_demo = true` |
| `live` | `DATABASE_URL`, `ENQUIRY_HASH_SECRET` (32+ characters), `NEXT_PUBLIC_PRIVACY_URL` | No note. A "Privacy notice" link under the form. The answer shows a reference and says that an enquiry doesn't book a visit. | the enquiry |

If the mode that was asked for is missing something it needs, the site falls back to `off` and logs what is missing on the server (`enquiry_config_error`). It never collects data without its settings. The page reads the mode when it is built, so rebuild or redeploy after changing it. The API always reads the current settings.

## Database

Two tables, created by `prisma/migrations/20261223000000_create_enquiries/migration.sql`. The schema is `prisma/schema.prisma`.

### `enquiries`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid`, primary key | UUID v7, made by Prisma (time-ordered) |
| `reference` | `varchar(16)`, unique | Shown to the visitor, e.g. `BM-7K3Q9X`. Random (Crockford base32), not derived from the id |
| `category` | enum `enquiry_category` | `SHOWROOM_VISIT`, `PRICING`, `QUESTION` (the form's "I'd like" choice) |
| `equipment_slug` | `varchar(64)`, nullable | A slug from `data/products.ts`; null means the whole floor |
| `name` | `varchar(100)` | 2–100 characters |
| `email` | `varchar(254)` | |
| `phone` | `varchar(32)`, nullable | Optional |
| `message` | `varchar(2000)` | 10–2,000 characters |
| `status` | enum `enquiry_status` | `NEW` (default), `IN_PROGRESS`, `CLOSED`, `SPAM` |
| `is_demo` | `boolean` | Saved in demo mode |
| `idempotency_key` | `uuid`, unique | Sent by the form; makes retries safe |
| `content_hash` | `char(64)` | SHA-256 of the normalised email, category, station and message, for duplicate detection |
| `notification_status` | enum `notification_status` | `NOT_REQUIRED`, `PENDING`, `SENT`, `FAILED` |
| `notification_attempts` | `integer` | Email attempts so far (at most 5) |
| `notified_at` | `timestamptz(3)`, nullable | When the email was accepted |
| `created_at`, `updated_at` | `timestamptz(3)` | Stored in UTC |

- **Indexes:**
  - unique on `reference` and on `idempotency_key`
  - `(status, created_at)` for working through the queue
  - `(content_hash, created_at)` for the duplicate check
  - `(notification_status, created_at)` for the retry job
- **CHECK constraints:** they repeat the validation rules: reference format, name and message length, email shape, phone characters, slug format, a 64-hex hash, and attempts ≥ 0. So a bad row is refused even if a script skips the API. Prisma does not manage CHECK constraints and leaves them alone.

### `rate_limit_buckets`

| Column | Type | Notes |
|---|---|---|
| `key` | `char(64)` | HMAC-SHA256 of the visitor's address (or `site`) and the window. The address itself is never stored |
| `window_start` | `timestamptz(3)` | Start of a fixed window |
| `count` | `integer` | Requests in that window |

The primary key is `(key, window_start)`, and an index on `window_start` makes clean-up fast. Counting is one `INSERT … ON CONFLICT DO UPDATE … RETURNING`, so two requests at the same moment cannot both read the old count. About 1 request in 50 deletes buckets older than two days.

### What is collected, and what is not

- **Stored:** only what the visitor typed (name, email, optional phone, optional station, request type, message), plus the bookkeeping above.
- **Not stored:** no IP address, user agent, cookie or tracking id. The rate limiter keeps a keyed hash per time window, and these are deleted after two days.
- **Never readable from outside:** no route reads enquiries. `lib/server/db.ts` imports `server-only`, so the build fails if browser code ever imports the database client. A test checks that GET, PUT, PATCH and DELETE answer 405.
- **Not kept out of logs entirely:** the server logs event names, ids and error types. A database error message is cut to its first line before it is logged.

## API

### `POST /api/inquiry`

Request (`Content-Type: application/json`, at most 16 KB):

```json
{
  "name": "Asha Demo",
  "email": "asha@example.com",
  "phone": "",
  "equipment": "smart-squat-rack",
  "category": "showroom_visit",
  "message": "Could I try the squat rack on Saturday?",
  "idempotencyKey": "6f1c2b8e-3d4a-4f5b-9c6d-7e8f9a0b1c2d",
  "company": ""
}
```

- `category` is one of `showroom_visit`, `pricing` or `question`.
- `equipment` is a product slug, or `""` for the whole floor.
- `idempotencyKey` is a UUID that the form makes once per enquiry and resends with every retry of the same text.
- `company` is the hidden honeypot field.

The types are in `lib/enquiries/contract.ts` and are shared by the form and the server.

Success:

```json
{ "ok": true, "data": { "reference": "BM-7K3Q9X", "receivedAt": "2026-12-23T10:15:00.000Z", "duplicate": false, "demo": true } }
```

Failure, always the same shape:

```json
{ "ok": false, "error": { "code": "validation_failed", "message": "Please check the highlighted fields.", "fields": { "email": "Please enter a valid email address." } } }
```

| Status | `code` | When |
|---|---|---|
| 201 | | Saved now |
| 200 | | Already saved: the same key again, or the same content within 15 minutes (`duplicate: true`, with the first enquiry's reference) |
| 400 | `invalid_json` | The body is not JSON, a field is not text, or the idempotency key is missing or invalid |
| 403 | `forbidden_origin` | Posted from another site's page |
| 409 | `idempotency_conflict` | A key that was already used for different text |
| 413 | `payload_too_large` | Over 16 KB |
| 415 | `unsupported_media_type` | Not `application/json` |
| 422 | `validation_failed` | Field errors in `fields` |
| 429 | `rate_limited` | Too many requests. `retryAfterSeconds` and a `Retry-After` header say when to try again |
| 503 | `enquiries_disabled` | Mode `off`, or a mode missing its settings |
| 503 | `storage_unavailable` | The database is unreachable or refused the write. Nothing was saved |
| 500 | `internal_error` | Anything unexpected. Nothing was saved |

- **Headers:** every answer carries `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
- **Error messages:** they are written for visitors. They never carry stack traces, SQL or connection details, and a test checks this.
- **Other methods:** GET, PUT, PATCH and DELETE answer 405.

### Rate limits

- **Defaults:**
  - 5 enquiries per visitor in 10 minutes (`ENQUIRY_LIMIT_PER_10_MIN`)
  - 20 per visitor per day (`ENQUIRY_LIMIT_PER_DAY`)
  - 200 for the whole site per hour (`ENQUIRY_LIMIT_SITE_PER_HOUR`)
- **Retries:** a retry with the same idempotency key is answered before the limits are counted, so retrying never uses up the allowance.
- **Which address:**
  - The visitor's address is `x-real-ip`, or failing that the last entry of `x-forwarded-for`.
  - Vercel and most reverse proxies set these and overwrite what a visitor sends.
  - On a server that faces the internet directly, a visitor could choose these headers, and the site-wide hourly cap is then the limit that still holds. In that case, put the site behind a proxy that sets them.

### Spam

- **Honeypot:** the hidden `company` field.
- **Links:** a message with more than three links.
- **What happens:** either way the enquiry is saved with status `SPAM` and never emailed, so a false alarm can be found and answered. The visitor gets the normal answer.
- **Not included:** no CAPTCHA. See the decisions below.

## Email notification (optional)

Email is off until `RESEND_API_KEY`, `ENQUIRY_NOTIFY_FROM` and `ENQUIRY_NOTIFY_TO` are all set.

1. The enquiry is saved with `notification_status = PENDING` in the same insert.
2. After the response has gone, `after()` from `next/server` claims the row with one `UPDATE` and sends a plain-text email to the team, with `Reply-To` set to the visitor.
3. Success sets `SENT` and `notified_at`. Failure sets `FAILED` and logs the error.
4. `npm run enquiries:notify` retries `PENDING` and `FAILED` rows older than a minute, up to five attempts each. Run it from cron, a scheduled CI job or a platform cron.
5. Every email carries Resend's `Idempotency-Key: bm-enquiry-<id>`, so a retry of the same enquiry cannot send a second copy within 24 hours.

A failed or slow email can never lose an enquiry or delay the visitor's answer. Next.js documents `after()` as best effort, and that is why the retry job exists.

## Environment variables

`.env.example` lists every variable with comments. Copy it to `.env`, which git ignores, and never commit real values.

| Variable | Needed for | Notes |
|---|---|---|
| `ENQUIRY_MODE` | | `off` (default), `demo` or `live` |
| `DATABASE_URL` | demo, live | `postgresql://…`, the connection the site uses. On Neon, the pooled string (`-pooler`). Hosted databases need `?sslmode=require` |
| `DIRECT_URL` | migrations, with a pooler | The direct connection for the Prisma CLI. On Neon, the same string without `-pooler`. `DATABASE_URL_UNPOOLED` (Vercel's name) works too. Without either, the CLI uses `DATABASE_URL` |
| `DATABASE_POOL_MAX` | | Connections per process (default 5) |
| `ENQUIRY_HASH_SECRET` | live | 32+ random characters, the key for the rate-limit HMAC. In demo mode without it, a random per-process key is used |
| `NEXT_PUBLIC_PRIVACY_URL` | live | Link to the privacy notice |
| `NEXT_PUBLIC_SITE_URL` | | The site's public URL. Also allowed as an origin |
| `ENQUIRY_ALLOWED_ORIGINS` | | Extra origins allowed to post, comma-separated |
| `ENQUIRY_LIMIT_PER_10_MIN`, `ENQUIRY_LIMIT_PER_DAY`, `ENQUIRY_LIMIT_SITE_PER_HOUR` | | Rate limits |
| `RESEND_API_KEY`, `ENQUIRY_NOTIFY_FROM`, `ENQUIRY_NOTIFY_TO` | email | All three, or email stays off |
| `TEST_DATABASE_URL` | tests | A database whose name contains `test`. The tests write to it freely |

`INQUIRY_WEBHOOK_URL` from v1.0 is no longer used. The database replaced the webhook.

## Local setup

You need Node.js 20.19 or newer (Prisma 7's minimum) and PostgreSQL 14 or newer.

1. **Get a database.** Choose one of these:
   - **Docker:** `docker compose up -d`. It starts PostgreSQL 17 on `localhost:5432` with the databases `bm_fitness` and `bm_fitness_test`.
   - **Your own PostgreSQL:** for example, the Windows installer from postgresql.org. Create a user and the two databases, for example in psql:
     ```sql
     CREATE ROLE bm LOGIN PASSWORD 'choose-a-local-password';
     CREATE DATABASE bm_fitness OWNER bm;
     CREATE DATABASE bm_fitness_test OWNER bm;
     ```
2. **Configure.**
   - `cp .env.example .env`, or on Windows `copy .env.example .env`.
   - Set `DATABASE_URL`, for example `postgresql://bm:bm-local-only@localhost:5432/bm_fitness`, and `ENQUIRY_MODE=demo`.
3. **Install.** Run `npm install`. It also runs `prisma generate`, which writes the client to `lib/generated/prisma/` (git ignores it).
4. **Create the tables.** Run `npm run db:migrate` (`prisma migrate deploy`).
5. **Add demo data (optional).** Run `npm run db:seed`, which adds five made-up enquiries with `example.com` addresses. Running it again changes nothing.
6. **Run the site.** Run `npm run dev` and open http://localhost:3000. The form now saves to your database. `npm run db:studio` opens Prisma Studio to look at the rows.

The app sets every database session to UTC (`lib/enquiries/pg.ts`). Prisma's driver adapter sends times without an offset, so on a database whose time zone is not UTC (a local install in India defaults to Asia/Kolkata), `updated_at` would otherwise be stored five and a half hours off. This was found and fixed during testing.

## Neon

The demo database is a free Neon project in AWS Singapore (`ap-southeast-1`), set up on 23 Dec 2026.

**Two connection strings.** Neon gives two for the same database:

| | Host | Used by | Why |
|---|---|---|---|
| Pooled | `ep-…-pooler.<region>.aws.neon.tech` | the site (`DATABASE_URL`) | Neon's PgBouncer shares a few database connections among many requests. That suits a serverless site, where each instance opens its own pool |
| Direct | `ep-….<region>.aws.neon.tech` | the Prisma CLI (`DIRECT_URL`) | PgBouncer runs in transaction mode, so it cannot hold the advisory lock that Prisma Migrate keeps for the length of a migration. A migration through the pooler can leave the lock held, and the next one then times out (error P1002) |

`prisma.config.ts` gives the CLI `DIRECT_URL`, and the site keeps `DATABASE_URL`. If the CLI is about to run a migration through a `-pooler` host, it prints a warning.

**Checked against PgBouncer 1.22.** That is the version line Neon's pooler is built on. A local PgBouncer in transaction mode was used, in front of PostgreSQL 16 whose default time zone is Asia/Kolkata:
- The app's UTC session setting (`options=-c TimeZone=UTC`) is accepted.
- PgBouncer restores it for every transaction, even with 200 requests interleaved with clients that don't set it.
- All 28 validation and workflow tests passed through it.
- So did `npm run enquiries:smoke -- --http`, with the site itself on the pooled connection.

**TLS.**
- Neon's strings end in `sslmode=require&channel_binding=require`.
- pg 8 already treats `require` as `verify-full` (it checks Neon's certificate), and warns that pg 9 will weaken it. `lib/enquiries/pg.ts` therefore asks for `verify-full` outright: the same checks today, kept after that upgrade, and no warning.
- The Prisma CLI handles TLS itself, and reads the string as written.

**Sleeping database.** Neon's free plan puts the database to sleep after a few idle minutes and wakes it on the next connection, usually in under a second. The site allows 5 s to connect, and the scripts allow 15 s.

**Checked on the owner's laptop (23 Dec 2026).** These steps were run on Windows against the Neon project, with the mode left at `demo` and email off:
- The migration applied over the direct connection.
- The smoke tests passed.
- An enquiry sent through the form on localhost was saved in Neon under the reference the page showed.

**Steps, in order, from the project folder on your computer:**

1. In `.env`, set `DATABASE_URL` (pooled), `DIRECT_URL` (direct) and `ENQUIRY_MODE=demo`. Leave the email variables empty.
2. `npm run db:check`. It checks both connections, the session time zone and the migration state. It prints no password, user or host.
3. `npm run db:migrate`. This runs `prisma migrate deploy` over `DIRECT_URL`: it applies the one migration and records it in `_prisma_migrations`. It never resets or deletes data.
4. `npm run db:check` again. It should end with "the database is ready".
5. `npm run db:seed` (optional). It adds the five made-up demo enquiries.
6. `npm run enquiries:smoke`. It runs the whole workflow with made-up data, then deletes what it created:
   - save and read back
   - duplicates, a reused key, and three copies at once
   - an invalid enquiry and empty optional fields
   - spam and the rate limit
7. `npm run dev`, then in a second terminal `npm run enquiries:smoke -- --http`. This runs the same checks through `POST /api/inquiry` on the running site. Then try the form at http://localhost:3000/#contact with made-up details.

## Migrations

- **Change the schema:** edit `prisma/schema.prisma`, then run `npm run db:migrate:dev -- --name what-changed`. This creates a new folder in `prisma/migrations/` and applies it to your development database. Commit the folder.
- **Apply migrations elsewhere (CI, production):** run `npm run db:migrate` with `DIRECT_URL` set. It applies pending migrations and never resets data.
- **A migration that stopped half way:** `npm run db:check` reports it. Fix the cause, then run `npx prisma migrate resolve --rolled-back <name>` (or `--applied`, if its changes are in place), and run `npm run db:migrate` again.
- **About the first migration:**
  - It was written by hand, because the cloud workspace where it was built could not download Prisma's schema engine.
  - On 23 Dec 2026 it was checked with Prisma's own schema engine. The check used the WebAssembly build of engine `d1b3f377`, the version the Prisma 7.10.1 CLI uses, through the `pg` driver adapter. It ran on empty PostgreSQL 16 databases used only for the check.

    | Check | Same as | Result |
    |---|---|---|
    | Apply the migrations | `prisma migrate deploy` | `20261223000000_create_enquiries` applied, with its checksum recorded |
    | Migration history | `prisma migrate status` | No drift, and nothing failed or edited |
    | What `migrate dev` would do next | `prisma migrate dev` | No reset and no new migration |
    | The migrated database against the schema | `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` | No difference |
    | The migrations folder, replayed on a shadow database, against the schema | `prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code` | No difference (exit code 0) |
    | Prisma's own SQL for the schema against the file | `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` | Identical, line for line, up to the file's CHECK block. When it starts from nothing, Prisma also writes `CREATE SCHEMA IF NOT EXISTS "public"` |

  - **Control:** in a copy of the schema, one column length was changed, and every check reported the change (`ALTER COLUMN "name" SET DATA TYPE VARCHAR(120)`).
  - **CHECK constraints:** the file ends with 8 on `enquiries` and 1 on `rate_limit_buckets`. They are outside Prisma's model, so the comparisons ignore them, as intended.
  - **Harness fixes:** the test harness gave the driver adapter two small fixes it lacks for this use. It reads Postgres's internal `"char"` catalogue columns as characters, and it closes the shadow database's connections before dropping it. Neither changes the SQL or the comparison.
  - **Repeating the check with the CLI on your computer:**
    1. Create an empty database used only for this.
    2. Point `DATABASE_URL` and `DIRECT_URL` at it.
    3. Run `npm run db:migrate`.
    4. Run `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`.

    Exit code 0 means the database the migration builds matches the schema.

## Running the tests

```bash
npm run db:check                               # settings, connections, migration state (prints no secrets)
npm run enquiries:smoke [-- --http]            # the whole workflow once on the configured database, then cleans up
npm run lint                                   # TypeScript
npm run build                                  # prisma generate + production build

# backend tests: validation (no database), the workflow and the HTTP contract (test database)
DATABASE_URL=$TEST_DATABASE_URL npx prisma migrate deploy          # once
ENQUIRY_MODE=demo DATABASE_URL=$TEST_DATABASE_URL ENQUIRY_LIMIT_SITE_PER_HOUR=10000 npm run build
ENQUIRY_MODE=demo DATABASE_URL=$TEST_DATABASE_URL ENQUIRY_LIMIT_SITE_PER_HOUR=10000 npm run start
BASE_URL=http://localhost:3000 TEST_DATABASE_URL=... npm run test:api

# browser tests, desktop and phone profiles (the form's states, the film, the drawer)
BASE_URL=http://localhost:3000 PW_CHANNEL=chrome npm run test:e2e
```

On Windows PowerShell, set the variables first, for example `$env:ENQUIRY_MODE="demo"`.

- **`tests/api/validation.spec.ts`:** required and optional fields, lengths counted the way PostgreSQL counts them, normalisation, malformed bodies, honeypot and link counting.
- **`tests/api/service.spec.ts`:** against PostgreSQL. Covers:
  - persistence of every field, empty optional fields stored as null, and timestamps in UTC
  - demo and live marking, and refused invalid enquiries
  - a replay of the same key, three identical requests at the same moment (one row), and the 15-minute content duplicate
  - key conflicts, the per-visitor and site-wide rate limits, and spam marking
  - off mode never touching the store, and live mode falling back to off without its settings
  - a dead database (a plain 503 with nothing internal in it) and a failed write
  - email failure and retry, giving up after five attempts, and the database's own CHECK constraints
- **`tests/api/http.spec.ts`:** status codes 201, 200, 400, 403, 413, 415, 422, 429 and 405; the headers; and no internal details in error bodies.
- **`tests/enquiry-form.spec.ts`:** covers:
  - the mode note before typing, client-side errors and focus
  - the loading state and a double click sending only once
  - the saved, demo and duplicate answers, with no appointment promised
  - server field errors, rate limits, a database outage, a non-JSON error page, offline then a retry with the same key, and the disabled backend
  - station preselection from the drawer and from product pages
  - one real end-to-end submission when the site is built in demo mode
- **`tests/experience.spec.ts`**, `tests/viewports.py`, `tests/mobile_check.py`, `tests/motion_check.py` and `tests/cursor_check.py`: the cinematic site, unchanged.

## Choosing hosted services (needs your approval)

No accounts were created and nothing was bought. These are the options, checked on 23 Dec 2026. Prices and limits change, so check each provider's pricing page before choosing.

| Service | Free plan | Catch | Paid from |
|---|---|---|---|
| **Neon** (PostgreSQL) | 100 CU-hours of compute and 1 GB storage per project, no card | Compute sleeps when idle and wakes in under a second | Pay as you go (about $0.106 per CU-hour, $0.35 per GB-month) |
| **Supabase** (PostgreSQL + extras) | 500 MB database, 2 active projects | Free projects pause after a week without activity | $25 a month (Pro) |
| **Prisma Postgres** | 200,000 operations a month (one query each); Prisma's own pages disagree on free storage (500 MB to 2 GB) | The database stops when the operations run out | $10 a month (Starter) |
| **Resend** (email) | 3,000 emails a month, at most 100 a day | Needs a domain you can verify (DNS records) to send from your own address | $20 a month for 50,000 |

For this project the expected cost is nothing. A portfolio site gets far fewer enquiries than any free plan allows. Each enquiry is a few small queries and sends one email.

**Suggestion:** use Neon's free plan for the hosted demo database. It never pauses (it sleeps and wakes in about a second), it works with the `pg` adapter over TCP, and it can be added from Vercel's dashboard. Add Resend only when there is a real inbox to notify and a domain to send from.

## Before taking real enquiries (live mode)

- A privacy notice: who receives the details, why, how long they are kept, and how to ask for deletion. Get it checked for the law that applies; in India that is the Digital Personal Data Protection Act, 2023. It is not written here: it needs the real business details.
- A retention rule, then a scheduled job that applies it. There is no deletion job yet.
- `ENQUIRY_HASH_SECRET`, `NEXT_PUBLIC_PRIVACY_URL` and a hosted `DATABASE_URL` with TLS.
- A proxy or platform that sets `x-real-ip` (Vercel does).
- If email is wanted: a verified sending domain, the three Resend variables, and a schedule for `npm run enquiries:notify`.
- A way for the team to read and answer enquiries. For now that is Prisma Studio or SQL; there is no admin dashboard, as agreed.

## Limitations

- **No admin screen.** Enquiries are read with Prisma Studio or SQL, and status changes are made the same way.
- **Rate limits are only as good as the address.** Without a trusted proxy, the per-visitor limits can be dodged by sending a made-up `x-real-ip`. The site-wide cap still holds.
- **No CAPTCHA.** The honeypot, the link check and the rate limits stop simple bots, not a determined person.
- **Email retries need a scheduler.** Without one, an email that failed in the request stays `FAILED` until `npm run enquiries:notify` is run. The enquiry itself is safe either way.
- **The mode is fixed at build time for the page.** Changing `ENQUIRY_MODE` needs a rebuild for the note above the form to change. The API changes at once.
- **Tested in Chromium only.** The emulated phones and tablets ran in Chromium, not Safari's WebKit, and no real devices or Firefox were tested.
- **Prisma doesn't manage the CHECK constraints.** `migrate dev` will not add or change them. If a validation rule changes, edit the constraint in the new migration's SQL by hand.
