"""CSV export of the pass-rate history: shape, ordering, and spreadsheet formula-injection safety."""
import csv
import io
import unittest

from tests import _helpers as h  # noqa: F401  (puts the dashboard dir on sys.path)
import results_history as rh


def _rows(text):
    return list(csv.reader(io.StringIO(text)))


class ToCsvTests(unittest.TestCase):
    def test_header_only_when_no_history(self):
        self.assertEqual(_rows(rh.to_csv([])), [list(rh.CSV_COLUMNS)])

    def test_rows_are_oldest_first_with_utc_time(self):
        entries = [{"t": 1_800_000_100, "sig": "9/1", "rate": 90, "dur": 12.5, "fails": ["a"]},
                   {"t": 1_800_000_000, "sig": "10/0", "rate": 100}]
        rows = _rows(rh.to_csv(entries))
        self.assertEqual(rows[1], ["2027-01-15T08:00:00Z", "100", "10/0", "", ""])
        self.assertEqual(rows[2], ["2027-01-15T08:01:40Z", "90", "9/1", "12.5", "1"])

    def test_formula_like_cells_are_neutralised(self):
        rows = _rows(rh.to_csv([{"t": 1_800_000_000, "sig": "=HYPERLINK(\"http://x\")", "rate": 50}]))
        self.assertTrue(rows[1][2].startswith("'="))

    def test_unrepresentable_timestamp_is_skipped_not_fatal(self):
        out = rh.to_csv([{"t": 10 ** 18, "sig": "1/0", "rate": 100}, {"t": 1_800_000_000, "sig": "1/0", "rate": 100}])
        self.assertEqual(len(_rows(out)), 2)


class SinceDaysTests(unittest.TestCase):
    ENTRIES = [{"t": 1000, "sig": "a", "rate": 1}, {"t": 1000 + 86400 * 5, "sig": "b", "rate": 2}]

    def test_none_keeps_everything(self):
        self.assertEqual(len(rh.since_days(self.ENTRIES, None)), 2)

    def test_window_drops_older_runs(self):
        now = 1000 + 86400 * 6
        self.assertEqual([e["sig"] for e in rh.since_days(self.ENTRIES, 2, now=now)], ["b"])
        self.assertEqual(len(rh.since_days(self.ENTRIES, 7, now=now)), 2)


if __name__ == "__main__":
    unittest.main()
