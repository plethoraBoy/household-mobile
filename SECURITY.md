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

## Auth (design/scaffold)

- Google OAuth/OIDC with Authorization Code + PKCE (scaffolded in API).
- Minimal scopes: `openid email profile`.
- Gmail read-only connector is opt-in and separate (not enabled by default).
- Web sessions should use HttpOnly secure cookies + CSRF protection.
- Tauri should use system browser + deep link/loopback callback + OS credential storage.
- Never embed client secrets in native binaries.

## Authorization (production requirements)

- Household membership checks on every API operation.
- Roles: owner/member/guest with permission matrix.
- Tenant isolation by `householdId` on all queries.
- Device registration/revocation.
- Audit log for sensitive actions.

## Data protection

- TLS in transit for cloud.
- Encrypted backups (client-side). Keys/passphrases never stored.
- Attachment access control and upload restrictions in production.
- Account/household deletion workflow should remove cloud data and explain local data handling.

## Limitations / notes

- Privacy mode hides values in UI but does not replace access control.
- API demo uses in-memory sync store (no auth) for local development; do not use as-is in production.
- Browser storage is not the same as OS-encrypted SQLite; native builds should use tauri-plugin-sql + OS secure storage.