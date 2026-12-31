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

## Provider architecture (implemented)

- `POST /api/ai/command` (apps/api) is a real OpenAI adapter when `OPENAI_API_KEY` is set: structured-output JSON validated with Zod (tool enum + args record), 15s timeout, honest 501 without a key and 502 on provider failure/invalid output. No key material is ever logged.
- The web assistant (`Composer.tsx`) calls the server when `NEXT_PUBLIC_API_URL` is configured, executes returned actions through the same validated service layer, and falls back to the local parser on 501/unreachable.
- Financial actions (`create_transaction`, `create_bill`) from either path are held for an explicit "confirm" reply — never executed silently.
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