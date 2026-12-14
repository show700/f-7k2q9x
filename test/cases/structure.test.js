// The parts must agree with each other. These are the mistakes that break nothing loudly:
// the stand-in page of the other tests invents any element it is asked for, and the server
// quietly drops a field it does not know.
const fs = require("fs");
const path = require("path");
const { run } = require("../harness");

const root = path.join(__dirname, "..", "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const uniq = a => a.filter((x, i) => a.indexOf(x) === i);

run(async (w, check) => {
  const html = read("src/index.template.html");
  const jsDir = path.join(root, "src", "js");
  const js = fs
    .readdirSync(jsDir)
    .filter(f => f.endsWith(".js"))
    .sort()
    .map(f => fs.readFileSync(path.join(jsDir, f), "utf8"))
    .join("\n");
  const server = read("server/Code.gs");

  // ---- ids ----
  const ids = (html.match(/\sid="([^"]+)"/g) || []).map(s => s.match(/"([^"]+)"/)[1]);
  const twice = uniq(ids.filter((x, i) => ids.indexOf(x) !== i));
  check(!twice.length, "every id in the page is used once" + (twice.length ? ": " + twice.join(", ") : ""));
  const asked = uniq((js.match(/\$\("([^"]+)"\)/g) || []).map(s => s.match(/"([^"]+)"/)[1]));
  const missing = asked.filter(id => !ids.includes(id));
  check(
    !missing.length,
    "every element the code asks for by id exists in the page" + (missing.length ? ": " + missing.join(", ") : "")
  );

  // ---- the sheet's views ----
  const table = js.match(/var SHEET_VIEWS = \{([\s\S]*?)\};/);
  const views = table ? (table[1].match(/"([^"]+)"/g) || []).map(s => s.slice(1, -1)) : [];
  const sheet = html.slice(
    html.indexOf('id="sheet"'),
    html.indexOf('id="lock"') > 0 ? html.indexOf('id="lock"') : html.length
  );
  // A view is a top-level block of the sheet: a line that starts with <div id="…-view"> or <form id="…-form">.
  const inPage = (sheet.match(/^<(?:div|form) id="([a-z-]+-(?:view|form))"/gm) || [])
    .map(s => s.match(/"([^"]+)"/)[1])
    .filter(id => id !== "ann-form" && id !== "lock-form");
  const unlisted = inPage.filter(id => !views.includes(id));
  const gone = views.filter(id => !ids.includes(id));
  check(
    views.length > 5 && !unlisted.length,
    "every view of the sheet is in SHEET_VIEWS" + (unlisted.length ? ": " + unlisted.join(", ") : "")
  );
  check(!gone.length, "every entry of SHEET_VIEWS exists in the page" + (gone.length ? ": " + gone.join(", ") : ""));
  const used = uniq((js.match(/openSheet\(\s*"([a-z]+)"/g) || []).map(s => s.match(/"([a-z]+)"/)[1]));
  const names = table ? (table[1].match(/^\s*([a-z]+):/gm) || []).map(s => s.trim().slice(0, -1)) : [];
  const unknown = used.filter(n => !names.includes(n));
  check(
    !unknown.length,
    "openSheet is only called with known views" + (unknown.length ? ": " + unknown.join(", ") : "")
  );

  // ---- a card's fields: what the phone keeps and what the server accepts ----
  const norm = js.match(/function normalize\(id, d\) \{([\s\S]*?)\n\}/);
  const phone = norm ? uniq((norm[1].match(/^ {4}([a-zA-Z]+):/gm) || []).map(s => s.trim().slice(0, -1))) : [];
  const accepted = uniq((server.match(/if \('([a-zA-Z]+)' in p/g) || []).map(s => s.match(/'([a-zA-Z]+)'/)[1]));
  // id is the row's key; imgs are written by the server alone; createdAt and want are taken once, at creation.
  const special = ["id", "imgs", "createdAt", "want"];
  const dropped = phone.filter(k => !special.includes(k) && !accepted.includes(k));
  const unread = accepted.filter(k => !phone.includes(k));
  check(
    phone.length > 15 && !dropped.length,
    "the server accepts every field the phone keeps" + (dropped.length ? " — it would drop: " + dropped.join(", ") : "")
  );
  check(
    !unread.length,
    "the phone keeps every field the server accepts" + (unread.length ? " — it would lose: " + unread.join(", ") : "")
  );
  // …and in practice: a card with every field set comes back from the server whole.
  const full = {
    id: "structure-0001",
    create: true,
    title: "ぜんぶ",
    url: "https://example.com/a",
    insta: "https://www.instagram.com/p/x/",
    kind: "place",
    tags: ["沖縄"],
    memo: "m",
    yomi: "y",
    plan: "2027-01-02",
    planTime: "10:30",
    planNote: "n",
    done: true,
    doneAt: 5,
    doneOn: "2026-12-01",
    doneBy: "たろう",
    rating: 4,
    comment: "c",
    reviewBy: "はな",
    reviewAt: 6,
    by: "たろう",
    deleted: 0
  };
  w.post("saveItem", full);
  const back = w.post("listItems", "all").result.find(x => x.id === full.id) || {};
  const lost = Object.keys(full).filter(k => k !== "create" && JSON.stringify(back[k]) !== JSON.stringify(full[k]));
  check(
    !lost.length,
    "a card with every field set survives the round trip" + (lost.length ? " — changed: " + lost.join(", ") : "")
  );

  // ---- what phones are told after an update ----
  const v = js.match(/var WHATS_V = "([^"]+)";/);
  check(!!v, 'the version line keeps its form: var WHATS_V = "…"; (tests and tools look for it)');
  const first = js.match(
    /var UPDATES = \[\s*\{\s*day: "(\d{4}-\d{2}-\d{2})",\s*title: "([^"]+)",\s*lines: \[([\s\S]*?)\]/
  );
  check(first && first[3].split('",').length >= 2, "the newest update note has a day, a title and at least two lines");
  check(first && v && v[1].slice(0, 10) >= first[1], "WHATS_V is not older than the newest update note");

  // ---- the hidden extra stays hidden ----
  const rules = (js.match(/function openRules\(\) \{([\s\S]*?)\n\}/) || ["", ""])[1].replace(/^\s*\/\/.*$/gm, "");
  const notes = (js.match(/var UPDATES = \[([\s\S]*?)\n\];/) || ["", ""])[1];
  check(
    rules.length > 100 && notes.length > 100 && !/レモンサワー|マクドナルド/.test(rules + notes),
    "the hidden fortunes are not announced in the rules or the update notes"
  );

  // ---- nothing secret in the repository ----
  check(/^var PASS = 'CHANGE-ME';/m.test(server), "the server copy holds the placeholder, not the real password");
  check(
    (html + js).indexOf("futari-pass") >= 0 && !/pass\s*[:=]\s*["']\d{4,}["']/.test(js),
    "no password is written into the page's code"
  );

  // ---- the built page is the sources ----
  check(
    read("index.html").includes(v ? v[1] : "\u0000"),
    "index.html was built after the last change to the update notes"
  );
});
