#!/usr/bin/env python3
"""Draws the app's screens with sample data, for looking at or for comparing two versions.

    python3 tools/screens.py out/after                 # screenshots of the current index.html
    python3 tools/screens.py out/before --page old.html
    python3 tools/screens.py --compare out/before out/after

Animations and the text cursor are switched off and the clock is fixed, so an unchanged
screen gives an identical picture. Needs google-chrome and, for --compare, Pillow.
"""
import argparse, pathlib, re, subprocess, sys

root = pathlib.Path(__file__).resolve().parent.parent
G = "document.getElementById"
# name -> what to do after the page has loaded. WHO and LOCK change the starting state instead.
SCREENS = {
    "home": "",
    "list": f'{G}("t-list").click()',
    "grid": f'{G}("t-list").click();{G}("opt-open").click();document.querySelector("#f-view [data-v=grid]").click();document.querySelector("#opt-view [data-close]").click()',
    "list_done": f'{G}("t-list").click();document.querySelector("#f-status [data-v=done]").click()',
    "search": f'{G}("t-list").click();{G}("q-open").click();var q={G}("q");q.value="かふぇ";q.dispatchEvent(new Event("input"))',
    "detail": f'{G}("t-list").click();document.querySelector(".card").click()',
    "edit": f'{G}("t-list").click();document.querySelector(".card").click();{G}("d-edit").click()',
    "add": f'{G}("add-btn").click()',
    "review": f'{G}("t-list").click();document.querySelector(".card .check").click()',
    "options": f'{G}("t-list").click();{G}("opt-open").click()',
    "trash": f'{G}("t-list").click();{G}("opt-open").click();{G}("trash-open").click()',
    "pick": f'{G}("pick-btn").click()',
    "calendar": f'{G}("t-mem").click()',
    "calendar_day": f'{G}("t-mem").click();var c=document.querySelectorAll(".cd:not(.off)");c[19].click()',
    "calendar_pick": f'{G}("t-mem").click();document.querySelector(".cal-add").click()',
    "memories": f'{G}("t-mem").click();{G}("mv-mem").click()',
    "memory_detail": f'{G}("t-mem").click();{G}("mv-mem").click();document.querySelector(".ev").click()',
    "gacha": f'{G}("t-gacha").click()',
    "jackpot": f'{G}("jp").hidden=false',
    "grid_done": f'{G}("t-list").click();{G}("opt-open").click();document.querySelector("#f-view [data-v=grid]").click();document.querySelector("#opt-view [data-close]").click();document.querySelector("#f-status [data-v=done]").click()',
    "grid_search": f'{G}("t-list").click();{G}("opt-open").click();document.querySelector("#f-view [data-v=grid]").click();document.querySelector("#opt-view [data-close]").click();{G}("q-open").click();var q={G}("q");q.value="a";q.dispatchEvent(new Event("input"))',
    "add_more": f'{G}("add-btn").click();{G}("i-more-btn").click()',
    "edit_more": f'{G}("t-list").click();document.querySelector(".card").click();{G}("d-edit").click();var m={G}("i-more");if(m.hidden){G}("i-more-btn").click()',
    "list_tags": f'{G}("t-list").click();{G}("f-tag-btn").click()',
    "list_tag": f'{G}("t-list").click();{G}("f-tag-btn").click();var c=document.querySelectorAll("#f-tags .chip");c[c.length-1].click()',
    "anniversaries": f'{G}("t-mem").click();{G}("ann-open").click()',
    "calendar_anniversary": f'{G}("t-mem").click();var c=document.querySelectorAll(".cd:not(.off)");c[23].click()',
    "list_bottom": f'{G}("t-list").click();setTimeout(function(){{window.scrollTo(0,99999)}},100)',
    "home_bottom": 'setTimeout(function(){window.scrollTo(0,99999)},100)',
    "gacha_bottom": f'{G}("t-gacha").click();setTimeout(function(){{window.scrollTo(0,99999)}},100)',
    "memories_bottom": f'{G}("t-mem").click();{G}("mv-mem").click();setTimeout(function(){{window.scrollTo(0,99999)}},100)',
    "detail_plan": f'{G}("t-list").click();Array.prototype.filter.call(document.querySelectorAll(".card"),function(c){{return c.textContent.indexOf("美ら海")>=0}})[0].click()',
    "anniversary_edit": f'{G}("t-mem").click();{G}("ann-open").click();document.querySelector("#ann-list .nrow").click()',
    "calendar_move": f'{G}("t-mem").click();{G}("cal-next").click();var b=null,c=document.querySelectorAll(".cd:not(.off)");for(var i=0;i<c.length&&!b;i++){{c[i].click();b=document.querySelector("#cal-day .ok.plain")}}if(b)b.click()',
    "add_plan": f'{G}("add-btn").click();{G}("i-more-btn").click();{G}("i-plan").value="2026-12-19";{G}("i-plan-time").value="18:30";{G}("i-plan").scrollIntoView()',
    "gacha_lemon": f'{G}("t-gacha").click();setTimeout(function(){{{G}("g-cap").className="capsule lemon"}},900)',
    "gacha_burger": f'{G}("t-gacha").click();setTimeout(function(){{{G}("g-cap").className="capsule burger"}},900)',
    "home_drawn": "DRAWN",
    "home_etc_folded": f'{G}("hm-etc-h").click();{G}("hm-etc-h").scrollIntoView()',
    "home_news_folded": f'{G}("hm-news-h").click()',
    "list_narrowed": f'{G}("t-list").click();document.querySelector("#f-kind [data-v=food]").click()',
    "wishes": f'{G}("t-gacha").click();setTimeout(function(){{{G}("g-wishes").click()}},700)',
    "ticket_use": f'{G}("t-gacha").click();setTimeout(function(){{var b=document.querySelector("#g-tickets .ghost");if(b)b.click()}},700)',
    "update_ready": f'{G}("upd").hidden=false',
    "rules": f'{G}("t-gacha").click();{G}("g-rules").click()',
    "who": "WHO",
    "lock": "LOCK",
}
FREEZE = "<style>*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}</style>"


def mock_for(page):
    """The sample data and fake server, with the once-per-update note marked as already seen."""
    mock = (root / "tools" / "preview_mock.js").read_text(encoding="utf-8")
    seen = re.search(r'var WHATS_V = "([^"]+)"', page)
    if seen:
        mock += '\ntry{localStorage.setItem("futari-whatsnew","%s")}catch(e){}' % seen.group(1)
    return mock


def build(page, mock, action, head="", tail=""):
    """One screen as a page of its own: the app with sample data, then `action` once it has loaded.
    `head` runs before the app, `tail` after the action is set up (test/browser.test.py uses both)."""
    if action.startswith("DRAWN"):  # begin on a day when the gacha has already been drawn
        line = "たろう: {\n                  stamps: 3,\n                  drawnToday: false,"
        assert mock.count(line) == 1, "preview_mock.js: the sample player's line changed"
        mock, action = mock.replace(line, line.replace("drawnToday: false", 'drawnToday: "s1"').replace("stamps: 3", "stamps: 4")), action[5:]
    for start, key in (("WHO", "futari-me"), ("LOCK", "futari-pass")):
        if action == start:  # begin without a name / without a password instead of doing something
            line = re.compile(r'localStorage\.setItem\("%s",[^)]*\);' % key)
            assert len(line.findall(mock)) == 1, f"preview_mock.js must set {key} exactly once"
            mock, action = line.sub('localStorage.removeItem("%s");' % key, mock), ""
    at = page.index("<script>")
    return (page[:at] + FREEZE + "<script>\n" + mock + head + "</script>" + page[at:]
            + f"<script>setTimeout(function(){{{action}}},400)</script>" + tail)


def shoot(page_path, out_dir):
    page = pathlib.Path(page_path).read_text(encoding="utf-8")
    mock = mock_for(page)
    out = pathlib.Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for name, action in SCREENS.items():
        html = out / f"{name}.html"
        html.write_text(build(page, mock, action), encoding="utf-8")
        subprocess.run(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                        "--window-size=390,844", "--virtual-time-budget=3000",
                        f"--screenshot={out / (name + '.png')}", html.resolve().as_uri()],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        html.unlink()
    print(f"{len(SCREENS)} screens written to {out}")


def compare(a, b):
    from PIL import Image, ImageChops
    changed = []
    for name in SCREENS:
        box = ImageChops.difference(Image.open(pathlib.Path(a) / f"{name}.png").convert("RGB"),
                                    Image.open(pathlib.Path(b) / f"{name}.png").convert("RGB")).getbbox()
        print(f"{name:14} {'same' if box is None else 'CHANGED ' + str(box)}")
        if box:
            changed.append(name)
    print("changed:", ", ".join(changed) if changed else "none")
    return 1 if changed else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("dirs", nargs="+")
    ap.add_argument("--page", default=str(root / "index.html"))
    ap.add_argument("--compare", action="store_true")
    args = ap.parse_args()
    if args.compare:
        if len(args.dirs) != 2:
            ap.error("--compare needs two directories")
        sys.exit(compare(*args.dirs))
    shoot(args.page, args.dirs[0])
