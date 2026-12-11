// A plan's time and short note, and moving a plan from the calendar.
const { run } = require("../harness");

run(async (w, check) => {
  const d3 = w.day(3);
  const d4 = w.day(4);
  w.post("joinMember", "たろう");
  w.post("saveItem", { id: "plantime-01", create: true, title: "よるごはん", kind: "food", plan: d3, by: "たろう" });
  w.post("saveItem", {
    id: "plantime-02",
    create: true,
    title: "ひるさんぽ",
    kind: "do",
    plan: d3,
    planTime: "11:00",
    by: "たろう"
  });
  const saved = () => w.post("listItems", null).result.find(x => x.id === "plantime-01");

  w.post("saveItem", { id: "plantime-01", planTime: "25:00", planNote: "x".repeat(60) });
  check(
    saved().planTime === "" && saved().planNote.length === 40,
    "the server drops a wrong time and cuts a long note"
  );
  w.post("saveItem", { id: "plantime-01", planNote: "" });

  const a = await w.phone("たろう");
  await a.openCard("よるごはん");
  check(a.el("d-plan-more").hidden === false, "a planned card shows the time and note fields");
  a.el("d-plan-time").value = "19:30";
  a.el("d-plan-note").value = "えきで待ち合わせ";
  a.el("d-plan-time").h.change();
  await w.sleep(80);
  check(saved().planTime === "19:30" && saved().planNote === "えきで待ち合わせ", "time and note are saved");
  const link = a.el("d-cal").href;
  check(
    /dates=\d{8}T193000(%2F|\/)\d{8}T213000/.test(link) &&
      /ctz=Asia/.test(link) &&
      /details=.*%E3%81%88%E3%81%8D/.test(link),
    "the phone calendar gets the time (two hours) and the note"
  );

  a.el("backdrop").hidden = true;
  a.tap("t-home");
  const home = a.text("hm-next") + a.text("hm-plans");
  check(
    home.includes("19:30") && home.indexOf("ひるさんぽ") < home.indexOf("よるごはん"),
    "home shows the time and puts the earlier plan of a day first"
  );

  a.calCell(d3).h.click();
  check(
    a.text("cal-day").includes("19:30") && a.text("cal-day").includes("えきで待ち合わせ"),
    "the calendar day shows time and note"
  );
  a.button(a.row("cal-day", "nrow", "よるごはん"), "日を変える").h.click();
  check(
    a.el("move-view").hidden === false && a.el("move-date").value === d3,
    "a planned card can be moved from the calendar"
  );
  a.el("move-date").value = d4;
  a.tap("move-save");
  await w.sleep(80);
  check(
    saved().plan === d4 && saved().planTime === "19:30" && a.text("cal-day").includes("よるごはん"),
    "moving keeps the time and shows the new day"
  );
  a.button(a.row("cal-day", "nrow", "よるごはん"), "日を変える").h.click();
  a.tap("move-clear");
  await w.sleep(80);
  check(
    saved().plan === "" && saved().planTime === "" && saved().planNote === "",
    "taking the day away clears the time and note too"
  );
});
