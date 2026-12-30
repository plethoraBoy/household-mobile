# External integrations — status and setup

Household OS is local-first: all household data lives in IndexedDB (Dexie) on
the device and the app is fully functional without any external service. The
integrations below are **optional**. Nothing here is faked in the UI; where a
provider is not configured, the relevant control says so.

| Integration | Status | Setup |
| --- | --- | --- |
| PWA install + offline app shell | **Implemented** — `apps/web/public/manifest.json` + `apps/web/public/sw.js`, registered in production builds only (`src/components/RegisterSW.tsx`). | Serve the production build over HTTPS (or `localhost`). The service worker caches only the static shell/assets, never household data. |
| Cloud sync API | **Optional, off by default** — local mode works without it. Sync status in the header shows “Local only”. | Set `NEXT_PUBLIC_API_URL` (see `.env.example`), run `apps/api` with a Postgres `DATABASE_URL`, and deploy both. `simulateSync` in `src/lib/sync.ts` is a local stand-in until an API URL is configured. |
| Google sign-in | **Optional** | Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `GOOGLE_WEB_REDIRECT_URI` in the API environment (see `.env.example`). Without them the app runs in local mode. |
| Email invitations | **Local-only until configured** — inviting a member stores the member on this device; no email is sent. | Requires the sync API plus an SMTP/transactional mail provider configured server-side. There is no working mail sender in this repository yet. |
| AI assistant provider | **Local intent parser built in** — common commands (shopping, expenses, bills, chores, events, notes, “what's due”) run locally in `Composer.tsx`. | For model-backed chat/actions, set `OPENAI_API_KEY` / `OPENAI_MODEL` (or BYOK in Settings) on the API. Without a provider the local parser remains available and says so. |
| OCR for receipt attachments | **Not implemented** — attaching an image/PDF to the assistant saves a receipt note with the file metadata; amounts must be logged manually in Money. | Add an OCR provider (e.g. a cloud vision API) behind the API and wire it into `handleAttach` in `Composer.tsx`. Do not present OCR as working until then. |
| Voice input | **Browser-dependent** — uses the Web Speech API (`SpeechRecognition`/`webkitSpeechRecognition`) when available. | Works in Chromium-based browsers; unsupported browsers show an inline message and typing remains available. No voice service is bundled. |
| Push notifications | **Not implemented** — in-app notifications module only. | Requires a push service (e.g. Web Push with VAPID keys) plus per-device subscription storage on the API. |
| Backup & restore | **Implemented locally** — encrypted export/import (AES-256-GCM, PBKDF2-SHA256 passphrase) in Settings → Backup & restore. | No setup. Keep the passphrase safe; it cannot be recovered. |
