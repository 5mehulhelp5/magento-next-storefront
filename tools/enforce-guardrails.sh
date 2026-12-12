#!/usr/bin/env bash
# Guardrails for unattended merges: the GitHub settings that only the owner can change
# (docs/GUARDRAILS.md, D-159, D-173, D-174; the steps and their order are issue #472).
#
# Run on the Mac, in iTerm, with gh signed in as shubooff (the repository's admin).
# Cloud sessions cannot run the write steps: their GitHub access refuses ruleset changes. That
# refusal is what keeps these settings out of a session's reach.
#
# The commands are in usage() below; with no command the script prints them. From any state of
# the checkout, main's copy runs as
#   git fetch origin main && git show origin/main:tools/enforce-guardrails.sh | bash -s <command>
#
# Every write to the ruleset first saves it to ~/.m2-guardrails/, so it can be put back.
# DRY_RUN=1 tools/enforce-guardrails.sh <command> prints what the command would send, and changes
# and saves nothing.
#
# This file is a guarded path itself (docs/GUARDRAILS.md): it runs with admin rights.
set -euo pipefail

R=shubooff/magento-next-storefront
RULESET=29038844        # the ruleset "main": Settings, Rules, Rulesets
ACTIONS_APP=15368       # GitHub Actions, the app whose checks the ruleset accepts
BACKUPS="$HOME/.m2-guardrails"
# This script, as its own hints name it. Not $0: piped into `bash -s`, $0 is "bash".
SELF=tools/enforce-guardrails.sh

# What "update a ruleset" takes: the ruleset as GitHub returns it, without the read-only fields.
BODY='{name, target, enforcement, conditions, bypass_actors, rules}'

usage() {
  cat << USAGE
Guardrails for unattended merges: the GitHub settings that only the owner can change
(docs/GUARDRAILS.md; the steps and their order are issue #472).

  $SELF status           what is set now (changes nothing)
  $SELF bypass           nobody merges past the required checks
  $SELF review-check     the Claude review becomes a required check

  $SELF restore-bypass   emergency: admins may merge past the rules again
  $SELF restore <file>   put back a saved copy of the ruleset

Every write to the ruleset first saves it to $BACKUPS/.
DRY_RUN=1 $SELF <command> prints what the command would send, and changes and saves nothing.
The check "owner approval", its environment and its Actions policy are gone (D-173, D-174).
USAGE
}

get() { gh api "repos/$R/rulesets/$RULESET" --jq "$1"; }

need_admin() {
  local me admin
  me=$(gh api user --jq .login)
  admin=$(gh api "repos/$R" --jq .permissions.admin)
  if [ "$admin" != true ]; then
    echo "gh is signed in as $me, which is not an admin of $R. Sign in as shubooff." >&2
    exit 1
  fi
}

save() {
  [ "${DRY_RUN:-}" = 1 ] && return 0
  mkdir -p "$BACKUPS"
  local file
  file="$BACKUPS/ruleset-$(date +%Y%m%d-%H%M%S).json"
  get "$BODY" > "$file"
  echo "Saved the ruleset as it was: $file"
}

# Reads the new ruleset from stdin and sends it.
put() {
  local body
  body=$(cat)
  if [ "${DRY_RUN:-}" = 1 ]; then
    echo "DRY_RUN: nothing sent. The ruleset would become:"
    echo "$body"
    return 0
  fi
  echo "$body" | gh api -X PUT "repos/$R/rulesets/$RULESET" --input - > /dev/null
}

status() {
  echo "gh is signed in as: $(gh api user --jq .login)"
  echo
  echo "Ruleset main:"
  get '"  may merge past the rules: " + (if (.bypass_actors | length) == 0 then "nobody" else (.bypass_actors | map(.actor_type + " " + (.actor_id | tostring) + " (" + .bypass_mode + ")") | join(", ")) end)'
  get '.rules[] | select(.type == "pull_request").parameters | "  approvals every pull request needs: \(.required_approving_review_count)\n  review threads must be resolved: \(.required_review_thread_resolution)"'
  get '.rules[] | select(.type == "required_status_checks").parameters | "  required checks: " + (.required_status_checks | map(.context) | join(", ")) + "\n  branch must be up to date: \(.strict_required_status_checks_policy)"'
}

# With an empty bypass list GitHub refuses every merge whose required checks are not
# green on the head, for admins too. `restore-bypass` undoes it.
bypass() {
  need_admin
  save
  get "$BODY | .bypass_actors = []" | put
  [ "${DRY_RUN:-}" = 1 ] || echo "Done. May merge past the rules: $(get '.bypass_actors | length') actors."
}

restore_bypass() {
  need_admin
  save
  get "$BODY | .bypass_actors = [{actor_id: 5, actor_type: \"RepositoryRole\", bypass_mode: \"pull_request\"}]" | put
  [ "${DRY_RUN:-}" = 1 ] || echo "Done. Repository admins may merge pull requests past the rules again."
}

# Only once the review workflow on main is the gate of #431 (D-160): it reports `review` on
# every push (a required check that a second push never gets would hold every pull request
# forever), and no label skips it (GitHub counts a skipped job as a passed check).
review_check() {
  need_admin
  local workflow
  workflow=$(gh api -H "Accept: application/vnd.github.raw" "repos/$R/contents/.github/workflows/claude-code-review.yml")
  if ! grep -Eq '^[[:space:]]*types:.*synchronize' <<< "$workflow"; then
    echo "The review workflow on main does not run on later pushes yet. Merge the review gate pull request first (#431)." >&2
    exit 1
  fi
  if grep -q 'skip-review' <<< "$workflow"; then
    echo "The review workflow on main still has the skip-review label. Merge the review gate pull request first (#431)." >&2
    exit 1
  fi
  save
  get "$BODY | .rules |= map(if .type == \"required_status_checks\" then .parameters.required_status_checks |= (map(select(.context != \"review\")) + [{context: \"review\", integration_id: $ACTIONS_APP}]) else . end)" | put
  if [ "${DRY_RUN:-}" != 1 ]; then
    echo "Done. Required checks: $(get '.rules[] | select(.type == "required_status_checks").parameters.required_status_checks | map(.context) | join(", ")')"
    echo "A pull request opened before this needs one more push before it can merge."
  fi
}


restore() {
  need_admin
  local file=${1:-}
  if [ ! -f "$file" ]; then
    echo "Usage: $SELF restore <file from $BACKUPS>" >&2
    exit 1
  fi
  save
  put < "$file"
  [ "${DRY_RUN:-}" = 1 ] || echo "Done. The ruleset is as saved in $file."
}

case "${1:-}" in
  status) status ;;
  bypass) bypass ;;
  review-check) review_check ;;
  restore-bypass) restore_bypass ;;
  restore) restore "${2:-}" ;;
  *)
    usage
    exit 1
    ;;
esac
