// Home puts the gacha where it is seen while it is still to be drawn, shrinks it afterwards,
// and lets the least used part (counts, random pick) fold away.
const { run } = require("../harness");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  w.post("joinMember", "はな");
  const has = (c, slot) => (c.el(slot).childNodes || []).includes(c.el("hm-hero"));

  let a = await w.phone("たろう");
  check(has(a, "hm-gacha-top"), "before the day's draw, the gacha card sits right under the news");
  check(
    a.el("hm-hero").className === "hero" && a.el("hm-hero-b").textContent === "1回ひく",
    "and it is the full card that invites a draw"
  );

  w.clock.random = 0.5;
  w.post("drawGacha", "たろう");
  a = await w.phone("たろう");
  check(has(a, "hm-gacha-low"), "after the draw it steps down below the plans");
  check(
    a.el("hm-hero").className === "hero drawn" && /でした$/.test(a.el("hm-hero-t").textContent),
    "as one line that says what came out: " + a.el("hm-hero-t").textContent
  );

  w.clock.now += 864e5;
  a = await w.phone("たろう");
  check(has(a, "hm-gacha-top") && a.el("hm-hero").className === "hero", "the next day it is back at the top");

  // the counts say what they are made of
  const add = (id, o) => w.post("saveItem", Object.assign({ id, create: true, by: "たろう", tags: [] }, o));
  add("count-000001", { title: "うみ", kind: "place" });
  add("count-000002", { title: "すし", kind: "food" });
  add("count-000003", { title: "カフェ", kind: "food" });
  add("count-000004", { title: "陶芸", kind: "do", done: true, doneAt: w.clock.now, doneBy: "たろう" });
  a = await w.phone("たろう");
  const tiles = a.el("hm-stats").childNodes.map(b => b.childNodes.map(n => n.textContent));
  check(
    tiles[0].join("|") === "3|これから|場所1・ごはん2",
    "the first count is what is still ahead, by kind: " + tiles[0].join("|")
  );
  check(
    tiles[1].join("|") === "1|できた|やりたい1",
    "the second is what is done, in a word that fits things to do as well: " + tiles[1].join("|")
  );

  // the rest folds, and the phone remembers
  check(
    !a.el("hm-etc").hidden && a.el("hm-etc-h").className === "hm-h fold",
    "the counts and the random pick start open"
  );
  a.tap("hm-etc-h");
  check(a.el("hm-etc").hidden === true && /shut/.test(a.el("hm-etc-h").className), "a tap on their heading folds them");
  a.boot();
  await w.sleep(60);
  check(a.el("hm-etc").hidden === true, "and they stay folded when the app is opened again");
  check(!a.el("hm-news").hidden, "folding them does not fold the news");
  a.tap("hm-etc-h");
  check(!a.el("hm-etc").hidden, "another tap opens them");
});
