// The news on home can be folded to one line by tapping its heading, and the phone remembers.
const { run } = require("../harness");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  w.post("joinMember", "はな");
  const a = await w.phone("たろう");
  w.clock.now += 60000;
  w.post("saveItem", { id: "fold-0000001", create: true, title: "あたらしい店", kind: "food", by: "はな" });
  w.post("saveItem", { id: "fold-0000002", create: true, title: "あたらしい公園", kind: "place", by: "はな" });
  a.boot();
  await w.sleep(60);
  check(
    a.el("hm-news-h").hidden === false && a.text("hm-news").includes("あたらしい店"),
    "news from the other person shows on home"
  );
  check(a.el("hm-news-h").textContent === "あたらしいこと" && !a.el("hm-news").hidden, "open, the heading is plain");

  a.tap("hm-news-h");
  check(
    a.el("hm-news").hidden === true && a.el("hm-news-h").textContent === "あたらしいこと（2件）",
    "a tap folds it to one line with the count: " + a.el("hm-news-h").textContent
  );
  check(/shut/.test(a.el("hm-news-h").className), "the heading shows it is folded");

  a.boot();
  await w.sleep(60);
  check(
    a.el("hm-news").hidden === true && a.el("hm-news-h").textContent === "あたらしいこと（2件）",
    "it stays folded when the app is opened again"
  );

  w.clock.now += 60000;
  w.post("saveItem", { id: "fold-0000003", create: true, title: "もうひとつ", kind: "do", by: "はな" });
  a.boot();
  await w.sleep(60);
  check(a.el("hm-news-h").textContent === "あたらしいこと（3件）", "folded, something new still counts");

  a.tap("hm-news-h");
  check(
    !a.el("hm-news").hidden &&
      a.el("hm-news-h").textContent === "あたらしいこと" &&
      a.text("hm-news").includes("もうひとつ"),
    "another tap opens it again"
  );
  a.boot();
  await w.sleep(60);
  check(!a.el("hm-news").hidden, "and it stays open");

  // a wish waiting to be granted stays in view even when the section is folded
  const at = n => new w.FDate(w.clock.now + n * 864e5);
  w.sheets.gacha.rows.push(["wish-1", at(-3), "はな", "ticket", "small", "肩もみ10分", at(-1), ""]);
  a.tap("hm-news-h");
  a.boot();
  await w.sleep(60);
  const rows = a.el("hm-news").childNodes;
  const shown = rows.filter(r => !r.hidden);
  check(
    a.el("hm-news").hidden === false && shown.length === 1 && /肩もみ10分/.test(a.allText(shown[0])),
    "folded, the wish alone is still shown"
  );
  check(
    a.el("hm-news-h").textContent === "あたらしいこと（4件）",
    "and the heading still counts everything: " + a.el("hm-news-h").textContent
  );
  w.post("grantTicket", { name: "たろう", id: "wish-1" });
  a.boot();
  await w.sleep(60);
  check(a.el("hm-news").hidden === true, "once it is granted, folded means folded again");
});
