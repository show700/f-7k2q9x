var PRESETS = {
  food: ["カフェ", "ラーメン", "寿司", "焼肉", "居酒屋", "スイーツ"],
  place: ["旅行", "温泉", "公園", "イベント", "兵庫", "沖縄"],
  do: ["映画", "ライブ", "アウトドア", "スポーツ", "体験", "おうち"]
};
var KIND_LABEL = { place: "場所", food: "ごはん", do: "やりたいこと" };
var SAMPLES = [
  {
    kind: "food",
    title: "駅前の喫茶店のプリン",
    tags: ["カフェ", "スイーツ"],
    memo: "かためのプリンが食べたい",
    done: false
  },
  {
    kind: "place",
    title: "紅葉の見える温泉",
    tags: ["温泉", "旅行"],
    memo: "",
    done: true,
    rating: 5,
    comment: "露天風呂がよかった。また行きたい"
  }
];
var $ = function (id) {
  return document.getElementById(id);
};
var writeSeq = 0;
var items = [];
var loaded = false;
var readOnly = false;
var filter = { kind: "all", status: "todo", tag: null };
var justDone = null;
var form = { id: null, kind: "food", tags: [], extraTags: [] };
var review = { id: null, rating: 0 };
var sortBy = "new";
var pickId = null;
var titleSeq = 0;
var outbox = [];
var sending = false;
var stuck = false;
var retryTimer = 0;
var swiped = 0;
var pass = "";
var view = "list";
var locked = false;
// ---- small helpers ----
function el(tag, attrs, kids) {
  var n = document.createElement(tag);
  if (attrs)
    Object.keys(attrs).forEach(function (k) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k === "on")
        Object.keys(attrs.on).forEach(function (e) {
          n.addEventListener(e, attrs.on[e]);
        });
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false)
        n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    });
  (kids || []).forEach(function (c) {
    if (c) n.appendChild(c);
  });
  return n;
}
function svg(markup) {
  var t = document.createElement("template");
  t.innerHTML = markup;
  return t.content.firstChild;
}
// Small line icons share one look (class "ic"): same stroke, round ends, sized by the button they sit in.
function ic(d, cls) {
  return '<svg class="ic' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
}
var ICON_PLUS = ic('<path d="M12 5v14M5 12h14"/>');
var ICON_CAM = ic(
  '<path d="M8.6 6.5l1.2-2h4.4l1.2 2"/><rect x="3.5" y="6.5" width="17" height="13" rx="3.5"/><circle cx="12" cy="13" r="3.3"/>'
);
var ICON_HEART_S = ic(
  '<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>',
  "in fill"
);
var ICON_CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
var ICON_PIN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>';
function safeUrl(u) {
  if (typeof u !== "string") return "";
  u = u.trim();
  if (!u) return "";
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try {
    var p = new URL(u);
    return (p.protocol === "http:" || p.protocol === "https:") && p.hostname.indexOf(".") > 0 ? p.href : "";
  } catch (e) {
    return "";
  }
}
// Google Maps links of the form /maps/place/<name>/ carry the name: use it to fill the name field.
function nameFromUrl(u) {
  try {
    var m = new URL(u).pathname.match(/\/maps\/place\/([^/]+)/);
    return m ? decodeURIComponent(m[1].replace(/\+/g, " ")).slice(0, 80) : "";
  } catch (e) {
    return "";
  }
}
function str(v, max) {
  return typeof v === "string" ? v.slice(0, max) : "";
}
function normalize(id, d) {
  d = d || {};
  return {
    id: id,
    title: str(d.title, 80) || "（なまえなし）",
    url: safeUrl(d.url),
    insta: safeUrl(d.insta),
    imgs: Array.isArray(d.imgs)
      ? d.imgs
          .filter(function (m) {
            return m && typeof m.id === "string" && m.id;
          })
          .slice(0, 4)
          .map(function (m) {
            return { id: m.id, w: Number(m.w) || 0, h: Number(m.h) || 0 };
          })
      : [],
    kind: d.kind === "place" || d.kind === "do" ? d.kind : "food",
    tags: Array.isArray(d.tags)
      ? d.tags
          .filter(function (t) {
            return typeof t === "string" && t;
          })
          .slice(0, 12)
          .map(function (t) {
            return t.slice(0, 12);
          })
      : [],
    memo: str(d.memo, 300),
    done: d.done === true,
    doneAt: typeof d.doneAt === "number" ? d.doneAt : 0,
    doneOn: /^\d{4}-\d{2}-\d{2}$/.test(d.doneOn) ? d.doneOn : "",
    rating: typeof d.rating === "number" ? Math.max(0, Math.min(5, Math.round(d.rating))) : 0,
    comment: str(d.comment, 400),
    by: str(d.by, 10),
    yomi: str(d.yomi, 80),
    deleted: typeof d.deleted === "number" && d.deleted > 0 ? d.deleted : 0,
    plan: /^\d{4}-\d{2}-\d{2}$/.test(d.plan) ? d.plan : "",
    planTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(d.planTime) ? d.planTime : "",
    planNote: str(d.planNote, 40),
    createdAt: typeof d.createdAt === "number" ? d.createdAt : 0,
    want: Array.isArray(d.want)
      ? d.want
          .filter(function (n, i, a) {
            return typeof n === "string" && n && a.indexOf(n) === i;
          })
          .slice(0, 4)
          .map(function (n) {
            return n.slice(0, 10);
          })
      : [],
    doneBy: str(d.doneBy, 10),
    reviewBy: str(d.reviewBy, 10),
    reviewAt: typeof d.reviewAt === "number" ? d.reviewAt : 0
  };
}
var ICON_HEART =
  '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
// ---- what the other person did since this device last looked ----
var tipSeen = false;
try {
  tipSeen = localStorage.getItem("futari-tip") === "1";
} catch (e) {}
var seenAt = 0,
  hiddenAt = 0,
  newOnly = false,
  newsOff = false;
try {
  seenAt = Number(localStorage.getItem("futari-seen")) || 0;
} catch (e) {}
function markSeen() {
  hiddenAt = Date.now();
  try {
    localStorage.setItem("futari-seen", String(hiddenAt));
  } catch (e) {}
}
if (!seenAt) {
  markSeen();
  seenAt = hiddenAt;
}
function newsOf(it) {
  var me = myName(),
    out = [];
  if (it.createdAt > seenAt && it.by !== me) out.push("add");
  if (it.done && it.doneAt > seenAt && it.doneBy && it.doneBy !== me) out.push("done");
  if (it.reviewAt > seenAt && it.reviewBy && it.reviewBy !== me) out.push("review");
  return out;
}
function bothWant(it) {
  return it.want.length >= 2;
}
// ---- the day we plan to go: whole days from today, by the phone's own calendar ----
function planDate(it) {
  var a = it.plan.split("-");
  return new Date(+a[0], +a[1] - 1, +a[2]);
}
function planDays(it) {
  if (!it.plan || it.done) return null;
  var n = new Date();
  return Math.round((planDate(it).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 864e5);
}
function planDay(it) {
  var d = planDate(it);
  return (
    d.getMonth() +
    1 +
    "/" +
    d.getDate() +
    "（" +
    "日月火水木金土".charAt(d.getDay()) +
    "）" +
    (it.planTime ? " " + it.planTime : "")
  );
}
// Plans in the order they happen: by day, then by time; a plan with no time comes after the timed ones of its day.
function planCmp(a, b) {
  return a.plan < b.plan
    ? -1
    : a.plan > b.plan
      ? 1
      : (a.planTime || "99") < (b.planTime || "99")
        ? -1
        : (a.planTime || "99") > (b.planTime || "99")
          ? 1
          : 0;
}
function planLabel(it) {
  var n = planDays(it);
  if (n === null) return "";
  return planDay(it) + (n === 0 ? " 今日！" : n > 0 ? " あと" + n + "日" : " すぎました");
}
// The day we went is a calendar day of its own (doneOn): the planned day when there was one, and it can be corrected.
// doneAt stays the moment the button was pressed, which is what news is measured by.
function wentAt(it) {
  if (it.doneOn)
    return new Date(
      Number(it.doneOn.slice(0, 4)),
      Number(it.doneOn.slice(5, 7)) - 1,
      Number(it.doneOn.slice(8, 10)),
      12
    ).getTime();
  return it.doneAt || 0;
}
function md(ts) {
  var d = new Date(ts);
  return d.getMonth() + 1 + "/" + d.getDate();
}
var toastTimer = 0;
function toast(msg, undo) {
  var t = $("toast");
  t.textContent = msg;
  if (undo)
    t.appendChild(
      el("button", {
        type: "button",
        class: "undo",
        text: "取り消す",
        on: {
          click: function () {
            t.hidden = true;
            undo();
          }
        }
      })
    );
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(
    function () {
      t.hidden = true;
    },
    undo ? 6000 : 3200
  );
}
function notice(msg) {
  var n = $("notice");
  n.textContent = msg || "";
  n.hidden = !msg;
}
function remember() {
  try {
    localStorage.setItem("futari-filter", JSON.stringify(filter));
  } catch (e) {}
}
function recall() {
  try {
    var vw = localStorage.getItem("futari-view");
    if (vw === "grid" || vw === "list") view = vw;
  } catch (e) {}
  try {
    var f = JSON.parse(localStorage.getItem("futari-filter") || "null");
    if (f && typeof f === "object") {
      if (["all", "place", "food", "do"].indexOf(f.kind) >= 0) filter.kind = f.kind;
      if (["todo", "done", "all"].indexOf(f.status) >= 0) filter.status = f.status;
    }
  } catch (e) {}
}
// ---- server calls (Google Apps Script) ----
// The list lives in a Google spreadsheet; this page talks to it over one endpoint.
// No cookies are sent, so it works whichever Google accounts the browser is signed in to.
var API_URL =
  "https://script.google.com/macros/s/AKfycbyiu7Di5Y04PRAWEEppabFs_GT5WV_mu5FAg64jsf3dQu2AH5he-TikPzeIwz2kmlb3/exec";
var gas = true;
function api(name, arg) {
  return new Promise(function (res, rej) {
    var over = false;
    function fail(e) {
      if (!over) {
        over = true;
        clearTimeout(timer);
        rej(e);
      }
    }
    var timer = setTimeout(function () {
      fail(new Error("timeout"));
    }, 30000);
    fetch(API_URL, {
      method: "POST",
      credentials: "omit",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ fn: name, arg: arg === undefined ? null : arg, pass: pass })
    })
      .then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.json();
      })
      .then(function (j) {
        if (over) return;
        if (!j || !j.ok) {
          fail(new Error((j && j.error) || "server"));
          return;
        }
        over = true;
        clearTimeout(timer);
        res(j.result);
      })
      .catch(fail);
  });
}
function setReadOnly() {
  readOnly = true;
  $("add-btn").hidden = true;
  render();
}
function unsent(it) {
  return outbox.some(function (op) {
    return op.arg === it.id || (op.arg && op.arg.id === it.id);
  });
}
function mapSearch(name) {
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(name);
}
// A card can carry two links: where it is (a map or the place's own page) and where it was found (Instagram).
// A card saved straight from Instagram may have no name yet; it shows a placeholder until one is typed.
var NONAME = "（なまえはあとで）";
function isInsta(u) {
  return /^https?:\/\/([\w-]+\.)?(instagram\.com|instagr\.am)\//i.test(String(u || ""));
}
function noName(it) {
  return it.title === NONAME;
}
function hasMap(it) {
  return !!it.url || !noName(it);
}
function findUrl(it) {
  return (
    it.url ||
    (!hasMap(it) && it.insta) ||
    (it.kind === "do" ? "https://www.google.com/search?q=" + encodeURIComponent(it.title) : mapSearch(it.title))
  );
}
function findLabel(it) {
  return it.url
    ? "リンクをひらく"
    : !hasMap(it) && it.insta
      ? "Instagramでみる"
      : it.kind === "do"
        ? "しらべる"
        : "地図でさがす";
}
function saveCache() {
  try {
    localStorage.setItem("futari-cache", JSON.stringify(items));
  } catch (e) {}
}
function patchLocal(id, p) {
  var i = items.findIndex(function (x) {
    return x.id === id;
  });
  if (i < 0) return null;
  var old = items[i];
  items[i] = normalize(id, Object.assign({}, old, p));
  return old;
}
function newId() {
  return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
// ---- outbox: every change is kept on the device until the server has it ----
function loadOutbox() {
  try {
    var o = JSON.parse(localStorage.getItem("futari-outbox") || "[]");
    if (Array.isArray(o))
      outbox = o.filter(function (op) {
        return op && op.fn;
      });
  } catch (e) {}
}
function saveOutbox() {
  try {
    localStorage.setItem("futari-outbox", JSON.stringify(outbox));
  } catch (e) {}
}
function enqueue(op) {
  outbox.push(op);
  saveOutbox();
  writeSeq++;
  pump();
}
async function pump() {
  if (locked || sending || !outbox.length) return;
  sending = true;
  clearTimeout(retryTimer);
  while (outbox.length) {
    var op = outbox[0];
    try {
      await api(op.fn, op.arg);
    } catch (e) {
      var msg = String((e && e.message) || e);
      if (authFail(e)) {
        stuck = true;
        break;
      }
      if (!/not found|title required|bad request|full/.test(msg)) {
        stuck = true;
        break;
      }
      toast("保存できなかった変更が1件ありました");
    }
    outbox.shift();
    saveOutbox();
    writeSeq++;
  }
  sending = false;
  if (outbox.length) {
    retryTimer = setTimeout(pump, 15000);
    notice("未送信の変更が " + outbox.length + " 件あります。つながると自動で送ります。");
    render();
  } else {
    stuck = false;
    notice("");
    render();
    refresh();
  }
}
// ---- password gate: the server checks it on every call; this screen only collects it ----
function showLock(msg) {
  locked = true;
  $("lock").hidden = false;
  $("lock-err").textContent = msg || "";
  try {
    $("lock-pass").focus();
  } catch (e) {}
}
function authFail(e) {
  var m = String((e && e.message) || e);
  if (!/bad pass|locked/.test(m)) return false;
  if (/bad pass/.test(m)) {
    pass = "";
    try {
      localStorage.removeItem("futari-pass");
      localStorage.removeItem("futari-cache");
      localStorage.removeItem("futari-gacha");
    } catch (err) {}
    G = null;
    items = [];
    loaded = false;
    render();
  }
  showLock(
    /locked/.test(m)
      ? "まちがいが続いたため、しばらく開けません。10分ほど待ってください。"
      : "パスワードを入れてください。"
  );
  return true;
}
async function tryUnlock(ev) {
  ev.preventDefault();
  var p = $("lock-pass").value.trim();
  if (!p) return;
  var prev = pass;
  pass = p;
  $("lock-btn").disabled = true;
  $("lock-err").textContent = "";
  try {
    await api("checkPass");
    try {
      localStorage.setItem("futari-pass", pass);
    } catch (e) {}
    locked = false;
    $("lock").hidden = true;
    $("lock-pass").value = "";
    sync();
    gLoad();
    consumeShared();
  } catch (e) {
    pass = prev;
    var m = String((e && e.message) || e);
    $("lock-err").textContent = /bad pass/.test(m)
      ? "パスワードがちがいます。"
      : /locked/.test(m)
        ? "まちがいが続いたため、しばらく開けません。10分ほど待ってください。"
        : "通信できませんでした。電波を確認してください。";
  }
  $("lock-btn").disabled = false;
}
