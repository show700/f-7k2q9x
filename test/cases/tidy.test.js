// Four small things that make what is already there easier to use:
// the list says what it is narrowed to, every passed plan can be reached, tickets come with ideas and a
// history, and a new version can be switched to with a tap.
const { run } = require("../harness");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  w.post("joinMember", "はな");
  const add = (id, o) =>
    w.post("saveItem", Object.assign({ id, create: true, by: "たろう", kind: "food", tags: [] }, o));
  add("tidy-0000001", { title: "すし処", tags: ["寿司"] });
  add("tidy-0000002", { title: "カフェA", tags: ["カフェ"] });
  add("tidy-0000003", { title: "うみ", kind: "place" });

  // ---- the list says what it is narrowed to ----
  let a = await w.phone("たろう");
  a.tap("t-list");
  check(a.el("f-now").hidden === true, "nothing narrowed: no line");
  a.el("f-kind").h.click({ target: { closest: () => ({ dataset: { v: "food" } }) } });
  check(
    a.el("f-now").hidden === false && a.el("f-now-t").textContent === "ごはん：2件",
    "narrowed by kind, the line says so with the count: " + a.el("f-now-t").textContent
  );
  a.type("q", "うみ");
  await w.sleep(250);
  check(
    /^「うみ」でさがしています：1件$/.test(a.el("f-now-t").textContent),
    "a search replaces the other filters, and the line says only that: " + a.el("f-now-t").textContent
  );
  a.tap("f-now-x");
  check(
    a.el("f-now").hidden === true &&
      a.el("q").value === "" &&
      a.text("list").includes("すし処") &&
      a.text("list").includes("うみ"),
    "one tap takes everything off"
  );
  check(JSON.parse(a.store["futari-filter"]).kind === "all", "and the phone remembers the cleared state");

  // ---- every passed plan can be reached ----
  [1, 2, 3, 4].forEach(n => add("tidy-late-000" + n, { title: "すぎた" + n, plan: w.day(-n) }));
  a = await w.phone("たろう");
  const lateRows = () => (a.el("hm-plans").childNodes || []).filter(n => /late/.test(n.className || "")).length;
  const more = () => a.find("hm-plans", n => n.className === "more");
  check(
    lateRows() === 2 && more() && more().textContent === "過ぎた予定 ほか 2件を見る",
    "two passed plans show, the rest wait behind one line"
  );
  more().h.click();
  check(lateRows() === 4 && !more(), "a tap shows them all");

  // ---- tickets: ideas to start from, and the wishes so far ----
  const day = n => new w.FDate(w.clock.now + n * 864e5); // the sheet holds dates, as the server writes them
  w.sheets.gacha.rows.push(
    ["k1", day(-9), "たろう", "ticket", "small", "肩もみ10分", day(-5), day(-4)],
    ["k2", day(-8), "たろう", "ticket", "small", "肩もみ10分", day(-3), ""],
    ["k3", day(-7), "はな", "ticket", "big", "温泉に連れていって", day(-2), ""],
    ["k4", day(-1), "たろう", "ticket", "small", "", "", ""]
  );
  a = await w.phone("たろう");
  a.tap("t-gacha");
  await w.sleep(60);
  check(
    a.el("g-wishes").hidden === false && a.el("g-wishes").textContent === "これまでのおねがい（3）",
    "the gacha page counts the wishes so far: " + a.el("g-wishes").textContent
  );
  a.tap("g-wishes");
  const wl = a.text("wish-list");
  check(
    a.el("wish-view").hidden === false && wl.indexOf("温泉に連れていって") < wl.indexOf("肩もみ10分"),
    "they are listed newest first"
  );
  check(/に叶えた/.test(wl) && /まだ/.test(wl), "each says whether it was granted");
  a.el("backdrop").hidden = true;
  const use = a.find("g-tickets", n => n.textContent === "使う" && n.h && n.h.click);
  check(!!use, "an unused ticket can be used");
  use.h.click();
  const chips = [];
  (function walk(n) {
    if (n.className === "chip") chips.push(n);
    (n.childNodes || []).forEach(walk);
  })(a.el("g-tickets"));
  check(
    chips.length >= 3 && chips[0].textContent === "肩もみ10分",
    "ideas start with what we asked for before: " + chips.map(c => c.textContent).join(" / ")
  );
  check(!chips.some(c => c.textContent === "温泉に連れていって"), "a big ticket's wish is not offered for a small one");
  check(chips.filter(c => c.textContent === "肩もみ10分").length === 1, "a wish asked twice is offered once");
  const input = a.find("g-tickets", n => n.className === "t-use").childNodes[0];
  chips[1].h.click();
  check(input && input.value === chips[1].textContent, "a tap fills the field without sending");
  check(
    w.post("gachaState", null).result.players["たろう"].tickets.filter(t => !t.usedAt).length === 1,
    "nothing is used until 決定"
  );

  // ---- a new version: a bar, and a tap switches ----
  a = await w.phone("たろう");
  check(a.el("upd").hidden === true && a.reloads === 0, "no bar while there is nothing new");
  a.swSay({ type: "futari-updated" });
  check(
    a.el("upd").hidden === false && a.reloads === 0,
    "when a new version has arrived, a bar says so and nothing reloads by itself"
  );
  a.tap("upd");
  check(a.reloads === 1, "a tap switches to it");
});
