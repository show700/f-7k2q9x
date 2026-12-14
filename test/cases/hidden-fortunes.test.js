// The hidden fortunes of a one-stamp day: the capsule turns into the thing, and the other phone hears of it.
const { run } = require("../harness");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  w.post("joinMember", "はな");
  // The page's own way of choosing the day's fortune, taken from its code.
  const luckOf = (name, day) =>
    new Function(
      "G",
      "gDay",
      "LUCK",
      w.src.match(/function hmix[\s\S]*?\n}/)[0] + w.src.match(/function gLuck[\s\S]*?\n}/)[0] + ";return gLuck"
    )(
      { today: day },
      null,
      JSON.parse(w.src.match(/var LUCK = (\[[^\]]*\]);/)[1])
    )(name);

  for (const [luck, cls] of [
    ["レモンサワー", "lemon"],
    ["マクドナルド", "burger"]
  ]) {
    do w.clock.now += 864e5;
    while (luckOf("たろう", w.day(0)) !== luck);
    w.clock.random = 0.5; // a one-stamp day
    const hana = await w.phone("はな"); // was here before the draw, so it counts as news to her
    const a = await w.phone("たろう");
    a.tap("t-gacha");
    await w.sleep(40);
    check(a.el("g-cap").className === "capsule", luck + ": before the draw the capsule gives nothing away");
    a.tap("g-draw");
    await w.sleep(1500);
    check(a.el("g-result").textContent === luck + "！スタンプ1個 ゲット！", luck + " is announced when it is drawn");
    check(a.el("g-cap").className === "capsule " + cls, luck + " turns the capsule into its own drawing");
    a.boot();
    await w.sleep(60);
    a.tap("t-gacha");
    await w.sleep(40);
    check(a.el("g-cap").className === "capsule " + cls, luck + " stays for the rest of the day");
    // she last looked a moment before the draw, so it is news to her
    hana.store["futari-seen"] = String(w.clock.now - 60000);
    hana.boot();
    await w.sleep(60);
    check(hana.text("hm-news").includes("の今日のおみくじは " + luck), luck + " shows on the other phone's home");
  }

  // an ordinary fortune leaves the capsule a capsule
  do w.clock.now += 864e5;
  while (!/吉/.test(luckOf("たろう", w.day(0))));
  const a = await w.phone("たろう");
  a.tap("t-gacha");
  await w.sleep(40);
  a.tap("g-draw");
  await w.sleep(1500);
  check(
    a.el("g-cap").className.indexOf("lemon") < 0 && a.el("g-cap").className.indexOf("burger") < 0,
    "an ordinary day keeps the capsule"
  );
});
