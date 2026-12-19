#!/usr/bin/env python3
"""Unit tests of tools/project_housekeeping.py's decision table; no GitHub call is made.

Run:  python3 -m unittest discover -s tools -p 'test_*.py'
"""
import io, os, sys, unittest
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import project_housekeeping  # noqa: E402
from project_housekeeping import plan, told_fields, wanted_status  # noqa: E402
from sync_roadmap_issues import tasks  # noqa: E402

ROADMAP = {"P6-5": {"kind": "Task", "area": ["Storefront"], "title": "P6-5 Address form"},
           "P6-14": {"kind": "Proof", "area": ["Magento", "Storefront"], "title": "P6-14 Check: x"}}


def issue(number=1, title="Something", state="open", milestone=None, labels=()):
    return {"number": number, "title": title, "state": state, "milestone": milestone, "labels": list(labels)}


def item(status=None, kind="Task", area=("Storefront",)):
    return {"Status": status, "Kind": kind, "Area": list(area)}


class WantedStatus(unittest.TestCase):
    def test_v1_issue_is_todo(self):
        self.assertEqual(wanted_status(issue(milestone="v1"), set()), "Todo")

    def test_phase_or_pack_or_no_milestone_is_backlog(self):
        for m in ("Phase 7 — Hardening and launch", "Unscheduled — Georgia integration pack", None):
            self.assertEqual(wanted_status(issue(milestone=m), set()), "Backlog", m)

    def test_closed_by_an_open_pull_request_is_in_review(self):
        self.assertEqual(wanted_status(issue(number=7, milestone="v1"), {7}), "In review")
        self.assertEqual(wanted_status(issue(number=7), {7}), "In review")

    def test_closed_issue_gets_none(self):
        self.assertIsNone(wanted_status(issue(state="closed", milestone="v1"), set()))


class Plan(unittest.TestCase):
    def test_missing_issue_is_added_with_its_status_and_fields(self):
        p = plan(issue(title="P6-5 Address form", milestone="v1"), None, set(), ROADMAP)
        self.assertTrue(p["add"])
        self.assertEqual(p["set"], {"Status": "Todo", "Kind": "Task", "Area": ["Storefront"]})
        self.assertEqual(p["report"], [])

    def test_nothing_to_do_when_in_line(self):
        p = plan(issue(milestone="v1"), item("Todo"), set(), ROADMAP)
        self.assertEqual(p, {"add": False, "set": {}, "report": []})

    def test_status_moves_to_backlog_outside_v1(self):
        p = plan(issue(milestone="Phase 4 — Design"), item("Todo"), set(), ROADMAP)
        self.assertEqual(p["set"], {"Status": "Backlog"})

    def test_in_progress_is_kept(self):
        for m in ("v1", None):
            p = plan(issue(milestone=m), item("In progress"), set(), ROADMAP)
            self.assertEqual((p["set"], p["report"]), ({}, []), m)

    def test_in_progress_is_kept_when_a_pull_request_closes_it(self):
        self.assertEqual(plan(issue(number=1), item("In progress"), {1}, ROADMAP)["set"], {})

    def test_in_review_without_a_closing_pull_request_is_listed_not_changed(self):
        p = plan(issue(milestone="v1"), item("In review"), set(), ROADMAP)
        self.assertEqual(p["set"], {})
        self.assertEqual(p["report"], ["In review, no open pull request closes it"])

    def test_todo_moves_to_in_review_when_a_pull_request_closes_it(self):
        self.assertEqual(plan(issue(number=1, milestone="v1"), item("Todo"), {1}, ROADMAP)["set"],
                         {"Status": "In review"})

    def test_open_issue_with_done_is_listed_not_changed(self):
        p = plan(issue(milestone="v1"), item("Done"), set(), ROADMAP)
        self.assertEqual(p["set"], {})
        self.assertEqual(p["report"], ["open, Status Done"])

    def test_closed_issue_not_done_is_listed_not_changed(self):
        p = plan(issue(state="closed", milestone="v1"), item("In review"), set(), ROADMAP)
        self.assertEqual(p["set"], {})
        self.assertEqual(p["report"], ["closed, Status In review"])

    def test_closed_issue_done_is_left_alone(self):
        self.assertEqual(plan(issue(state="closed"), item("Done"), set(), ROADMAP),
                         {"add": False, "set": {}, "report": []})

    def test_closed_issue_missing_is_listed_not_added(self):
        p = plan(issue(state="closed", labels=["bug"]), None, set(), ROADMAP)
        self.assertEqual(p, {"add": False, "set": {}, "report": ["closed, not in the project"]})

    def test_check_bugs_without_a_milestone_are_v1(self):
        for t in ("Batch check: listing spec fails", "Release check: board X"):
            self.assertEqual(wanted_status(issue(title=t), set()), "Todo", t)
            self.assertEqual(plan(issue(title=t, labels=["bug"]), item("Todo", kind="Bug"), set(), ROADMAP)["set"], {})

    def test_done_is_never_set(self):
        for st in ("open", "closed"):
            for status in (None, "Backlog", "Todo", "In progress", "In review", "Done"):
                for m in ("v1", None):
                    p = plan(issue(state=st, milestone=m), item(status), {1}, ROADMAP)
                    self.assertNotEqual(p["set"].get("Status"), "Done", (st, status, m))

    def test_kind_and_area_are_never_overwritten(self):
        p = plan(issue(title="P6-14 Check: the provider", milestone="v1", labels=["bug"]),
                 item("Todo", kind="Owner", area=["Docs"]), set(), ROADMAP)
        self.assertEqual(p["set"], {})

    def test_empty_kind_and_area_not_told_are_listed(self):
        p = plan(issue(milestone="v1"), item("Todo", kind=None, area=()), set(), ROADMAP)
        self.assertEqual(p["set"], {})
        self.assertEqual(p["report"], ["Kind empty, not told", "Area empty, not told"])


class Main(unittest.TestCase):
    """main() with the GitHub reads stubbed: only --apply may reach the one writing call, add_to_project."""

    ISSUES = [issue(1, milestone="v1"), issue(2, title="P6-5 Address form", milestone="v1"),
              issue(3, state="closed")]

    def run_main(self, argv):
        h = project_housekeeping
        add = mock.Mock(return_value=True)
        with mock.patch.multiple(h, project=mock.Mock(return_value=("P", {})),
                                 project_items=mock.Mock(return_value={1: item("Backlog")}),
                                 closing_issues=mock.Mock(return_value=set()),
                                 repo_issues=mock.Mock(return_value=list(self.ISSUES)),
                                 tasks=mock.Mock(return_value=[{"id": "P6-5", "kind": "Task", "area": ["Storefront"],
                                                                "title": "P6-5 Address form"}]),
                                 add_to_project=add, gh=mock.Mock(side_effect=AssertionError("gh called")),
                                 gql=mock.Mock(side_effect=AssertionError("gql called"))):
            out = io.StringIO()
            with redirect_stdout(out), self.assertRaises(SystemExit) as stop:
                h.main(argv)
        return add, stop.exception.code, out.getvalue()

    def test_dry_run_writes_nothing(self):
        add, code, out = self.run_main([])
        add.assert_not_called()
        self.assertEqual(code, 0)
        self.assertIn("#1: Status=Todo", out)
        self.assertIn("#2: add; Status=Todo, Kind=Task, Area=Storefront", out)
        self.assertIn("#3 (closed): closed, not in the project", out)

    def test_unknown_flag_stops_before_any_call(self):
        for argv in (["--aply"], ["--apply", "--force"], ["apply"]):
            with redirect_stdout(io.StringIO()), mock.patch("sys.stderr", io.StringIO()):
                add, code, _ = self.run_main(argv)
            add.assert_not_called()
            self.assertEqual(code, 2, argv)

    def test_apply_writes_only_the_planned_changes(self):
        add, code, _ = self.run_main(["--apply"])
        self.assertEqual(code, 0)
        self.assertEqual([c.args[1:] for c in add.call_args_list], [
            ("https://github.com/shubooff/magento-next-storefront/issues/1", {"Status": "Todo"}),
            ("https://github.com/shubooff/magento-next-storefront/issues/2",
             {"Status": "Todo", "Kind": "Task", "Area": ["Storefront"]})])


class ToldFields(unittest.TestCase):
    def test_roadmap_task_by_its_id(self):
        self.assertEqual(told_fields(issue(title="P6-14 Check: x"), ROADMAP), ("Proof", ["Magento", "Storefront"]))

    def test_id_must_be_the_title_start(self):
        self.assertEqual(told_fields(issue(title="Follow-up to P6-5"), ROADMAP), (None, []))

    def test_follow_up_title_does_not_take_the_task_fields(self):
        self.assertEqual(told_fields(issue(title="P6-5 follow-up: the postcode", labels=["bug"]), ROADMAP),
                         ("Bug", []))
        self.assertEqual(told_fields(issue(title="P6-5 follow-up: the postcode"), ROADMAP), (None, []))

    def test_unknown_id_falls_back_to_the_label(self):
        self.assertEqual(told_fields(issue(title="P9-1 Unknown", labels=["bug"]), ROADMAP), ("Bug", []))

    def test_the_real_roadmap_gives_every_task_a_kind(self):
        found = tasks()
        self.assertTrue(found, "docs/ROADMAP.md yielded no task")
        for t in found:
            self.assertIn(t["kind"], ("Task", "Proof", "Owner"), t["id"])


if __name__ == "__main__":
    unittest.main()
