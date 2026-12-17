#!/usr/bin/env python3
"""Bring the GitHub Project "M2 Storefront" in line with the repository's issues (D-046, D-200).

For every issue of the repository (pull requests are skipped):

  (a) an open issue missing from the project is added to it. A closed one is listed, not added: the
      project's "Item added" workflow would give it Todo, and Done is never set by hand;
  (b) an open issue's Status becomes In review when an open pull request closes it, otherwise
      Todo when it is in v1 and Backlog when it is not. v1 is the milestone "v1", and a "Batch
      check: …" or "Release check: …" issue, which the checks file with no milestone and which is
      a bug of `main`, inside v1 (D-191). Only an empty, Backlog or
      Todo Status is rewritten: In progress and In review are a session's or the owner's call and
      are kept (an In review with no open pull request closing it is listed). Done is never set:
      the project's own workflow sets it when an issue closes, and setting it by hand closes it;
  (c) a closed issue whose Status is not Done, and an open one whose Status is Done, are listed,
      and neither is changed;
  (d) Kind and Area are filled only where they are empty and can be told: a roadmap task's from
      docs/ROADMAP.md (as tools/sync_roadmap_issues.py gives a new task) when the title is the
      task's own, not a follow-up's, Kind Bug from the `bug`
      label. Every other empty Kind or Area is listed for the owner.

By default it only prints what it would do (a dry run). With --apply it makes the changes.
It needs `gh` with the `project` scope (GraphQL), so it runs on the owner's Mac, not in a cloud
session. Each change takes some seconds: tools/project_item.py's add_to_project reads the Status
back after the project's "Item added" workflow has run.

Usage:  python3 tools/project_housekeeping.py            # dry run: print the plan
        python3 tools/project_housekeeping.py --apply    # make the changes
Tests:  python3 -m unittest discover -s tools -p 'test_*.py'
"""
import argparse, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sync_roadmap_issues import (PROJECT_NUMBER, PROJECT_OWNER, REPO, add_to_project, gh, gql,  # noqa: E402
                                 project, tasks)

V1 = "v1"
KEPT = ("In progress", "In review")  # set by a session or the owner: never rewritten
CHECK_BUGS = ("Batch check: ", "Release check: ")  # filed by check:local with no milestone; bugs of main
TASK_ID = re.compile(r"^((?:P\d|DS|GE|VP)-\d+) ")


# --- The decision table: pure functions, no API ---------------------------------------------------

def wanted_status(issue, closing):
    """The Status an open issue should have; None for a closed one (its Status is never changed)."""
    if issue["state"] != "open":
        return None
    if issue["number"] in closing:
        return "In review"
    in_v1 = issue["milestone"] == V1 or issue["title"].startswith(CHECK_BUGS)
    return "Todo" if in_v1 else "Backlog"


def told_fields(issue, roadmap):
    """Kind and Area as far as they can be told: a roadmap task's own, else Kind Bug from the label."""
    m = TASK_ID.match(issue["title"])
    task = roadmap.get(m.group(1)) if m else None
    if task and task.get("title", issue["title"]) == issue["title"]:  # not "P0-3 follow-up: …"
        return task["kind"], list(task["area"])
    return ("Bug" if "bug" in issue["labels"] else None), []


def plan(issue, item, closing, roadmap):
    """What to do for one issue.

    issue:   {"number", "title", "state": "open" | "closed", "milestone": title or None, "labels": [names]}
    item:    the issue's project item, {"Status": name or None, "Kind": name or None, "Area": [names]},
             or None when the issue is not in the project
    closing: the numbers of the issues an open pull request closes
    roadmap: task ID -> {"kind", "area", "title"}, from tools/sync_roadmap_issues.py's tasks()

    Returns {"add": bool, "set": {field: value}, "report": [reasons]}: the fields to write (never
    Status Done) and what is listed for the owner and left unchanged.
    """
    status = (item or {}).get("Status")
    kind = (item or {}).get("Kind")
    area = list((item or {}).get("Area") or [])
    if item is None and issue["state"] != "open":
        return {"add": False, "set": {}, "report": ["closed, not in the project"]}
    out = {"add": item is None, "set": {}, "report": []}

    want = wanted_status(issue, closing)
    if issue["state"] == "open":
        if status == "Done":
            out["report"].append("open, Status Done")
        elif status in KEPT:
            if status == "In review" and want != "In review":
                out["report"].append("In review, no open pull request closes it")
        elif want != status:
            out["set"]["Status"] = want
    elif status != "Done":
        out["report"].append(f"closed, Status {status or 'empty'}")

    told_kind, told_area = told_fields(issue, roadmap)
    if not kind:
        if told_kind:
            out["set"]["Kind"] = told_kind
        else:
            out["report"].append("Kind empty, not told")
    if not area:
        if told_area:
            out["set"]["Area"] = told_area
        else:
            out["report"].append("Area empty, not told")
    return out


# --- GitHub ---------------------------------------------------------------------------------------

def repo_issues():
    """Every issue of the repository (REST, paged), without pull requests."""
    out, page = [], 1
    while True:
        raw = gh("api", f"repos/{REPO}/issues?state=all&per_page=100&page={page}")
        if not raw:
            sys.exit(f"The issues' page {page} could not be read (the reason is printed above). Nothing was changed.")
        batch = json.loads(raw)
        out += [{"number": i["number"], "title": i["title"], "state": i["state"],
                 "milestone": (i.get("milestone") or {}).get("title"),
                 "labels": [label["name"] for label in i.get("labels", [])]}
                for i in batch if "pull_request" not in i]
        if len(batch) < 100:
            return out
        page += 1


ITEMS = """query($owner: String!, $number: Int!%s) { user(login: $owner) { projectV2(number: $number) {
  items(first: 100%s) { pageInfo { hasNextPage endCursor } nodes {
    content { ... on Issue { number repository { nameWithOwner } } }
    status: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
    kind: fieldValueByName(name: "Kind") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
    area: fieldValueByName(name: "Area") {
      ... on ProjectV2ItemFieldMultiSelectValue { options { name } }
      ... on ProjectV2ItemFieldSingleSelectValue { name } } } } } } }"""


def project_items():
    """This repository's issues in the project: number -> {"Status", "Kind", "Area"}; None if unreadable."""
    out, after = {}, None
    while True:
        if after:
            d = gql(ITEMS % (", $after: String!", ", after: $after"), owner=PROJECT_OWNER, number=PROJECT_NUMBER,
                    after=after)
        else:
            d = gql(ITEMS % ("", ""), owner=PROJECT_OWNER, number=PROJECT_NUMBER)
        items = d and ((d.get("user") or {}).get("projectV2") or {}).get("items")
        if not items:
            return None
        for n in items["nodes"]:
            c = n.get("content") or {}
            if (c.get("repository") or {}).get("nameWithOwner") != REPO:
                continue  # a pull request, a draft item or another repository's issue
            area = n.get("area") or {}
            out[c["number"]] = {"Status": (n.get("status") or {}).get("name"),
                                "Kind": (n.get("kind") or {}).get("name"),
                                "Area": [o["name"] for o in area.get("options") or []]
                                or ([area["name"]] if area.get("name") else [])}
        if not items["pageInfo"]["hasNextPage"]:
            return out
        after = items["pageInfo"]["endCursor"]


CLOSING = """query($owner: String!, $name: String!%s) { repository(owner: $owner, name: $name) {
  pullRequests(states: OPEN, first: 50%s) { pageInfo { hasNextPage endCursor } nodes {
    closingIssuesReferences(first: 100) { nodes { number repository { nameWithOwner } } } } } } }"""


def closing_issues():
    """The numbers of this repository's issues that an open pull request closes; None if unreadable."""
    owner, name = REPO.split("/")
    out, after = set(), None
    while True:
        if after:
            d = gql(CLOSING % (", $after: String!", ", after: $after"), owner=owner, name=name, after=after)
        else:
            d = gql(CLOSING % ("", ""), owner=owner, name=name)
        prs = d and (d.get("repository") or {}).get("pullRequests")
        if prs is None:
            return None
        for pr in prs["nodes"]:
            out |= {i["number"] for i in pr["closingIssuesReferences"]["nodes"]
                    if i["repository"]["nameWithOwner"] == REPO}
        if not prs["pageInfo"]["hasNextPage"]:
            return out
        after = prs["pageInfo"]["endCursor"]


def show(value):
    return "/".join(value) if isinstance(value, list) else value


def main(argv=None):
    parser = argparse.ArgumentParser(description="The project against the issues: a dry run unless --apply.")
    parser.add_argument("--apply", action="store_true", help="make the changes (default: only print them)")
    apply = parser.parse_args(argv).apply  # an unknown or misspelt flag stops here, before any call
    proj = project()
    items = project_items() if proj else None
    closing = closing_issues()
    if proj is None or items is None or closing is None:
        sys.exit("The project or the open pull requests could not be read: gh needs the `project` scope "
                 "(gh auth refresh -s project). Nothing was changed.")
    roadmap = {t["id"]: {"kind": t["kind"], "area": t["area"], "title": t["title"]} for t in tasks()}
    issues = sorted(repo_issues(), key=lambda i: i["number"])

    changes, reports, failed = 0, [], []
    for issue in issues:
        p = plan(issue, items.get(issue["number"]), closing, roadmap)
        if p["add"] or p["set"]:
            changes += 1
            what = ", ".join(f"{k}={show(v)}" for k, v in p["set"].items())
            print(f"#{issue['number']}: {'add; ' if p['add'] else ''}{what or 'no field to set'}")
            if apply and not add_to_project(proj, f"https://github.com/{REPO}/issues/{issue['number']}", p["set"]):
                failed.append(issue["number"])
        reports += [f"#{issue['number']} ({issue['state']}): {r} · {issue['title'][:70]}" for r in p["report"]]

    print(f"\n{len(issues)} issues, {len(items)} of them in the project; "
          f"{changes} {'changed' if apply else 'to change (dry run: nothing written; --apply writes)'}.")
    if failed:
        print("Failed (the reason is printed above):", " ".join(f"#{n}" for n in failed))
    if reports:
        print(f"\nListed for the owner, not changed ({len(reports)}):")
        print("\n".join(reports))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
