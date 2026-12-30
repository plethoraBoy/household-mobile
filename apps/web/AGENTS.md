<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Repository-wide CI and push requirements

Follow the root `/AGENTS.md` rules for every change. Before every push, run `pnpm ci:verify` from the repository root. This must pass lint, typecheck, unit tests, Playwright E2E tests, and the production build. Do not bypass the pre-push hook. CI must use the committed lockfile with `pnpm install --frozen-lockfile`; never auto-commit lockfile changes from a workflow. After pushing, inspect the workflow for the exact pushed commit and wait for a successful completed run before reporting the work as verified.
