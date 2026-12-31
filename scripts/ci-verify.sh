#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Lint all pnpm workspaces"
pnpm lint

echo "==> Typecheck all pnpm workspaces"
pnpm typecheck

echo "==> Unit tests for all pnpm workspaces"
pnpm test

if [[ "${CI:-}" != "true" ]]; then
  echo "==> Ensure Playwright Chromium is installed"
  pnpm --filter @household/web exec playwright install chromium
fi

echo "==> Playwright end-to-end tests"
pnpm test:e2e

echo "==> Build all pnpm workspaces"
pnpm build

echo "All repository quality gates passed."
