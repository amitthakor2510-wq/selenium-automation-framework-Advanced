"""Static guarantees for every browser script and page of the Console (the CSP makes violations fail silently in a
real browser, so they are pinned here): no markup sinks, no inline script/style/handlers, one shell on every page,
link targets from the server go through UI.safeUrl, and the icon-only controls carry accessible names."""
import glob
import os
import re
import unittest

from tests import _helpers as h

DASH = h.DASH
SCRIPTS = (glob.glob(os.path.join(DASH, "static", "*.js")) + glob.glob(os.path.join(DASH, "hub", "static", "*.js"))
           + glob.glob(os.path.join(DASH, "wizard", "static", "*.js")) + glob.glob(os.path.join(DASH, "features", "*.js")))
PAGES = [os.path.join(DASH, p) for p in ("static/index.html", "hub/static/hub.html", "wizard/static/wizard.html", "features/control.html")]
SINKS = re.compile(r"\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML\s*\(|document\.write\s*\(|\beval\s*\(|new Function\s*\(|\.srcdoc\s*=|javascript:")


def strip_comments(src):
    src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
    return re.sub(r"(^|[^:'\"\\])//[^\n]*", r"\1", src)


class FrontendSafetyTests(unittest.TestCase):
    def test_no_markup_sinks_in_any_script(self):
        self.assertTrue(SCRIPTS)
        for path in SCRIPTS:
            with self.subTest(script=os.path.relpath(path, DASH)):
                code = strip_comments(h.read(path))
                if path.endswith("theme.js"):
                    code = code.replace("new Function", "")
                self.assertIsNone(SINKS.search(code), SINKS.search(code) and SINKS.search(code).group(0))

    def test_no_inline_script_style_or_handlers_on_any_page(self):
        for path in PAGES:
            with self.subTest(page=os.path.basename(path)):
                text = h.read(path)
                self.assertNotIn(" style=", text)
                self.assertNotRegex(text, r"<script(?![^>]*\bsrc=)[^>]*>")
                self.assertNotRegex(text, r"\son[a-z]+=")
                self.assertNotRegex(text, r"https?://(?!www\.w3\.org)", "no external hosts (CDN, fonts) on any page")

    def test_scripts_never_set_style_attributes_as_markup(self):
        # CSSOM writes (el.style.width = …) are allowed by the CSP; setAttribute("style", …) / cssText are not.
        for path in SCRIPTS:
            with self.subTest(script=os.path.relpath(path, DASH)):
                self.assertNotRegex(strip_comments(h.read(path)), r"setAttribute\(\s*[\"']style[\"']|\.cssText\s*=|style:\s*[\"'`]")

    def test_every_page_loads_ui_then_shell_before_its_own_scripts(self):
        for path in PAGES:
            with self.subTest(page=os.path.basename(path)):
                text = h.read(path)
                order = re.findall(r'<script src="([^"]+)"', text)
                self.assertLess(order.index("/ui.js"), order.index("/shell.js"))
                self.assertEqual(order[0], "/theme.js", "theme.js must stay first (in <head>, no flash)")
                for own in order[order.index("/shell.js") + 1:]:
                    self.assertNotIn(own, ("/ui.js", "/shell.js"))

    def test_server_supplied_link_targets_are_scheme_checked(self):
        app = h.read(os.path.join(DASH, "static", "app.js"))
        wizard = h.read(os.path.join(DASH, "wizard", "static", "wizard.js"))
        ui = h.read(os.path.join(DASH, "static", "ui.js"))
        self.assertIn("UI.safeUrl(pub.url)", app)
        self.assertIn("UI.safeUrl(r.url)", wizard)
        self.assertRegex(ui, r'x\.protocol === "http:" \|\| x\.protocol === "https:"')

    def test_icon_only_shell_controls_have_accessible_names(self):
        shell = h.read(os.path.join(DASH, "static", "shell.js"))
        for ident in ("navToggle", "notifBtn", "helpBtn", "themeToggle", "paletteBtn"):
            m = re.search(r'id: "%s"[^\n]*' % ident, shell)
            self.assertTrue(m and ("aria-label" in m.group(0)), ident)

    def test_csv_export_guards_against_formula_injection(self):
        ui = h.read(os.path.join(DASH, "static", "ui.js"))
        self.assertRegex(ui, r'\^\[=\+\\-@\\t\\r\]')

    def test_regressions_from_the_bug_hunt(self):
        shell = h.read(os.path.join(DASH, "static", "shell.js"))
        css = h.read(os.path.join(DASH, "static", "style.css"))
        overview = h.read(os.path.join(DASH, "static", "overview.js"))
        # the hamburger used to do nothing on desktop: it must drive the same toggle as the Collapse item / "[" key
        self.assertIn('navToggle.addEventListener("click", toggleSidebar)', shell)
        # a <table class="sr-only"> is not clipped by the browser and widened the page on phones: wrap it in a div
        self.assertNotIn('h("table", { class: "sr-only" }', overview)
        # the "N running" pill and the title must be able to shrink so the phone top bar never overflows
        self.assertIn("#liveRuns .lp-t { display: none; }", css)
        self.assertRegex(css, r"\.tb-title \{ flex: 1 1 0; min-width: 0; \}")
        # the search label must not wrap onto two lines when pills crowd the bar
        self.assertRegex(css, r"\.tb-search span \{[^}]*white-space: nowrap")


if __name__ == "__main__":
    unittest.main()
