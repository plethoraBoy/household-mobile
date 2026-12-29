# AI

## Goals

- Natural-language household assistant that creates real records.
- Structured, validated actions (no free-form DB writes).
- Works offline with deterministic parsing; supports cloud/BYOK providers when configured.

## Implemented

- Persistent bottom composer in web UI.
- Local deterministic intent parser for:
  - add shopping items
  - log expense/income
  - create bill
  - create chore/reminder (with simple date/recurrence parsing)
  - schedule event (basic time parsing)
  - create note
  - queries: monthly spend, due bills, shopping list
- Actions execute through normal services (same validation, local persistence, sync queue, activity log).
- Local AI usage counter (monthly key).

## Provider architecture (scaffold)

- `apps/api/src/index.ts` includes `/api/ai/command` placeholder.
- Configure `OPENAI_API_KEY` / provider adapters for server-side AI.
- BYOK: store keys in OS secure storage (Tauri) or session-only/encrypted web storage (documented). Never log secrets.

## Structured tool calling (target)

Define tools with Zod schemas and execute via service layer:
- create/update/delete event
- create/assign/complete chore
- add/remove shopping item
- create transaction/bill/budget
- create note/recipe/plan from note
- create trip
- search household / get monthly cashflow

Every tool call must: validate -> authorize -> execute service -> persist -> enqueue sync -> return truthful result.

## Safety

- No destructive/external actions without explicit confirmation.
- No mailbox scanning without explicit Gmail opt-in.
- AI failures do not affect local data; mutations are local-first.
- No usage quota or limit: the local assistant and any connected provider are available to everyone.