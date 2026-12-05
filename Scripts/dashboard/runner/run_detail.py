"""Read-only "what happened inside this run" view behind the Runs page: the test steps the run was given, the
per-test results with their step timings, and the screenshots (evidence) the run left behind.

Everything here is derived from files the run already wrote into its own folder:
  spec.json                           what was asked for
  report/allure-results/*-result.json one file per test: status, timings, steps, attachments
  report/allure-results/<image>       screenshots the framework attached

Rules this module keeps (the HTTP layer relies on them):
  * It only ever reads inside the run's own folder; an image is served only if its bare file name matches
    EVIDENCE_NAME_OK, it sits directly in report/allure-results and it is a real file under the size cap.
    There is no way to name a path, so there is nothing to traverse.
  * Output is bounded (tests, steps, images, string lengths) so a huge or hostile report cannot bloat a response.
  * Values whose key looks like a credential are masked, though specs only ever hold ${secret:NAME} references.
  * Host paths are not handled here: the caller runs the whole payload through redact_paths like every other
    run endpoint.
"""
import glob
import json
import os
import re

IMAGE_MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}
EVIDENCE_NAME_OK = re.compile(r"^[A-Za-z0-9_.-]{1,120}\.(png|jpe?g|gif|webp)$", re.IGNORECASE)

MAX_TESTS = 200
MAX_STEPS = 60
MAX_IMAGES = 60
MAX_SPEC_STEPS = 100
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_JSON_BYTES = 2 * 1024 * 1024

_SECRETISH = re.compile(r"(token|secret|password|passwd|authorization|api[_-]?key|credential)", re.IGNORECASE)


def _allure_dir(run_dir):
    return os.path.join(run_dir, "report", "allure-results")


def _read_json(path, limit=MAX_JSON_BYTES):
    try:
        if os.path.getsize(path) > limit:
            return None
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _text(value, limit=300):
    if not isinstance(value, str):
        return ""
    return " ".join(value.split())[:limit]


def _num(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def _mask(key, value):
    if _SECRETISH.search(str(key)) and value not in (None, "", False):
        return "••••"
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value if not isinstance(value, str) else value[:300]
    return None


def _spec_summary(run_dir):
    spec = _read_json(os.path.join(run_dir, "spec.json"))
    if spec is None:
        return None
    target = spec.get("target") if isinstance(spec.get("target"), dict) else {}
    details = spec.get("details") if isinstance(spec.get("details"), dict) else {}
    out = {"name": _text(spec.get("name"), 120), "type": _text(spec.get("type"), 40),
           "target": {k: _mask(k, v) for k, v in list(target.items())[:20] if _mask(k, v) is not None or v is None},
           "steps": [], "requests": []}
    steps = details.get("steps")
    if isinstance(steps, list):
        for s in steps[:MAX_SPEC_STEPS]:
            if isinstance(s, dict):
                out["steps"].append({k: _text(s.get(k), 160) for k in ("keyword", "locator", "data", "expected", "description")})
    reqs = details.get("requests")
    if isinstance(reqs, list):
        for r in reqs[:MAX_SPEC_STEPS]:
            if isinstance(r, dict):
                out["requests"].append({"method": _text(r.get("method"), 10), "path": _text(r.get("path"), 160),
                                        "name": _text(r.get("name"), 120), "expectedStatus": _num(r.get("expectedStatus"))})
    return out


def _flatten_steps(steps, out, depth=0):
    for s in steps if isinstance(steps, list) else []:
        if not isinstance(s, dict) or len(out) >= MAX_STEPS:
            continue
        start, stop = _num(s.get("start")), _num(s.get("stop"))
        out.append({"name": _text(s.get("name"), 160), "status": _text(s.get("status"), 20) or "unknown", "depth": depth,
                    "durationMs": int(stop - start) if start is not None and stop is not None and stop >= start else None})
        _flatten_steps(s.get("steps"), out, depth + 1)


def _image_ok(folder, name):
    if not isinstance(name, str) or not EVIDENCE_NAME_OK.fullmatch(name):
        return False
    full = os.path.join(folder, name)
    try:
        return os.path.isfile(full) and not os.path.islink(full) and os.path.getsize(full) <= MAX_IMAGE_BYTES
    except OSError:
        return False


def detail(run_dir):
    """{spec, tests, images} for one run folder. Missing pieces come back empty, never as an error."""
    folder = _allure_dir(run_dir)
    tests, images, seen = [], [], set()
    for path in sorted(glob.glob(os.path.join(folder, "*-result.json")))[:MAX_TESTS]:
        r = _read_json(path)
        if r is None:
            continue
        start, stop = _num(r.get("start")), _num(r.get("stop"))
        steps = []
        _flatten_steps(r.get("steps"), steps)
        shots = []
        for a in r.get("attachments") if isinstance(r.get("attachments"), list) else []:
            if isinstance(a, dict) and _image_ok(folder, a.get("source")):
                shots.append(a["source"])
                if a["source"] not in seen and len(images) < MAX_IMAGES:
                    seen.add(a["source"])
                    images.append({"file": a["source"], "label": _text(a.get("name"), 120) or a["source"],
                                   "test": _text(r.get("name"), 160)})
        details = r.get("statusDetails") if isinstance(r.get("statusDetails"), dict) else {}
        tests.append({"name": _text(r.get("name"), 160), "status": _text(r.get("status"), 20) or "unknown",
                      "start": start, "durationMs": int(stop - start) if start is not None and stop is not None and stop >= start else None,
                      "message": _text(details.get("message"), 400), "steps": steps, "images": shots})
    # Screenshots that no test result references (e.g. a crawler dropping files next to its results).
    if os.path.isdir(folder):
        for name in sorted(os.listdir(folder)):
            if len(images) >= MAX_IMAGES:
                break
            if name not in seen and _image_ok(folder, name):
                seen.add(name)
                images.append({"file": name, "label": name, "test": ""})
    tests.sort(key=lambda t: (t["start"] is None, t["start"] or 0))
    return {"spec": _spec_summary(run_dir), "tests": tests, "images": images}


def image_path(run_dir, name):
    """Full path of one evidence image, or FileNotFoundError. `name` must be a bare, validated file name."""
    folder = _allure_dir(run_dir)
    if not _image_ok(folder, name):
        raise FileNotFoundError("not found")
    full = os.path.join(folder, name)
    if os.path.dirname(os.path.realpath(full)) != os.path.realpath(folder):
        raise FileNotFoundError("not found")
    return full


def mime_for(name):
    return IMAGE_MIME.get(os.path.splitext(name)[1].lower(), "application/octet-stream")
