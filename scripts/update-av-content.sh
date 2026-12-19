#!/usr/bin/env bash
# Bring AVPP up to date with AV's latest material (new protocol, masterclass, example videos).
#
#   scripts/update-av-content.sh                       # look for anything new on AV's Activism 101 page
#   scripts/update-av-content.sh "New masterclass: https://youtu.be/XXXX"   # with a hint for the agent
#
# What it does:
#   1. creates a branch content-update/<date> from an up-to-date main
#   2. runs Claude Code headless with scripts/update-av-content.prompt.md (fetch, diff, re-derive content)
#   3. runs the full check (cd app && npm run ci)
#   4. commits on the branch and prints what changed plus the agent's report
# Then you review and merge:  git checkout main && git merge content-update/<date> && git push
# The running app reloads content by itself (no restart needed).
# Run it on zen: YouTube fetching works there.
set -euo pipefail
cd "$(dirname "$0")/.."
EXTRA="${1:-}"
DATE="$(date +%Y-%m-%d-%H%M)"
BRANCH="content-update/$DATE"
LOG="app/data/update-$DATE.log"

if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  echo "Your working tree has uncommitted changes. Commit or stash them first." >&2; exit 1
fi
git checkout -q main
git pull -q --ff-only || echo "(couldn't pull; continuing with local main)"
git checkout -q -b "$BRANCH"
mkdir -p app/data

PROMPT="$(python3 -c 'import sys; p=open("scripts/update-av-content.prompt.md").read(); print(p.replace("{{EXTRA}}", sys.argv[1] or "(none)"))' "$EXTRA")"
echo "Running the update agent on branch $BRANCH (log: $LOG). This can take a while…"
claude -p "$PROMPT" \
  --permission-mode acceptEdits \
  --allowedTools "Bash Read Edit Write Glob Grep WebFetch" \
  | tee "$LOG"

if [[ -z "$(git status --porcelain)" ]]; then
  echo; echo "Nothing changed. Removing the branch."
  git checkout -q main && git branch -q -D "$BRANCH"; exit 0
fi

echo; echo "Running checks…"
if ! (cd app && npm run -s ci); then
  echo; echo "Checks FAILED. The changes are left uncommitted on $BRANCH for you to look at." >&2; exit 1
fi

git add source content app/src app/test scripts 2>/dev/null || true
git commit -q -m "Content update from AV material ($DATE)

$(tail -c 3000 "$LOG")

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
echo; git diff --stat main..."$BRANCH"
echo; echo "Committed on $BRANCH. Review with:  git diff main...$BRANCH"
echo "Merge with:  git checkout main && git merge $BRANCH && git push"
