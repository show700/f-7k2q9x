// The fortune and the extras of the gacha. What a draw gives is the server's business; the fortune
// (every draw but the big ticket) and the extra (some one-stamp days) are told on top, and change nothing given.
const { run } = require("../harness");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  w.post("joinMember", "はな");
  const today = () => w.fortune("たろう", w.day(0));
  const nextDay = want => {
    do w.clock.now += 864e5;
    while (!want(today()));
  };
  const draw = async () => {
    const a = await w.phone("たろう");
    a.tap("t-gacha");
    await w.sleep(40);
    const before = a.el("g-cap").className;
    a.tap("g-draw");
    await w.sleep(1500);
    return { a, before };
  };

  // ---- the extras: a one-stamp day that turns the capsule into something else ----
  for (const [name, cls] of [
    ["レモンサワー", "lemon"],
    ["マクドナルド", "burger"]
  ]) {
    nextDay(f => f.extra === name);
    w.clock.random = 0.5; // one stamp
    const hana = await w.phone("はな");
    const { a, before } = await draw();
    check(before === "capsule", name + ": before the draw the capsule gives nothing away");
    check(
      a.el("g-result").textContent === name + "・" + today().luck + "！スタンプ1個 ゲット！",
      name + " is announced together with the day's fortune: " + a.el("g-result").textContent
    );
    check(a.el("g-cap").className === "capsule " + cls, name + " turns the capsule into its own drawing");
    a.boot();
    await w.sleep(60);
    a.tap("t-gacha");
    await w.sleep(40);
    check(a.el("g-cap").className === "capsule " + cls, name + " stays for the rest of the day");
    check(
      a.text("g-result").includes("「" + name + "・" + today().luck + "・スタンプ1個」"),
      name + " is named for the rest of the day"
    );
    // she last looked a moment before the draw, so it is news to her
    hana.store["futari-seen"] = String(w.clock.now - 60000);
    hana.boot();
    await w.sleep(60);
    check(hana.text("hm-news").includes("の今日のおみくじは " + name), name + " shows on the other phone's home");
  }

  // ---- a plain one-stamp day ----
  nextDay(f => f.extra === "");
  w.clock.random = 0.5;
  let r = await draw();
  check(
    r.a.el("g-result").textContent === today().luck + "！スタンプ1個 ゲット！",
    "a plain one-stamp day tells the fortune alone"
  );
  check(
    r.a.el("g-cap").className.indexOf("lemon") < 0 && r.a.el("g-cap").className.indexOf("burger") < 0,
    "and keeps the capsule"
  );

  // ---- three stamps: a fortune too, never an extra ----
  nextDay(f => f.extra !== "");
  w.clock.random = 0.7; // three stamps
  r = await draw();
  check(
    r.a.el("g-result").textContent === today().luck + "！スタンプ3個 ゲット！",
    "three stamps come with a fortune, and with no extra even on a day that would have one: " +
      r.a.el("g-result").textContent
  );
  check(
    r.a.el("g-cap").className.indexOf("lemon") < 0 && r.a.el("g-cap").className.indexOf("burger") < 0,
    "the capsule stays a capsule on a three-stamp day"
  );
  r.a.boot();
  await w.sleep(60);
  check(
    r.a.el("hm-hero-t").textContent === "今日は「" + today().luck + "・スタンプ3個」でした",
    "home repeats it for the rest of the day"
  );

  // ---- the big ticket: the win itself, no fortune ----
  nextDay(() => true);
  w.clock.random = 0.95;
  r = await draw();
  check(
    !/大吉|中吉|小吉|レモンサワー|マクドナルド/.test(r.a.el("g-result").textContent),
    "the big ticket carries no fortune: " + r.a.el("g-result").textContent
  );
  check(
    w.post("gachaState", null).result.players["たろう"].tickets.some(t => t.size === "big"),
    "and the ticket is his"
  );

  // ---- the odds, over many days ----
  const n = 4000;
  const count = {};
  for (let i = 0; i < n; i++) {
    const f = w.fortune("はな", "day-" + i);
    count[f.luck] = (count[f.luck] || 0) + 1;
    count["extra:" + f.extra] = (count["extra:" + f.extra] || 0) + 1;
  }
  const pct = k => Math.round(((count[k] || 0) / n) * 100);
  const near = (k, want) => Math.abs(pct(k) - want) <= 3;
  check(
    near("大吉", 33) && near("中吉", 33) && near("小吉", 34),
    "fortunes come at about 33 / 33 / 34 in 100: " + [pct("大吉"), pct("中吉"), pct("小吉")]
  );
  check(
    near("extra:レモンサワー", 25) && near("extra:マクドナルド", 25) && near("extra:", 50),
    "of one-stamp days, about a quarter each are the two extras: " +
      [pct("extra:レモンサワー"), pct("extra:マクドナルド"), pct("extra:")]
  );
  // the fortune does not lean on the extra: each extra sees all three fortunes
  const pairs = {};
  for (let i = 0; i < 600; i++) {
    const f = w.fortune("はな", "day-" + i);
    pairs[f.extra + "/" + f.luck] = 1;
  }
  check(Object.keys(pairs).length === 9, "every fortune appears with every kind of day");
});
