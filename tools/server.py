#!/usr/bin/env python3
"""Keeps the server copy (server/Code.gs) and what is live on Apps Script in step.

    python3 tools/server.py status          # is server/Code.gs what is deployed? (part of npm run check)
    python3 tools/server.py patch           # the script to run in the Apps Script editor to apply the change
    python3 tools/server.py deployed 27     # after deploying: record that version 27 is this file

The live script cannot be read from here, so the repository remembers what was last deployed
(server/DEPLOYED.json: version, length and check value of the file with the password line as in the copy).
The rule is "server first": change server/Code.gs, run `patch`, apply and deploy it in the editor
(CLAUDE.md, "Apps Script の更新"), run `deployed <version>`, and only then send the page that needs it.
"""
import difflib, json, pathlib, subprocess, sys

root = pathlib.Path(__file__).resolve().parent.parent
code = root / "server" / "Code.gs"
record = root / "server" / "DEPLOYED.json"
PASS_LINE = "var PASS = 'CHANGE-ME'; // 本物の値は Apps Script のプロジェクト側にだけ置く（この控えには書かない）"


def check_value(text):
    """Length and check value over UTF-16 units: the same sum the editor script computes."""
    b, t = text.encode("utf-16-le"), 0
    for i in range(0, len(b), 2):
        t = (t * 31 + (b[i] | b[i + 1] << 8)) % 1000000007
    return f"{len(b) // 2} {t}"


def deployed_text(want):
    """The file as it was when it was deployed, from the repository's history."""
    for rev in subprocess.check_output(["git", "log", "--format=%H", "--", "server/Code.gs"], cwd=root, text=True).split():
        text = subprocess.check_output(["git", "show", f"{rev}:server/Code.gs"], cwd=root).decode("utf-8")
        if check_value(text) == want:
            return text
    sys.exit("the deployed version of server/Code.gs is not in the history; compare by hand")


def main(args):
    now = code.read_text(encoding="utf-8")
    assert now.count(PASS_LINE) == 1, "server/Code.gs must hold the placeholder password line"
    rec = json.loads(record.read_text(encoding="utf-8"))
    what = args[0] if args else "status"
    if what == "status":
        if check_value(now) == rec["check"]:
            print(f"server/Code.gs is what is deployed (version {rec['version']})")
            return 0
        print(f"server/Code.gs differs from what is deployed (version {rec['version']}).\n"
              "Deploy it first: python3 tools/server.py patch  →  apply and deploy  →  python3 tools/server.py deployed <version>")
        return 1
    if what == "deployed":
        rec = {"version": int(args[1]), "check": check_value(now)}
        record.write_text(json.dumps(rec, indent=2) + "\n", encoding="utf-8")
        print(f"recorded: version {rec['version']} = {rec['check']}")
        return 0
    if what == "patch":
        old = deployed_text(rec["check"])
        a, b, pairs = old.split("\n"), now.split("\n"), []
        for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            if tag != "equal":  # one unchanged line before each change makes the place unique
                pairs.append(["\n".join(a[max(0, i1 - 1):i2]), "\n".join(b[max(0, j1 - 1):j2])])
        if not pairs:
            print("nothing to apply: server/Code.gs is what is deployed")
            return 0
        for o, _ in pairs:
            assert old.count(o) == 1, "a changed place is not unique in the deployed file: " + o[:60]
        # Runs in the editor's page. It checks the editor holds the deployed file, applies the change,
        # checks the result, and only then replaces the content. It never prints the file or the password.
        print("""(function(){
const ed=monaco.editor.getEditors()[0], m=ed.getModel(), cur=m.getValue();
const PL=%s;
const ck=s=>{let t=0;for(let i=0;i<s.length;i++)t=(t*31+s.charCodeAt(i))%%1000000007;return s.length+' '+t};
const norm=s=>s.split('\\n').map(l=>/^var PASS = /.test(l)?PL:l).join('\\n');
const out={before:ck(norm(cur)),expectBefore:%s,expectAfter:%s};
if(out.before!==out.expectBefore) return JSON.stringify(Object.assign(out,{stopped:'the editor does not hold the deployed file'}));
// Work on the file with the placeholder line (a change next to that line is then found too);
// the real line goes back in at the end.
const real=cur.split('\\n').filter(l=>/^var PASS = /.test(l)); if(real.length!==1) return JSON.stringify(Object.assign(out,{stopped:'the password line is not there exactly once'}));
let nv=norm(cur); const pairs=%s;
for(const [o,n] of pairs){ if(nv.split(o).length!==2) return JSON.stringify(Object.assign(out,{stopped:'a place was not found exactly once'})); nv=nv.replace(o,()=>n); }
out.after=ck(nv);
if(out.after!==out.expectAfter) return JSON.stringify(Object.assign(out,{stopped:'the result is not server/Code.gs'}));
if(nv.split(PL).length!==2) return JSON.stringify(Object.assign(out,{stopped:'the placeholder line is not there exactly once'}));
m.setValue(nv.replace(PL,()=>real[0])); out.set=true; return JSON.stringify(out);
})()""" % (json.dumps(PASS_LINE, ensure_ascii=False), json.dumps(rec["check"]), json.dumps(check_value(now)),
           json.dumps(pairs, ensure_ascii=False)))
        return 0
    sys.exit(__doc__)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
