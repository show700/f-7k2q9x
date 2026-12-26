// ---- tabs: home / list / memories / gacha ----
var tab = "home",
  nextId = null;
var TABS = ["home", "list", "mem", "gacha"];
function setTab(t) {
  if (TABS.indexOf(t) < 0) t = "home";
  tab = t;
  TABS.forEach(function (x) {
    $("pg-" + x).hidden = x !== t;
    if (x === t) $("t-" + x).setAttribute("aria-current", "page");
    else $("t-" + x).removeAttribute("aria-current");
  });
  try {
    window.scrollTo(0, 0);
  } catch (e) {}
  if (t === "gacha") gachaPage();
  renderPages();
}
function goList(status, both) {
  filter.kind = "all";
  filter.tag = null;
  filter.status = status;
  bothOnly = !!both;
  newOnly = false;
  $("q").value = "";
  $("q-wrap").hidden = true;
  remember();
  setTab("list");
  render();
}
function renderPages() {
  if (tab === "home") renderHome();
  if (tab === "mem") {
    renderCal();
    renderMem();
  }
}
function renderHome() {
  var me = myName(),
    d = new Date();
  $("hm-hi").textContent = me ? "こんにちは、" + me + "さん" : "こんにちは";
  var todo = items.filter(function (i) {
      return !i.done;
    }),
    done = items.filter(function (i) {
      return i.done;
    });
  var fresh = loaded
    ? items.filter(function (it) {
        return newsOf(it).length;
      })
    : [];
  var asks = wishes(),
    gn = gNews(),
    newCount = fresh.length + wishNew() + gNewsNew();
  $("hm-sub").textContent =
    d.getMonth() +
    1 +
    "月" +
    d.getDate() +
    "日（" +
    "日月火水木金土".charAt(d.getDay()) +
    "）" +
    (newCount ? "・あたらしいことが" + newCount + "件" : "");
  var plans = todo
    .filter(function (it) {
      return planDays(it) !== null;
    })
    .sort(planCmp);
  var coming = plans.filter(function (it) {
      return planDays(it) >= 0;
    }),
    missed = plans.filter(function (it) {
      return planDays(it) < 0;
    });
  var nx = $("hm-next"),
    first = coming[0];
  nx.hidden = !first;
  if (first) {
    var n0 = planDays(first);
    nx.className = "next" + (n0 === 0 ? " today" : "");
    $("hm-next-d").textContent = "つぎのおでかけ・" + planDay(first);
    $("hm-next-m").textContent = first.planNote;
    $("hm-next-m").hidden = !first.planNote;
    $("hm-next-t").textContent = first.title;
    $("hm-next-u").textContent = n0 === 0 ? "" : "あと";
    $("hm-next-n").textContent = n0 === 0 ? "今日！" : String(n0);
    $("hm-next-v").textContent = n0 === 0 ? "" : "日";
    nextId = first.id;
  }
  var hp = $("hm-plans");
  hp.textContent = "";
  // Passed plans: the two latest show; more than that wait behind one line, so none is left unreachable.
  var lateShown = lateOpen ? missed : missed.slice(-2);
  coming
    .slice(1, 4)
    .concat(lateShown)
    .forEach(function (it) {
      var late = planDays(it) < 0;
      var pp = el("p", { text: it.title });
      pp.appendChild(el("small", { text: late ? planDay(it) + " の予定・もう行った？" : planLabel(it) }));
      if (late && !readOnly) {
        // A day that has passed is settled right here: we went, it moves, or the day comes off.
        pp.addEventListener("click", function () {
          openDetail(it);
        });
        var acts = el("div", { class: "acts" }, [
          el("button", {
            type: "button",
            class: "ok",
            text: "行った！",
            on: {
              click: function () {
                onCheck(it);
              }
            }
          }),
          el("button", {
            type: "button",
            class: "ok plain",
            text: "日を変える",
            on: {
              click: function () {
                openMove(it);
              }
            }
          }),
          el("button", {
            type: "button",
            class: "ok plain",
            text: "日にちを消す",
            on: {
              click: function () {
                planOn(it.id, "");
              }
            }
          })
        ]);
        hp.appendChild(el("div", { class: "nrow late" }, [el("span", { class: "av", text: "？" }), pp, acts]));
        return;
      }
      hp.appendChild(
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
          [el("span", { class: "av", text: late ? "？" : String(planDays(it)) }), pp]
        )
      );
    });
  if (missed.length > lateShown.length)
    hp.appendChild(
      el("button", {
        type: "button",
        class: "more",
        text: "過ぎた予定 ほか " + (missed.length - lateShown.length) + "件を見る",
        on: {
          click: function () {
            lateOpen = true;
            renderHome();
          }
        }
      })
    );
  var hero = $("hm-hero"),
    p = G && gMe() ? G.players[gMe()] : null;
  hero.hidden = !G || locked;
  if (!hero.hidden) {
    var can = !p || !p.drawnToday;
    hero.className = "hero" + (can ? "" : " drawn");
    // Still to draw today: the card sits right under the news, where it is seen at once.
    // Drawn: it shrinks to one line and steps down below the plans.
    var slot = $(can ? "hm-gacha-top" : "hm-gacha-low");
    if (hero.parentNode !== slot) slot.appendChild(hero);
    $("hm-hero-t").textContent = can ? "今日のガチャ" : "今日は「" + gToday(gMe(), p.drawnToday) + "」でした";
    $("hm-hero-s").textContent = p
      ? "スタンプ " +
        p.stamps +
        " / " +
        gNeed() +
        "・券 " +
        p.tickets.filter(function (t) {
          return !t.usedAt;
        }).length +
        "枚"
      : "名前を選ぶと引けます";
    $("hm-hero-b").textContent = can ? "1回ひく" : "ガチャを見る";
    renderDays();
    var pt = pairText();
    $("hm-hero-p").textContent = pt;
    $("hm-hero-p").hidden = !pt;
  }
  var st = $("hm-stats");
  st.textContent = "";
  // The two counts take every kind together (places, food, things to do), so each says what it is made of.
  // "できた" rather than "行った": a thing to do is done, not gone to.
  var kinds = function (list) {
    return ["place", "food", "do"]
      .map(function (k) {
        var n = list.filter(function (it) {
          return it.kind === k;
        }).length;
        return n ? (k === "do" ? "やりたい" : KIND_LABEL[k]) + n : "";
      })
      .filter(Boolean)
      .join("・");
  };
  [
    [
      "これから",
      todo,
      function () {
        goList("todo");
      }
    ],
    [
      "できた",
      done,
      function () {
        goList("done");
      }
    ]
  ].forEach(function (s) {
    st.appendChild(
      el("button", { type: "button", on: { click: s[2] } }, [
        el("b", { text: String(s[1].length) }),
        el("small", { text: s[0] }),
        el("small", { class: "of", text: kinds(s[1]) })
      ])
    );
  });
  var hn = $("hm-news");
  hn.textContent = "";
  $("hm-news-h").hidden = !fresh.length && !asks.length && !gn.length;
  asks.slice(0, 3).forEach(function (w) {
    var pp = el("p", { text: w.who + " からのおねがい：" + w.t.wish });
    pp.appendChild(el("small", { text: [md(w.t.usedAt), tName(w.t)].join("・") }));
    pp.addEventListener("click", function () {
      setTab("gacha");
    });
    var kids = [el("span", { class: "av", text: w.who.slice(0, 1) }), pp];
    if (G.grant) {
      var ok = el("button", { type: "button", class: "ok", text: "叶えた！" });
      ok.addEventListener("click", function () {
        grant(ok, w.t);
      });
      kids.push(ok);
    }
    hn.appendChild(el("div", { class: "nrow ask" }, kids));
  });
  gn.slice(0, 3).forEach(function (n) {
    var pp = el("p", { text: n.who + n.text });
    pp.appendChild(el("small", { text: [md(n.at), n.sub].join("・") }));
    hn.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "nrow",
          on: {
            click: function () {
              setTab("gacha");
            }
          }
        },
        [el("span", { class: "av", text: n.who.slice(0, 1) }), pp]
      )
    );
  });
  fresh.slice(0, 6).forEach(function (it) {
    var nw = newsOf(it)[0];
    var who = nw === "add" ? it.by : nw === "done" ? it.doneBy : it.reviewBy;
    var what = nw === "add" ? " を追加" : nw === "done" ? (it.kind === "do" ? " をやった" : " に行った") : " に感想";
    var when = nw === "add" ? it.createdAt : nw === "done" ? it.doneAt : it.reviewAt;
    var pp = el("p", { text: it.title + what + (nw !== "add" && it.rating ? " " + "★★★★★".slice(0, it.rating) : "") });
    pp.appendChild(el("small", { text: [who, when ? md(when) : ""].filter(Boolean).join("・") }));
    hn.appendChild(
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
        [el("span", { class: "av", text: (who || "？").slice(0, 1) }), pp]
      )
    );
  });
  // News sits at the top of home, so only the first four show; the rest wait behind one line.
  var rows = Array.prototype.slice.call(hn.childNodes);
  if (rows.length > 4 && !newsOpen) {
    rows.slice(4).forEach(function (r) {
      r.hidden = true;
    });
    hn.appendChild(
      el("button", {
        type: "button",
        class: "more",
        text: "ほか " + (rows.length - 4) + "件を見る",
        on: {
          click: function () {
            newsOpen = true;
            renderHome();
          }
        }
      })
    );
  }
  // Folded, the section is one line that says how many things wait behind it.
  var shut = newsShut();
  $("hm-news-h").textContent = "あたらしいこと" + (shut && rows.length ? "（" + rows.length + "件）" : "");
  $("hm-news-h").className = "hm-h fold" + (shut ? " shut" : "");
  // A wish waiting to be granted is not something to miss: folded, those rows alone stay in view.
  hn.hidden = shut && !asks.length;
  if (shut)
    Array.prototype.forEach.call(hn.childNodes, function (r) {
      r.hidden = !/(^| )ask( |$)/.test(r.className || "");
    });
  // The counts and the random pick are the least used part of home, so they fold too.
  var etcShut = foldIs("futari-etcfold");
  $("hm-etc-h").className = "hm-h fold" + (etcShut ? " shut" : "");
  $("hm-etc").hidden = etcShut;
}
var newsOpen = false;
var lateOpen = false;
// Tapping the heading folds the news away and brings it back; the phone remembers which.
function foldIs(key) {
  try {
    return localStorage.getItem(key) === "1";
  } catch (e) {
    return false;
  }
}
function foldFlip(key) {
  try {
    localStorage.setItem(key, foldIs(key) ? "" : "1");
  } catch (e) {}
  renderHome();
}
function newsShut() {
  return foldIs("futari-newsfold");
}
$("hm-news-h").addEventListener("click", function () {
  foldFlip("futari-newsfold");
});
$("hm-etc-h").addEventListener("click", function () {
  foldFlip("futari-etcfold");
});
