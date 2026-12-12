# Greyline CRM v2

An internal CRM for a managed IT services business that took a lead from first contact to quote, client and invoice. An LLM agent scored every incoming lead, drafted a first reply, and auto-sent only the drafts that cleared a configurable confidence threshold; everything else waited in a human approval queue.

> Public snapshot of a private repository. Internal planning docs, runbooks and deployment details were removed, and personal and client details were replaced with placeholders.

## What it does

- **Lead inbox** fed by three channels: a bearer-token API for the website form and a WhatsApp helpdesk, a Meta lead ads webhook, and a polling fallback for missed webhook deliveries.
- **AI agent** that scores each lead (0 to 100), drafts a reply, and returns a confidence value. Drafts above the threshold are emailed automatically; the rest land in an approval queue with approve, edit, reject and "replied outside CRM" actions.
- **Per-source controls**: auto-send can be switched off per lead source, and the threshold is set from the UI. WhatsApp leads never auto-send.
- **Quotes** built from a per-user service catalog with 15% VAT and term options, numbered from a Postgres sequence, exported as PDF.
- **Quote acceptance** that, in one transaction, creates or activates the client at the quote's monthly value and issues a numbered invoice (also exportable as PDF).
- **Dashboard** with lead inflow by source, stat cards, a "needs attention" list and an activity feed; global search and a notifications bell.
- **Admin email notifications** for every new lead, on a separate mail transport from client-facing replies.

## Architecture

```
 website form ──┐                                         ┌── LLM (OpenAI-compatible
 WhatsApp desk ─┼─ POST /api/enquiries (bearer) ──┐       │    chat completions)
                │                                 ▼       │
 Meta lead ads ─┼─ POST /api/integrations/meta ─► ingest ─┼─► runAgentForLead ─► SMTP (client reply)
   (webhook,    │    (HMAC-verified)              │       │         │
    poller)  ───┘                                 ▼       │         └────────► SMTP (admin notify)
                                             PostgreSQL ◄─┘
                                                  ▲
 Staff browser ─► Next.js App Router UI + /api/* (NextAuth session)
```

- `app/api/*`: route handlers; `proxy.ts` gates every non-public route on a session and sets security headers.
- `lib/agent/*`: prompt building, LLM call, JSON parsing, the classify rule and the run orchestrator.
- `lib/integrations/*`: integration token auth and Meta signature verification, mapping and ingestion.
- `lib/repos/*`: Prisma data access per entity. `lib/pdf/*`: quote and invoice PDFs.
- `scripts/*`: user and token admin, the Meta poller, and a fake-ingest tool for local testing.

## Stack

TypeScript 5, Next.js 16 (App Router, standalone output), React 19, Tailwind CSS 3, NextAuth v5 (credentials, JWT sessions), Prisma 6 with PostgreSQL 16, Zod 4, Nodemailer 7, @react-pdf/renderer, bcryptjs. Tests: Vitest 4, Testing Library, jsdom.

## How it ran in production

Taken from the files in `deploy/`:

- A single Linux VPS. The Next.js standalone build ran as a systemd service under a dedicated user, bound to loopback behind a Caddy reverse proxy, with Cloudflare in front.
- `deploy/deploy.sh`: `git pull --ff-only`, `npm ci`, `prisma migrate deploy`, build, copy static assets into the standalone bundle, restart the service.
- Secrets lived in an env file outside the repo (mode 600) that systemd and the deploy scripts load.
- Nightly backup (systemd timer): `pg_dump` piped into restic, stored in Cloudflare R2, kept 14 daily and 8 weekly.
- Weekly restore drill (systemd timer): restores the latest DB snapshot into a scratch database, checks core tables and that at least one user exists, then drops it. Fails loudly if any step fails.
- Meta lead poller (systemd timer, every 5 minutes) as a fallback for missed webhook deliveries.

## Security and reliability

- **Webhook auth**: Meta deliveries are verified with HMAC-SHA256 over the raw request body using `timingSafeEqual`, before the body is parsed. Fails closed on any malformed header.
- **Integration tokens**: stored only as SHA-256 hashes; shown once at creation; support rotation with a 48-hour grace window, revocation and last-used tracking.
- **Idempotent ingestion**: a unique `metaLeadgenId` dedupes webhook retries and poller overlap, and a concurrent-insert race (Prisma `P2002`) resolves to the existing row.
- **Agent never loses a lead**: `runAgentForLead` never throws. LLM failures, timeouts (15 s) or invalid JSON (Zod-validated) leave the lead in `reviewing` for a human.
- **No false "sent" state**: a reply row is created as `awaiting_approval` and flipped to `auto_sent` only after the email succeeds. Lead status is re-read just before sending so a disqualify during the LLM call is respected.
- **No double sends**: the approval path rejects a reply that has already been decided.
- **Logins**: bcrypt (12 rounds), a dummy hash so unknown emails cost the same time, per-IP rate limiting.
- **Rate limits** on the enquiries API per token and per IP; security headers and a CSP with `frame-ancestors 'none'` on every response.
- Webhook processing runs the slow LLM step after the response via `after()`, and one bad change never fails a whole batch.

## Testing

Vitest, split into two suites:

- Unit and component tests (jsdom): 32 test files covering the agent pieces, auth, rate limiting, validation, PDFs, email rendering, the route auth gate and the main UI views.
- Database tests against a real Postgres: 17 files in `tests/db/` covering ingestion, the agent run, quotes, invoices, quote acceptance, reply actions and search. They run sequentially because they share one database.

```bash
npm test           # unit and component suite
npm run test:db    # DB-backed suite (needs npm run db:up and db:migrate first)
npm run typecheck  # tsc --noEmit
npm run lint
```

## Run it locally

Requires Node.js and Docker.

```bash
cp .env.example .env          # then fill in values
npm install                   # also runs prisma generate
npm run db:up                 # Postgres 16 in Docker
npm run db:migrate
npm run user:create -- <email> "<name>" <password> admin
npm run dev                   # http://localhost:3000/login
```

To push test leads through the pipeline:

```bash
npm run token:create -- <name>     # prints a bearer token once
npm run fake:ingest -- <token>
```

Environment variables (see `.env.example`):

- Core: `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST`
- LLM: `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` (leave the key empty and leads fall back to manual review)
- Client email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
- Admin notifications: `NOTIFY_SMTP_HOST`, `NOTIFY_SMTP_PORT`, `NOTIFY_SMTP_USER`, `NOTIFY_SMTP_PASS`, `NOTIFY_FROM`, `NOTIFY_TO` (empty password makes notifications a logged no-op)
- Meta lead ads: `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_ACCESS_TOKEN`, `META_FORM_IDS`

Other scripts: `token:list`, `token:rotate`, `token:revoke`, `meta:poll`, `build`, `start`.

Built by Matt Jacobson.
