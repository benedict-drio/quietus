#!/usr/bin/env bash
# Runs the same gate as .github/workflows/ci.yml, on a fresh clone of the committed code,
# so nothing that exists only in this working tree (.env, internal/, node_modules, build
# output) can make it pass here and fail on GitHub.
#
#   scripts/ci-local.sh            # gate the current HEAD
#   scripts/ci-local.sh <ref>      # gate another commit or branch
set -euo pipefail

REF="${1:-HEAD}"
ROOT="$(git rev-parse --show-toplevel)"
SHA="$(git -C "$ROOT" rev-parse --short "$REF")"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/quietus-ci.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

step() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nCI FAILED at: %s (commit %s)\n' "$1" "$SHA" >&2; exit 1; }

node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$node_major" = "26" ] || fail "Node $node_major in use; CI runs Node 26"

step "fresh clone of $SHA (full history, like fetch-depth: 0)"
git clone -q --no-local "$ROOT" "$WORK/repo"
git -C "$WORK/repo" checkout -q "$SHA"
git -C "$WORK/repo" submodule update -q --init --recursive
cd "$WORK/repo"

step "npm ci";                          npm ci --no-audit --no-fund >/dev/null || fail "npm ci"
step "lint (zero warnings)";            npm run lint -- --max-warnings=0     || fail "lint"
step "typecheck";                       npx tsc --noEmit                     || fail "typecheck"
step "build";                           npm run build >/dev/null             || fail "build"

if [ -d contracts ]; then
  step "contracts: fmt, lint, build, test"
  ( cd contracts \
    && forge fmt --check \
    && forge lint --deny warnings \
    && forge build --sizes >/dev/null \
    && forge test ) || fail "contracts"
fi

step "no secrets anywhere in history (gitleaks $(gitleaks version))"
gitleaks git --redact --no-banner . || fail "gitleaks"

printf '\nCI passed locally for %s\n' "$SHA"
