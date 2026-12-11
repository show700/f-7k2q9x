#!/usr/bin/env python3
"""Builds index.html, the one file the phone loads, from the pieces in src/.

The app ships as a single file on purpose: the saved copy on each phone is then
always one consistent version, never new markup with old code.
Run from the repository root:  python3 tools/build.py
"""
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent
src = root / "src"
page = (src / "index.template.html").read_text(encoding="utf-8")
# The code is kept in several files (src/js/, joined in name order) only so each is easier to read and change.
# Joined, they are one script: a file may use what an earlier one defines, and none of them runs on its own.
parts = sorted((src / "js").glob("*.js"))
assert parts, "src/js/ has no code"
code = "".join(p.read_text(encoding="utf-8") for p in parts)
for mark, text in (("/*__CSS__*/", (src / "app.css").read_text(encoding="utf-8")), ("/*__JS__*/", code)):
    assert page.count(mark) == 1, f"template must contain {mark} exactly once"
    page = page.replace(mark, text)
(root / "index.html").write_text(page, encoding="utf-8")
print(f"index.html written ({len(page)} characters)")
