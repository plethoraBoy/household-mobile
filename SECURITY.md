# Security & Privacy

## Principles

- Household data is sensitive personal data.
- Local-first by default; cloud is optional.
- Never expose secrets in frontend bundles or logs.
- Server-side authorization is required for any cloud access.

## Implemented in this build

- Strict Zod validation on every service-layer mutation; household-scoped queries throughout.
- Document Vault accepts only PDF/PNG/JPEG/WebP/text/CSV/JSON up to 5 MB — executables and oversized files are rejected; file contents are redacted from sync payloads and never logged.
- Encrypted backups (AES-256-GCM + PBKDF2) include the v2 tables and tally-clear document file data on delete; destructive actions require confirmation.
- Privacy mode masks amounts across the dashboard and modules.

- **No secrets in repo**: `.env.example` only.
- **Local-first data**: stored in IndexedDB on device; no cloud required.
- **Encrypted backups**: client-side AES-256-GCM encryption with PBKDF2-SHA256 key derivation (210k iterations), random salt/IV, versioned envelope. Wrong passphrase/corruption fails authentication.
- **Privacy mode**: UI masking for balances/amounts (presentation control). Real enforcement must be server-side when cloud is enabled.
- **Input validation**: Zod schemas for key inputs.
- **No arbitrary AI SQL**: AI uses deterministic local intent parser and typed service functions.

## Auth (implemented)

- Google OAuth/OIDC Authorization Code + PKCE in `apps/api/src/auth.ts`: state + PKCE verifier in short-lived HttpOnly cookies, token exchange server-side, ID-token RS256 verification against Google JWKS (iss/aud/exp/email_verified checked).
- Sessions: opaque token in an HttpOnly `SameSite=Lax` cookie (`hos_session`), stored hashed (SHA-256) server-side with 30-day expiry; `POST /api/auth/logout` revokes server-side. State-changing cookie-authenticated endpoints rely on `SameSite=Lax` plus the CORS origin allowlist (`CORS_ORIGIN`); non-browser clients should send credentials explicitly.
- Minimal scopes: `openid email profile`. Gmail read-only connector remains opt-in and separate (not enabled by default).
- When Google credentials are configured, sync/AI/email endpoints require a session (`AUTH_REQUIRED=true` forces this without Google). Membership (`owner`/`admin`/`member`/`guest`) is enforced per household.
- Tauri should use system browser + deep link/loopback callback + OS credential storage.
- Never embed client secrets in native binaries or browser bundles (all secrets are API-env only).

## Authorization (implemented)

- Household membership checks on every sync operation (per-op ack rejection / pull 403), plus session checks on AI/email/push-subscribe when auth is required.
- Roles: owner/admin/member/guest with permission matrix (`roleCan` in `@household/shared`); first signed-in user bootstraps as owner of a new household.
- Tenant isolation by `householdId` on all local queries and all sync ops.
- API hardening: security headers, per-IP rate limiting (general + stricter auth bucket), 2mb body limit, per-op payload cap (256KB), request IDs, structured JSON logs (never bodies/secrets), generic 500s (no internal errors to clients).
- Still TODO: device registration/revocation list, and a dedicated audit UI over the local activity log.

## Data protection

- TLS in transit for cloud.
- Encrypted backups (client-side). Keys/passphrases never stored.
- Attachment access control and upload restrictions in production.
- Account/household deletion workflow should remove cloud data and explain local data handling.

## Limitations / notes

- Privacy mode hides values in UI but does not replace access control.
- Without `DATABASE_URL` the API uses an in-memory store (dev/tests only; startup logs a warning). Without Google credentials the API runs unauthenticated local-dev mode — do not deploy that configuration publicly.
- Browser storage is not the same as OS-encrypted SQLite; native builds should use tauri-plugin-sql + OS secure storage.