#!/usr/bin/env bash
# Which guarded paths a pull request would bring to main (docs/GUARDRAILS.md section 1, D-174).
# The coordinator runs it when a pull request opens and again on the exact head it merges, at
# merge time; a guarded pull request, or one it cannot tell about, gets the second reviewer.
#
#   tools/guarded_paths.sh <pull request> [<head SHA>]
#
# It compares main...<head> (three dots: from where the branch left main, as the pull request's
# page shows it), whatever the pull request's base, so a pull request moved to main from another
# base is judged as it would merge. The head defaults to the pull request's current head. It
# prints one line, and exits with its status:
#   0  "#N changes no guarded path (F files read at <sha>)"
#   1  "#N changes guarded paths at <sha>: <paths>"
#   2  "#N guarded paths unknown: treat as guarded. <why>"
# Any other failure of the script exits non-zero as well, so only a 0 means "not guarded".
#
# Read-only: it only reads the pull request and the comparison. This file is a guarded path
# itself (docs/GUARDRAILS.md): it decides which pull requests get the second reviewer.
set -euo pipefail

R=shubooff/magento-next-storefront
# The guarded paths, as one pattern on a file's path from the repository's root, matched without
# regard to case (the owner's Mac keeps .Claude/ and .claude/ as one folder). docs/GUARDRAILS.md
# section 1 is its documented source and says why each path is on it: change both together.
GUARDED='^(\.github/|\.gitleaks\.toml$|\.gitleaksignore$|\.mcp\.json$|docs/GUARDRAILS\.md$|tools/enforce-guardrails\.sh$|tools/guarded_paths\.sh$)|(^|/)\.claude/|(^|/)CLAUDE(\.local)?\.md$'
LIMIT=300 # GitHub lists no more files of a comparison

pr=${1:-}
sha=${2:-}
if ! [[ "$pr" =~ ^[0-9]+$ ]] || ! [[ -z "$sha" || "$sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: tools/guarded_paths.sh <pull request number> [<full head SHA>]" >&2
  exit 2
fi

unknown() {
  echo "#$pr guarded paths unknown: treat as guarded. $1"
  exit 2
}

if [ -z "$sha" ]; then
  sha=$(gh api "repos/$R/pulls/$pr" --jq .head.sha 2> /dev/null) || unknown "The pull request could not be read."
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || unknown "The pull request's head could not be read."
fi

# Fetched whole first, so a failed call stops here instead of looking like an empty list.
comparison=$(gh api "repos/$R/compare/main...$sha" 2> /dev/null) || unknown "The comparison of main...$sha could not be read."
listed=$(jq -e '.files | length' <<< "$comparison" 2> /dev/null) || unknown "The comparison of main...$sha lists no files."
files=$(jq -r '.files[] | .filename, (.previous_filename // empty)' <<< "$comparison") || unknown "The comparison's files could not be read."
hits=$(grep -iE "$GUARDED" <<< "$files" | sort -u | paste -sd ' ' - || true)

if [ -n "$hits" ]; then
  echo "#$pr changes guarded paths at $sha: $hits"
  exit 1
fi
if [ "$listed" -ge "$LIMIT" ]; then
  unknown "None of the $listed files listed at $sha is guarded, but GitHub lists no more than $LIMIT files of a comparison, so others may be unlisted."
fi
echo "#$pr changes no guarded path ($listed files read at $sha)"
