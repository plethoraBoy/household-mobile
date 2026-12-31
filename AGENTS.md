# Repository engineering rules

## Mandatory quality gates before every push

- Never push code that has not passed the complete repository quality pipeline.
- Before every `git push`, run `pnpm ci:verify` from the repository root.
- The pipeline must pass workspace-wide lint, TypeScript typechecking, unit tests, Playwright end-to-end tests, and builds for every pnpm workspace (web, API, and shared packages).
- Fix every error caused by the change before pushing. Do not skip, weaken, delete, or silently bypass tests to make CI green.
- If a test requires a browser locally, the verification script installs Playwright Chromium before running E2E tests.
- Keep `pnpm-lock.yaml` synchronized with all package manifests. Use `pnpm install --frozen-lockfile` in CI; do not make CI rewrite or auto-commit the lockfile.
- GitHub Actions on pushes and pull requests to `main` is the remote source of truth. Confirm the latest run for the pushed commit completes successfully; a queued or in-progress run is not a pass.
- If CI fails, inspect the failing job logs, fix the underlying issue, rerun the full pipeline, and only then report completion.

## Install the local push guard

Run `pnpm setup:hooks` once after cloning. This configures `.githooks/pre-push`, which automatically runs `pnpm ci:verify` before every subsequent push. Do not use `git push --no-verify` to bypass it.

## Working practices

- Work on the existing `main` branch unless the user explicitly asks for a branch or pull request.
- Preserve existing product behavior and data contracts. Add or update tests for bug fixes and new behavior.
- Do not claim visual/browser verification unless Playwright or a real browser check was actually run successfully.
- Do not claim CI is green until the latest commit's GitHub Actions run is completed with success.
