---
name: Throughline app
description: Architecture and design decisions for the Throughline meeting-to-action MVP.
---

# Throughline

Meeting-to-action MVP in the pnpm monorepo. User pastes a meeting transcript →
Anthropic Claude extracts action items → fans out to Linear (issue), Notion (page),
Slack (summary). Kanban board: Todo / In Progress / In Review / Done.

- Stack: Express 5 API (`artifacts/api-server`) + React-Vite web (`artifacts/throughline`),
  Drizzle/Postgres (`lib/db`), OpenAPI-driven zod + hooks (`lib/api-spec`, `lib/api-zod`).
- Scope decisions: Linear + Notion + Slack only; single-user.

## Resilience contract (important)
**Why:** external services (Anthropic + 3 connectors) may be unconfigured at any time.
**How to apply:**
- The DB is the source of truth. Core loop (ingest → board → status → stats) must work on DB alone.
- Fan-out and writeback are best-effort: each tool wrapped in try/catch, never throws;
  returns status `not_connected` / `created` / `posted` / `synced` / `error`.
- Server must boot with no Anthropic/connector env vars (clients are resolved lazily).
- Ingest deliberately returns **503** when Anthropic is not configured — it does NOT
  fabricate empty extraction. Failing explicitly beats a silent fake fallback; the web
  frontend handles the 503 gracefully.

## Anthropic gate
The user connects Anthropic via the Replit "sign in" option (NOT phone verify, NOT own
API key). Extraction reads `AI_INTEGRATIONS_ANTHROPIC_BASE_URL` + `_API_KEY` env vars.

## Linear status round-trip
**Why:** Linear has no native `in_review` state type; "In Review" is usually type `started`,
which collides with `in_progress` on the way back.
**How to apply:** outbound, prefer a `started`-type state whose name matches /review/i for
`in_review`; inbound webhook maps `started` + name /review/i back to `in_review`.

## Webhook auth
`POST /webhook/linear` verifies HMAC-SHA256 over the raw body against
`LINEAR_WEBHOOK_SECRET` (header `linear-signature`). Raw body is captured via the
`express.json({ verify })` hook in `app.ts`. If the secret env var is unset, it logs a
warning and processes anyway (dev convenience).
