"""Prometheus text-format metrics for GET /api/metrics, so Grafana/Alertmanager can watch the test health.

Read-only and cheap: built from the recorded pass-rate history (results_history.read()) and the server's
own start time. It never scans the repo or writes anything, so a scraper hitting it every few seconds is
harmless. Same authentication as every other route (point Prometheus' `basic_auth` at it).
"""
import time

CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8"


def _fmt(value):
    return repr(float(value)) if isinstance(value, float) else str(int(value))


def render(history, started_at, now=None):
    """`history` is results_history.read() (newest last); returns the exposition text."""
    now = time.time() if now is None else now
    last = history[-1] if history else None
    lines = []

    def metric(name, help_text, value, kind="gauge"):
        lines.append(f"# HELP {name} {help_text}")
        lines.append(f"# TYPE {name} {kind}")
        lines.append(f"{name} {_fmt(value)}")

    metric("dashboard_uptime_seconds", "Seconds since the dashboard process started.", max(0, now - started_at))
    metric("dashboard_runs_recorded", "Runs kept in the pass-rate history.", len(history))
    if last:
        metric("dashboard_last_run_pass_rate_percent", "Pass rate of the most recent recorded run.", last["rate"])
        metric("dashboard_last_run_timestamp_seconds", "Unix time of the most recent recorded run.", last["t"])
        if len(history) > 1:
            metric("dashboard_last_run_pass_rate_change_percent",
                   "Pass rate of the most recent run minus the one before it (negative = regression).",
                   round(last["rate"] - history[-2]["rate"], 2))
        if isinstance(last.get("dur"), (int, float)):
            metric("dashboard_last_run_duration_seconds", "Duration of the most recent recorded run.", last["dur"])
        fails = last.get("fails")
        if isinstance(fails, list):
            metric("dashboard_last_run_failed_tests", "Failing tests recorded for the most recent run.", len(fails))
    return "\n".join(lines) + "\n"
