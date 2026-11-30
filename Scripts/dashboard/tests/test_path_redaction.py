"""Host file-system paths must never reach the browser (run commands, logs, results, downloads)."""
import os
import unittest

from runner.redact_paths import REPO_TOKEN, scrub, scrub_text
from tests import _helpers as h
import tests.test_hub_http as thh


class ScrubUnitTests(unittest.TestCase):
    ROOT = "/srv/build/my repo"

    def test_repo_path_replaced_even_with_spaces(self):
        out = scrub_text("mvn -DsuiteXmlFile=/srv/build/my repo/x/suite.xml test", self.ROOT)
        self.assertEqual(out, f"mvn -DsuiteXmlFile={REPO_TOKEN}/x/suite.xml test")

    def test_home_directory_replaced(self):
        home = os.path.expanduser("~")
        if home in ("/", ""):
            self.skipTest("no usable home directory")
        self.assertEqual(scrub_text(f"{home}/.m2/repository", self.ROOT), "~/.m2/repository")

    def test_repo_inside_home_uses_the_repo_token(self):
        home = os.path.expanduser("~")
        if home in ("/", ""):
            self.skipTest("no usable home directory")
        root = os.path.join(home, "work", "repo")
        out = scrub_text(f"{root}/pom.xml and {home}/.m2", root)
        self.assertEqual(out, f"{REPO_TOKEN}/pom.xml and ~/.m2")

    def test_other_machines_home_prefix_is_removed_too(self):
        out = scrub_text("mvn -f /home/alice/Documents/x/pom.xml /Users/bob/.m2 C:\\Users\\carol\\proj", self.ROOT)
        for name in ("alice", "bob", "carol"):
            self.assertNotIn(name, out)
        self.assertIn("~/Documents/x/pom.xml", out)

    def test_nested_structures_and_non_strings_survive(self):
        data = {"a": ["/srv/build/my repo/f", 3, None, {"b": "/srv/build/my repo"}], "n": 1.5, "t": True}
        self.assertEqual(scrub(data, self.ROOT),
                         {"a": [f"{REPO_TOKEN}/f", 3, None, {"b": REPO_TOKEN}], "n": 1.5, "t": True})

    def test_input_is_not_mutated_and_empty_root_is_safe(self):
        data = {"p": "/srv/build/my repo/f"}
        scrub(data, self.ROOT)
        self.assertEqual(data["p"], "/srv/build/my repo/f")
        self.assertEqual(scrub_text("/etc/hosts", ""), "/etc/hosts")
        self.assertEqual(scrub_text("", self.ROOT), "")


class RunEndpointsDoNotLeakPaths(thh.HubHttpTests):
    """Reuses the fake-Maven fixture: start a real run, then read it back every way the UI can."""

    def test_no_endpoint_or_download_exposes_the_checkout_path(self):
        self.flag(False)
        s, st, _ = self.call("POST", "/api/features/run", {"feature": "unit-tests", "options": {}})
        self.assertEqual(s, 200, st)
        self.wait(st["id"])
        rid = st["id"]
        for path in ("/api/runs", f"/api/runs/{rid}", f"/api/runs/{rid}/results", f"/api/runs/{rid}/log"):
            with self.subTest(path=path):
                s, body, _ = self.call("GET", path)
                self.assertEqual(s, 200)
                self.assertNotIn(self.repo, str(body))
        s, raw, _ = self.call("GET", f"/api/runs/{rid}/files/run.log", raw=True)
        self.assertEqual(s, 200)
        self.assertNotIn(self.repo.encode(), raw)


# The inherited HubHttpTests cases are already covered by their own module; run only the new one here.
for _name in [n for n in dir(thh.HubHttpTests) if n.startswith("test_")]:
    setattr(RunEndpointsDoNotLeakPaths, _name, None)

if __name__ == "__main__":
    unittest.main()
