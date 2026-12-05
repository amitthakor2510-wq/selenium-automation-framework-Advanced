"""
"Is this computer ready to test a mobile app?" — checked BEFORE a run is queued and by the
"Check Appium & device" button in the mobile form.

Two questions, both answered in plain words:
  1. Is an Appium server answering at the given address?     (GET <appium>/status, never follows redirects)
  2. Is a phone / emulator connected and usable?              (`adb devices`, Android only)

Why: a mobile run that cannot reach Appium or a device used to start Maven, spend a minute compiling and
then die with a stack trace. These checks fail in about a second with the thing to fix.

Safety: the Appium address goes through the same validator as every other test target; a host NAME is
resolved first and refused if any address is link-local / metadata / multicast. adb is run with a FIXED
argument list (`adb devices`), shell=False, a short timeout, and nothing the user typed ever reaches it —
the device id the user gave is only compared with adb's output, never passed to a command.

Stdlib only. Every function returns data and never raises on bad input.
"""
import json
import os
import re
import shutil
import socket
import subprocess
import urllib.error
import urllib.parse
import urllib.request

from wizard import connection, validators

TIMEOUT_SECONDS = 4.0
ADB_TIMEOUT_SECONDS = 8.0
MAX_BODY = 64 * 1024
DEFAULT_APPIUM = "http://127.0.0.1:4723"
_SERIAL = re.compile(r"^[A-Za-z0-9._:-]{1,80}$")


def _item(id_, level, message):
    return {"id": id_, "level": level, "message": message}


# ── Appium ───────────────────────────────────────────────────────────────────
def check_appium(url, *, opener=None, resolver=socket.getaddrinfo, timeout=TIMEOUT_SECONDS):
    """-> {"id": "appium", "level": good|warn|bad, "message"}. Never raises."""
    url = url.strip() if isinstance(url, str) and url.strip() else DEFAULT_APPIUM
    problems = validators.validate_url(url, required=True)
    if problems:
        return _item("appium", "bad", "The Appium address is not usable: " + problems[0] + ".")
    u = urllib.parse.urlparse(url)
    refusal = connection._resolve_check(u.hostname, u.port or (443 if u.scheme == "https" else 80), resolver)
    if refusal:
        return _item("appium", "bad", refusal)
    status_url = url.rstrip("/") + "/status"
    opener = opener or urllib.request.build_opener(connection._NoRedirect)
    req = urllib.request.Request(status_url, headers={"User-Agent": "automation-dashboard-mobile-check",
                                                      "Accept": "application/json"})
    try:
        with opener.open(req, timeout=timeout) as r:
            body = r.read(MAX_BODY)
            code = r.status
    except urllib.error.HTTPError as e:
        e.close()
        if e.code == 404:
            return _item("appium", "bad", "Something answered at that address, but it is not an Appium server "
                                          "(no /status page). If Appium was started with a base path such as /wd/hub, "
                                          "add it to the address.")
        return _item("appium", "bad", f"The server answered with an error ({e.code}). Is it really Appium?")
    except (urllib.error.URLError, socket.timeout, TimeoutError, OSError) as e:
        reason = getattr(e, "reason", e)
        if isinstance(reason, (socket.timeout, TimeoutError)):
            return _item("appium", "bad", f"No answer from Appium within {int(timeout)} seconds. Is it running?")
        return _item("appium", "bad", "Appium is not running at that address. Start it with the command `appium` "
                                      "and check the port (default 4723).")
    if not 200 <= code < 300:
        return _item("appium", "bad", f"Appium answered {code} instead of OK.")
    try:
        data = json.loads(body.decode("utf-8", "replace"))
    except ValueError:
        return _item("appium", "bad", "Something answered, but not like an Appium server (the reply was not JSON).")
    value = data.get("value") if isinstance(data, dict) else None
    if isinstance(value, dict) and value.get("ready") is False:
        return _item("appium", "warn", "Appium is running but says it is not ready yet. Wait a few seconds and check again.")
    return _item("appium", "good", "Appium is running and ready.")


# ── adb ──────────────────────────────────────────────────────────────────────
def find_adb(environ=None):
    environ = os.environ if environ is None else environ
    found = shutil.which("adb")
    if found:
        return found
    for var in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
        base = environ.get(var)
        if base:
            for name in ("adb", "adb.exe"):
                cand = os.path.join(base, "platform-tools", name)
                if os.path.isfile(cand) and os.access(cand, os.X_OK):
                    return cand
    return None


def parse_adb_devices(text):
    """[(serial, state)] from `adb devices` output (header and daemon chatter skipped)."""
    out = []
    for line in (text or "").splitlines():
        line = line.strip()
        if not line or line.startswith(("List of devices", "*")):
            continue
        parts = line.split()
        if len(parts) >= 2:
            out.append((parts[0], parts[1]))
    return out


def run_adb_devices(adb):
    """Output of `adb devices` or raises OSError / subprocess.TimeoutExpired."""
    done = subprocess.run([adb, "devices"], capture_output=True, text=True, timeout=ADB_TIMEOUT_SECONDS,
                          stdin=subprocess.DEVNULL, shell=False, check=False)
    return done.stdout or ""


def check_devices(platform, udid="", *, adb_finder=find_adb, adb_runner=run_adb_devices):
    """-> {"id": "device", "level", "message"}. Android only; for iOS the check is skipped with a note."""
    if platform == "ios":
        return _item("device", "warn", "iOS devices are not checked here — make sure the simulator is booted or the "
                                       "iPhone is connected and trusted.")
    adb = adb_finder()
    if not adb:
        return _item("device", "warn", "Could not check for a connected device: `adb` was not found. Install the Android "
                                       "platform-tools (or set ANDROID_HOME). Appium will still try to find a device.")
    try:
        devices = parse_adb_devices(adb_runner(adb))
    except subprocess.TimeoutExpired:
        return _item("device", "warn", "`adb devices` did not answer in time. Run `adb kill-server` then try again.")
    except OSError:
        return _item("device", "warn", "`adb` could not be started on this computer.")
    ready = [s for s, st in devices if st == "device"]
    if udid and _SERIAL.fullmatch(udid):
        match = [(s, st) for s, st in devices if s == udid]
        if not match:
            seen = ", ".join(s for s, _ in devices) or "none"
            return _item("device", "bad", f"The device id '{udid}' is not connected (adb sees: {seen}). "
                                          "Run `adb devices` and copy the id exactly, or leave the field empty.")
        if match[0][1] != "device":
            return _item("device", "bad", _state_message(match[0][0], match[0][1]))
        return _item("device", "good", f"Device {udid} is connected.")
    if ready:
        extra = " The first one will be used — give a device id to choose another." if len(ready) > 1 else ""
        return _item("device", "good", f"{len(ready)} device(s) connected: {', '.join(ready)}.{extra}")
    if devices:
        serial, state = devices[0]
        return _item("device", "bad", _state_message(serial, state))
    return _item("device", "bad", "No phone or emulator is connected. Start the emulator, or plug the phone in with "
                                  "USB debugging on, then check that `adb devices` lists it.")


def _state_message(serial, state):
    if state == "unauthorized":
        return (f"Device {serial} is connected but has not allowed this computer. Unlock the phone and accept the "
                "'Allow USB debugging' prompt.")
    if state == "offline":
        return f"Device {serial} shows as offline. Unplug and re-plug it (or restart the emulator), then try again."
    return f"Device {serial} is not ready (state: {state})."


# ── app file ─────────────────────────────────────────────────────────────────
def check_app_file(path):
    """-> item or None when no app file was given (an installed app, by package name, is used instead)."""
    if not isinstance(path, str) or not path.strip():
        return None
    path = path.strip()
    if os.path.isfile(path):
        return _item("app", "good", "The app file was found.")
    if os.path.isdir(path):
        return _item("app", "good", "The app folder was found.") if path.lower().endswith(".app") else _item(
            "app", "bad", "That path is a folder, not an app file (.apk / .aab / .ipa).")
    return _item("app", "bad", f"The app file was not found on this computer: {path}. Check the path (it is case-sensitive) "
                               "and that the file has not been moved.")


# ── together ─────────────────────────────────────────────────────────────────
def check(target, **kw):
    """Run both checks for a mobile spec's `target`. -> {"ok": bool, "checks": [..]}; ok is False on any 'bad'."""
    target = target if isinstance(target, dict) else {}
    platform = target.get("platform") if target.get("platform") in ("android", "ios") else "android"
    checks = [check_appium(target.get("appiumUrl"), **{k: v for k, v in kw.items() if k in ("opener", "resolver", "timeout")}),
              check_devices(platform, str(target.get("deviceId") or "").strip(),
                            **{k: v for k, v in kw.items() if k in ("adb_finder", "adb_runner")})]
    app = check_app_file(target.get("appPath"))
    if app:
        checks.insert(0, app)
    return {"ok": not any(c["level"] == "bad" for c in checks), "checks": checks}


def preflight_errors(target, **kw):
    """Plain-language problems that make a mobile run pointless, [] when it is fine to start."""
    return [c["message"] for c in check(target, **kw)["checks"] if c["level"] == "bad"]
