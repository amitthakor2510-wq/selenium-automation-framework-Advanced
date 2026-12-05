"""Prometheus metrics text and the unstable-tests CSV."""
import csv
import io
import unittest

from tests import _helpers as h  # noqa: F401  (puts the dashboard dir on sys.path)
import metrics
import stability


class MetricsTests(unittest.TestCase):
    def test_empty_history_still_exposes_uptime_and_count(self):
        text = metrics.render([], started_at=100.0, now=160.0)
        self.assertIn("dashboard_uptime_seconds 60", text)
        self.assertIn("dashboard_runs_recorded 0", text)
        self.assertNotIn("dashboard_last_run", text)

    def test_last_run_metrics_use_the_newest_entry(self):
        hist = [{"t": 10, "sig": "a", "rate": 50}, {"t": 20, "sig": "b", "rate": 97.5, "dur": 12.5, "fails": ["x", "y"]}]
        text = metrics.render(hist, started_at=0, now=30)
        self.assertIn("dashboard_last_run_pass_rate_percent 97.5", text)
        self.assertIn("dashboard_last_run_timestamp_seconds 20", text)
        self.assertIn("dashboard_last_run_duration_seconds 12.5", text)
        self.assertIn("dashboard_last_run_failed_tests 2", text)
        self.assertTrue(text.endswith("\n"))

    def test_pass_rate_change_needs_two_runs_and_can_be_negative(self):
        one = metrics.render([{"t": 1, "sig": "a", "rate": 90}], started_at=0, now=2)
        self.assertNotIn("pass_rate_change", one)
        two = metrics.render([{"t": 1, "sig": "a", "rate": 99}, {"t": 2, "sig": "b", "rate": 90.5}], started_at=0, now=3)
        self.assertIn("dashboard_last_run_pass_rate_change_percent -8.5", two)

    def test_every_metric_has_help_and_type(self):
        text = metrics.render([{"t": 1, "sig": "a", "rate": 100}], started_at=0, now=1)
        names = [l.split()[0] for l in text.splitlines() if l and not l.startswith("#")]
        for n in names:
            self.assertIn(f"# HELP {n} ", text)
            self.assertIn(f"# TYPE {n} gauge", text)


class StabilityCsvTests(unittest.TestCase):
    def test_rows_and_header(self):
        items = [{"test": "LoginTest.valid", "kind": "flaky", "fails": 2, "runs": 5, "flips": 3, "rate": 40.0,
                  "recent": ["p", "f", "p"], "source": "local"}]
        rows = list(csv.reader(io.StringIO(stability.to_csv(items))))
        self.assertEqual(rows[0], list(stability.CSV_COLUMNS))
        self.assertEqual(rows[1], ["LoginTest.valid", "flaky", "40.0", "2", "5", "3", "pfp", "local"])

    def test_formula_like_test_names_are_neutralised(self):
        rows = list(csv.reader(io.StringIO(stability.to_csv([{"test": "=cmd|' /C calc'!A0", "kind": "new"}]))))
        self.assertTrue(rows[1][0].startswith("'="))

    def test_only_kind_filters_and_none_keeps_all(self):
        items = [{"test": "a", "kind": "flaky"}, {"test": "b", "kind": "new"}]
        self.assertEqual([e["test"] for e in stability.only_kind(items, "flaky")], ["a"])
        self.assertEqual(len(stability.only_kind(items, None)), 2)
        self.assertEqual(set(stability.KINDS), {"flaky", "new", "consistent", "recovered"})

    def test_empty_list_is_header_only(self):
        self.assertEqual(len(list(csv.reader(io.StringIO(stability.to_csv([]))))), 1)


if __name__ == "__main__":
    unittest.main()
