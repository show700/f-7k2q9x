// Giving the day and time while adding a card.
const { run } = require("../harness");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  const a = await w.phone("たろう");
  const byTitle = t => w.post("listItems", null).result.find(x => x.title === t);
  const d6 = w.day(6);

  a.tap("add-btn");
  check(
    a.el("f-plan").hidden === false && a.el("i-plan").value === "" && a.el("i-plan").min === w.day(0),
    "the add form offers a day, not before today"
  );
  a.el("i-title").value = "あたらしい店";
  a.el("i-plan").value = d6;
  a.el("i-plan-time").value = "18:00";
  a.el("backdrop").h.click({ target: a.el("backdrop") });
  a.el("i-plan").value = "";
  a.el("i-plan-time").value = "";
  a.tap("add-btn");
  check(
    a.el("i-plan").value === d6 && a.el("i-plan-time").value === "18:00" && a.el("i-more").hidden === false,
    "a half-written day comes back with the draft"
  );
  a.submit("item-form");
  await w.sleep(80);
  check(
    byTitle("あたらしい店") && byTitle("あたらしい店").plan === d6 && byTitle("あたらしい店").planTime === "18:00",
    "a new card is saved with its day and time"
  );

  a.tap("add-btn");
  a.el("i-title").value = "じかんだけ";
  a.el("i-plan-time").value = "09:00";
  a.submit("item-form");
  await w.sleep(80);
  check(
    byTitle("じかんだけ") && !byTitle("じかんだけ").plan && !byTitle("じかんだけ").planTime,
    "a time without a day is not kept"
  );

  await a.openCard("あたらしい店");
  a.tap("d-edit");
  check(a.el("f-plan").hidden === true, "the edit form leaves the day to the card screen");
});
