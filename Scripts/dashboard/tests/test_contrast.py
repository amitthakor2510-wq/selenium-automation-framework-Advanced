"""WCAG contrast gate for the design system: every text/background token pair in static/style.css must reach AA
(4.5:1 for text, 3:1 for the focus ring / UI strokes) in BOTH themes. Run directly (python3 tests/test_contrast.py)
to print the table, or via pytest (it is also collected as a normal test)."""
import os
import re
import unittest

CSS = os.path.join(os.path.dirname(__file__), "..", "static", "style.css")

TEXT_ON = {  # foreground token -> background tokens it is used on
    "--text": ["--bg", "--surface", "--surface-2", "--surface-3", "--log-bg"],
    "--text-2": ["--bg", "--surface", "--surface-2", "--surface-3"],
    "--text-3": ["--bg", "--surface", "--surface-2", "--surface-3"],
    "--accent": ["--surface", "--accent-soft", "--surface-2"],
    "--pass": ["--surface", "--pass-soft", "--bg"], "--fail": ["--surface", "--fail-soft", "--bg"],
    "--warn": ["--surface", "--warn-soft", "--bg"], "--run": ["--surface", "--run-soft", "--bg"],
    "--queued": ["--surface", "--queued-soft", "--bg"],
    "--on-accent": ["--accent-solid"],
}
UI_ON = {"--focus": ["--surface", "--bg", "--accent-soft"], "--border-strong": []}


def parse_block(css, header):
    start = css.index(header)
    body = css[css.index("{", start) + 1: css.index("\n}", start)]
    return dict(re.findall(r"(--[\w-]+):\s*([^;]+);", body))


def to_rgb(value, base=None):
    value = value.strip()
    m = re.fullmatch(r"#([0-9a-fA-F]{6})", value)
    if m:
        h = m.group(1)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)), 1.0
    m = re.fullmatch(r"rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)", value)
    if m:
        return tuple(int(m.group(i)) for i in (1, 2, 3)), float(m.group(4))
    raise ValueError(value)


def flatten(fg, bg):
    (c, a), (b, _) = fg, bg
    return tuple(round(c[i] * a + b[i] * (1 - a)) for i in range(3))


def lum(rgb):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(v) for v in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def tokens():
    with open(CSS, encoding="utf-8") as f:
        css = f.read()
    light = parse_block(css, ":root {\n  /* type */")
    # the light block is the one that carries the type scale AND the light colours
    light.update({k: v for k, v in parse_block(css, "html[data-theme=\"dark\"] {").items() if False})
    dark = dict(light)
    dark.update(parse_block(css, 'html[data-theme="dark"] {'))
    return {"light": light, "dark": dark}


def table():
    rows = []
    for theme, tok in tokens().items():
        page_bg = to_rgb(tok["--surface"])
        for fg, bgs in TEXT_ON.items():
            for bg in bgs:
                b = flatten(to_rgb(tok[bg]), (page_bg[0], 1.0))
                f = flatten(to_rgb(tok[fg]), (b, 1.0))
                rows.append((theme, fg, bg, round(ratio(f, b), 2), 4.5))
        for fg, bgs in UI_ON.items():
            for bg in bgs:
                b = flatten(to_rgb(tok[bg]), (page_bg[0], 1.0))
                f = flatten(to_rgb(tok[fg]), (b, 1.0))
                rows.append((theme, fg, bg, round(ratio(f, b), 2), 3.0))
    return rows


class ContrastTests(unittest.TestCase):
    def test_every_token_pair_meets_wcag_aa_in_both_themes(self):
        bad = [r for r in table() if r[3] < r[4]]
        self.assertEqual(bad, [], "pairs below WCAG AA (theme, fg, bg, ratio, needed)")


if __name__ == "__main__":
    for r in table():
        print(("FAIL " if r[3] < r[4] else "ok   ") + " ".join(map(str, r)))
    unittest.main(argv=["x"])
