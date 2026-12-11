// ---- connection status, visible on every tab ----
function netShow() {
  var off = false;
  try {
    off = navigator.onLine === false;
  } catch (e) {}
  var n = outbox.length;
  var text = off
    ? "オフライン" + (n ? "・送信待ち " + n + "件" : "（見ることはできます）")
    : stuck && n
      ? "送信待ち " + n + "件・つながると自動で送ります"
      : "";
  $("net").textContent = text;
  $("net").hidden = !text;
}
function deleteItem() {
  var id = form.id;
  closeSheet();
  removeItem(id);
}
function addSwipe(card, it) {
  var x0 = 0,
    y0 = 0,
    dx = 0,
    pid = null,
    decided = false,
    horiz = false;
  function reset() {
    pid = null;
    card.style.transition = "";
    card.style.transform = "";
    card.dataset.swipe = "";
  }
  card.addEventListener("pointerdown", function (e) {
    if (pid !== null || (e.pointerType === "mouse" && e.button !== 0) || e.target.closest("button, a")) return;
    pid = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    dx = 0;
    decided = false;
    horiz = false;
  });
  card.addEventListener("pointermove", function (e) {
    if (e.pointerId !== pid) return;
    var mx = e.clientX - x0,
      my = e.clientY - y0;
    if (!decided) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      decided = true;
      horiz = Math.abs(mx) > Math.abs(my) * 1.5;
      if (horiz) {
        try {
          card.setPointerCapture(pid);
        } catch (err) {}
        card.style.transition = "none";
      }
    }
    if (!horiz) return;
    dx = it.done && mx > 0 ? mx / 5 : mx;
    card.style.transform = "translateX(" + dx + "px)";
    card.dataset.swipe = dx > 70 ? "done" : dx < -70 ? "del" : "";
  });
  card.addEventListener("pointerup", function (e) {
    if (e.pointerId !== pid) return;
    var go = horiz && Math.abs(dx) > 90,
      right = dx > 0;
    if (horiz) swiped = Date.now();
    reset();
    if (!go) return;
    if (!right) {
      removeItem(it.id);
      return;
    }
    if (!it.done) {
      setDone(it);
      toast("✓「行った！」にしました", function () {
        undoDone(it.id);
      });
    }
  });
  card.addEventListener("pointercancel", function (e) {
    if (e.pointerId === pid) reset();
  });
}
// ---- wiring ----
function wireSeg(id, fn) {
  $(id).addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) fn(b.dataset.v);
  });
}
wireSeg("f-kind", function (v) {
  filter.kind = v;
  filter.tag = null;
  remember();
  render();
});
wireSeg("f-view", function (v) {
  view = v;
  try {
    localStorage.setItem("futari-view", v);
  } catch (e) {}
  render();
});
wireSeg("f-status", function (v) {
  filter.status = filter.status === v ? "all" : v;
  remember();
  render();
});
wireSeg("i-kind", function (v) {
  form.kind = v;
  setSeg("i-kind", v);
  renderFormTags();
});
$("add-btn").addEventListener("click", function () {
  openForm(null);
});
$("item-form").addEventListener("submit", saveItem);
$("review-form").addEventListener("submit", saveReview);
$("i-newtag-btn").addEventListener("click", addNewTag);
$("i-newtag").addEventListener("keydown", function (e) {
  if (e.key === "Enter") {
    e.preventDefault();
    addNewTag();
  }
});
function setMore(open) {
  $("i-more").hidden = !open;
  $("i-more-btn").hidden = open;
  $("i-sum").hidden = open;
}
function myName() {
  try {
    return (localStorage.getItem("futari-me") || "").slice(0, 10);
  } catch (e) {
    return "";
  }
}
var GUESS = [
  [/カフェ|cafe|coffee|コーヒー|珈琲|喫茶/i, "food", "カフェ"],
  [/ラーメン|らーめん|拉麺|つけ麺|中華そば/, "food", "ラーメン"],
  [/焼肉|焼き肉|ホルモン/, "food", "焼肉"],
  [/寿司|鮨|すし/, "food", "寿司"],
  [/居酒屋|酒場/, "food", "居酒屋"],
  [/スイーツ|ケーキ|パフェ|甘味|ドーナツ|パティスリー/, "food", "スイーツ"],
  [/温泉|の湯/, "place", "温泉"],
  [/公園|庭園/, "place", "公園"],
  [/ホテル|旅館|リゾート/, "place", "旅行"],
  [/映画|シネマ/, "do", "映画"],
  [/ライブ|フェス|コンサート/, "do", "ライブ"],
  [/キャンプ|登山|釣り|バーベキュー|BBQ/i, "do", "アウトドア"],
  [/スキー|スノボ|ゴルフ|ボウリング|テニス/, "do", "スポーツ"]
];
function applyGuess(name) {
  if (form.id || (form.tags.length && !form.auto)) return;
  for (var i = 0; i < GUESS.length; i++) {
    if (GUESS[i][0].test(name)) {
      form.kind = GUESS[i][1];
      form.tags = [GUESS[i][2]];
      form.auto = true;
      setSeg("i-kind", form.kind);
      renderFormTags();
      return;
    }
  }
}
async function lookupTitle() {
  if ($("i-title").value.trim()) return;
  if (isInsta($("i-url").value)) {
    $("i-hint").textContent = "インスタのリンクですね。なまえは、あとからでも入れられます。";
    return;
  }
  var url = safeUrl($("i-url").value);
  if (!url) return;
  var n = nameFromUrl(url);
  if (n) {
    $("i-title").value = n;
    $("i-hint").textContent = "";
    applyGuess(n);
    return;
  }
  if (!gas) return;
  var seq = ++titleSeq;
  $("i-hint").textContent = "なまえを調べています…";
  try {
    n = await api("fetchTitle", url);
  } catch (e) {
    n = "";
  }
  if (seq !== titleSeq) return;
  n = String(n || "").slice(0, 80);
  if (n && !$("i-title").value.trim()) {
    $("i-title").value = n;
    applyGuess(n);
  }
  $("i-hint").textContent = n ? "" : "なまえを取れませんでした。手で入れてください。";
}
$("i-url").addEventListener("change", lookupTitle);
// Opens the map to look for a place. If a name is already typed, the map starts with that search.
$("i-maps").addEventListener("click", function () {
  var name = $("i-title").value.trim();
  $("i-maps").href = name ? mapSearch(name) : "https://www.google.com/maps";
});
$("i-paste").addEventListener("click", async function () {
  var txt;
  try {
    txt = await navigator.clipboard.readText();
  } catch (e) {
    txt = "";
  }
  txt = String(txt || "").trim();
  var m = txt.match(/https?:\/\/\S+/);
  var rest = (m ? txt.replace(m[0], "") : txt).trim().split("\n")[0].trim().slice(0, 80);
  if (!txt) {
    $("i-url").focus();
    $("i-hint").textContent = "貼り付けできませんでした。入力欄を長押しして貼り付けてください。";
    return;
  }
  $("i-hint").textContent = "";
  if (rest && !$("i-title").value.trim()) {
    $("i-title").value = rest;
    applyGuess(rest);
  }
  if (m) {
    $("i-url").value = m[0];
    $("i-url").blur();
    lookupTitle();
  }
});
$("i-url").addEventListener("paste", function () {
  setTimeout(lookupTitle, 0);
});
function showPick() {
  var pool = items.filter(function (it) {
    return (
      !it.done &&
      (filter.kind === "all" || it.kind === filter.kind) &&
      (!filter.tag || it.tags.indexOf(filter.tag) >= 0)
    );
  });
  if (!pool.length) {
    toast("「これから」のカードがありません");
    return;
  }
  var rest =
    pool.length > 1
      ? pool.filter(function (it) {
          return it.id !== pickId;
        })
      : pool;
  // Places both people want come up far more often; ones nobody marked still get a turn.
  var weights = rest.map(function (x) {
    return bothWant(x) ? 8 : x.want.length ? 2 : 1;
  });
  var roll =
      Math.random() *
      weights.reduce(function (a, b) {
        return a + b;
      }, 0),
    idx = 0;
  while (idx < rest.length - 1 && (roll -= weights[idx]) >= 0) idx++;
  var it = rest[idx];
  pickId = it.id;
  $("pick-both").hidden = !bothWant(it);
  var k = $("pick-kind");
  k.className = "kind " + it.kind;
  k.textContent = "";
  k.appendChild(el("i"));
  k.appendChild(document.createTextNode(KIND_LABEL[it.kind]));
  $("pick-name").textContent = it.title;
  var pt = $("pick-tags");
  pt.textContent = "";
  it.tags.forEach(function (t) {
    pt.appendChild(el("span", { text: t }));
  });
  var a = $("pick-link");
  a.href = findUrl(it);
  a.textContent = findLabel(it);
  openSheet("pick", "今日はここ！");
}
$("q").addEventListener("input", render);
$("q").addEventListener("keydown", function (e) {
  if (e.key === "Enter") {
    try {
      $("q").blur();
    } catch (err) {}
  }
});
$("q-clear").addEventListener("click", function () {
  $("q").value = "";
  $("q-wrap").hidden = true;
  render();
});
$("q-open").addEventListener("click", function () {
  var w = $("q-wrap");
  if (!w.hidden && !$("q").value) {
    w.hidden = true;
    return;
  }
  w.hidden = false;
  try {
    $("q").focus();
  } catch (e) {}
});
$("opt-open").addEventListener("click", function () {
  openSheet("opt", "並び順と表示");
});
$("d-want").addEventListener("click", function () {
  var it = detailItem();
  if (it) toggleWant(it);
});
$("d-check").addEventListener("click", function () {
  var it = detailItem();
  if (it) onCheck(it);
});
$("d-edit").addEventListener("click", function () {
  var it = detailItem();
  if (it) {
    openForm(it);
    returnTo = it.id;
  }
});
$("tip-ok").addEventListener("click", function () {
  tipSeen = true;
  try {
    localStorage.setItem("futari-tip", "1");
  } catch (e) {}
  render();
});
// The top bar steps aside while reading down the list and returns on the way back up.
var lastY = 0;
window.addEventListener(
  "scroll",
  function () {
    var y = window.scrollY || 0,
      cl = $("top").classList;
    if (y > lastY + 6 && y > 140 && $("q-wrap").hidden) cl.add("away");
    else if (y < lastY - 6 || y < 60) cl.remove("away");
    lastY = y;
  },
  { passive: true }
);
// Pull down at the very top to fetch the other person's latest changes.
var pull = { on: false, y: 0, d: 0 };
function pullShow(text) {
  var p = $("ptr");
  p.textContent = text;
  p.hidden = !text;
}
window.addEventListener(
  "touchstart",
  function (e) {
    pull.on = (window.scrollY || 0) <= 0 && $("backdrop").hidden && !locked && e.touches.length === 1;
    pull.y = pull.on ? e.touches[0].clientY : 0;
    pull.d = 0;
  },
  { passive: true }
);
window.addEventListener(
  "touchmove",
  function (e) {
    if (!pull.on) return;
    pull.d = e.touches[0].clientY - pull.y;
    if ((window.scrollY || 0) > 0) {
      pull.on = false;
      pullShow("");
      return;
    }
    pullShow(pull.d > 90 ? "はなして更新" : pull.d > 24 ? "ひっぱって更新" : "");
  },
  { passive: true }
);
window.addEventListener("touchend", function () {
  if (!pull.on) return;
  pull.on = false;
  if (pull.d <= 90) {
    pullShow("");
    return;
  }
  pullShow("更新中…");
  sync();
  gLoad();
  setTimeout(function () {
    pullShow("");
  }, 900);
});
$("news").addEventListener("click", function () {
  if (newOnly) {
    newOnly = false;
    newsOff = true;
    seenAt = Date.now();
    markSeen();
  } else newOnly = true;
  render();
});
// ---- something shared into the app from another app (e.g. a place from a maps app) ----
var sharedIn = null;
try {
  var qs = new URLSearchParams(location.search);
  var sT = (qs.get("title") || "").trim(),
    sX = (qs.get("text") || "").trim(),
    sU = (qs.get("url") || "").trim();
  if (sT || sX || sU) {
    var all = [sU, sX, sT].join("\n"),
      um = all.match(/https?:\/\/[^\s]+/);
    var nm =
      (sT || sX.replace(/https?:\/\/[^\s]+/g, ""))
        .split("\n")
        .map(function (s) {
          return s.trim();
        })
        .filter(Boolean)[0] || "";
    sharedIn = { url: um ? um[0] : "", title: /^https?:\/\//.test(nm) ? "" : nm.slice(0, 80) };
    history.replaceState(null, "", location.pathname);
  }
} catch (e) {}
function consumeShared() {
  if (!sharedIn || locked || readOnly) return;
  var s = sharedIn;
  sharedIn = null;
  openForm(null, true);
  if (isInsta(s.url)) {
    // Found on Instagram: keep the link, let the name wait.
    $("i-insta").value = safeUrl(s.url);
    setMore(true);
    $("i-hint").textContent = "インスタから追加します。なまえは、あとからでも入れられます。";
    return;
  }
  $("i-url").value = safeUrl(s.url);
  if (s.title) {
    $("i-title").value = s.title;
    applyGuess(s.title);
  } else if ($("i-url").value) lookupTitle();
  $("i-hint").textContent = $("i-url").value || s.title ? "" : "共有された内容を読み取れませんでした。";
  try {
    $("i-url").blur();
  } catch (e) {}
}
$("pick-btn").addEventListener("click", showPick);
$("pick-again").addEventListener("click", showPick);
$("f-sort").addEventListener("change", function () {
  sortBy = $("f-sort").value;
  render();
});
// ---- the phone's back button: step back inside the app first, leave only from the home tab on a second press ----
var lastBack = 0;
function guard() {
  try {
    history.pushState({ guard: 1 }, "");
  } catch (e) {}
}
function onBack() {
  if (!$("jp").hidden) {
    $("jp").hidden = true;
    return true;
  }
  if (!$("crop").hidden) {
    closeCrop();
    return true;
  }
  if (!$("viewer").hidden) {
    closeViewer();
    return true;
  }
  if (!$("backdrop").hidden) {
    if (!(!$("item-form").hidden && backToDetail())) closeSheet();
    return true;
  }
  if (tab === "list" && !$("q-wrap").hidden) {
    $("q").value = "";
    $("q-wrap").hidden = true;
    render();
    return true;
  }
  if (tab === "list" && (newOnly || bothOnly)) {
    newOnly = false;
    bothOnly = false;
    render();
    return true;
  }
  if (tab !== "home") {
    setTab("home");
    return true;
  }
  return false;
}
window.addEventListener("popstate", function () {
  if (onBack()) {
    guard();
    return;
  }
  if (Date.now() - lastBack < 2500) {
    try {
      history.back();
    } catch (e) {}
    return;
  }
  lastBack = Date.now();
  toast("もう一度「戻る」を押すと閉じます");
  guard();
});
// A newer version fetched in the background is picked up the next time the app is brought back, never mid-task.
var updateReady = false;
if ("serviceWorker" in navigator) {
  try {
    navigator.serviceWorker.register("sw.js").catch(function () {});
    navigator.serviceWorker.addEventListener("message", function (e) {
      if (e.data && e.data.type === "futari-updated") updateReady = true;
    });
  } catch (e) {}
}
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState !== "visible" || !updateReady) return;
  if (!$("backdrop").hidden || outbox.length || locked || $("q").value) return;
  updateReady = false;
  try {
    location.reload();
  } catch (e) {}
});
$("i-undo").addEventListener("click", function () {
  undoDone(form.id);
});
$("r-undo").addEventListener("click", function () {
  undoDone(review.id);
});
$("i-more-btn").addEventListener("click", function () {
  setMore(true);
});
$("i-title").addEventListener("input", function () {
  applyGuess($("i-title").value);
});
$("i-del").addEventListener("click", deleteItem);
$("r-stars").addEventListener("click", function (e) {
  var b = e.target.closest("button");
  if (!b) return;
  var n = Number(b.dataset.n);
  setStars(review.rating === n ? 0 : n);
});
$("backdrop").addEventListener("click", function (e) {
  if (e.target === $("backdrop")) {
    closeSheet();
    return;
  }
  if (e.target.closest("[data-close]")) {
    if (!(e.target.closest("#item-form") && backToDetail())) closeSheet();
  }
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") closeSheet();
});
