// A plan whose day has passed is settled from home with one tap.
const { run } = require("../harness");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  const yesterday = w.day(-1);
  const add = (id, title) =>
    w.post("saveItem", { id, create: true, title, kind: "place", plan: yesterday, planTime: "10:00", by: "たろう" });
  const byTitle = t => w.post("listItems", null).result.find(x => x.title === t);

  add("late-000001", "すぎたA");
  let a = await w.phone("たろう");
  let row = a.row("hm-plans", "late", "すぎたA");
  check(
    row && a.button(row, "行った！") && a.button(row, "日を変える") && a.button(row, "日にちを消す"),
    "a passed plan shows three ways to settle it"
  );
  a.button(row, "日にちを消す").h.click();
  await w.sleep(80);
  check(
    byTitle("すぎたA").plan === "" && byTitle("すぎたA").planTime === "" && !a.text("hm-plans").includes("すぎたA"),
    "the day can be taken off"
  );

  add("late-000002", "すぎたB");
  a = await w.phone("たろう");
  a.button(a.row("hm-plans", "late", "すぎたB"), "日を変える").h.click();
  check(
    a.el("move-view").hidden === false && a.el("move-date").value === w.day(0),
    "moving starts from today, not from the passed day"
  );
  a.el("move-date").value = w.day(2);
  a.tap("move-save");
  await w.sleep(80);
  check(
    byTitle("すぎたB").plan === w.day(2) && byTitle("すぎたB").planTime === "10:00",
    "the plan moves and keeps its time"
  );

  add("late-000003", "すぎたC");
  a = await w.phone("たろう");
  a.button(a.row("hm-plans", "late", "すぎたC"), "行った！").h.click();
  await w.sleep(80);
  check(
    byTitle("すぎたC").done === true && byTitle("すぎたC").doneOn === yesterday && a.el("review-form").hidden === false,
    "or it is marked as gone on its planned day, and asks how it was"
  );
});
