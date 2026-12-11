// ---- calendar: the days we plan to go (cards not yet done) and the days we went, a month at a time ----
var cal = { y: 0, m: 0, sel: "", view: "cal" };
function ymd(d) {
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}
function calMap() {
  var map = {};
  function put(k, what, it) {
    (map[k] = map[k] || { plan: [], done: [] })[what].push(it);
  }
  items.forEach(function (it) {
    if (it.done) {
      if (wentAt(it)) put(ymd(new Date(wentAt(it))), "done", it);
    } else if (it.plan) put(it.plan, "plan", it);
  });
  return map;
}
function calGo(y, m, sel) {
  var d = new Date(y, m, 1);
  cal.y = d.getFullYear();
  cal.m = d.getMonth();
  if (sel) cal.sel = sel;
  renderCal();
}
function calView(v) {
  cal.view = v;
  $("mv-cal").setAttribute("aria-pressed", v === "cal" ? "true" : "false");
  $("mv-mem").setAttribute("aria-pressed", v === "mem" ? "true" : "false");
  $("cal-view").hidden = v !== "cal";
  $("mem-body").hidden = v !== "mem";
  $("mem-sub").textContent = v === "cal" ? "行く日と、行った日" : "ふたりで行ったところ・やったこと";
}
function renderCal() {
  var now = new Date(),
    today = ymd(now);
  if (!cal.sel) {
    cal.sel = today;
    cal.y = now.getFullYear();
    cal.m = now.getMonth();
  }
  calView(cal.view);
  var map = calMap(),
    grid = $("cal-grid");
  $("cal-month").textContent = cal.y + "年" + (cal.m + 1) + "月";
  grid.textContent = "";
  var lead = new Date(cal.y, cal.m, 1).getDay(),
    n = new Date(cal.y, cal.m + 1, 0).getDate();
  for (var b = 0; b < lead; b++) grid.appendChild(el("span", { class: "cd off" }));
  for (var d = 1; d <= n; d++)
    (function (key, d) {
      var e = map[key],
        dots = el("span", { class: "cdots" }),
        ann = daysOn(key);
      if (ann.length) dots.appendChild(el("s", { class: "a" }));
      if (e) {
        e.plan.slice(0, 3).forEach(function () {
          dots.appendChild(el("s"));
        });
        e.done.slice(0, 3 - Math.min(3, e.plan.length)).forEach(function () {
          dots.appendChild(el("s", { class: "d" }));
        });
      }
      var wd = (lead + d - 1) % 7;
      grid.appendChild(
        el(
          "button",
          {
            type: "button",
            class:
              "cd" +
              (key === today ? " now" : "") +
              (key === cal.sel ? " on" : "") +
              (key < today ? " past" : "") +
              (wd === 0 ? " sun" : wd === 6 ? " sat" : ""),
            "aria-label":
              cal.m + 1 + "月" + d + "日" + (e ? "（予定" + e.plan.length + "・行った" + e.done.length + "）" : ""),
            "aria-pressed": key === cal.sel ? "true" : "false",
            on: {
              click: function () {
                cal.sel = key;
                renderCal();
              }
            }
          },
          [el("b", { text: String(d) }), dots]
        )
      );
    })(ymd(new Date(cal.y, cal.m, d)), d);
  // the chosen day
  var sd = new Date(Number(cal.sel.slice(0, 4)), Number(cal.sel.slice(5, 7)) - 1, Number(cal.sel.slice(8, 10)));
  var diff = Math.round((sd.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5);
  $("cal-day-h").textContent =
    sd.getMonth() +
    1 +
    "月" +
    sd.getDate() +
    "日（" +
    "日月火水木金土".charAt(sd.getDay()) +
    "）" +
    (diff === 0 ? "・今日" : diff > 0 ? "・あと" + diff + "日" : "");
  var box = $("cal-day"),
    day = map[cal.sel] || { plan: [], done: [] };
  box.textContent = "";
  daysOn(cal.sel).forEach(function (a) {
    var yrs = Number(cal.sel.slice(0, 4)) - Number(a.date.slice(0, 4)),
      pp = el("p", { text: dayLabel(a, yrs) });
    pp.appendChild(el("small", { text: "記念日" + (a.yearly ? "・毎年" : "") }));
    box.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "nrow day",
          on: {
            click: function () {
              annMode(readOnly ? null : a);
              openAnn();
            }
          }
        },
        [el("span", { class: "av a", text: "祝" }), pp]
      )
    );
  });
  day.plan
    .slice()
    .sort(planCmp)
    .concat(day.done)
    .forEach(function (it) {
      var pp = el("p", { text: it.title });
      pp.appendChild(
        el("small", {
          text: it.done
            ? "行った" + (it.rating ? " " + "★★★★★".slice(0, it.rating) : "")
            : [KIND_LABEL[it.kind] || "", "行く予定" + (it.planTime ? " " + it.planTime : ""), it.planNote]
                .filter(Boolean)
                .join("・")
        })
      );
      var av = el("span", { class: "av" + (it.done ? " d" : " p"), text: it.done ? "✓" : String(sd.getDate()) });
      if (it.done || readOnly) {
        box.appendChild(
          el(
            "button",
            {
              type: "button",
              class: "nrow",
              on: {
                click: function () {
                  openDetail(it);
                }
              }
            },
            [av, pp]
          )
        );
        return;
      }
      pp.addEventListener("click", function () {
        openDetail(it);
      });
      var mv = el("button", { type: "button", class: "ok plain", text: "日を変える" });
      mv.addEventListener("click", function () {
        openMove(it);
      });
      box.appendChild(el("div", { class: "nrow" }, [av, pp, mv]));
    });
  if (!day.plan.length && !day.done.length && !daysOn(cal.sel).length)
    box.appendChild(
      el("p", { class: "hint", text: diff < 0 ? "この日の記録はありません。" : "この日の予定はまだありません。" })
    );
  if (diff >= 0 && !readOnly)
    box.appendChild(
      el("button", {
        type: "button",
        class: "secondary cal-add",
        text: "この日に行くものをえらぶ",
        on: {
          click: function () {
            openDayPick(cal.sel);
          }
        }
      })
    );
}
// Choosing from the list what to do on a day: only cards that are not done and have no day yet.
function openDayPick(key) {
  var free = items.filter(function (it) {
    return !it.done && !it.plan;
  });
  var list = $("day-list");
  list.textContent = "";
  $("day-hint").textContent = free.length
    ? "えらぶと、その日が「行く日」になります。"
    : "日にちの決まっていないカードがありません。「＋」から追加できます。";
  free.forEach(function (it) {
    var pp = el("p", { text: it.title });
    pp.appendChild(
      el("small", { text: (KIND_LABEL[it.kind] || "") + (it.want.length >= 2 ? "・ふたりとも行きたい" : "") })
    );
    list.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "nrow",
          on: {
            click: function () {
              planOn(it.id, key);
              closeSheet();
            }
          }
        },
        [el("span", { class: "av", text: (it.by || "？").slice(0, 1) }), pp]
      )
    );
  });
  openSheet("day", Number(key.slice(5, 7)) + "月" + Number(key.slice(8, 10)) + "日に行くもの");
}
// Moving a planned card to another day, or taking its day away, without opening the card.
var moveId = null;
function openMove(it) {
  moveId = it.id;
  var t0 = ymd(new Date());
  $("move-date").value = it.plan < t0 ? t0 : it.plan;
  $("move-date").min = t0;
  openSheet("move", it.title);
}
$("move-save").addEventListener("click", function () {
  var v = $("move-date").value,
    it = items.find(function (x) {
      return x.id === moveId;
    });
  if (!it || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  closeSheet();
  if (v !== it.plan) {
    planOn(it.id, v);
    if (tab === "mem") calGo(Number(v.slice(0, 4)), Number(v.slice(5, 7)) - 1, v);
  }
});
$("move-clear").addEventListener("click", function () {
  var id = moveId;
  closeSheet();
  if (id) planOn(id, "");
});
function planOn(id, v) {
  var pp = v ? { plan: v } : { plan: "", planTime: "", planNote: "" };
  var old = patchLocal(id, pp);
  if (!old || readOnly) return;
  enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, pp) });
  saveCache();
  render();
  if (tab === "mem") renderCal();
  if (v) buzz(12);
  toast(v ? "✓ 行く日を決めました" : "行く日を消しました", function () {
    var back = { plan: old.plan || "", planTime: old.planTime || "", planNote: old.planNote || "" };
    patchLocal(id, back);
    enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, back) });
    saveCache();
    render();
    if (tab === "mem") renderCal();
    toast("元に戻しました");
  });
}
$("mv-cal").addEventListener("click", function () {
  calView("cal");
});
$("mv-mem").addEventListener("click", function () {
  calView("mem");
});
$("cal-prev").addEventListener("click", function () {
  calGo(cal.y, cal.m - 1);
});
$("cal-next").addEventListener("click", function () {
  calGo(cal.y, cal.m + 1);
});
$("cal-today").addEventListener("click", function () {
  var n = new Date();
  calGo(n.getFullYear(), n.getMonth(), ymd(n));
});
// ---- what has happened lately, for both of us: news that has left the home screen can be read again here ----
function feed() {
  var out = [];
  items.forEach(function (it) {
    if (it.createdAt) out.push({ at: it.createdAt, who: it.by, text: it.title + " を追加", it: it });
    if (it.done && it.doneAt)
      out.push({
        at: it.doneAt,
        who: it.doneBy,
        text:
          it.title +
          (it.kind === "do" ? " をやった" : " に行った") +
          (it.rating ? " " + "★★★★★".slice(0, it.rating) : ""),
        it: it
      });
    if (it.reviewAt && it.comment) out.push({ at: it.reviewAt, who: it.reviewBy, text: it.title + " に感想", it: it });
  });
  if (G)
    G.members.forEach(function (m) {
      var other =
        G.members.filter(function (x) {
          return x !== m;
        })[0] || "";
      G.players[m].tickets.forEach(function (t) {
        out.push({
          at: t.at,
          who: m,
          text: t.size === "big" ? "大当たり！「おねがい券」をゲット" : "「ちいさなおねがい券」と交換"
        });
        if (t.usedAt) out.push({ at: t.usedAt, who: m, text: "おねがい：" + t.wish });
        if (t.doneAt) out.push({ at: t.doneAt, who: other, text: "おねがいを叶えた：" + t.wish });
      });
    });
  UPDATES.forEach(function (u) {
    out.push({
      at: new Date(Number(u.day.slice(0, 4)), Number(u.day.slice(5, 7)) - 1, Number(u.day.slice(8, 10)), 12).getTime(),
      who: "",
      up: u,
      text: "アプリの更新：" + u.title
    });
  });
  return out
    .filter(function (e) {
      return e.at > 0;
    })
    .sort(function (a, b) {
      return b.at - a.at;
    })
    .slice(0, 40);
}
function openFeed() {
  var list = $("feed-list"),
    rows = feed(),
    cur = "";
  list.textContent = "";
  if (!rows.length) list.appendChild(el("p", { class: "hint", text: "まだ、できごとがありません。" }));
  rows.forEach(function (e) {
    var d = new Date(e.at),
      key = d.getFullYear() + "年" + (d.getMonth() + 1) + "月";
    if (key !== cur) {
      cur = key;
      list.appendChild(el("div", { class: "mem-h", text: key }));
    }
    var pp = el("p", { text: e.text });
    pp.appendChild(el("small", { text: [e.who, md(e.at)].filter(Boolean).join("・") }));
    list.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "nrow" + (e.at > seenAt && e.who !== myName() ? " new" : ""),
          on: {
            click: function () {
              if (e.up) infoShow("新しくなったこと", e.up.lines, true);
              else if (e.it) openDetail(e.it);
              else {
                closeSheet();
                setTab("gacha");
              }
            }
          }
        },
        [el("span", { class: "av" + (e.up ? " up" : ""), text: e.up ? "新" : (e.who || "？").slice(0, 1) }), pp]
      )
    );
  });
  openSheet("feed", "お知らせ");
}
$("hm-feed").addEventListener("click", openFeed);
$("f-tag-btn").addEventListener("click", function () {
  openSheet("tag", "タグでしぼる");
});
$("f-tag-clear").addEventListener("click", function () {
  filter.tag = null;
  render();
  closeSheet();
});
// ---- anniversaries: days of our own, kept on the server with the gacha state (G.days) ----
function dayParts(s) {
  return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)), d: Number(s.slice(8, 10)) };
}
function daysOn(key) {
  return ((G && G.days) || []).filter(function (a) {
    return a.yearly ? a.date.slice(5) === key.slice(5) && a.date <= key : a.date === key;
  });
}
// The next time a day comes round, counted in whole days from today (0 = today). Past one-off days give null.
function dayNext(a) {
  var n = new Date(),
    t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(),
    p = dayParts(a.date);
  if (!a.yearly) {
    var one = Math.round((new Date(p.y, p.m - 1, p.d).getTime() - t0) / 864e5);
    return one >= 0 ? { in: one, years: 0 } : null;
  }
  var y = Math.max(n.getFullYear(), p.y),
    at = new Date(y, p.m - 1, p.d).getTime();
  if (at < t0) {
    y++;
    at = new Date(y, p.m - 1, p.d).getTime();
  }
  return { in: Math.round((at - t0) / 864e5), years: y - p.y };
}
function dayLabel(a, years) {
  return a.title + (a.yearly && years > 0 ? "（" + years + "年）" : "");
}
// Days counted from the day itself ("day 717 today"). A birthday is not something we count from.
function daySince(a) {
  if (/誕生日|たんじょうび|バースデー|birthday/i.test(a.title)) return 0;
  var n = new Date(),
    p = dayParts(a.date);
  return Math.round(
    (new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - new Date(p.y, p.m - 1, p.d).getTime()) / 864e5
  );
}
function renderDays() {
  var box = $("hm-days");
  box.textContent = "";
  var up = ((G && G.days) || [])
    .map(function (a) {
      return { a: a, n: dayNext(a) };
    })
    .filter(function (x) {
      return x.n && x.n.in <= 30;
    })
    .sort(function (x, y) {
      return x.n.in - y.n.in;
    });
  up.slice(0, 2).forEach(function (x) {
    var pp = el("p", {
      text:
        x.n.in === 0
          ? "今日は " + dayLabel(x.a, x.n.years) + "！"
          : dayLabel(x.a, x.n.years) + " まで あと" + x.n.in + "日"
    });
    var p = dayParts(x.a.date);
    pp.appendChild(
      el("small", {
        text:
          "記念日・" +
          p.m +
          "/" +
          p.d +
          (x.a.yearly && x.n.in !== 0 && daySince(x.a) > 0 ? "・今日で" + (daySince(x.a) + 1) + "日目" : "")
      })
    );
    box.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "nrow day" + (x.n.in === 0 ? " today" : ""),
          on: {
            click: function () {
              var n = new Date();
              n = new Date(n.getFullYear(), n.getMonth(), n.getDate() + x.n.in);
              cal.view = "cal";
              setTab("mem");
              calGo(n.getFullYear(), n.getMonth(), ymd(n));
            }
          }
        },
        [el("span", { class: "av a", text: x.n.in === 0 ? "祝" : String(x.n.in) }), pp]
      )
    );
  });
  // On the day itself, confetti once.
  var hit = up.filter(function (x) {
      return x.n.in === 0;
    })[0],
    today = ymd(new Date()),
    done = "";
  try {
    done = localStorage.getItem("futari-dayfx") || "";
  } catch (e) {}
  if (hit && done !== today && tab === "home" && $("backdrop").hidden) {
    try {
      localStorage.setItem("futari-dayfx", today);
    } catch (e) {}
    confetti();
    buzz([10, 40, 18]);
  }
}
var annId = null;
function annMode(a) {
  annId = a ? a.id : null;
  $("ann-title").value = a ? a.title : "";
  $("ann-date").value = a ? a.date : "";
  $("ann-yearly").checked = a ? a.yearly : true;
  $("ann-err").textContent = "";
  $("ann-save").textContent = a ? "変更する" : "登録する";
  $("ann-sub").hidden = !a;
  $("ann-del").textContent = "この記念日を消す";
  $("ann-del").dataset.sure = "";
  var c = $("ann-cal");
  c.hidden = !a;
  if (a) {
    // the next time it comes round, as an all-day entry; a yearly one repeats in the phone's calendar too
    var nx = dayNext(a),
      n = new Date();
    n = new Date(n.getFullYear(), n.getMonth(), n.getDate() + (nx ? nx.in : 0));
    var d0 = nx ? ymd(n) : a.date,
      p = dayParts(d0),
      e = new Date(p.y, p.m - 1, p.d + 1);
    c.href = gcal(
      a.title,
      d0.replace(/-/g, "") + "/" + ymd(e).replace(/-/g, ""),
      a.yearly ? "&recur=" + encodeURIComponent("RRULE:FREQ=YEARLY") : ""
    );
  }
}
function openAnn() {
  var list = $("ann-list");
  list.textContent = "";
  var all = ((G && G.days) || []).slice().sort(function (a, b) {
    return a.date.slice(5) < b.date.slice(5) ? -1 : 1;
  });
  if (!all.length)
    list.appendChild(
      el("p", {
        class: "hint",
        text: "まだ登録がありません。つきあった日や誕生日を入れると、カレンダーとホームに出ます。"
      })
    );
  all.forEach(function (a) {
    var p = dayParts(a.date),
      nx = dayNext(a),
      pp = el("p", { text: a.title });
    pp.appendChild(
      el("small", {
        text:
          p.y +
          "/" +
          p.m +
          "/" +
          p.d +
          (a.yearly ? "・毎年" : "") +
          (nx ? (nx.in === 0 ? "・今日！" : "・あと" + nx.in + "日") : "・すぎました") +
          (daySince(a) > 0 ? "・今日で" + (daySince(a) + 1) + "日目" : "")
      })
    );
    list.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "nrow" + (a.id === annId ? " new" : ""),
          on: {
            click: function () {
              if (!readOnly) {
                annMode(a);
                openAnn();
              }
            }
          }
        },
        [el("span", { class: "av a", text: String(p.m) }), pp]
      )
    );
  });
  if (
    annId &&
    !all.some(function (a) {
      return a.id === annId;
    })
  )
    annMode(null);
  $("ann-form").hidden = readOnly || !(G && "days" in G);
  openSheet("ann", "記念日");
}
$("ann-open").addEventListener("click", function () {
  annMode(null);
  openAnn();
});
$("ann-new").addEventListener("click", function () {
  annMode(null);
  openAnn();
});
$("ann-del").addEventListener("click", function () {
  var del = $("ann-del"),
    id = annId;
  if (gBusy || !id) return;
  if (!del.dataset.sure) {
    del.dataset.sure = "1";
    del.textContent = "もう一度押すと消えます";
    setTimeout(function () {
      if (del.dataset.sure) {
        del.dataset.sure = "";
        del.textContent = "この記念日を消す";
      }
    }, 3000);
    return;
  }
  gBusy = true;
  del.dataset.sure = "";
  del.textContent = "…";
  api("deleteDay", { id: id })
    .then(function (s) {
      G = s;
      toast("記念日を消しました");
      annMode(null);
    }, gErr)
    .then(function () {
      gBusy = false;
      gBar();
      renderCal();
      openAnn();
    });
});
$("ann-form").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var title = $("ann-title").value.trim().slice(0, 30),
    date = $("ann-date").value,
    edit = annId;
  if (!title) {
    $("ann-err").textContent = "なまえを入れてください。";
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    $("ann-err").textContent = "日にちを選んでください。";
    return;
  }
  if (gBusy) return;
  gBusy = true;
  $("ann-save").disabled = true;
  $("ann-save").textContent = edit ? "変更しています…" : "登録しています…";
  api("saveDay", { id: edit || newId(), title: title, date: date, yearly: !!$("ann-yearly").checked, by: myName() })
    .then(function (s) {
      G = s;
      toast(edit ? "✓ 記念日を変更しました" : "✓ 記念日を登録しました");
      buzz(12);
      annMode(null);
    }, gErr)
    .then(function () {
      gBusy = false;
      $("ann-save").disabled = false;
      gBar();
      renderCal();
      openAnn();
    });
});
function renderMem() {
  var box = $("mem-body");
  box.textContent = "";
  var done = items
    .filter(function (i) {
      return i.done;
    })
    .map(function (it) {
      return { it: it, at: wentAt(it) || it.createdAt || 0 };
    })
    .sort(function (a, b) {
      return b.at - a.at;
    });
  if (!loaded) {
    box.appendChild(el("div", { class: "skel" }));
    return;
  }
  if (!done.length) {
    var e0 = el("p", { class: "empty" }, [el("b", { text: "まだ思い出がありません" })]);
    e0.appendChild(document.createTextNode("リストのカードを「行った！」にすると、ここに並びます。"));
    box.appendChild(e0);
    return;
  }
  var year = new Date().getFullYear(),
    months = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    nYear = 0;
  done.forEach(function (x) {
    var dd = new Date(x.at);
    if (x.at && dd.getFullYear() === year) {
      months[dd.getMonth()]++;
      nYear++;
    }
  });
  var rated = done.filter(function (x) {
    return x.it.rating;
  });
  var avg = rated.length
    ? Math.round(
        (rated.reduce(function (a, x) {
          return a + x.it.rating;
        }, 0) /
          rated.length) *
          10
      ) / 10
    : 0;
  var big = el("div", { class: "mem-big" }, [
    el("b", { text: String(nYear) }),
    el("span", { text: "か所・" + year + "年" })
  ]);
  if (avg) big.appendChild(el("small", { text: "平均 ★" + avg }));
  box.appendChild(big);
  var mx = Math.max.apply(null, months) || 1,
    bars = el("div", { class: "mem-bars", "aria-hidden": "true" }),
    mo = el("div", { class: "mem-mo", "aria-hidden": "true" });
  months.forEach(function (n, i) {
    var b = el("i", { class: i === new Date().getMonth() ? "on" : "" });
    b.style.height = Math.max(7, Math.round((n / mx) * 100)) + "%";
    bars.appendChild(b);
    mo.appendChild(el("span", { text: String(i + 1) }));
  });
  box.appendChild(bars);
  box.appendChild(mo);
  var cur = "",
    tl = null;
  done.forEach(function (x) {
    var it = x.it,
      dd = new Date(x.at),
      key = x.at ? dd.getFullYear() + "年" + (dd.getMonth() + 1) + "月" : "日付なし";
    if (key !== cur) {
      cur = key;
      box.appendChild(el("div", { class: "mem-h", text: key }));
      tl = el("div", { class: "tl" });
      box.appendChild(tl);
    }
    var ev = el(
      "button",
      {
        type: "button",
        class: "ev",
        on: {
          click: function () {
            openDetail(it);
          }
        }
      },
      [
        el("small", {
          text: [x.at ? md(x.at) : "", KIND_LABEL[it.kind]].concat(it.tags.slice(0, 2)).filter(Boolean).join("・")
        }),
        el("b", { text: it.title })
      ]
    );
    if (it.rating) ev.appendChild(starsNode(it.rating));
    if (it.comment) ev.appendChild(el("p", { text: it.comment }));
    tl.appendChild(ev);
  });
}
function gachaPage() {
  var ok = !!(G && gMe());
  $("gacha-view").hidden = !ok;
  $("g-empty").hidden = ok;
  $("g-empty").textContent = !G ? "ガチャを読み込み中です…" : "名前を選ぶと引けます。";
  $("g-who").textContent = ok ? "1日1回・" + gMe() + "さん" : "1日1回ひけます";
  if (!ok) {
    if (G && !locked) openWho();
    else gLoad();
    return;
  }
  if (!gBusy) {
    $("g-cap").className = "capsule";
    gRender("");
  }
  api("gachaState")
    .then(function (s) {
      G = s;
      gBar();
      if (!gBusy && tab === "gacha" && gMe()) gRender("");
    })
    .catch(function () {});
}
