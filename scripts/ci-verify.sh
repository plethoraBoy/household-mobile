#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> ESLint"
pnpm --filter @household/web lint

echo "==> TypeScript"
pnpm --filter @household/web typecheck

echo "==> Unit tests"
pnpm --filter @household/web test

if [[ "${CI:-}" != "true" ]]; then
  echo "==> Ensure Playwright Chromium is installed"
  pnpm --filter @household/web exec playwright install chromium
fi

echo "==> Playwright end-to-end tests"
pnpm --filter @household/web test:e2e

echo "==> Production build"
pnpm --filter @household/web build

echo "All web quality gates passed."
