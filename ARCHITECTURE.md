# Production Architecture

## Monorepo Layout

```text
apps/
  api/                    NestJS modular monolith
    prisma/schema.prisma  PostgreSQL schema and tenant-owned entities
    src/
      modules/            MVC feature modules
      prisma/             Prisma client lifecycle
      shared/             Auth decorators, guards, RBAC, tenant context
  web/                    Next.js 15 App Router frontend
    src/app/              Route groups and dashboard pages
    src/components/       shadcn/ui-style primitives and app shell
    src/lib/              API client, session, navigation, utilities
packages/
  contracts/              Shared TypeScript role/session contracts
  tsconfig/               Shared TS compiler presets
scripts/
  demo-api.mjs            In-memory local demo API (no Docker/Postgres needed)
```

## System & Deployment Architecture

```mermaid
flowchart LR
  Browser["Client Browser (Desktop / Mobile)"]
  Web["Render Frankfurt - @basket/web (Next.js 15 App Router)"]
  API["Render Frankfurt - @basket/api (NestJS REST API)"]
  DB[("Neon Frankfurt - PostgreSQL (Courtvision-db)")]
  Resend["Resend EU (eu-west-1 Ireland)"]
  Aruba["Aruba DNS (courtvisionmanager.pro)"]
  Cron["External Cron Scheduler"]

  Browser -->|"HTTPS"| Web
  Browser -->|"HTTPS REST + Bearer JWT"| API
  Web -->|"Static / App Router"| Browser
  API -->|"Prisma ORM"| DB
  API -->|"HTTPS Email API (Idempotency-Key)"| Resend
  Resend -->|"Svix HMAC Webhook POST /api/v1/mail/webhooks/resend"| API
  Aruba -.->|"SPF / DKIM / CNAME Verification"| Resend
  Cron -->|"POST /api/v1/payments/reminders/run (x-cron-secret)"| API
```

## Backend Modules

- `Auth`: public self-registration (`DIRECTOR`, `PLAYER`, `COACH` — rejecting `SUPER_ADMIN` and `PARENT`), email-or-username login, first-access onboarding (`complete-onboarding`) for director-provisioned accounts, email verification, password reset, refresh-token rotation, logout, current user, and password updates
- `Organizations`: tenant provisioning and branding for `SUPER_ADMIN` / `DIRECTOR`
- `AuditLog`: `AuditLogInterceptor` records who changed what (route and record id, never the body); directors read it at `/dashboard/audit-log`, and entries older than `AUDIT_LOG_RETENTION_DAYS` (365) are deleted at startup and once a day
- `Overview`: role-scoped dashboard summary aggregations (`SUPER_ADMIN`, `DIRECTOR`, `COACH`, `PLAYER`, `PARENT`)
- `Teams`: team CRUD entry points with Prisma repository and row-level scoping
- `Players`: player records, director-exclusive account provisioning (`username` + temporary password, nullable `email`), and parent links with Prisma repository
- `Coaches`: coach records, director-exclusive account provisioning (`username` + temporary password, nullable `email`), and team assignments
- `Unassigned`: svincolati workflow to assign self-registered players, coaches, and directors to an organization or team
- `Trainings`: coach-managed team training schedules. Creating a future training publishes a notice for its team and emails the players in the background, one team at a time. Each player must answer present or absent before the start; moving the training or changing its team clears the answers
- `Matches`: coach-managed fixtures and results
- `Payments`: director-managed player receivables and scheduled reminders (`PaymentRemindersService`)
- `Expenses`: director-managed operating costs
- `Mail`: transport-agnostic sender (Resend HTTP or SMTP) with retries/idempotency, shared responsive HTML templates, and Svix-verified Resend webhooks
- `Health`: liveness/readiness probes and `SUPER_ADMIN` mail diagnostics
- `Notifications`: role-scoped club messages
- `Documents`: tenant-scoped documents (up to 4 MB, stored in the database, or in a private S3-compatible bucket when the `DOCUMENTS_S3_*` variables are set) with audience visibility rules; lists never include the file content

## Tenant Isolation

Every business table contains `organizationId`. Non-super-admin users are scoped from their JWT claim. `SUPER_ADMIN` requests must pass `x-organization-id` when accessing tenant data. The `TenantMiddleware` stores tenant hints in `AsyncLocalStorage`, and `TenantService` resolves the effective organization for services.

## RBAC

Routes use `@Roles(...)` plus global `JwtAuthGuard` and `RolesGuard`.

- `SUPER_ADMIN`: platform-wide administration and tenant provisioning
- `DIRECTOR`: organization management, teams, player/coach provisioning, finances
- `COACH`: trainings, matches, player visibility/editing
- `PLAYER`: schedules, matches, own payments/documents
- `PARENT`: linked children's teams, schedules, payments, documents

## Initial API Surface

```text
POST  /api/v1/auth/register
POST  /api/v1/auth/login
POST  /api/v1/auth/complete-onboarding
GET   /api/v1/auth/verify-email
POST  /api/v1/auth/resend-verification
POST  /api/v1/auth/forgot-password
POST  /api/v1/auth/reset-password
POST  /api/v1/auth/refresh
POST  /api/v1/auth/logout
GET   /api/v1/auth/me
PATCH /api/v1/auth/me/password
PATCH /api/v1/auth/users/:id/password

GET   /api/v1/overview
GET   /api/v1/organizations
POST  /api/v1/organizations
GET   /api/v1/organizations/:id

GET    /api/v1/{teams,players,coaches,trainings,matches,expenses}
POST   /api/v1/{teams,players,coaches,trainings,matches,expenses}
GET    /api/v1/{teams,players,coaches,trainings,matches}/:id
PATCH  /api/v1/{teams,players,coaches,trainings,matches,expenses}/:id
DELETE /api/v1/{teams,players,coaches,trainings,matches,expenses}/:id

GET    /api/v1/audit-log
GET    /api/v1/trainings/pending-attendance
GET    /api/v1/trainings/:id/attendance
PUT    /api/v1/trainings/:id/attendance

GET  /api/v1/unassigned
GET  /api/v1/unassigned/{players,coaches,directors}
POST /api/v1/unassigned/:profileId/assign-organization
POST /api/v1/unassigned/:profileId/assign-team

GET    /api/v1/players/parents
POST   /api/v1/players/:id/parents
DELETE /api/v1/players/:id/parents/:parentId

GET    /api/v1/payments
POST   /api/v1/payments
POST   /api/v1/payments/reminders/run   (x-cron-secret, external scheduler)
GET    /api/v1/notifications
POST   /api/v1/notifications
DELETE /api/v1/notifications/:id
GET    /api/v1/documents
POST   /api/v1/documents
GET    /api/v1/documents/:id/content
DELETE /api/v1/documents/:id
POST   /api/v1/mail/webhooks/resend    (Svix HMAC signature)
GET    /api/v1/health
GET    /api/v1/health/ready
GET    /api/v1/health/mail
POST   /api/v1/health/mail/test
```

## Frontend Session

`src/lib/session.ts` owns the stored session: every read and write is guarded, because the accessors run during SSR and throw outright in a browser with site data blocked. Pending first-access onboarding challenges (`onboardingToken`) are stored separately in `sessionStorage` so they are never confused with an authenticated session.

`apiFetch` rotates the token pair on a 401 and replays the original request, so a 15-minute access token does not interrupt work in progress. The rotation is shared across concurrent callers: the API revokes a refresh token when it is used, so parallel refreshes would invalidate each other. Browser tabs are serialized with the Web Locks API and reuse a pair already rotated by another tab. Auth routes (including `/auth/complete-onboarding`) are excluded to keep the retry from recursing. When the refresh itself fails the session is cleared and the user is sent to `/login`.

## Frontend Routes

```text
/login
/register
/complete-registration
/verify-email
/forgot-password
/reset-password
/dashboard
/dashboard/organizations
/dashboard/settings
/dashboard/branding
/dashboard/teams
/dashboard/teams/:id
/dashboard/players
/dashboard/players/:id
/dashboard/coaches
/dashboard/unassigned
/dashboard/calendar
/dashboard/matches
/dashboard/payments
/dashboard/expenses
/dashboard/documents
/dashboard/notifications
/dashboard/audit-log
/dashboard/profile
```

## Email

`MailService` picks its transport from configuration: an HTTP provider when `RESEND_API_KEY` is set, SMTP otherwise, forced either way by `MAIL_PROVIDER`. HTTP is the default because most PaaS free tiers block outbound SMTP ports (Render blocks 25/465/587 on free instances), where nodemailer can only time out. Bodies live in `mail.templates.ts` in a shared responsive HTML layout with preheader and category tags.

Outgoing sends support `MAIL_REPLY_TO`, Resend `tags` (by message category), an `Idempotency-Key` header (deterministic for verification, password reset, and daily payment reminders), and bounded retries (`MAIL_MAX_ATTEMPTS`, default 3) with exponential backoff and `Retry-After` handling on transient HTTP 429/5xx or network/SMTP 4xx failures. Local SMTP dev sinks (`localhost`, `127.0.0.1`, `mailpit`, `mailhog`) work without credentials.

Delivery events from Resend (sent, delivered, delayed, bounced, complained, failed) are received on `POST /api/v1/mail/webhooks/resend`, verified against `RESEND_WEBHOOK_SECRET` using Svix HMAC-SHA256 signatures over `req.rawBody` (`rawBody: true` in `main.ts`) with a 5-minute timestamp tolerance.

Flows: email verification (including director-provisioned first-access onboarding), password reset, organization/team assignment, and payment reminders. Delivery failures are logged and never roll back the operation that triggered them, and every failure carries the provider's own reason rather than a bare boolean.

Two `SUPER_ADMIN` endpoints diagnose delivery without registering a throwaway account: `GET /health/mail` opens the SMTP connection (or validates the Resend API key, recognizing sending-only restricted keys) and reports the raw error, and `POST /health/mail/test` sends a real branded test message to a given address. An `ETIMEDOUT` on an SMTP port means the host blocks outbound SMTP, which configuration cannot fix.

`isEmailVerificationRequired` is shared between the auth flow and `/health/ready`, so the reported state can never drift from the enforced one. When it is false and delivery fails, accounts are verified automatically to avoid locking users out — `/health/ready` reports this explicitly (alongside `mailWebhookConfigured`) because it is easy to leave switched on while debugging.

Payment reminders run through `POST /payments/reminders/run`, authenticated with `CRON_SECRET` via the `x-cron-secret` header and driven by an external scheduler, so no in-process scheduler is needed. Recipients are deduplicated case-insensitively per payment, throttled by `PAYMENT_REMINDER_THROTTLE_MS` (default 600 ms), and stamped via `Payment.remindedAt` to stop a daily schedule from mailing the same families every day.

## Request Hardening

- `validateEnv` rejects missing, placeholder, duplicated or short JWT secrets at boot, as well as invalid mail provider settings, `RESEND_WEBHOOK_SECRET`, `MAIL_MAX_ATTEMPTS` and short `CRON_SECRET` values
- Public registration never grants access to an existing organization: a `DIRECTOR` using a taken slug gets a 409, while `PLAYER` and `COACH` always start unassigned. Only a `SUPER_ADMIN` can attach a director to an existing organization
- Refresh tokens are single-use, stored as SHA-256 digests and matched exactly
- User relations returned to clients go through `safeUserSelect`, never `user: true`, so `passwordHash` cannot leak
- Public registration unconditionally rejects `SUPER_ADMIN` and `PARENT` (the first `SUPER_ADMIN` is only provisioned via `seed:super-admin`)
- Onboarding JWTs (`purpose: "onboarding"`) are explicitly rejected by `JwtStrategy` on all authenticated routes
- `RateLimitGuard` throttles the unauthenticated auth routes per IP (`cf-connecting-ip` first, `x-forwarded-for` as fallback) and, on login/resend/forgot-password, also per account whatever the IP
- Families see teammates' names and numbers only; coaches never receive payments
- Deleting a player or coach deletes their login; changing a password or logging out ends every session of the user at once, because `JwtStrategy` checks the account and its `sessionVersion` on each request
- `/unassigned` shows a director the profiles without a club and those of their own club, never those of another one
- CORS accepts `FRONTEND_URL`, `CORS_ORIGINS` and the subdomains of `CORS_ALLOWED_HOSTS` only
- Swagger at `/docs` is disabled in production unless `SWAGGER_ENABLED=true`
- Verification emails honour `EMAIL_VERIFICATION_COOLDOWN_MINUTES` on both login and resend
- `PLAYER` and `PARENT` are scoped row-level across `teams`, `players`, `trainings`, `matches`, and `payments` to only their own (or their linked children's) profiles, teams, schedules, and payments (with teammate payments omitted on `GET /teams/:id`)

## Operations

- Production hosting (EU / GDPR): frontend and API on Render (Frankfurt), PostgreSQL on Neon (Frankfurt), transactional email on Resend (Ireland `eu-west-1`) with DNS verified on Aruba (`courtvisionmanager.pro`)
- `GET /api/v1/health` is a liveness probe; `GET /api/v1/health/ready` also pings the database and reports the mail transport, `mailWebhookConfigured`, the effective `NODE_ENV` and whether email verification is enforced, answering 503 when Postgres is unreachable
- `AllExceptionsFilter` is the single error exit point: it maps Prisma failures to HTTP codes (P2002 conflict, P2003 bad request, P2025 not found), logs 5xx with a stack, and never returns an internal message
- `RequestLoggingInterceptor` logs one line per request (method, path, status, duration), skipping health probes
- The first administrator is bootstrapped by `pnpm --filter @basket/api seed:super-admin` (or inside Render's start command), which is idempotent: it skips once a `SUPER_ADMIN` exists and never overwrites a password unless `SUPER_ADMIN_RESET=true`, so it can stay in the deploy pipeline
- Recommended Render Start Command: `cd apps/api && npx prisma migrate deploy && node create-super-admin.cjs && node dist/main.js`
- Migrations are applied with `pnpm --filter @basket/api prisma:deploy` (`prisma migrate deploy`); `prisma:migrate` is the development-only command and must never run against production
- CI (`.github/workflows/ci.yml`) generates the Prisma client, lints, type-checks, runs the unit tests and the end-to-end tests against a PostgreSQL service, and builds both apps

## Testing

`pnpm --filter @basket/api test` runs Jest over the units where a regression would be a security or correctness bug: tenant resolution, RBAC, rate limiting, env validation, auth registration/onboarding flows, payment ownership filters, payment reminder deduplication, mail retries/transport verification, Resend webhook Svix verification, training time bounds, and document deletion rules. They use hand-built fakes instead of a live database, so they need no running Postgres.

`pnpm test:e2e` starts the real application against a migrated PostgreSQL database whose name must end with `_test`, because every row in it is deleted. It covers registration, tenant isolation, refresh rotation, documents, calendar ranges, training notices and attendance, parents, payments privacy, account deletion and the audit log.

## Production Hardening To Add Next

- Script to move the documents already stored in PostgreSQL to the external bucket
- Refresh-token storage in httpOnly cookies if the deployment allows same-site frontend/API hosting
- Shared (Redis) rate-limit store once the API runs on more than one instance
