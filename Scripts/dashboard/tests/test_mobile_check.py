"""Mobile readiness checks (Appium /status, adb devices, app file) and the run-start preflight."""
import http.server
import os
import threading
import unittest

from tests import _helpers as h
from tests.test_new_types import FakeMvn
from runner import allowlist as al, run_results
from runner.runner_service import RunnerService
from specs.converters import convert
from wizard import mobile_check as mc

ADB_OUT = "List of devices attached\nemulator-5554\tdevice\nR58M123ABC\tunauthorized\n\n"


class _Appium(http.server.BaseHTTPRequestHandler):
    reply = (200, b'{"value": {"ready": true, "message": "ok"}}')

    def do_GET(self):  # noqa: N802
        code, body = type(self).reply
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


class AppiumCheckTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = http.server.HTTPServer(("127.0.0.1", 0), _Appium)
        cls.url = f"http://127.0.0.1:{cls.srv.server_address[1]}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def test_ready_server_is_good(self):
        _Appium.reply = (200, b'{"value": {"ready": true}}')
        self.assertEqual(mc.check_appium(self.url)["level"], "good")

    def test_not_ready_is_a_warning(self):
        _Appium.reply = (200, b'{"value": {"ready": false}}')
        self.assertEqual(mc.check_appium(self.url)["level"], "warn")

    def test_non_appium_server_is_bad(self):
        _Appium.reply = (404, b"nope")
        r = mc.check_appium(self.url)
        self.assertEqual(r["level"], "bad")
        self.assertIn("not an Appium server", r["message"])
        _Appium.reply = (200, b"<html>")
        self.assertEqual(mc.check_appium(self.url)["level"], "bad")

    def test_nothing_listening_is_bad_and_says_how_to_start_it(self):
        r = mc.check_appium("http://127.0.0.1:1")
        self.assertEqual(r["level"], "bad")
        self.assertIn("appium", r["message"].lower())

    def test_unsafe_or_malformed_addresses_are_refused_without_a_request(self):
        for bad in ("http://169.254.169.254/", "ftp://x", "http://user:pw@127.0.0.1:4723"):
            with self.subTest(bad=bad):
                self.assertEqual(mc.check_appium(bad)["level"], "bad")


class DeviceCheckTests(unittest.TestCase):
    def dev(self, platform="android", udid="", out=ADB_OUT, finder=lambda: "/usr/bin/adb"):
        return mc.check_devices(platform, udid, adb_finder=finder, adb_runner=lambda adb: out)

    def test_parse(self):
        self.assertEqual(mc.parse_adb_devices(ADB_OUT), [("emulator-5554", "device"), ("R58M123ABC", "unauthorized")])
        self.assertEqual(mc.parse_adb_devices("* daemon started successfully *\nList of devices attached\n"), [])

    def test_ready_device(self):
        self.assertEqual(self.dev()["level"], "good")

    def test_no_device(self):
        r = self.dev(out="List of devices attached\n\n")
        self.assertEqual(r["level"], "bad")
        self.assertIn("No phone or emulator", r["message"])

    def test_only_unauthorized_or_offline(self):
        self.assertIn("Allow USB debugging", self.dev(out="List of devices attached\nR58\tunauthorized\n")["message"])
        self.assertIn("offline", self.dev(out="List of devices attached\nR58\toffline\n")["message"])

    def test_requested_device_must_be_connected_and_ready(self):
        self.assertEqual(self.dev(udid="emulator-5554")["level"], "good")
        self.assertEqual(self.dev(udid="nope-1")["level"], "bad")
        self.assertEqual(self.dev(udid="R58M123ABC")["level"], "bad")

    def test_missing_adb_is_a_warning_not_a_block(self):
        self.assertEqual(self.dev(finder=lambda: None)["level"], "warn")

    def test_ios_is_not_checked(self):
        self.assertEqual(self.dev(platform="ios")["level"], "warn")


class AppFileAndPreflightTests(unittest.TestCase):
    def test_app_file(self):
        self.assertIsNone(mc.check_app_file(""))
        with h.tmpdir() as d:
            apk = os.path.join(d, "a.apk")
            h.write(apk, "x")
            self.assertEqual(mc.check_app_file(apk)["level"], "good")
            self.assertEqual(mc.check_app_file(d)["level"], "bad")
            self.assertEqual(mc.check_app_file(os.path.join(d, "missing.apk"))["level"], "bad")

    def test_check_reports_every_problem_and_is_not_ok_when_any_is_bad(self):
        out = mc.check({"platform": "android", "appiumUrl": "http://127.0.0.1:1", "appPath": "/nowhere/x.apk"},
                       adb_finder=lambda: None)
        self.assertFalse(out["ok"])
        self.assertEqual({c["id"] for c in out["checks"]}, {"app", "appium", "device"})

    def test_garbage_target_never_raises(self):
        for t in (None, [], "x", {"platform": 5, "appiumUrl": 7, "appPath": 3}):
            with self.subTest(t=t):
                mc.check(t, adb_finder=lambda: None)

    def test_runner_refuses_to_start_a_mobile_run_that_cannot_work(self):
        svc = RunnerService.__new__(RunnerService)
        svc.mobile_preflight = lambda target: ["Appium is not running at that address."]
        os.environ["DASHBOARD_RUNNER_ENABLED"] = "1"
        self.addCleanup(os.environ.pop, "DASHBOARD_RUNNER_ENABLED", None)
        svc._ctx = lambda: h.CTX
        spec = {"version": 1, "name": "Shop app", "type": "mobile",
                "target": {"platform": "android", "appPackage": "com.example.shop"}, "details": {},
                "reports": {"summary": True}, "evidence": {}, "run": {"timeoutMinutes": 5}}
        with self.assertRaises(ValueError) as cm:
            svc.start(spec, "tester")
        self.assertIn("Mobile run not started", str(cm.exception))
        self.assertIn("Appium is not running", str(cm.exception))


class ConverterAndHintTests(FakeMvn):
    def spec(self, **target):
        t = {"platform": "android", "appPackage": "com.example.shop"}
        t.update(target)
        return {"version": 1, "name": "Shop", "type": "mobile", "target": t, "details": {}, "reports": {},
                "evidence": {}, "run": {"timeoutMinutes": 5}}

    def test_empty_app_fields_are_explicit_blanks(self):
        p = convert(self.spec(), None)["properties"]
        self.assertEqual((p["mobile.app.path"], p["mobile.app.activity"]), ("", ""))
        self.assertEqual(p["mobile.app.package"], "com.example.shop")

    def test_device_id_is_passed_and_validated(self):
        plan = convert(self.spec(deviceId="192.168.1.5:5555"), None)
        self.assertEqual(plan["properties"]["mobile.device.udid"], "192.168.1.5:5555")
        al.build_command("mobile", plan, h.DASH, "/tmp")
        with self.assertRaises(al.NotAllowed):
            al.build_command("mobile", {"properties": {"mobile.device.udid": "a b;c"}}, h.DASH, "/tmp")

    def test_blank_is_only_allowed_for_the_app_keys(self):
        with self.assertRaises(al.NotAllowed):
            al.build_command("mobile", {"properties": {"mobile.platform": ""}}, h.DASH, "/tmp")

    def test_echoed_command_line_does_not_trigger_the_appium_hint(self):
        log = ("$ /usr/bin/mvn -B -Pmobile-bug-crawler exec:java@mobile-bug-crawler -Dappium.server.url=http://127.0.0.1:4723\n"
               "[ERROR] Failed to execute goal ... An exception occurred while executing the Java class. "
               "com.automation.mobile.crawler.MobileCrawlerCli\n")
        hints = run_results.diagnose(log)
        self.assertEqual(len(hints), 1)
        self.assertIn("test-compile", hints[0])

    def test_real_appium_failure_still_gets_the_appium_hint(self):
        self.assertTrue(any("Appium server" in x for x in run_results.diagnose("SessionNotCreatedException ... UiAutomator2")))


if __name__ == "__main__":
    unittest.main()
