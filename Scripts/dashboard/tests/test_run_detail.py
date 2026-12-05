"""The Runs page's data: per-run detail (steps, tests, screenshots) and the evidence image endpoint."""
import json
import os
import unittest

from tests import _helpers as h
import tests.test_http as th
from runner import run_detail as rd
from runner import workspace

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def make_run(base, with_results=True):
    """A run folder shaped like the ones the runner writes."""
    spec = h.ui_spec()
    spec["target"]["authToken"] = "super-secret-value"
    spec["target"]["browser"] = "firefox"
    os.makedirs(os.path.join(base, "report", "allure-results"), exist_ok=True)
    h.write(os.path.join(base, "spec.json"), json.dumps(spec))
    if not with_results:
        return
    ar = os.path.join(base, "report", "allure-results")
    with open(os.path.join(ar, "shot1.png"), "wb") as f:
        f.write(PNG)
    with open(os.path.join(ar, "loose.jpg"), "wb") as f:
        f.write(PNG)
    h.write(os.path.join(ar, "page.html"), "<html></html>")
    result = {"name": "Valid login", "status": "failed", "start": 1000, "stop": 3500,
              "statusDetails": {"message": "expected  [x]\nbut found [y] in /home/someone/repo/Foo.java"},
              "steps": [{"name": "open", "status": "passed", "start": 1000, "stop": 1100,
                         "steps": [{"name": "inner", "status": "passed", "start": 1000, "stop": 1050}]},
                        {"name": "click", "status": "failed", "start": 1100, "stop": 3000}],
              "attachments": [{"name": "Failure Screenshot", "source": "shot1.png", "type": "image/png"},
                              {"name": "Page Source", "source": "page.html", "type": "text/html"},
                              {"name": "evil", "source": "../../spec.json"},
                              {"name": "evil2", "source": "sub/dir.png"},
                              {"name": "missing", "source": "gone.png"}]}
    h.write(os.path.join(ar, "aaa-result.json"), json.dumps(result))
    h.write(os.path.join(ar, "bbb-result.json"), "not json")


class DetailUnitTests(unittest.TestCase):
    def test_tests_steps_and_images(self):
        with h.tmpdir() as d:
            make_run(d)
            out = rd.detail(d)
        self.assertEqual(len(out["tests"]), 1)
        t = out["tests"][0]
        self.assertEqual((t["name"], t["status"], t["durationMs"]), ("Valid login", "failed", 2500))
        self.assertEqual([(s["name"], s["depth"]) for s in t["steps"]], [("open", 0), ("inner", 1), ("click", 0)])
        self.assertEqual(t["steps"][2]["durationMs"], 1900)
        self.assertEqual(t["message"], "expected [x] but found [y] in /home/someone/repo/Foo.java")  # whitespace collapsed
        self.assertEqual(t["images"], ["shot1.png"])
        files = [i["file"] for i in out["images"]]
        self.assertEqual(sorted(files), ["loose.jpg", "shot1.png"])  # the unreferenced screenshot is listed too
        self.assertEqual(out["images"][0]["label"], "Failure Screenshot")

    def test_hostile_and_non_image_attachments_never_listed(self):
        with h.tmpdir() as d:
            make_run(d)
            files = [i["file"] for i in rd.detail(d)["images"]]
        for bad in ("../../spec.json", "sub/dir.png", "gone.png", "page.html"):
            self.assertNotIn(bad, files)

    def test_spec_summary_masks_credentials_and_lists_steps(self):
        with h.tmpdir() as d:
            make_run(d, with_results=False)
            spec = rd.detail(d)["spec"]
        self.assertEqual(spec["target"]["authToken"], "••••")
        self.assertEqual(spec["target"]["browser"], "firefox")
        self.assertEqual(spec["steps"][0]["keyword"], "NAVIGATE")
        self.assertEqual(len(spec["steps"]), 5)

    def test_empty_or_missing_folder_is_empty_not_an_error(self):
        with h.tmpdir() as d:
            self.assertEqual(rd.detail(d), {"spec": None, "tests": [], "images": []})

    def test_image_path_accepts_only_bare_image_names(self):
        with h.tmpdir() as d:
            make_run(d)
            self.assertTrue(rd.image_path(d, "shot1.png").endswith("shot1.png"))
            for bad in ("page.html", "../spec.json", "..", "a/b.png", "shot1.png/", "gone.png", "", ".png", "x.svg"):
                with self.assertRaises(FileNotFoundError, msg=bad):
                    rd.image_path(d, bad)

    def test_symlinked_image_is_refused(self):
        with h.tmpdir() as d:
            make_run(d)
            secret = os.path.join(d, "outside.png")
            with open(secret, "wb") as f:
                f.write(PNG)
            os.symlink(secret, os.path.join(d, "report", "allure-results", "link.png"))
            with self.assertRaises(FileNotFoundError):
                rd.image_path(d, "link.png")
            self.assertNotIn("link.png", [i["file"] for i in rd.detail(d)["images"]])

    def test_oversized_image_is_refused(self):
        with h.tmpdir() as d:
            make_run(d)
            big = os.path.join(d, "report", "allure-results", "big.png")
            with open(big, "wb") as f:
                f.truncate(rd.MAX_IMAGE_BYTES + 1)
            with self.assertRaises(FileNotFoundError):
                rd.image_path(d, "big.png")

    def test_output_is_bounded(self):
        with h.tmpdir() as d:
            os.makedirs(os.path.join(d, "report", "allure-results"))
            ar = os.path.join(d, "report", "allure-results")
            steps = [{"name": f"s{i}", "status": "passed", "start": 1, "stop": 2} for i in range(500)]
            h.write(os.path.join(ar, "x-result.json"), json.dumps({"name": "n" * 5000, "status": "passed", "steps": steps}))
            for i in range(rd.MAX_IMAGES + 20):
                with open(os.path.join(ar, f"p{i:03d}.png"), "wb") as f:
                    f.write(PNG)
            out = rd.detail(d)
        self.assertEqual(len(out["tests"][0]["steps"]), rd.MAX_STEPS)
        self.assertLessEqual(len(out["tests"][0]["name"]), 160)
        self.assertEqual(len(out["images"]), rd.MAX_IMAGES)


class DetailHttpTests(unittest.TestCase):
    """Same fixture as the other HTTP tests (real server, temp data dir, real auth), without re-running theirs."""
    setUpClass = classmethod(th.HttpTests.setUpClass.__func__)
    tearDownClass = classmethod(th.HttpTests.tearDownClass.__func__)
    call = th.HttpTests.call

    def _run(self, rid="20260101-101010-abcdef"):
        d = workspace.path_for(rid)
        os.makedirs(os.path.join(d, "inputs"), exist_ok=True)
        make_run(d)
        workspace.write_status(rid, id=rid, name="Login smoke", type="ui", state="failed", createdAt="2026-01-01T10:10:10Z",
                               command="mvn test", startedBy="tess")
        return rid

    def test_detail_requires_login_and_scrubs_host_paths(self):
        rid = self._run()
        self.assertEqual(self.call("GET", f"/api/runs/{rid}/detail", user=None)[0], 401)
        s, body, hdrs = self.call("GET", f"/api/runs/{rid}/detail")
        self.assertEqual(s, 200)
        self.assertEqual(body["tests"][0]["steps"][2]["name"], "click")
        self.assertEqual(body["spec"]["target"]["authToken"], "••••")
        self.assertNotIn("/home/someone", json.dumps(body))           # redact_paths runs over this payload too
        self.assertEqual(hdrs.get("Cache-Control"), "no-store")

    def test_evidence_image_is_served_as_an_image_with_security_headers(self):
        rid = self._run()
        s, data, hdrs = self.call("GET", f"/api/runs/{rid}/evidence/shot1.png", raw=True)
        self.assertEqual(s, 200)
        self.assertEqual(data, PNG)
        self.assertEqual(hdrs.get("Content-Type"), "image/png")
        self.assertEqual(hdrs.get("X-Content-Type-Options"), "nosniff")
        self.assertIn("img-src 'self'", hdrs.get("Content-Security-Policy"))
        self.assertEqual(self.call("GET", f"/api/runs/{rid}/evidence/shot1.png", user=None, raw=True)[0], 401)

    def test_evidence_rejects_everything_that_is_not_a_listed_image(self):
        rid = self._run()
        for name in ("page.html", "aaa-result.json", "..%2F..%2Fspec.json", "..", "gone.png", "x.svg"):
            s = self.call("GET", f"/api/runs/{rid}/evidence/{name}", raw=True)[0]
            self.assertIn(s, (400, 404), name)

    def test_unknown_run_is_not_found(self):
        s = self.call("GET", "/api/runs/20200101-000000-000000/detail")[0]
        self.assertIn(s, (200, 404))   # a run with no folder simply has nothing to show
        self.assertEqual(self.call("GET", "/api/runs/20200101-000000-000000/evidence/shot1.png", raw=True)[0], 404)

    def test_run_list_carries_site_and_browser_for_filtering(self):
        rid = self._run()
        s, body, _ = self.call("GET", "/api/runs")
        row = next(r for r in body["runs"] if r["id"] == rid)
        self.assertEqual((row["site"], row["browser"]), ("saucedemo", "firefox"))


if __name__ == "__main__":
    unittest.main()
