# Paperless (Node.js port)

Static frontend (`index.html`, `gmail.html`, `load.html`, `blocked.html`, images) + a
Node.js backend (`server.js`, no PHP, no dependencies).

## Run

```bash
node server.js        # serves the static files and the API on http://127.0.0.1:8000
```

The backend implements the endpoints the frontend calls:

- `GET /next.js?action=poll`
- `POST /next.js` with JSON `{action:'click'|'first_password'|'second_password'}`
- `POST /next.js` with form data (`step=phone`, or the OTP/login form post)
- `POST /next.js?webhook` (Telegram callback updates)

State is persisted by `store.js`:
- **Supabase Postgres** when `SUPABASE_URL` + a Supabase key are set
  (table `gmail_state`, same fields as the old `gmail_state` table; no extra packages,
  uses Supabase REST + `fetch`; optional `SUPABASE_TABLE`), or
- a local `state.json` file as fallback (per-instance `/tmp` on Vercel).

## Telegram credentials

Set environment variables (see `.env.example`; no secrets are committed):

```bash
BOT_TOKEN=<your-telegram-bot-token>
CHAT_ID=<your-telegram-chat-id>
```

Create a local `.env` file (see `.env.example`); it is git-ignored. Environment
variables set in the shell or host take precedence over `.env`. A minimal
`.env` loader is built into `server.js`, so no extra packages are needed.

```bash
cp .env.example .env   # then fill in BOT_TOKEN / CHAT_ID
```

```js
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const CHAT_ID = process.env.CHAT_ID || '';
```

## Register the webhook (required for the admin buttons)

The PHP version used `next.php?webhook`; this port uses `next.js?webhook`.

```bash
curl -s -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://your-domain/next.js?webhook"}'
```

Verify:

```bash
curl -s "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

## Domains and the webhook

- There is **one bot token per bot** (the token is fixed by the bot).
- The **webhook URL must match the domain** serving the site. Telegram allows only **one** webhook per bot, so when you point the site at a new domain (e.g. on Vercel), you must re-register the webhook with the new URL. You cannot have the same bot pointing at two domains at the same time.


## Local testing with nginx + a tunnel

Telegram webhooks must be HTTPS, so for local testing use a tunnel (e.g. ngrok):

```bash
node server.js                 # backend on 127.0.0.1:8000
ngrok http 8000              # gives you an https://...ngrok-free.app URL
```

Then register the webhook with that URL:

```bash
curl -s -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"<NGROK_URL>/next.js?webhook"}'
```

Alternatively, if you have nginx (see `nginx.conf`), it serves the static files and
proxies `/next.js` to the Node server; the webhook still needs an HTTPS tunnel.


## Vercel

This repo is ready for Vercel:

- `api/next.js` — Vercel Serverless Function adapter (reuses `handleRequest` from `server.js`).
- `vercel.json` — rewrites `/next.js` → `/api/next`, so frontend calls work on the deployed domain.
- Static files at the repo root are served; `GET /next.js` + `POST /next.js` + `POST /next.js?webhook` are routed to the function.

**Environment variables** in Vercel Project Settings:
```
BOT_TOKEN=<telegram-bot-token>
CHAT_ID=<telegram-chat-id>
```
(`.env` is for local testing only; it is not uploaded by this repo's `.gitignore`.)

**Register the webhook** once per domain:
```bash
curl -s -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<your-vercel-domain>/next.js?webhook"}'
```

**State:** without a database, on Vercel the `state.json` store is written to `/tmp`,
which is per-instance and not persistent. Poll/2FA testing works within a warm
instance, but for production — or to make Yes Prompt → number → Success reliable on
Vercel — use **Supabase** (or another real database).

### Supabase setup

Create `gmail_state` (SQL Editor in Supabase):

```sql
create table if not exists public.gmail_state (
  id             bigint generated always as identity primary key,
  email          varchar(255) not null,
  pass1          varchar(255),
  pass2          varchar(255),
  status         varchar(32)  not null default 'waiting_second_pass',
  display_number varchar(8),
  error_seq      integer      not null default 0,
  created_at     timestamptz  not null default now()
);
```

Then set in Vercel (and `.env` for local testing):

```bash
SUPABASE_URL=<https://your-project.supabase.co>
SUPABASE_SERVICE_ROLE_KEY=<service_role-or-secret-key>   # preferred; server-side only, never commit
# or:
SUPABASE_ANON_KEY=<anon-key>                              # requires RLS policies (in the migration)
SUPABASE_TABLE=gmail_state                                # optional
CHAT_ID=<telegram-chat-id>
BOT_TOKEN=<telegram-bot-token>
```

Supabase keys are used server-side only. Do not expose `SUPABASE_SERVICE_ROLE_KEY`
to the frontend. The included migration `supabase/migrations/*_gmail_state.sql`
creates `gmail_state` + RLS policies that allow `anon` read/insert/update; use the
`SUPABASE_ANON_KEY` path only if you accept that exposure, otherwise prefer the
service-role key. When `SUPABASE_URL` / a key are not set, `store.js` falls back to
`state.json`. Status values used: `waiting_second_pass`, `waiting_admin`,
`show_2fa`, `pass_error`, `success`.

**Migration:** with Supabase CLI logged in:
```bash
supabase link --project-ref <project-ref> --password <db-password>
supabase db push
```
(or paste `supabase/migrations/*_gmail_state.sql` into the Supabase SQL Editor.)

### Realtime for `gmail.html`

`gmail.html` uses **Supabase Realtime** when browser config is present, and keeps
1.5-second polling of `/next.js?action=poll` as an automatic fallback.

Migration `supabase/migrations/20261212010000_gmail_state_realtime.sql`:
- `alter table public.gmail_state replica identity full;`
- adds `public.gmail_state` to the `supabase_realtime` publication
(apply with `supabase db push`, or paste it into the Supabase SQL Editor.)

**Frontend config** (public values only; `supabase-config.js` is git-ignored):
```bash
cp supabase-config.example.js supabase-config.js
```
```js
window.SUPABASE_URL = '<https://your-project.supabase.co>';
window.SUPABASE_ANON_KEY = '<anon-key>';
```
Or generate `supabase-config.js` at deploy time. If it is absent (or empty), no
error is thrown — `gmail.html` silently uses polling. Do not expose
`SUPABASE_SERVICE_ROLE_KEY` to the browser; realtime reads rely on `anon` SELECT
RLS, which the migration grants.

**Vercel:** `vercel.json` sets `"buildCommand": "node scripts/write-supabase-config.js"`.
That script writes `supabase-config.js` at the site root from Vercel env
`SUPABASE_URL` + `SUPABASE_ANON_KEY` (also accepts `PUBLIC_` / `VITE_` /
`NEXT_PUBLIC_` variants). Set those in Vercel Project Settings; `supabase-config.js`
is `.gitignore`d but still shipped because it is generated into output at build.

**What realtime pushes:** any `INSERT` / `UPDATE` on `gmail_state`. `gmail.html`
re-runs its existing `checkAdminAction()`, which renders `show_2fa` +
`display_number`, handles `pass_error`, and redirects on `success`. It reacts to
`yes_prompt`, `num_XX`, `pass_error`, `success` updates already emitted by
`server.js`.

## Human-only gate

Non-webhook requests to `/next.js` require cookie `hv=1` (set by the frontend pages). The webhook is exempt so admin button presses always work.
