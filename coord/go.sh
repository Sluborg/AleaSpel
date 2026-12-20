#!/usr/bin/env bash
# go: fetch the latest coordination state and print your next task.
# Usage: bash coord/go.sh <lead|astra|motion>
set -euo pipefail

who="${1:-}"
case "$who" in
  lead | astra | motion) ;;
  *)
    echo "Usage: bash coord/go.sh <lead|astra|motion>" >&2
    exit 1
    ;;
esac
name="$(tr '[:lower:]' '[:upper:]' <<<"${who:0:1}")${who:1}"

git fetch -q origin coordination main 2>/dev/null || echo "(fetch failed, showing local copy)"
ref=origin/coordination
git rev-parse -q --verify "$ref" >/dev/null || ref=HEAD
board="$(git show "$ref:coord/BOARD.md")"

echo "== Coordination state from $ref ($(git log -1 --format='%h %cs' "$ref"))"
echo
echo "== Your tasks ($name)"
# Overview table rows: | ID | Owner | Title | Status | Deps | Branch |
mine="$(awk -F'|' -v n="$name" 'NF > 6 && $3 ~ "^ *" n " *$" { print }' <<<"$board")"
if [ -z "$mine" ]; then
  echo "None on the board."
else
  echo "$mine"
fi

echo
next="$(awk -F'|' '$5 ~ /In progress/ { print; exit }' <<<"$mine")"
[ -n "$next" ] || next="$(awk -F'|' '$5 ~ /Ready/ { print; exit }' <<<"$mine")"
if [ -n "$next" ]; then
  id="$(awk -F'|' '{ gsub(/ /, "", $2); print $2 }' <<<"$next")"
  echo "== Next: $id"
  # Print the task's detail section (from its ### heading to the next heading).
  awk -v id="$id" '/^##/ { show = ($0 ~ "^### " id " ") } show' <<<"$board"
else
  echo "== Next: nothing Ready. Write \"idle\" in coord/agents/${who^^}.md and stop."
fi

echo
echo "== Open issues for you (label agent:$who)"
if command -v gh >/dev/null 2>&1; then
  gh api "repos/Sluborg/AleaSpel/issues?state=open&labels=agent:$who&per_page=20" \
    --jq '.[] | "#\(.number) \(.title)"' 2>/dev/null || echo "(could not read issues)"
else
  echo "https://github.com/Sluborg/AleaSpel/issues?q=is:open+label:agent:$who"
fi

echo
echo "Steps: branch <you>/<task-id>-<name>, work, run coord/TESTS.md, open a PR, update coord/agents/${who^^}.md."
