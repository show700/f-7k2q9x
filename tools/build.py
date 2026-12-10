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
for mark, name in (("/*__CSS__*/", "app.css"), ("/*__JS__*/", "app.js")):
    assert page.count(mark) == 1, f"template must contain {mark} exactly once"
    page = page.replace(mark, (src / name).read_text(encoding="utf-8"))
(root / "index.html").write_text(page, encoding="utf-8")
print(f"index.html written ({len(page)} characters)")
