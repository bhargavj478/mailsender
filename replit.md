# MailFlow

A comprehensive email campaign management SaaS — manage contacts, build templates, send campaigns, monitor delivery in real time, and view detailed reports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/mailflow run dev` — run the React frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `SESSION_SECRET`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + Zod validation
- DB: PostgreSQL + Drizzle ORM
- Auth: JWT (access + refresh tokens), bcryptjs, SESSION_SECRET
- Frontend: React + Vite + Tailwind + shadcn/ui, React Query, Wouter routing
- Email: Nodemailer (SMTP)
- API codegen: Orval (from OpenAPI spec in `lib/api-spec/openapi.yaml`)

## Where things live

- `lib/api-spec/openapi.yaml` — source of truth for all API contracts
- `lib/db/src/schema/` — Drizzle schema (users, emailAccounts, contacts, templates, campaigns)
- `lib/api-client-react/src/generated/` — generated React Query hooks
- `lib/api-zod/src/generated/` — generated Zod schemas
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/mailflow/src/pages/` — all React pages
- `artifacts/mailflow/src/layouts/AppLayout.tsx` — sidebar layout for authenticated pages

## Architecture decisions

- Contract-first: OpenAPI spec → codegen → typed hooks + Zod validators (run codegen after any spec change)
- JWT stored in localStorage (`mf_access_token`, `mf_refresh_token`); `setAuthTokenGetter` injects bearer token into all API calls
- SMTP passwords encrypted with AES-256-CBC before DB storage
- Campaign sending is synchronous/in-process (no job queue) — suitable for MVP
- `params` are passed directly to hooks (e.g. `useListCampaigns({ status, page, limit })`), NOT wrapped in `{ params: {...} }`

## Product

- **Auth**: Register, login, JWT refresh, forgot password
- **Dashboard**: Stats cards, daily/weekly graphs, recent campaigns, sending health
- **Email Accounts**: SMTP accounts with provider presets, daily limits, connection testing
- **Contacts**: Contact lists, per-list member management, CSV import
- **Templates**: Rich/HTML/plain text templates with variable insertion and preview
- **Campaigns**: Create, schedule, send, pause, resume, cancel, clone campaigns; live progress polling
- **Logs**: Searchable sending log with campaign/status filters
- **Reports**: Per-campaign delivery, open, click rate breakdown
- **Settings**: Timezone, language, delays, company info, email signature

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Always run `pnpm run typecheck:libs` after changing `lib/*` packages before checking leaf artifacts
- Hook option for enabled: `useGetTemplate(id, { query: { enabled: !isNew } as any })` — React Query v5 requires queryKey in UseQueryOptions which Orval doesn't inject at the call site; use `as any` for the query override object
- `UserSettings` fields: `defaultDelaySeconds`, `signature` (not `defaultDelay` / `emailSignature`)
- `EmailAccount` fields: `email`, `username`, `isEnabled` (not `fromEmail`, `smtpUsername`, `isActive`)
- `Campaign` progress fields: `sentCount`, `totalContacts`, `openCount` (not `sent`, `total`, `openRate`)
- `CampaignReport` fields: `name`, `totalEmails` (not `campaignName`, `totalRecipients`)
- `ContactImportInput` uses `csvData` (not `csv`)
- `ContactInput` uses `listIds: number[]` (not `listId`)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
