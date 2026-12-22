#!/usr/bin/env bash
# Vercel's Ignored Build Step uses 0 to skip and 1 to build.
if [[ ${VERCEL_GIT_COMMIT_REF:-} != main || ${VERCEL_ENV:-} == preview || -n ${VERCEL_GIT_PULL_REQUEST_ID:-} ]]; then
  exit 0
fi

# Compare the whole push, including any changes since a failed deployment.
# On a first deploy or if the shallow checkout lacks the base, build safely.
base=${VERCEL_GIT_PREVIOUS_SHA:-}
if [[ -z "$base" ]]; then
  echo "No previous deployment. Building web."
  exit 1
fi
root=$(git rev-parse --show-toplevel) || exit 1
cd "$root" || exit 1

inputs=(web shared .vercelignore)
# Reuse the web upload list. Parent directories like !src/utils only allow
# traversal, so include file patterns without selecting entire mobile trees.
while IFS= read -r rule || [[ -n "$rule" ]]; do
  case "$rule" in
    '!src/'*.*|'!assets/'*.*) inputs+=(":(glob)${rule#!}") ;;
  esac
done < .vercelignore || exit 1

# Treat moves out of the web app as deletions. A failed diff must also build.
if git diff --quiet --no-renames "$base" HEAD -- "${inputs[@]}" \
  ':(exclude)web/docs' ':(exclude)shared/docs' ':(exclude,icase,glob)**/*.md'; then
  echo "No web changes since $base. Skipping build."
  exit 0
fi
exit 1
