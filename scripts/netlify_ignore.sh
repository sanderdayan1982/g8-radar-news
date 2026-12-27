#!/usr/bin/env bash
# Netlify ignore: exit 0 skips the build, exit 1 publishes.
# Skip only when the diff versus the last successful deploy is empty or public/data only.
# Empty or unresolvable CACHED_COMMIT_REF must publish: an empty ref made
# `git diff --quiet $COMMIT_REF` succeed on a clean checkout and froze production.
set -euo pipefail

cached="${CACHED_COMMIT_REF:-}"
commit="${COMMIT_REF:-}"

if [[ -z "$commit" ]]; then
  commit="$(git rev-parse HEAD)"
fi

if [[ -z "$cached" ]] || ! git cat-file -e "${cached}^{commit}" 2>/dev/null; then
  exit 1
fi

if ! git cat-file -e "${commit}^{commit}" 2>/dev/null; then
  exit 1
fi

if git diff --quiet "$cached" "$commit" -- . ':(exclude)public/data' ':(exclude)public/data/**'; then
  # The last build may be the deploy preview of this same change: also look at what the commit itself brings.
  if git cat-file -e "${commit}^1^{commit}" 2>/dev/null \
    && ! git diff --quiet "${commit}^1" "$commit" -- . ':(exclude)public/data' ':(exclude)public/data/**'; then
    exit 1
  fi
  exit 0
fi

exit 1
