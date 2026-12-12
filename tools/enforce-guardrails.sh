#!/usr/bin/env bash
# Guardrails for unattended merges: the GitHub settings that only the owner can change
# (docs/GUARDRAILS.md, D-159, D-161, D-173; the steps and their order are issue #472).
#
# Run on the Mac, in iTerm, with gh signed in as shubooff (the repository's admin).
# Cloud sessions cannot run the write steps: their GitHub access refuses ruleset, environment and
# Actions policy changes. That refusal is what keeps these settings out of a session's reach.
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
ENVIRONMENT=owner-approval   # its reviewer's Approve was the owner's OK until D-173; unused since
CHECK="owner approval"       # owner-approval.yml's check; since D-173 it passes on every pull request
WORKFLOW=.github/workflows/owner-approval.yml
ACTIONS_APP=15368            # GitHub Actions, the app whose checks the ruleset accepts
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
  $SELF approve-trigger  the Approve check's workflow may start (an Actions policy)
  $SELF approve-check    the check "owner approval" becomes required (done 2026-12-12)
  $SELF drop-approve-check  the check "owner approval" is no longer required (D-173, optional)

  $SELF restore-bypass   emergency: admins may merge past the rules again
  $SELF restore <file>   put back a saved copy of the ruleset

Every write to the ruleset first saves it to $BACKUPS/.
DRY_RUN=1 $SELF <command> prints what the command would send, and changes and saves nothing.
Since D-173 the check "owner approval" passes on every pull request and waits for nobody, so
drop-approve-check is a clean-up, not a change of rule. After it, the environment $ENVIRONMENT and
the Actions policy can be deleted (it prints how), and then $WORKFLOW.
status and approve-trigger recognise an Actions policy that names the workflow's exact path or
~ALL, not one that covers it by a pattern.
USAGE
}

get() { gh api "repos/$R/rulesets/$RULESET" --jq "$1"; }

# The active Actions policies that let the Approve check's workflow start, one per line. GitHub
# blocks workflows triggered by pull_request_target in public repositories that have no policy
# allowing the event (since 2026-12-02, #481). Prints nothing when there is none. When the
# policies cannot be read it fails, and gh's own message says why. The list is asked for ids
# only: each policy is read by its id, with its rules and conditions, and judged there.
#
# What covers the workflow, by GitHub's description of these conditions (REST API, "Actions
# policies"): a policy without workflow_path targets every workflow; an empty include "includes
# all workflows not matched by an excluded pattern"; ~ALL includes all. Beyond that only the
# file's exact path is recognised, not a pattern. A policy that includes the file by a pattern
# reads as none, and approve-trigger then makes one for the file itself, which does no harm. A
# policy is counted only when every exclude is a plain path other than the file's: anything else
# may be a pattern that covers the file.
trigger_policies() {
  local id ids
  ids=$(gh api "repos/$R/actions/policies?per_page=100" --jq '.policies[].id') || return 1
  for id in $ids; do
    gh api "repos/$R/actions/policies/$id" --jq '
      select(.enforcement == "active")
      | select(any(.rules[]?; .type == "restrict_action_events" and ((.parameters.allowed_events // []) | index("pull_request_target") != null)))
      | select((.conditions.workflow_path.include // []) | (length == 0 or index("~ALL") != null or index("'"$WORKFLOW"'") != null))
      | select((.conditions.workflow_path.exclude // []) | all(.[]; . != "'"$WORKFLOW"'" and test("^[A-Za-z0-9_./-]+$")))
      | "  policy \(.id): \(.name)"' || return 1
  done
}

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
  get '[.rules[] | select(.type == "required_status_checks").parameters.required_status_checks[] | select(.context == "'"$CHECK"'")] | if length > 0 then "  \"'"$CHECK"'\" is required: it passes on every pull request since D-173; '"$SELF"' drop-approve-check takes it out" else "  \"'"$CHECK"'\" is not required: the clean-up of D-173 is done (the environment and the policy below can go)" end'
  echo
  echo "Environment $ENVIRONMENT (the Approve button for guarded paths until D-173; unused since):"
  # gh prints a refusal's body where the answer would be, so the answer is kept until gh has succeeded.
  local environment
  if environment=$(gh api "repos/$R/environments/$ENVIRONMENT" --jq '.protection_rules | map(select(.type == "required_reviewers")) | if length == 0 then "  no required reviewer: it holds nothing" else .[0] | "  required reviewers: " + (.reviewers | map(.reviewer.login) | join(", ")) + "\n  the one who started a run may approve it: \(.prevent_self_review | not)" end' 2> /dev/null); then
    echo "$environment"
  else
    echo "  none yet (or this session may not read environments)"
  fi
  echo
  echo "Actions policy that lets $WORKFLOW start (GitHub blocks its trigger without one, #481):"
  local policies
  if policies=$(trigger_policies); then
    if [ -n "$policies" ]; then
      echo "$policies"
    else
      echo "  none: the workflow's runs end in a start-up failure. $SELF approve-trigger makes it."
    fi
  else
    echo "  not readable: gh's message is above (a cloud session may not read Actions policies)"
  fi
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

# The Approve check's workflow runs on pull_request_target, so that main's copy of it judges a pull
# request and not the pull request's own (D-161). GitHub blocks that event in public repositories
# unless an Actions policy allows it (#481): a blocked run ends in a start-up failure, with no jobs
# and no check. This makes the policy for that one workflow file, which checks out nothing and
# whose token only reads; every other workflow stays under GitHub's default. It does nothing when
# such a policy exists.
approve_trigger() {
  need_admin
  local policies body
  if ! policies=$(trigger_policies); then
    echo "The Actions policies of $R could not be read: gh's message is above." >&2
    exit 1
  fi
  if [ -n "$policies" ]; then
    echo "Already allowed:"
    echo "$policies"
    return 0
  fi
  body='{"name":"owner-approval.yml may run on pull_request_target","enforcement":"active","conditions":{"workflow_path":{"include":["'"$WORKFLOW"'"],"exclude":[]}},"rules":[{"type":"restrict_action_events","parameters":{"allowed_events":["pull_request_target"]}}]}'
  if [ "${DRY_RUN:-}" = 1 ]; then
    echo "DRY_RUN: nothing sent. The Actions policy would be:"
    echo "$body"
    return 0
  fi
  gh api -X POST "repos/$R/actions/policies" --input - --jq '"Made the Actions policy \(.id): \(.name)"' <<< "$body"
  echo "The next push to a pull request starts the workflow."
  echo "To take it back: gh api -X DELETE repos/$R/actions/policies/<its id>"
}

# The Approve button for guarded paths (#475, D-161). Makes the environment whose required reviewer
# is whoever runs this (the owner), and adds its workflow's check to the required ones. Only once
# that check has passed on a pull request's head: a required check that never reports would hold
# every pull request forever.
approve_check() {
  need_admin
  local id login sha count passed=0 reviewers
  if ! gh api "repos/$R/contents/.github/workflows/owner-approval.yml" > /dev/null 2>&1; then
    echo "No owner-approval workflow on main yet. Merge its pull request first (#475)." >&2
    exit 1
  fi
  for sha in $(gh api "repos/$R/pulls?state=all&sort=updated&direction=desc&per_page=20" --jq '.[].head.sha'); do
    # A lookup that fails must not count as a passed check: only a number above 0 does.
    count=$(gh api "repos/$R/commits/$sha/check-runs?check_name=owner%20approval" --jq '[.check_runs[] | select(.conclusion == "success" and .app.slug == "github-actions")] | length' 2> /dev/null) || count=0
    if [[ "$count" =~ ^[0-9]+$ ]] && [ "$count" -gt 0 ]; then
      passed=1
      break
    fi
  done
  if [ "$passed" != 1 ]; then
    echo "None of the 20 latest pull requests carries a passed \"$CHECK\" check on its head." >&2
    echo "Push to an open pull request (or open one) now that the workflow is on main, then run this again." >&2
    echo "If the workflow's runs end in a start-up failure, GitHub blocks its trigger: $SELF approve-trigger first (#481)." >&2
    exit 1
  fi
  id=$(gh api user --jq .id)
  login=$(gh api user --jq .login)
  if [ "${DRY_RUN:-}" = 1 ]; then
    echo "DRY_RUN: would make the environment $ENVIRONMENT with $login (id $id) as its required reviewer."
  else
    # No branch rule: the environment holds no secret, and the reviewer's Approve is all it is for.
    # prevent_self_review off: sessions push as the owner, so he is always the one who started the run.
    gh api -X PUT "repos/$R/environments/$ENVIRONMENT" --input - > /dev/null <<< "{\"reviewers\":[{\"type\":\"User\",\"id\":$id}],\"prevent_self_review\":false,\"deployment_branch_policy\":null}"
    reviewers=$(gh api "repos/$R/environments/$ENVIRONMENT" --jq '[.protection_rules[] | select(.type == "required_reviewers") | .reviewers[]] | length')
    if [ "$reviewers" != 1 ]; then
      echo "The environment $ENVIRONMENT has $reviewers required reviewers after the change, not 1. Nothing else was changed." >&2
      exit 1
    fi
    echo "The environment $ENVIRONMENT asks $login before its job runs."
  fi
  save
  get "$BODY | .rules |= map(if .type == \"required_status_checks\" then .parameters.required_status_checks |= (map(select(.context != \"$CHECK\")) + [{context: \"$CHECK\", integration_id: $ACTIONS_APP}]) else . end)" | put
  if [ "${DRY_RUN:-}" != 1 ]; then
    echo "Done. Required checks: $(get '.rules[] | select(.type == "required_status_checks").parameters.required_status_checks | map(.context) | join(", ")')"
    echo "With owner-approval.yml as D-173 left it, the check passes on every pull request and waits"
    echo "for nobody; before D-173 a pull request that changed a guarded path waited for your Approve."
    echo "A pull request opened before the workflow was on main needs one more push before it can merge."
    echo "The way back, should a guarded pull request be unable to pass: $SELF restore <the file saved above>"
    echo "(piped: git show origin/main:$SELF | bash -s restore <the file saved above>)."
  fi
}

# D-173 (#505): the check `owner approval` passes on every pull request and waits for nobody, so it
# need not be required any more. This takes it out of the ruleset's required checks, saving the
# ruleset first (`restore` puts it back). Only then may the Actions policy go: while the check is
# required, a workflow that cannot start reports none and nothing merges. So the environment and the
# policy are not deleted here; it prints the calls, for the owner to run when he likes, and after
# them the workflow file can be deleted by a pull request.
drop_approve_check() {
  need_admin
  local required policies
  required=$(get '[.rules[] | select(.type == "required_status_checks").parameters.required_status_checks[] | select(.context == "'"$CHECK"'")] | length')
  if [ "$required" = 0 ]; then
    echo "\"$CHECK\" is not a required check of the ruleset main: nothing to do."
  else
    save
    get "$BODY | .rules |= map(if .type == \"required_status_checks\" then .parameters.required_status_checks |= map(select(.context != \"$CHECK\")) else . end)" | put
    if [ "${DRY_RUN:-}" != 1 ]; then
      echo "Done. Required checks: $(get '.rules[] | select(.type == "required_status_checks").parameters.required_status_checks | map(.context) | join(", ")')"
      echo "The way back: $SELF restore <the file saved above>"
    fi
  fi
  echo
  echo "Optional, once the check is not required (nothing reads them since D-173):"
  echo "  the environment:  gh api -X DELETE repos/$R/environments/$ENVIRONMENT"
  if policies=$(trigger_policies 2> /dev/null) && [ -n "$policies" ]; then
    echo "  the Actions policy that lets $WORKFLOW start, if no other workflow needs it:"
    echo "$policies"
    echo "    gh api -X DELETE repos/$R/actions/policies/<its id>"
  else
    echo "  the Actions policy for $WORKFLOW: none found here (or not readable)"
  fi
  echo "  then $WORKFLOW itself, by a pull request: without the policy its runs end in a start-up failure."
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
  approve-trigger) approve_trigger ;;
  approve-check) approve_check ;;
  drop-approve-check) drop_approve_check ;;
  restore-bypass) restore_bypass ;;
  restore) restore "${2:-}" ;;
  *)
    usage
    exit 1
    ;;
esac
