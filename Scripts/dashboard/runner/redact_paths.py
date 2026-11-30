"""Hide host file-system paths from anything the dashboard sends to a browser.

Run records carry the exact command line and the Maven log, both full of absolute paths
(/home/<user>/..., the repo checkout, the run workspace). Those paths tell a viewer the account name and the
machine's layout, and make the UI unreadable, so every JSON response about a run goes through scrub().
The data on disk is untouched, so re-running a run still uses the real paths.
"""
import os
import re

# Any user-home prefix, whichever machine wrote the record (run records are kept on disk and can be copied between hosts).
_HOME_PREFIX = re.compile(r"(?:/home|/Users)/[^/\s\"':;]+|[A-Za-z]:\\Users\\[^\\\s\"':;]+")

REPO_TOKEN = "<repo>"
HOME_TOKEN = "~"


def _roots(repo_root):
    """(path, token) pairs, longest path first so the repo is replaced before its parent home folder."""
    pairs = []
    if repo_root:
        pairs.append((os.path.abspath(repo_root), REPO_TOKEN))
    home = os.path.expanduser("~")
    if home and home not in ("/", "~"):
        pairs.append((os.path.abspath(home), HOME_TOKEN))
    pairs.sort(key=lambda p: len(p[0]), reverse=True)
    return pairs


def scrub_text(text, repo_root):
    if not isinstance(text, str) or not text:
        return text
    for path, token in _roots(repo_root):
        if len(path) > 1:
            text = text.replace(path, token)
    return _HOME_PREFIX.sub(HOME_TOKEN, text)


def scrub(value, repo_root):
    """Return a copy of a JSON-like value with host paths replaced in every string."""
    if isinstance(value, str):
        return scrub_text(value, repo_root)
    if isinstance(value, list):
        return [scrub(v, repo_root) for v in value]
    if isinstance(value, dict):
        return {k: scrub(v, repo_root) for k, v in value.items()}
    return value
