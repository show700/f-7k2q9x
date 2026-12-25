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
