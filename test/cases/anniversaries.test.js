// Anniversaries: changing one, handing it to the phone's calendar, removing it.
const { run } = require("../harness");

run(async (w, check) => {
  const soon = w.day(5);
  const twoYearsAgo = Number(soon.slice(0, 4)) - 2 + soon.slice(4);
  w.post("joinMember", "たろう");
  w.post("saveDay", { id: "annivers-01", title: "つきあった日", date: twoYearsAgo, yearly: true, by: "たろう" });
  w.post("saveDay", { id: "annivers-02", title: "たんじょうび", date: w.day(100), yearly: false, by: "たろう" });
  const a = await w.phone("たろう");
  a.tap("t-mem");
  a.tap("ann-open");
  check(
    a.el("ann-save").textContent === "登録する" && a.el("ann-sub").hidden === true,
    "the sheet opens ready for a new one"
  );

  // tapping one loads it into the form
  a.row("ann-list", "nrow", "たんじょうび").h.click();
  check(
    a.el("ann-title").value === "たんじょうび" &&
      a.el("ann-save").textContent === "変更する" &&
      a.el("ann-sub").hidden === false &&
      a.el("ann-cal").hidden === false,
    "tapping an anniversary loads it for changing"
  );
  check(
    /dates=\d{8}(%2F|\/)\d{8}/.test(a.el("ann-cal").href) && !/recur=/.test(a.el("ann-cal").href),
    "a one-off day goes to the phone calendar without repeating"
  );

  a.el("ann-title").value = "たんじょうび会";
  a.el("ann-yearly").checked = true;
  a.submit("ann-form");
  await w.sleep(80);
  const days = w.post("gachaState", null).result.days;
  check(
    days.length === 2 &&
      days.some(d => d.title === "たんじょうび会" && d.yearly === true) &&
      !days.some(d => d.title === "たんじょうび") &&
      a.el("ann-save").textContent === "登録する",
    "changing keeps one entry and updates it"
  );

  a.row("ann-list", "nrow", "つきあった日").h.click();
  check(
    /recur=RRULE%3AFREQ%3DYEARLY/.test(a.el("ann-cal").href) &&
      a.el("ann-cal").href.includes("dates=" + soon.replace(/-/g, "")),
    "a yearly day repeats in the phone calendar from its next date"
  );
  a.tap("ann-new");
  check(a.el("ann-title").value === "" && a.el("ann-sub").hidden === true, "the form can go back to a new one");

  a.row("ann-list", "nrow", "たんじょうび会").h.click();
  a.tap("ann-del");
  check(w.post("gachaState", null).result.days.length === 2, "one tap on remove does nothing yet");
  a.tap("ann-del");
  await w.sleep(80);
  check(
    w.post("gachaState", null).result.days.length === 1 && !a.text("ann-list").includes("たんじょうび"),
    "the second tap removes it"
  );
});
