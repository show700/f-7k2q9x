#!/usr/bin/env python3
"""Builds index.html, the one file the phone loads, from the pieces in src/.

The app ships as a single file on purpose: the saved copy on each phone is then
always one consistent version, never new markup with old code.

    python3 tools/build.py            # write index.html
    python3 tools/build.py --verify   # write nothing; fail if index.html is not what the sources give

The code is kept in several files (src/js/, joined in name order) so each is easier to read and change.
Joined, they are one script inside one function: a file may use what an earlier one defines, and
nothing leaks into the page's global names.
"""
import hashlib, pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
src = root / "src"


def script():
    """The app's code as shipped: every file of src/js in name order, wrapped in one strict function."""
    parts = sorted((src / "js").glob("*.js"))
    assert parts, "src/js/ has no code"
    return '\n(function () {\n"use strict";\n' + "".join(p.read_text(encoding="utf-8") for p in parts) + "})();\n"


def page():
    html = (src / "index.template.html").read_text(encoding="utf-8")
    for mark, text in (("/*__CSS__*/", (src / "app.css").read_text(encoding="utf-8")), ("/*__JS__*/", script())):
        assert html.count(mark) == 1, f"template must contain {mark} exactly once"
        html = html.replace(mark, text)
    # A short name for this exact build, shown in the app so "which version is this phone on?" has an answer.
    mark = "__BUILD__"
    if mark in html:
        html = html.replace(mark, hashlib.sha256(html.encode("utf-8")).hexdigest()[:7])
    return html


if __name__ == "__main__":
    out, html = root / "index.html", page()
    if "--verify" in sys.argv:
        if not out.exists() or out.read_text(encoding="utf-8") != html:
            sys.exit("index.html is not what src/ gives: run python3 tools/build.py and commit the result")
        print("index.html matches src/")
    else:
        out.write_text(html, encoding="utf-8")
        print(f"index.html written ({len(html)} characters)")
