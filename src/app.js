
(function () {
"use strict";
var PRESETS = {
food: ["カフェ", "ラーメン", "寿司", "焼肉", "居酒屋", "スイーツ"],
place: ["旅行", "温泉", "公園", "イベント", "兵庫", "沖縄"],
do: ["映画", "ライブ", "アウトドア", "スポーツ", "体験", "おうち"]
};
var KIND_LABEL = { place: "場所", food: "ごはん", do: "やりたいこと" };
var SAMPLES = [
{ kind: "food", title: "駅前の喫茶店のプリン", tags: ["カフェ", "スイーツ"], memo: "かためのプリンが食べたい", done: false },
{ kind: "place", title: "紅葉の見える温泉", tags: ["温泉", "旅行"], memo: "", done: true, rating: 5, comment: "露天風呂がよかった。また行きたい" }
];
var $ = function (id) { return document.getElementById(id); };
var writeSeq = 0;
var items = [];
var loaded = false;
var readOnly = false;
var filter = { kind: "all", status: "todo", tag: null };
var justDone = null;
var form = { id: null, kind: "food", tags: [], extraTags: [] };
var review = { id: null, rating: 0 };
var delArmed = false;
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
if (attrs) Object.keys(attrs).forEach(function (k) {
if (k === "class") n.className = attrs[k];
else if (k === "text") n.textContent = attrs[k];
else if (k === "on") Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); });
else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
});
(kids || []).forEach(function (c) { if (c) n.appendChild(c); });
return n;
}
function svg(markup) {
var t = document.createElement("template");
t.innerHTML = markup;
return t.content.firstChild;
}
// Small line icons share one look (class "ic"): same stroke, round ends, sized by the button they sit in.
function ic(d, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
var ICON_PLUS = ic('<path d="M12 5v14M5 12h14"/>');
var ICON_CAM = ic('<path d="M8.6 6.5l1.2-2h4.4l1.2 2"/><rect x="3.5" y="6.5" width="17" height="13" rx="3.5"/><circle cx="12" cy="13" r="3.3"/>');
var ICON_HEART_S = ic('<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>', 'in fill');
var ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
var ICON_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>';
function safeUrl(u) {
if (typeof u !== "string") return "";
u = u.trim();
if (!u) return "";
if (!/^https?:\/\//i.test(u)) u = "https://" + u;
try {
var p = new URL(u);
return (p.protocol === "http:" || p.protocol === "https:") && p.hostname.indexOf(".") > 0 ? p.href : "";
} catch (e) { return ""; }
}
// Google Maps links of the form /maps/place/<name>/ carry the name: use it to fill the name field.
function nameFromUrl(u) {
try {
var m = new URL(u).pathname.match(/\/maps\/place\/([^/]+)/);
return m ? decodeURIComponent(m[1].replace(/\+/g, " ")).slice(0, 80) : "";
} catch (e) { return ""; }
}
function str(v, max) { return typeof v === "string" ? v.slice(0, max) : ""; }
function normalize(id, d) {
d = d || {};
return {
id: id,
title: str(d.title, 80) || "（なまえなし）",
url: safeUrl(d.url),
insta: safeUrl(d.insta),
imgs: Array.isArray(d.imgs) ? d.imgs.filter(function (m) { return m && typeof m.id === "string" && m.id; }).slice(0, 4).map(function (m) { return { id: m.id, w: Number(m.w) || 0, h: Number(m.h) || 0 }; }) : [],
kind: d.kind === "place" || d.kind === "do" ? d.kind : "food",
tags: Array.isArray(d.tags) ? d.tags.filter(function (t) { return typeof t === "string" && t; }).slice(0, 12).map(function (t) { return t.slice(0, 12); }) : [],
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
want: Array.isArray(d.want) ? d.want.filter(function (n, i, a) { return typeof n === "string" && n && a.indexOf(n) === i; }).slice(0, 4).map(function (n) { return n.slice(0, 10); }) : [],
doneBy: str(d.doneBy, 10),
reviewBy: str(d.reviewBy, 10),
reviewAt: typeof d.reviewAt === "number" ? d.reviewAt : 0
};
}
var ICON_HEART = '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';
// ---- what the other person did since this device last looked ----
var tipSeen = false;
try { tipSeen = localStorage.getItem("futari-tip") === "1"; } catch (e) {}
var seenAt = 0, hiddenAt = 0, newOnly = false, newsOff = false;
try { seenAt = Number(localStorage.getItem("futari-seen")) || 0; } catch (e) {}
function markSeen() { hiddenAt = Date.now(); try { localStorage.setItem("futari-seen", String(hiddenAt)); } catch (e) {} }
if (!seenAt) { markSeen(); seenAt = hiddenAt; }
function newsOf(it) {
var me = myName(), out = [];
if (it.createdAt > seenAt && it.by !== me) out.push("add");
if (it.done && it.doneAt > seenAt && it.doneBy && it.doneBy !== me) out.push("done");
if (it.reviewAt > seenAt && it.reviewBy && it.reviewBy !== me) out.push("review");
return out;
}
function bothWant(it) { return it.want.length >= 2; }
// ---- the day we plan to go: whole days from today, by the phone's own calendar ----
function planDate(it) { var a = it.plan.split("-"); return new Date(+a[0], +a[1] - 1, +a[2]); }
function planDays(it) {
if (!it.plan || it.done) return null;
var n = new Date();
return Math.round((planDate(it).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 864e5);
}
function planDay(it) { var d = planDate(it); return (d.getMonth() + 1) + "/" + d.getDate() + "（" + "日月火水木金土".charAt(d.getDay()) + "）" + (it.planTime ? " " + it.planTime : ""); }
// Plans in the order they happen: by day, then by time; a plan with no time comes after the timed ones of its day.
function planCmp(a, b) { return a.plan < b.plan ? -1 : a.plan > b.plan ? 1 : (a.planTime || "99") < (b.planTime || "99") ? -1 : (a.planTime || "99") > (b.planTime || "99") ? 1 : 0; }
function planLabel(it) {
var n = planDays(it);
if (n === null) return "";
return planDay(it) + (n === 0 ? " 今日！" : n > 0 ? " あと" + n + "日" : " すぎました");
}
// The day we went is a calendar day of its own (doneOn): the planned day when there was one, and it can be corrected.
// doneAt stays the moment the button was pressed, which is what news is measured by.
function wentAt(it) {
if (it.doneOn) return new Date(Number(it.doneOn.slice(0, 4)), Number(it.doneOn.slice(5, 7)) - 1, Number(it.doneOn.slice(8, 10)), 12).getTime();
return it.doneAt || 0;
}
function md(ts) { var d = new Date(ts); return (d.getMonth() + 1) + "/" + d.getDate(); }
var toastTimer = 0;
function toast(msg, undo) {
var t = $("toast");
t.textContent = msg;
if (undo) t.appendChild(el("button", { type: "button", class: "undo", text: "取り消す", on: { click: function () { t.hidden = true; undo(); } } }));
t.hidden = false;
clearTimeout(toastTimer);
toastTimer = setTimeout(function () { t.hidden = true; }, undo ? 6000 : 3200);
}
function notice(msg) { var n = $("notice"); n.textContent = msg || ""; n.hidden = !msg; }
function remember() {
try { localStorage.setItem("futari-filter", JSON.stringify(filter)); } catch (e) {}
}
function recall() {
try { var vw = localStorage.getItem("futari-view"); if (vw === "grid" || vw === "list") view = vw; } catch (e) {}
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
var API_URL = "https://script.google.com/macros/s/AKfycbyiu7Di5Y04PRAWEEppabFs_GT5WV_mu5FAg64jsf3dQu2AH5he-TikPzeIwz2kmlb3/exec";
var gas = true;
function api(name, arg) {
return new Promise(function (res, rej) {
var over = false;
function fail(e) { if (!over) { over = true; clearTimeout(timer); rej(e); } }
var timer = setTimeout(function () { fail(new Error("timeout")); }, 30000);
fetch(API_URL, {
method: "POST", credentials: "omit", redirect: "follow",
headers: { "Content-Type": "text/plain;charset=utf-8" },
body: JSON.stringify({ fn: name, arg: arg === undefined ? null : arg, pass: pass })
}).then(function (r) {
if (!r.ok) throw new Error("http " + r.status);
return r.json();
}).then(function (j) {
if (over) return;
if (!j || !j.ok) { fail(new Error((j && j.error) || "server")); return; }
over = true; clearTimeout(timer); res(j.result);
}).catch(fail);
});
}
function setReadOnly() {
readOnly = true;
$("add-btn").hidden = true;
render();
}
function unsent(it) { return outbox.some(function (op) { return op.arg === it.id || (op.arg && op.arg.id === it.id); }); }
function mapSearch(name) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(name); }
// A card can carry two links: where it is (a map or the place's own page) and where it was found (Instagram).
// A card saved straight from Instagram may have no name yet; it shows a placeholder until one is typed.
var NONAME = "（なまえはあとで）";
function isInsta(u) { return /^https?:\/\/([\w-]+\.)?(instagram\.com|instagr\.am)\//i.test(String(u || "")); }
function noName(it) { return it.title === NONAME; }
function hasMap(it) { return !!it.url || !noName(it); }
function findUrl(it) { return it.url || (!hasMap(it) && it.insta) || (it.kind === "do" ? "https://www.google.com/search?q=" + encodeURIComponent(it.title) : mapSearch(it.title)); }
function findLabel(it) { return it.url ? "リンクをひらく" : !hasMap(it) && it.insta ? "Instagramでみる" : it.kind === "do" ? "しらべる" : "地図でさがす"; }
function saveCache() {
try { localStorage.setItem("futari-cache", JSON.stringify(items)); } catch (e) {}
}
function patchLocal(id, p) {
var i = items.findIndex(function (x) { return x.id === id; });
if (i < 0) return null;
var old = items[i];
items[i] = normalize(id, Object.assign({}, old, p));
return old;
}
function newId() { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
// ---- outbox: every change is kept on the device until the server has it ----
function loadOutbox() {
try { var o = JSON.parse(localStorage.getItem("futari-outbox") || "[]"); if (Array.isArray(o)) outbox = o.filter(function (op) { return op && op.fn; }); } catch (e) {}
}
function saveOutbox() { try { localStorage.setItem("futari-outbox", JSON.stringify(outbox)); } catch (e) {} }
function enqueue(op) { outbox.push(op); saveOutbox(); writeSeq++; pump(); }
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
if (authFail(e)) { stuck = true; break; }
if (!/not found|title required|bad request|full/.test(msg)) { stuck = true; break; }
toast("保存できなかった変更が1件ありました");
}
outbox.shift(); saveOutbox(); writeSeq++;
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
try { $("lock-pass").focus(); } catch (e) {}
}
function authFail(e) {
var m = String((e && e.message) || e);
if (!/bad pass|locked/.test(m)) return false;
if (/bad pass/.test(m)) {
pass = "";
try { localStorage.removeItem("futari-pass"); localStorage.removeItem("futari-cache"); localStorage.removeItem("futari-gacha"); } catch (err) {}
G = null;
items = []; loaded = false; render();
}
showLock(/locked/.test(m) ? "まちがいが続いたため、しばらく開けません。10分ほど待ってください。" : "パスワードを入れてください。");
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
try { localStorage.setItem("futari-pass", pass); } catch (e) {}
locked = false;
$("lock").hidden = true;
$("lock-pass").value = "";
sync();
gLoad();
consumeShared();
} catch (e) {
pass = prev;
var m = String((e && e.message) || e);
$("lock-err").textContent = /bad pass/.test(m) ? "パスワードがちがいます。" : /locked/.test(m) ? "まちがいが続いたため、しばらく開けません。10分ほど待ってください。" : "通信できませんでした。電波を確認してください。";
}
$("lock-btn").disabled = false;
}
// ---- rendering ----
function setSeg(id, v) {
Array.prototype.forEach.call($(id).querySelectorAll("button"), function (b) {
b.setAttribute("aria-pressed", b.dataset.v === v ? "true" : "false");
});
}
// Search ignores letter width, case and hiragana/katakana, so "すし" finds "スシ" and "ＳＵＳＨＩ" finds "sushi".
function fold(s) {
s = String(s || "");
try { s = s.normalize("NFKC"); } catch (e) {}
return s.toLowerCase().replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 96); });
}
function queryWords() { return fold($("q").value).split(/\s+/).filter(Boolean); }
// Common words whose kanji people type in kana when searching. Names outside this list use the card's own reading field.
var READ = ("寿司:すし,鮨:すし,焼肉:やきにく,焼鳥:やきとり,焼き鳥:やきとり,居酒屋:いざかや,食堂:しょくどう,定食:ていしょく,蕎麦:そば,饂飩:うどん,鰻:うなぎ,餃子:ぎょうざ,中華:ちゅうか,和食:わしょく,洋食:ようしょく,韓国:かんこく,天ぷら:てんぷら,天麩羅:てんぷら,鍋:なべ,丼:どん,肉:にく,魚:さかな,海鮮:かいせん,牡蠣:かき,蟹:かに,鉄板:てっぱん,串:くし,酒:さけ,珈琲:こーひー,喫茶:きっさ,茶:ちゃ,抹茶:まっちゃ,甘味:かんみ,菓子:かし,氷:こおり,苺:いちご,桃:もも,朝食:ちょうしょく,朝:あさ,昼:ひる,夜:よる,"
+ "温泉:おんせん,銭湯:せんとう,水族館:すいぞくかん,動物園:どうぶつえん,美術館:びじゅつかん,博物館:はくぶつかん,科学館:かがくかん,遊園地:ゆうえんち,映画:えいが,公園:こうえん,庭園:ていえん,神社:じんじゃ,神宮:じんぐう,寺:てら,城:しろ,海:うみ,山:やま,川:かわ,湖:みずうみ,島:しま,滝:たき,森:もり,花:はな,花火:はなび,桜:さくら,紅葉:もみじ,夜景:やけい,星:ほし,雪:ゆき,祭:まつり,旅行:りょこう,旅館:りょかん,宿:やど,牧場:ぼくじょう,市場:いちば,商店街:しょうてんがい,展望:てんぼう,灯台:とうだい,橋:はし,港:みなと,駅:えき,体験:たいけん,教室:きょうしつ,陶芸:とうげい,記念日:きねんび,誕生日:たんじょうび,"
+ "東京:とうきょう,大阪:おおさか,京都:きょうと,神戸:こうべ,兵庫:ひょうご,奈良:なら,沖縄:おきなわ,北海道:ほっかいどう,札幌:さっぽろ,福岡:ふくおか,博多:はかた,名古屋:なごや,横浜:よこはま,鎌倉:かまくら,箱根:はこね,熱海:あたみ,伊豆:いず,日光:にっこう,軽井沢:かるいざわ,金沢:かなざわ,広島:ひろしま,仙台:せんだい,長野:ながの,千葉:ちば,埼玉:さいたま,神奈川:かながわ,静岡:しずおか,淡路:あわじ,姫路:ひめじ,渋谷:しぶや,新宿:しんじゅく,銀座:ぎんざ,浅草:あさくさ,梅田:うめだ,難波:なんば,三宮:さんのみや")
.split(",").map(function (s) { return s.split(":"); });
function readings(s) {
var out = "";
READ.forEach(function (p) { if (s.indexOf(p[0]) >= 0) out += " " + p[1]; });
return out;
}
function matches(it, words) {
var text = [it.title, it.memo, it.tags.join(" "), it.comment, it.by, KIND_LABEL[it.kind], it.yomi].join("\n");
var hay = fold(text + readings(text));
return words.every(function (w) { return hay.indexOf(w) >= 0; });
}
function visibleItems() {
var words = queryWords();
return items.filter(function (it) {
if (words.length) return matches(it, words);
if (newOnly) return newsOf(it).length > 0;
if (filter.kind !== "all" && it.kind !== filter.kind) return false;
if (filter.status === "todo" && it.done) return false;
if (filter.status === "done" && !it.done) return false;
if (filter.tag && it.tags.indexOf(filter.tag) < 0) return false;
if (bothOnly && !(bothWant(it) && !it.done)) return false;
return true;
}).sort(function (a, b) {
var pa = planDays(a), pb = planDays(b), ua = pa !== null && pa >= 0, ub = pb !== null && pb >= 0;
if (ua !== ub) return ua ? -1 : 1;
if (ua && pa !== pb) return pa - pb;
var wa = !a.done && bothWant(a), wb = !b.done && bothWant(b);
if (wa !== wb) return wa ? -1 : 1;
if (sortBy === "old") return a.createdAt - b.createdAt;
if (sortBy === "rating") return (b.rating - a.rating) || (wentAt(b) - wentAt(a)) || (b.createdAt - a.createdAt);
if (a.done !== b.done) return a.done ? 1 : -1;
return a.done ? wentAt(b) - wentAt(a) : b.createdAt - a.createdAt;
});
}
function usedTags() {
var seen = [];
items.forEach(function (it) {
if (filter.kind !== "all" && it.kind !== filter.kind) return;
it.tags.forEach(function (t) { if (seen.indexOf(t) < 0) seen.push(t); });
});
return seen;
}
function starsNode(n) {
var s = el("div", { class: "stars", "aria-label": "星" + n + "つ" });
s.appendChild(document.createTextNode("★".repeat(n)));
if (n < 5) s.appendChild(el("span", { class: "off", text: "★".repeat(5 - n) }));
return s;
}
function cardNode(it, sample) {
var both = !sample && !it.done && bothWant(it);
var fresh = !sample && it.id && !shown[it.id];
if (!sample && it.id) shown[it.id] = 1;
var card = el("article", { class: "card" + (it.done ? " done" : "") + (sample ? " sample" : "") + (both ? " both" : "") + (fresh && shownReady ? " enter" : "") + (it.id && it.id === justDone ? " just-done" : "") + (it.id && it.id === flashId && Date.now() < flashUntil ? " flash" : "") });
if (sample) card.appendChild(el("div", { class: "sample-label", text: "サンプル（追加すると消えます）" }));
var check = el("button", {
type: "button", class: "check",
"aria-label": it.done ? "感想を書きなおす" : "行った！にする",
disabled: sample || readOnly,
on: sample ? {} : { click: function () { onCheck(it); } }
}, [svg(ICON_CHECK)]);
card.appendChild(check);
var body = el("div", { class: "body" });
var kind = el("div", { class: "kind " + it.kind }, [el("i")]);
kind.appendChild(el("span", { class: "kl", text: KIND_LABEL[it.kind] }));
if (!sample) {
var nw = newsOf(it);
if (nw.length) kind.appendChild(el("span", { class: "nb", text: nw[0] === "add" ? "NEW" : nw[0] === "done" ? (it.kind === "do" ? "やった" : "行った") : "感想" }));
var pn = planDays(it);
if (pn !== null) kind.appendChild(el("span", { class: "pl" + (pn < 0 ? " past" : pn <= 3 ? " soon" : ""), text: planLabel(it) }));
}
body.appendChild(kind);
body.appendChild(el("h3", { class: "title" + (noName(it) ? " noname" : ""), text: it.title }));
if (it.memo) body.appendChild(el("p", { class: "memo", text: it.memo }));
if (it.tags.length) body.appendChild(el("div", { class: "ctags" }, it.tags.map(function (t) { return el("span", { text: t }); })));
var byParts = [];
if (it.by) byParts.push(el("span", { text: it.by + " が追加" }));
if (!sample && !it.done && it.want.length) byParts.push(el("span", { class: "w" }, [svg(ICON_HEART_S), document.createTextNode(both ? "ふたりとも" : it.want.join("・"))]));
if (!sample && it.imgs.length) byParts.push(el("span", { text: "画像" + it.imgs.length }));
if (byParts.length) body.appendChild(el("div", { class: "by" }, byParts));
if (!sample && unsent(it)) body.appendChild(el("div", { class: "by", text: stuck ? "未送信（つながると自動で送ります）" : "保存中…" }));
card.appendChild(body);
if (it.done) {
card.appendChild(el("div", { class: "stamp", text: it.kind === "do" ? "やった！" : "行った！", "aria-hidden": "true" }));
if (it.rating || it.comment || it.doneAt) {
var rv = el("div", { class: "review" });
if (it.rating) rv.appendChild(starsNode(it.rating));
if (it.comment) rv.appendChild(el("p", { text: it.comment }));
if (it.doneAt) rv.appendChild(el("small", { text: md(wentAt(it)) + (it.kind === "do" ? " にやった" : " に行った") }));
card.appendChild(rv);
}
}
// One column of round buttons on the right; everything else lives in the detail sheet.
var side = el("div", { class: "side" });
var actions = el("div", { class: "actions" });
if (!sample) {
if (hasMap(it)) actions.appendChild(el("a", { class: "link", href: findUrl(it), target: "_blank", rel: "noopener noreferrer", "aria-label": findLabel(it) }, [svg(ICON_PIN)]));
if (it.insta) actions.appendChild(el("a", { class: "link insta", href: it.insta, target: "_blank", rel: "noopener noreferrer", "aria-label": "Instagramでみる" }, [svg(ICON_CAM)]));
}
if (!sample && !it.done && (!readOnly || it.want.length)) {
var mine = it.want.indexOf(myName()) >= 0;
var wt = el("button", {
type: "button", class: "want-tile" + (both ? " both" : it.want.length ? " some" : "") + (it.id === popId ? " pop" : ""), "aria-pressed": mine ? "true" : "false", disabled: readOnly,
"aria-label": (mine ? "行きたい！をはずす" : "行きたい！をつける") + (it.want.length ? "（" + it.want.join("・") + "）" : ""),
on: { click: function () { toggleWant(it); } }
}, [svg(ICON_HEART)]);
if (both) wt.appendChild(el("b", { text: "2" }));
side.appendChild(wt);
}
if (actions.childNodes.length) side.appendChild(actions);
if (side.childNodes.length) card.appendChild(side);
if (!sample) {
card.classList.add("tap");
card.addEventListener("click", function (e) { if (Date.now() - swiped > 400 && !e.target.closest("button, a")) openDetail(it); });
if (!readOnly) addSwipe(card, it);
}
return card;
}
function render() {
netShow();
$("trash-open").textContent = "ごみ箱（" + trash.length + "）";
$("n-todo").textContent = items.filter(function (i) { return !i.done; }).length;
$("n-done").textContent = items.filter(function (i) { return i.done; }).length;
setSeg("f-kind", filter.kind);
setSeg("f-status", filter.status);
setSeg("f-view", view);
var counts = {};
items.forEach(function (it) {
if (filter.kind !== "all" && it.kind !== filter.kind) return;
if (filter.status === "todo" && it.done) return;
if (filter.status === "done" && !it.done) return;
it.tags.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
});
var tags = usedTags();
if (filter.kind !== "all") PRESETS[filter.kind].forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); });
tags.sort(function (a, b) { return (counts[b] || 0) - (counts[a] || 0); });
if (filter.tag && tags.indexOf(filter.tag) < 0) filter.tag = null;
var tagRow = $("f-tags"), bothBox = $("f-both");
tagRow.textContent = ""; bothBox.textContent = "";
// The second row is only about state (to go / went / both want). Tags live behind one button that says which is chosen.
var tb = $("f-tag-btn");
tb.hidden = !tags.length;
tb.textContent = filter.tag ? "#" + filter.tag : "タグ";
tb.setAttribute("aria-pressed", filter.tag ? "true" : "false");
$("f-tag-clear").hidden = !filter.tag;
var nBoth = items.filter(function (it) { return !it.done && bothWant(it); }).length;
if (!nBoth) bothOnly = false;
if (nBoth) bothBox.appendChild(el("button", {
type: "button", class: "chip", "aria-pressed": bothOnly ? "true" : "false",
on: { click: function () { bothOnly = !bothOnly; render(); } }
}, [svg(ICON_HEART_S), document.createTextNode("ふたりとも " + nBoth)]));
tags.forEach(function (t) {
tagRow.appendChild(el("button", {
type: "button", class: "chip" + (counts[t] ? "" : " zero"), text: counts[t] ? t + " " + counts[t] : t, "aria-pressed": filter.tag === t ? "true" : "false",
on: { click: function () { filter.tag = filter.tag === t ? null : t; render(); if (!$("tag-view").hidden) closeSheet(); } }
}));
});
var nAdd = 0, nDone = 0, nRev = 0, who = [];
if (loaded) items.forEach(function (it) {
var nw = newsOf(it);
if (!nw.length) return;
if (nw.indexOf("add") >= 0) { nAdd++; if (it.by && who.indexOf(it.by) < 0) who.push(it.by); }
if (nw.indexOf("done") >= 0) { nDone++; if (who.indexOf(it.doneBy) < 0) who.push(it.doneBy); }
if (nw.indexOf("review") >= 0) { nRev++; if (who.indexOf(it.reviewBy) < 0) who.push(it.reviewBy); }
});
if (!(nAdd + nDone + nRev)) newOnly = false;
var parts = [];
if (nAdd) parts.push("追加 " + nAdd + "件");
if (nDone) parts.push("行った " + nDone + "件");
if (nRev) parts.push("感想 " + nRev + "件");
$("news").hidden = !parts.length || (newsOff && !newOnly);
$("news-text").textContent = newOnly ? "新着だけ表示しています" : (who.length ? who.join("・") + " から：" : "新着：") + parts.join("・");
$("news-act").textContent = newOnly ? "もどす" : "見る";
var list = $("list");
list.className = view === "grid" ? "list grid" : "list";
list.textContent = "";
if (!loaded) { for (var sk = 0; sk < 3; sk++) list.appendChild(el("div", { class: "skel" })); renderPages(); return; }
renderPages();
if (!items.length) {
SAMPLES.forEach(function (s) {
if (filter.kind !== "all" && s.kind !== filter.kind) return;
list.appendChild(cardNode(normalize(null, s), true));
});
var e0 = el("p", { class: "empty" }, [el("b", { text: "まだ何も入っていません" })]);
e0.appendChild(document.createTextNode(readOnly ? "追加されるとここに並びます。" : "下のボタンから、最初のひとつを入れてみてください。"));
list.appendChild(e0);
return;
}
var vis = visibleItems();
var searching = queryWords().length > 0;
$("q-info").hidden = !searching;
$("tip").hidden = tipSeen || readOnly || !loaded || !items.length || searching;
$("q-info").textContent = searching ? "ぜんぶの中から " + vis.length + "件（行ったものも含む）" : "";
if (!vis.length) {
var e1 = el("p", { class: "empty" }, [el("b", { text: searching ? "見つかりませんでした" : "ここには何もありません" })]);
e1.appendChild(document.createTextNode(searching ? "ことばを短くするか、別のことばで試してみてください。" : "上のボタンでしぼりこみを変えてみてください。"));
list.appendChild(e1);
return;
}
vis.forEach(function (it) { list.appendChild(cardNode(it, false)); });
justDone = null; popId = null; shownReady = true;
}
// ---- sheet ----
function openSheet(which, title) {
$("item-form").hidden = which !== "item";
$("review-form").hidden = which !== "review";
$("pick-view").hidden = which !== "pick";
$("who-view").hidden = which !== "who";
$("detail-view").hidden = which !== "detail";
$("trash-view").hidden = which !== "trash";
$("opt-view").hidden = which !== "opt";
$("info-view").hidden = which !== "info";
$("day-view").hidden = which !== "day";
$("feed-view").hidden = which !== "feed";
$("move-view").hidden = which !== "move";
$("tag-view").hidden = which !== "tag";
$("ann-view").hidden = which !== "ann";
$("sheet-title").textContent = title;
$("backdrop").hidden = false;

}
function closeSheet() { if (!$("backdrop").hidden) draftKeep(); $("backdrop").hidden = true; titleSeq++; sheetRest(); }
// The sheet comes up from the bottom, so it also goes back down: drag it down from its top and let go.
// A short or slow drag springs back; closing this way does what the close button does.
var drag = null;
function sheetRest() { var s = $("sheet").style; s.transition = ""; s.transform = ""; s.animation = ""; drag = null; }
function sheetDismiss() { if (!(!$("item-form").hidden && backToDetail())) closeSheet(); }
$("sheet").addEventListener("touchstart", function (e) {
drag = e.touches.length === 1 && ($("sheet").scrollTop || 0) <= 0 ? { y: e.touches[0].clientY, t: Date.now(), d: 0, on: false } : null;
}, { passive: true });
$("sheet").addEventListener("touchmove", function (e) {
if (!drag) return;
var d = e.touches[0].clientY - drag.y;
if (!drag.on) {
if (d < 8) { if (d < -8) drag = null; return; }
drag.on = true;
$("sheet").style.animation = "none"; $("sheet").style.transition = "none";
}
drag.d = Math.max(0, d);
$("sheet").style.transform = "translateY(" + drag.d + "px)";
if (e.cancelable) e.preventDefault();
}, { passive: false });
function sheetDrop() {
if (!drag || !drag.on) { drag = null; return; }
var fast = drag.d > 40 && drag.d / Math.max(1, Date.now() - drag.t) > 0.6, go = drag.d > 110 || fast;
drag = null;
$("sheet").style.transition = "transform .18s ease-out";
$("sheet").style.transform = go ? "translateY(100%)" : "";
if (go) setTimeout(function () { if (!$("backdrop").hidden) sheetDismiss(); sheetRest(); }, 170);
}
$("sheet").addEventListener("touchend", sheetDrop);
$("sheet").addEventListener("touchcancel", sheetDrop);
function renderFormTags() {
var box = $("i-tags");
box.textContent = "";
$("i-sum").textContent = KIND_LABEL[form.kind] + (form.tags.length ? "・" + form.tags.join("・") : "") + " で登録します";
var pool = PRESETS[form.kind].slice();
items.forEach(function (it) {
if (it.kind === form.kind) it.tags.forEach(function (t) { if (pool.indexOf(t) < 0) pool.push(t); });
});
form.extraTags.concat(form.tags).forEach(function (t) { if (pool.indexOf(t) < 0) pool.push(t); });
pool.forEach(function (t) {
box.appendChild(el("button", {
type: "button", class: "chip", text: t, "aria-pressed": form.tags.indexOf(t) >= 0 ? "true" : "false",
on: { click: function () {
var i = form.tags.indexOf(t);
form.auto = false;
if (i >= 0) form.tags.splice(i, 1); else if (form.tags.length < 12) form.tags.push(t);
renderFormTags();
} }
}));
});
}
// Editing reached from the detail sheet goes back to it afterwards, so "back" always means one step.
var returnTo = null;
function backToDetail() {
var id = returnTo; returnTo = null;
var it = id && items.find(function (x) { return x.id === id; });
if (!it) return false;
openDetail(it);
return true;
}
// A new card that was closed half-written is kept on this phone and offered back the next time the form opens.
function draftRead() { try { return JSON.parse(localStorage.getItem("futari-draft") || "null"); } catch (e) { return null; } }
function draftClear() { try { localStorage.removeItem("futari-draft"); } catch (e) {} }
function draftKeep() {
if (form.id || form.saved || $("item-form").hidden) return;
var d = { url: $("i-url").value.trim(), insta: $("i-insta").value.trim(), title: $("i-title").value.trim(), memo: $("i-memo").value.trim(), yomi: $("i-yomi").value.trim(), kind: form.kind, tags: form.tags.slice(), extraTags: form.extraTags.slice() };
if (!(d.url || d.insta || d.title || d.memo || d.yomi || d.tags.length)) { draftClear(); return; }
try { localStorage.setItem("futari-draft", JSON.stringify(d)); } catch (e) {}
}
function draftFill(d) {
$("i-url").value = d.url || ""; $("i-insta").value = d.insta || ""; $("i-title").value = d.title || ""; $("i-memo").value = d.memo || ""; $("i-yomi").value = d.yomi || "";
form.kind = d.kind || form.kind; form.tags = (d.tags || []).slice(0, 12); form.extraTags = (d.extraTags || []).slice(0, 12);
$("i-maps").hidden = !!d.url;
setMore(!!(d.insta || d.memo || d.yomi || form.tags.length));
setSeg("i-kind", form.kind); renderFormTags();
}
function openForm(it, blank) {
returnTo = null;
form.saved = false;
form.id = it ? it.id : null;
form.kind = it ? it.kind : (filter.kind === "all" ? "food" : filter.kind);
form.tags = it ? it.tags.slice() : [];
form.extraTags = [];
delArmed = false;
$("i-url").value = it ? it.url : "";
$("i-insta").value = it ? it.insta : "";
$("i-maps").hidden = !!(it && it.url); $("i-maps-hint").hidden = !!it;
$("i-title").value = it && !noName(it) ? it.title : "";
$("i-memo").value = it ? it.memo : "";
$("i-yomi").value = it ? it.yomi : "";
$("i-newtag").value = "";
$("i-by").value = it ? it.by : myName();
form.auto = false;
setMore(!!it);
$("f-by").hidden = !it && !!myName();
$("i-hint").textContent = "";
$("i-err").textContent = "";
$("i-save").textContent = it ? "変更をのこす" : "リストに入れる";
$("i-sub").hidden = !it;
$("i-undo").hidden = !(it && it.done);
$("i-del").textContent = "このカードを消す";
setSeg("i-kind", form.kind);
renderFormTags();
openSheet("item", it ? "カードをなおす" : "追加");
var d = !it && !blank ? draftRead() : null;
if (d) {
draftFill(d);
toast("書きかけを戻しました", function () { draftClear(); if (!$("item-form").hidden && !form.id) openForm(null, true); });
}
}
function addNewTag() {
var v = $("i-newtag").value.trim().slice(0, 12);
if (!v) return;
if (form.extraTags.indexOf(v) < 0) form.extraTags.push(v);
if (form.tags.indexOf(v) < 0 && form.tags.length < 12) form.tags.push(v);
$("i-newtag").value = "";
renderFormTags();
}
function setStars(n) {
review.rating = n;
Array.prototype.forEach.call($("r-stars").querySelectorAll("button"), function (b) {
b.classList.toggle("on", Number(b.dataset.n) <= n);
});
}
function openReview(it) {
review.id = it.id;
setStars(it.rating);
$("r-comment").value = it.comment;
$("r-err").textContent = "";
openSheet("review", "「" + it.title + "」の感想");
}
// ---- actions (shown at once, sent in the background, kept and retried if the connection drops) ----
// The card just added glows for a moment, even if the list is redrawn when the server answers.
var flashId = null, flashUntil = 0;
function createLocal(data) {
var id = newId();
var full = Object.assign({ createdAt: Date.now() }, data);
items.push(normalize(id, full));
enqueue({ fn: "saveItem", arg: Object.assign({ id: id, create: true }, full) });
return id;
}
function toggleWant(it) {
if (readOnly) return;
var me = myName();
if (!me) {
toast("先に名前を決めてください");
if (G) openWho();
return;
}
var cur = items.find(function (x) { return x.id === it.id; }) || it;
var on = cur.want.indexOf(me) < 0;
var next = cur.want.filter(function (n) { return n !== me; });
if (on) next.push(me);
patchLocal(it.id, { want: next });
enqueue({ fn: "saveItem", arg: { id: it.id, wantSet: { name: me, on: on } } });
if (on) { popId = it.id; buzz(12); }
saveCache(); render();
if (detailOpen()) { renderDetail(); if (on) { $("d-want").className += " pop"; } }
if (on && next.length >= 2) { toast("ふたりとも行きたい！"); confetti(); buzz([10, 40, 18]); }
}
// ---- small pleasures: a tap you can feel, a burst when something good happens ----
var popId = null, shown = {}, shownReady = false, bothOnly = false;
function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
function confetti() {
if (!document.body) return;
var box = el("div", { class: "confetti", "aria-hidden": "true" }), colors = ["#FF7C9C", "#FFB57A", "#FFD76A", "#9ED3B7", "#BFA8E8"];
for (var i = 0; i < 26; i++) {
var p = el("i"), ang = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 170;
p.style.background = colors[i % colors.length];
p.style.setProperty("--x", Math.round(Math.cos(ang) * dist) + "px");
p.style.setProperty("--y", Math.round(Math.sin(ang) * dist - 60) + "px");
p.style.setProperty("--r", Math.round(Math.random() * 720 - 360) + "deg");
p.style.animationDelay = Math.round(Math.random() * 90) + "ms";
box.appendChild(p);
}
document.body.appendChild(box);
setTimeout(function () { try { box.remove(); } catch (e) {} }, 1500);
}
// ---- tabs: home / list / memories / gacha ----
var tab = "home", nextId = null;
var TABS = ["home", "list", "mem", "gacha"];
function setTab(t) {
if (TABS.indexOf(t) < 0) t = "home";
tab = t;
TABS.forEach(function (x) {
$("pg-" + x).hidden = x !== t;
if (x === t) $("t-" + x).setAttribute("aria-current", "page"); else $("t-" + x).removeAttribute("aria-current");
});
try { window.scrollTo(0, 0); } catch (e) {}
if (t === "gacha") gachaPage();
renderPages();
}
function goList(status, both) { filter.kind = "all"; filter.tag = null; filter.status = status; bothOnly = !!both; newOnly = false; $("q").value = ""; $("q-wrap").hidden = true; remember(); setTab("list"); render(); }
function renderPages() {
if (tab === "home") renderHome();
if (tab === "mem") { renderCal(); renderMem(); }
}
function renderHome() {
var me = myName(), d = new Date();
$("hm-hi").textContent = me ? "こんにちは、" + me + "さん" : "こんにちは";
var todo = items.filter(function (i) { return !i.done; }), done = items.filter(function (i) { return i.done; });
var fresh = loaded ? items.filter(function (it) { return newsOf(it).length; }) : [];
var asks = wishes(), gn = gNews(), newCount = fresh.length + wishNew() + gNewsNew();
$("hm-sub").textContent = (d.getMonth() + 1) + "月" + d.getDate() + "日（" + "日月火水木金土".charAt(d.getDay()) + "）" + (newCount ? "・あたらしいことが" + newCount + "件" : "");
var plans = todo.filter(function (it) { return planDays(it) !== null; }).sort(planCmp);
var coming = plans.filter(function (it) { return planDays(it) >= 0; }), missed = plans.filter(function (it) { return planDays(it) < 0; });
var nx = $("hm-next"), first = coming[0];
nx.hidden = !first;
if (first) {
var n0 = planDays(first);
nx.className = "next" + (n0 === 0 ? " today" : "");
$("hm-next-d").textContent = "つぎのおでかけ・" + planDay(first);
$("hm-next-m").textContent = first.planNote; $("hm-next-m").hidden = !first.planNote;
$("hm-next-t").textContent = first.title;
$("hm-next-u").textContent = n0 === 0 ? "" : "あと";
$("hm-next-n").textContent = n0 === 0 ? "今日！" : String(n0);
$("hm-next-v").textContent = n0 === 0 ? "" : "日";
nextId = first.id;
}
var hp = $("hm-plans"); hp.textContent = "";
coming.slice(1, 4).concat(missed.slice(-2)).forEach(function (it) {
var late = planDays(it) < 0;
var pp = el("p", { text: it.title });
pp.appendChild(el("small", { text: late ? planDay(it) + " の予定・もう行った？" : planLabel(it) }));
hp.appendChild(el("button", { type: "button", class: "nrow", on: { click: function () { openDetail(it); } } }, [el("span", { class: "av", text: late ? "？" : String(planDays(it)) }), pp]));
});
var hero = $("hm-hero"), p = G && gMe() ? G.players[gMe()] : null;
hero.hidden = !G || locked;
if (!hero.hidden) {
var can = !p || !p.drawnToday;
hero.className = "hero" + (can ? "" : " drawn");
$("hm-hero-t").textContent = can ? "今日のガチャ" : "今日は「" + gToday(gMe(), p.drawnToday) + "」でした";
$("hm-hero-s").textContent = p ? "スタンプ " + p.stamps + " / " + gNeed() + "・券 " + p.tickets.filter(function (t) { return !t.usedAt; }).length + "枚" : "名前を選ぶと引けます";
$("hm-hero-b").textContent = can ? "1回ひく" : "ガチャを見る";
renderDays();
var pt = pairText();
$("hm-hero-p").textContent = pt; $("hm-hero-p").hidden = !pt;
}
var st = $("hm-stats"); st.textContent = "";
[["これから", todo.length, "", function () { goList("todo"); }], ["行った", done.length, "", function () { goList("done"); }]].forEach(function (s) {
st.appendChild(el("button", { type: "button", class: s[2], on: { click: s[3] } }, [el("b", { text: String(s[1]) }), el("small", { text: s[0] })]));
});
var hn = $("hm-news"); hn.textContent = "";
$("hm-news-h").hidden = !fresh.length && !asks.length && !gn.length;
asks.slice(0, 3).forEach(function (w) {
var pp = el("p", { text: w.who + " からのおねがい：" + w.t.wish });
pp.appendChild(el("small", { text: [md(w.t.usedAt), tName(w.t)].join("・") }));
pp.addEventListener("click", function () { setTab("gacha"); });
var kids = [el("span", { class: "av", text: w.who.slice(0, 1) }), pp];
if (G.grant) { var ok = el("button", { type: "button", class: "ok", text: "叶えた！" }); ok.addEventListener("click", function () { grant(ok, w.t); }); kids.push(ok); }
hn.appendChild(el("div", { class: "nrow ask" }, kids));
});
gn.slice(0, 3).forEach(function (n) {
var pp = el("p", { text: n.who + n.text });
pp.appendChild(el("small", { text: [md(n.at), n.sub].join("・") }));
hn.appendChild(el("button", { type: "button", class: "nrow", on: { click: function () { setTab("gacha"); } } }, [el("span", { class: "av", text: n.who.slice(0, 1) }), pp]));
});
fresh.slice(0, 6).forEach(function (it) {
var nw = newsOf(it)[0];
var who = nw === "add" ? it.by : nw === "done" ? it.doneBy : it.reviewBy;
var what = nw === "add" ? " を追加" : nw === "done" ? (it.kind === "do" ? " をやった" : " に行った") : " に感想";
var when = nw === "add" ? it.createdAt : nw === "done" ? it.doneAt : it.reviewAt;
var pp = el("p", { text: it.title + what + (nw !== "add" && it.rating ? " " + "★★★★★".slice(0, it.rating) : "") });
pp.appendChild(el("small", { text: [who, when ? md(when) : ""].filter(Boolean).join("・") }));
hn.appendChild(el("button", { type: "button", class: "nrow", on: { click: function () { openDetail(it); } } }, [el("span", { class: "av", text: (who || "？").slice(0, 1) }), pp]));
});
// News sits at the top of home, so only the first four show; the rest wait behind one line.
var rows = Array.prototype.slice.call(hn.childNodes);
if (rows.length > 4 && !newsOpen) {
rows.slice(4).forEach(function (r) { r.hidden = true; });
hn.appendChild(el("button", { type: "button", class: "more", text: "ほか " + (rows.length - 4) + "件を見る", on: { click: function () { newsOpen = true; renderHome(); } } }));
}
}
var newsOpen = false;
// ---- calendar: the days we plan to go (cards not yet done) and the days we went, a month at a time ----
var cal = { y: 0, m: 0, sel: "", view: "cal" };
function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
function calMap() {
var map = {};
function put(k, what, it) { (map[k] = map[k] || { plan: [], done: [] })[what].push(it); }
items.forEach(function (it) {
if (it.done) { if (wentAt(it)) put(ymd(new Date(wentAt(it))), "done", it); }
else if (it.plan) put(it.plan, "plan", it);
});
return map;
}
function calGo(y, m, sel) {
var d = new Date(y, m, 1);
cal.y = d.getFullYear(); cal.m = d.getMonth();
if (sel) cal.sel = sel;
renderCal();
}
function calView(v) {
cal.view = v;
$("mv-cal").setAttribute("aria-pressed", v === "cal" ? "true" : "false");
$("mv-mem").setAttribute("aria-pressed", v === "mem" ? "true" : "false");
$("cal-view").hidden = v !== "cal"; $("mem-body").hidden = v !== "mem";
$("mem-sub").textContent = v === "cal" ? "行く日と、行った日" : "ふたりで行ったところ・やったこと";
}
function renderCal() {
var now = new Date(), today = ymd(now);
if (!cal.sel) { cal.sel = today; cal.y = now.getFullYear(); cal.m = now.getMonth(); }
calView(cal.view);
var map = calMap(), grid = $("cal-grid");
$("cal-month").textContent = cal.y + "年" + (cal.m + 1) + "月";
grid.textContent = "";
var lead = new Date(cal.y, cal.m, 1).getDay(), n = new Date(cal.y, cal.m + 1, 0).getDate();
for (var b = 0; b < lead; b++) grid.appendChild(el("span", { class: "cd off" }));
for (var d = 1; d <= n; d++) (function (key, d) {
var e = map[key], dots = el("span", { class: "cdots" }), ann = daysOn(key);
if (ann.length) dots.appendChild(el("s", { class: "a" }));
if (e) {
e.plan.slice(0, 3).forEach(function () { dots.appendChild(el("s")); });
e.done.slice(0, 3 - Math.min(3, e.plan.length)).forEach(function () { dots.appendChild(el("s", { class: "d" })); });
}
var wd = (lead + d - 1) % 7;
grid.appendChild(el("button", {
type: "button", class: "cd" + (key === today ? " now" : "") + (key === cal.sel ? " on" : "") + (key < today ? " past" : "") + (wd === 0 ? " sun" : wd === 6 ? " sat" : ""),
"aria-label": (cal.m + 1) + "月" + d + "日" + (e ? "（予定" + e.plan.length + "・行った" + e.done.length + "）" : ""), "aria-pressed": key === cal.sel ? "true" : "false",
on: { click: function () { cal.sel = key; renderCal(); } }
}, [el("b", { text: String(d) }), dots]));
})(ymd(new Date(cal.y, cal.m, d)), d);
// the chosen day
var sd = new Date(Number(cal.sel.slice(0, 4)), Number(cal.sel.slice(5, 7)) - 1, Number(cal.sel.slice(8, 10)));
var diff = Math.round((sd.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5);
$("cal-day-h").textContent = (sd.getMonth() + 1) + "月" + sd.getDate() + "日（" + "日月火水木金土".charAt(sd.getDay()) + "）" + (diff === 0 ? "・今日" : diff > 0 ? "・あと" + diff + "日" : "");
var box = $("cal-day"), day = map[cal.sel] || { plan: [], done: [] };
box.textContent = "";
daysOn(cal.sel).forEach(function (a) {
var yrs = Number(cal.sel.slice(0, 4)) - Number(a.date.slice(0, 4)), pp = el("p", { text: dayLabel(a, yrs) });
pp.appendChild(el("small", { text: "記念日" + (a.yearly ? "・毎年" : "") }));
box.appendChild(el("button", { type: "button", class: "nrow day", on: { click: function () { annMode(readOnly ? null : a); openAnn(); } } }, [el("span", { class: "av a", text: "祝" }), pp]));
});
day.plan.slice().sort(planCmp).concat(day.done).forEach(function (it) {
var pp = el("p", { text: it.title });
pp.appendChild(el("small", { text: it.done ? "行った" + (it.rating ? " " + "★★★★★".slice(0, it.rating) : "") : [(KIND_LABEL[it.kind] || ""), "行く予定" + (it.planTime ? " " + it.planTime : ""), it.planNote].filter(Boolean).join("・") }));
var av = el("span", { class: "av" + (it.done ? " d" : " p"), text: it.done ? "✓" : String(sd.getDate()) });
if (it.done || readOnly) { box.appendChild(el("button", { type: "button", class: "nrow", on: { click: function () { openDetail(it); } } }, [av, pp])); return; }
pp.addEventListener("click", function () { openDetail(it); });
var mv = el("button", { type: "button", class: "ok plain", text: "日を変える" });
mv.addEventListener("click", function () { openMove(it); });
box.appendChild(el("div", { class: "nrow" }, [av, pp, mv]));
});
if (!day.plan.length && !day.done.length && !daysOn(cal.sel).length) box.appendChild(el("p", { class: "hint", text: diff < 0 ? "この日の記録はありません。" : "この日の予定はまだありません。" }));
if (diff >= 0 && !readOnly) box.appendChild(el("button", { type: "button", class: "secondary cal-add", text: "この日に行くものをえらぶ", on: { click: function () { openDayPick(cal.sel); } } }));
}
// Choosing from the list what to do on a day: only cards that are not done and have no day yet.
function openDayPick(key) {
var free = items.filter(function (it) { return !it.done && !it.plan; });
var list = $("day-list"); list.textContent = "";
$("day-hint").textContent = free.length ? "えらぶと、その日が「行く日」になります。" : "日にちの決まっていないカードがありません。「＋」から追加できます。";
free.forEach(function (it) {
var pp = el("p", { text: it.title });
pp.appendChild(el("small", { text: (KIND_LABEL[it.kind] || "") + (it.want.length >= 2 ? "・ふたりとも行きたい" : "") }));
list.appendChild(el("button", { type: "button", class: "nrow", on: { click: function () { planOn(it.id, key); closeSheet(); } } }, [el("span", { class: "av", text: (it.by || "？").slice(0, 1) }), pp]));
});
openSheet("day", (Number(key.slice(5, 7))) + "月" + Number(key.slice(8, 10)) + "日に行くもの");
}
// Moving a planned card to another day, or taking its day away, without opening the card.
var moveId = null;
function openMove(it) {
moveId = it.id;
$("move-date").value = it.plan; $("move-date").min = ymd(new Date());
openSheet("move", it.title);
}
$("move-save").addEventListener("click", function () {
var v = $("move-date").value, it = items.find(function (x) { return x.id === moveId; });
if (!it || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
closeSheet();
if (v !== it.plan) { planOn(it.id, v); calGo(Number(v.slice(0, 4)), Number(v.slice(5, 7)) - 1, v); }
});
$("move-clear").addEventListener("click", function () { var id = moveId; closeSheet(); if (id) planOn(id, ""); });
function planOn(id, v) {
var pp = v ? { plan: v } : { plan: "", planTime: "", planNote: "" };
var old = patchLocal(id, pp);
if (!old || readOnly) return;
enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, pp) });
saveCache(); render(); if (tab === "mem") renderCal();
if (v) buzz(12);
toast(v ? "✓ 行く日を決めました" : "行く日を消しました", function () { var back = { plan: old.plan || "", planTime: old.planTime || "", planNote: old.planNote || "" }; patchLocal(id, back); enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, back) }); saveCache(); render(); if (tab === "mem") renderCal(); toast("元に戻しました"); });
}
$("mv-cal").addEventListener("click", function () { calView("cal"); });
$("mv-mem").addEventListener("click", function () { calView("mem"); });
$("cal-prev").addEventListener("click", function () { calGo(cal.y, cal.m - 1); });
$("cal-next").addEventListener("click", function () { calGo(cal.y, cal.m + 1); });
$("cal-today").addEventListener("click", function () { var n = new Date(); calGo(n.getFullYear(), n.getMonth(), ymd(n)); });
// ---- what has happened lately, for both of us: news that has left the home screen can be read again here ----
function feed() {
var out = [];
items.forEach(function (it) {
if (it.createdAt) out.push({ at: it.createdAt, who: it.by, text: it.title + " を追加", it: it });
if (it.done && it.doneAt) out.push({ at: it.doneAt, who: it.doneBy, text: it.title + (it.kind === "do" ? " をやった" : " に行った") + (it.rating ? " " + "★★★★★".slice(0, it.rating) : ""), it: it });
if (it.reviewAt && it.comment) out.push({ at: it.reviewAt, who: it.reviewBy, text: it.title + " に感想", it: it });
});
if (G) G.members.forEach(function (m) {
var other = G.members.filter(function (x) { return x !== m; })[0] || "";
G.players[m].tickets.forEach(function (t) {
out.push({ at: t.at, who: m, text: t.size === "big" ? "大当たり！「おねがい券」をゲット" : "「ちいさなおねがい券」と交換" });
if (t.usedAt) out.push({ at: t.usedAt, who: m, text: "おねがい：" + t.wish });
if (t.doneAt) out.push({ at: t.doneAt, who: other, text: "おねがいを叶えた：" + t.wish });
});
});
UPDATES.forEach(function (u) { out.push({ at: new Date(Number(u.day.slice(0, 4)), Number(u.day.slice(5, 7)) - 1, Number(u.day.slice(8, 10)), 12).getTime(), who: "", up: u, text: "アプリの更新：" + u.title }); });
return out.filter(function (e) { return e.at > 0; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 40);
}
function openFeed() {
var list = $("feed-list"), rows = feed(), cur = "";
list.textContent = "";
if (!rows.length) list.appendChild(el("p", { class: "hint", text: "まだ、できごとがありません。" }));
rows.forEach(function (e) {
var d = new Date(e.at), key = d.getFullYear() + "年" + (d.getMonth() + 1) + "月";
if (key !== cur) { cur = key; list.appendChild(el("div", { class: "mem-h", text: key })); }
var pp = el("p", { text: e.text });
pp.appendChild(el("small", { text: [e.who, md(e.at)].filter(Boolean).join("・") }));
list.appendChild(el("button", { type: "button", class: "nrow" + (e.at > seenAt && e.who !== myName() ? " new" : ""), on: { click: function () { if (e.up) infoShow("新しくなったこと", e.up.lines, true); else if (e.it) openDetail(e.it); else { closeSheet(); setTab("gacha"); } } } }, [el("span", { class: "av" + (e.up ? " up" : ""), text: e.up ? "新" : (e.who || "？").slice(0, 1) }), pp]));
});
openSheet("feed", "お知らせ");
}
$("hm-feed").addEventListener("click", openFeed);
$("f-tag-btn").addEventListener("click", function () { openSheet("tag", "タグでしぼる"); });
$("f-tag-clear").addEventListener("click", function () { filter.tag = null; render(); closeSheet(); });
// ---- anniversaries: days of our own, kept on the server with the gacha state (G.days) ----
function dayParts(s) { return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)), d: Number(s.slice(8, 10)) }; }
function daysOn(key) {
return ((G && G.days) || []).filter(function (a) { return a.yearly ? a.date.slice(5) === key.slice(5) && a.date <= key : a.date === key; });
}
// The next time a day comes round, counted in whole days from today (0 = today). Past one-off days give null.
function dayNext(a) {
var n = new Date(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), p = dayParts(a.date);
if (!a.yearly) { var one = Math.round((new Date(p.y, p.m - 1, p.d).getTime() - t0) / 864e5); return one >= 0 ? { in: one, years: 0 } : null; }
var y = Math.max(n.getFullYear(), p.y), at = new Date(y, p.m - 1, p.d).getTime();
if (at < t0) { y++; at = new Date(y, p.m - 1, p.d).getTime(); }
return { in: Math.round((at - t0) / 864e5), years: y - p.y };
}
function dayLabel(a, years) { return a.title + (a.yearly && years > 0 ? "（" + years + "年）" : ""); }
// Days counted from the day itself ("day 717 today"). A birthday is not something we count from.
function daySince(a) {
if (/誕生日|たんじょうび|バースデー|birthday/i.test(a.title)) return 0;
var n = new Date(), p = dayParts(a.date);
return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - new Date(p.y, p.m - 1, p.d).getTime()) / 864e5);
}
function renderDays() {
var box = $("hm-days"); box.textContent = "";
var up = ((G && G.days) || []).map(function (a) { return { a: a, n: dayNext(a) }; }).filter(function (x) { return x.n && x.n.in <= 30; }).sort(function (x, y) { return x.n.in - y.n.in; });
up.slice(0, 2).forEach(function (x) {
var pp = el("p", { text: x.n.in === 0 ? "今日は " + dayLabel(x.a, x.n.years) + "！" : dayLabel(x.a, x.n.years) + " まで あと" + x.n.in + "日" });
var p = dayParts(x.a.date);
pp.appendChild(el("small", { text: "記念日・" + p.m + "/" + p.d + (x.a.yearly && x.n.in !== 0 && daySince(x.a) > 0 ? "・今日で" + (daySince(x.a) + 1) + "日目" : "") }));
box.appendChild(el("button", { type: "button", class: "nrow day" + (x.n.in === 0 ? " today" : ""), on: { click: function () { var n = new Date(); n = new Date(n.getFullYear(), n.getMonth(), n.getDate() + x.n.in); cal.view = "cal"; setTab("mem"); calGo(n.getFullYear(), n.getMonth(), ymd(n)); } } }, [el("span", { class: "av a", text: x.n.in === 0 ? "祝" : String(x.n.in) }), pp]));
});
// On the day itself, confetti once.
var hit = up.filter(function (x) { return x.n.in === 0; })[0], today = ymd(new Date()), done = "";
try { done = localStorage.getItem("futari-dayfx") || ""; } catch (e) {}
if (hit && done !== today && tab === "home" && $("backdrop").hidden) { try { localStorage.setItem("futari-dayfx", today); } catch (e) {} confetti(); buzz([10, 40, 18]); }
}
var annId = null;
function annMode(a) {
annId = a ? a.id : null;
$("ann-title").value = a ? a.title : ""; $("ann-date").value = a ? a.date : ""; $("ann-yearly").checked = a ? a.yearly : true; $("ann-err").textContent = "";
$("ann-save").textContent = a ? "変更する" : "登録する";
$("ann-sub").hidden = !a; $("ann-del").textContent = "この記念日を消す"; $("ann-del").dataset.sure = "";
var c = $("ann-cal"); c.hidden = !a;
if (a) {
// the next time it comes round, as an all-day entry; a yearly one repeats in the phone's calendar too
var nx = dayNext(a), n = new Date(); n = new Date(n.getFullYear(), n.getMonth(), n.getDate() + (nx ? nx.in : 0));
var d0 = nx ? ymd(n) : a.date, p = dayParts(d0), e = new Date(p.y, p.m - 1, p.d + 1);
c.href = gcal(a.title, d0.replace(/-/g, "") + "/" + ymd(e).replace(/-/g, ""), a.yearly ? "&recur=" + encodeURIComponent("RRULE:FREQ=YEARLY") : "");
}
}
function openAnn() {
var list = $("ann-list"); list.textContent = "";
var all = ((G && G.days) || []).slice().sort(function (a, b) { return a.date.slice(5) < b.date.slice(5) ? -1 : 1; });
if (!all.length) list.appendChild(el("p", { class: "hint", text: "まだ登録がありません。つきあった日や誕生日を入れると、カレンダーとホームに出ます。" }));
all.forEach(function (a) {
var p = dayParts(a.date), nx = dayNext(a), pp = el("p", { text: a.title });
pp.appendChild(el("small", { text: p.y + "/" + p.m + "/" + p.d + (a.yearly ? "・毎年" : "") + (nx ? (nx.in === 0 ? "・今日！" : "・あと" + nx.in + "日") : "・すぎました") + (daySince(a) > 0 ? "・今日で" + (daySince(a) + 1) + "日目" : "") }));
list.appendChild(el("button", { type: "button", class: "nrow" + (a.id === annId ? " new" : ""), on: { click: function () { if (!readOnly) { annMode(a); openAnn(); } } } }, [el("span", { class: "av a", text: String(p.m) }), pp]));
});
if (annId && !all.some(function (a) { return a.id === annId; })) annMode(null);
$("ann-form").hidden = readOnly || !(G && "days" in G);
openSheet("ann", "記念日");
}
$("ann-open").addEventListener("click", function () { annMode(null); openAnn(); });
$("ann-new").addEventListener("click", function () { annMode(null); openAnn(); });
$("ann-del").addEventListener("click", function () {
var del = $("ann-del"), id = annId;
if (gBusy || !id) return;
if (!del.dataset.sure) { del.dataset.sure = "1"; del.textContent = "もう一度押すと消えます"; setTimeout(function () { if (del.dataset.sure) { del.dataset.sure = ""; del.textContent = "この記念日を消す"; } }, 3000); return; }
gBusy = true; del.dataset.sure = ""; del.textContent = "…";
api("deleteDay", { id: id }).then(function (s) { G = s; toast("記念日を消しました"); annMode(null); }, gErr).then(function () { gBusy = false; gBar(); renderCal(); openAnn(); });
});
$("ann-form").addEventListener("submit", function (ev) {
ev.preventDefault();
var title = $("ann-title").value.trim().slice(0, 30), date = $("ann-date").value, edit = annId;
if (!title) { $("ann-err").textContent = "なまえを入れてください。"; return; }
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { $("ann-err").textContent = "日にちを選んでください。"; return; }
if (gBusy) return;
gBusy = true; $("ann-save").disabled = true; $("ann-save").textContent = edit ? "変更しています…" : "登録しています…";
api("saveDay", { id: edit || newId(), title: title, date: date, yearly: !!$("ann-yearly").checked, by: myName() }).then(function (s) { G = s; toast(edit ? "✓ 記念日を変更しました" : "✓ 記念日を登録しました"); buzz(12); annMode(null); }, gErr).then(function () {
gBusy = false; $("ann-save").disabled = false;
gBar(); renderCal(); openAnn();
});
});
function renderMem() {
var box = $("mem-body"); box.textContent = "";
var done = items.filter(function (i) { return i.done; }).map(function (it) { return { it: it, at: wentAt(it) || it.createdAt || 0 }; }).sort(function (a, b) { return b.at - a.at; });
if (!loaded) { box.appendChild(el("div", { class: "skel" })); return; }
if (!done.length) {
var e0 = el("p", { class: "empty" }, [el("b", { text: "まだ思い出がありません" })]);
e0.appendChild(document.createTextNode("リストのカードを「行った！」にすると、ここに並びます。"));
box.appendChild(e0); return;
}
var year = new Date().getFullYear(), months = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], nYear = 0;
done.forEach(function (x) { var dd = new Date(x.at); if (x.at && dd.getFullYear() === year) { months[dd.getMonth()]++; nYear++; } });
var rated = done.filter(function (x) { return x.it.rating; });
var avg = rated.length ? Math.round(rated.reduce(function (a, x) { return a + x.it.rating; }, 0) / rated.length * 10) / 10 : 0;
var big = el("div", { class: "mem-big" }, [el("b", { text: String(nYear) }), el("span", { text: "か所・" + year + "年" })]);
if (avg) big.appendChild(el("small", { text: "平均 ★" + avg }));
box.appendChild(big);
var mx = Math.max.apply(null, months) || 1, bars = el("div", { class: "mem-bars", "aria-hidden": "true" }), mo = el("div", { class: "mem-mo", "aria-hidden": "true" });
months.forEach(function (n, i) {
var b = el("i", { class: i === new Date().getMonth() ? "on" : "" }); b.style.height = Math.max(7, Math.round(n / mx * 100)) + "%";
bars.appendChild(b); mo.appendChild(el("span", { text: String(i + 1) }));
});
box.appendChild(bars); box.appendChild(mo);
var cur = "", tl = null;
done.forEach(function (x) {
var it = x.it, dd = new Date(x.at), key = x.at ? dd.getFullYear() + "年" + (dd.getMonth() + 1) + "月" : "日付なし";
if (key !== cur) { cur = key; box.appendChild(el("div", { class: "mem-h", text: key })); tl = el("div", { class: "tl" }); box.appendChild(tl); }
var ev = el("button", { type: "button", class: "ev", on: { click: function () { openDetail(it); } } }, [
el("small", { text: [x.at ? md(x.at) : "", KIND_LABEL[it.kind]].concat(it.tags.slice(0, 2)).filter(Boolean).join("・") }), el("b", { text: it.title })]);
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
if (!ok) { if (G && !locked) openWho(); else gLoad(); return; }
if (!gBusy) { $("g-cap").className = "capsule"; gRender(""); }
api("gachaState").then(function (s) { G = s; gBar(); if (!gBusy && tab === "gacha" && gMe()) gRender(""); }).catch(function () {});
}
// ---- detail sheet: look first, edit only on purpose ----
var detailId = null;
function detailOpen() { return detailId && !$("backdrop").hidden && !$("detail-view").hidden; }
function detailItem() { return items.find(function (x) { return x.id === detailId; }) || null; }
function renderDetail() {
var it = detailItem();
if (!it) return;
var k = $("d-kind"); k.className = "kind " + it.kind; k.textContent = ""; k.appendChild(el("i")); k.appendChild(document.createTextNode(KIND_LABEL[it.kind]));
$("d-name").textContent = it.title;
var dt = $("d-tags"); dt.textContent = ""; it.tags.forEach(function (t) { dt.appendChild(el("span", { text: t })); });
$("d-memo").textContent = it.memo;
$("d-by").textContent = [it.by ? it.by + " が追加" : "", it.createdAt ? md(it.createdAt) : ""].filter(Boolean).join("・");
var rv = $("d-review"); rv.textContent = "";
rv.hidden = !(it.done && (it.rating || it.comment || it.doneAt));
if (!rv.hidden) {
if (it.rating) rv.appendChild(starsNode(it.rating));
if (it.comment) rv.appendChild(el("p", { text: it.comment }));
if (it.doneAt) rv.appendChild(el("small", { text: md(wentAt(it)) + (it.kind === "do" ? " にやった" : " に行った") }));
}
$("d-went-row").hidden = !it.done || readOnly;
$("d-went").value = it.done && wentAt(it) ? ymd(new Date(wentAt(it))) : "";
$("d-went").max = ymd(new Date());
$("d-plan-more").hidden = !it.plan || it.done || readOnly;
$("d-plan-time").value = it.planTime; $("d-plan-note").value = it.planNote;
var co = $("d-cal");
co.hidden = !it.plan || it.done;
if (!co.hidden) calLink(co, it);
var w = $("d-want"), both = bothWant(it), mine = it.want.indexOf(myName()) >= 0;
w.hidden = it.done || readOnly;
w.className = "want d-want" + (both ? " both" : "");
w.setAttribute("aria-pressed", mine ? "true" : "false");
w.textContent = ""; w.appendChild(svg(ICON_HEART));
w.appendChild(document.createTextNode(both ? "ふたりとも行きたい！" : it.want.length ? it.want.join("・") + " が行きたい" : "行きたい！をつける"));
$("d-plan-row").hidden = it.done || readOnly;
renderThumbs(it);
$("d-plan").value = it.plan;
$("d-plan-clear").hidden = !it.plan;
// The line under the date says plainly that it is saved, so there is no wondering whether to press something more.
var pt = $("d-plan-text");
pt.className = "hint" + (it.plan ? " ok" : "") + (it.plan && planJust === it.id ? " flash" : "");
pt.textContent = it.plan ? "✓ " + planDay(it) + " に決まっています（" + (planDays(it) === 0 ? "今日！" : planDays(it) > 0 ? "あと" + planDays(it) + "日" : "すぎました") + "）・このまま閉じてOK" : "日にちを選ぶと、その場で保存されます。";
$("d-plan").className = it.plan && planJust === it.id ? "flash" : "";
planJust = null;
var a = $("d-link"); a.href = findUrl(it); a.textContent = findLabel(it); a.hidden = !hasMap(it);
$("d-name").className = "pick-name" + (noName(it) ? " noname" : "");
$("d-insta").hidden = !it.insta; $("d-insta").href = it.insta || "#";
$("d-line").href = "https://line.me/R/share?text=" + encodeURIComponent(shareText(it));
$("d-check").hidden = readOnly; $("d-edit").hidden = readOnly;
$("d-check").textContent = it.done ? "感想を書きなおす" : it.kind === "do" ? "やった！にする" : "行った！にする";
}
var planJust = null;
function setPlan(v, quiet) {
var it = detailItem();
if (!it || readOnly || it.done) return;
v = String(v || "");
if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
if (it.plan === v) return;
var prev = it.plan, id = it.id;
var pp = v ? { plan: v } : { plan: "", planTime: "", planNote: "" };
patchLocal(id, pp);
enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, pp) });
planJust = v ? id : null;
saveCache(); render(); renderDetail();
if (quiet) { toast(prev ? "元の日にちに戻しました" : "日にちを消しました"); return; }
buzz(12);
toast(v ? "✓ 行く日を " + planDay(detailItem()) + " に決めました" : "行く日を消しました", function () { if (detailId !== id) detailId = id; setPlan(prev, true); });
}
// What gets sent to the other person: just the name, the planned day if any, and a link that opens a map.
// No greeting line: the sender writes their own words in LINE.
function shareText(it) {
var lines = noName(it) ? [] : [it.title];
if (!it.done && it.plan) lines.push(planDay(it) + " に行く予定");
if (hasMap(it)) lines.push(findUrl(it));
if (it.insta) lines.push(it.insta);
return lines.join("\n");
}
// ---- pictures on a card (a reservation screen, a train time) ----
// Stored on the server in pieces; fetched only when a card is opened, then kept on the phone.
var imgMem = {}, IMG_MAX = 4;
function imgDb() {
return new Promise(function (res) {
try {
var rq = indexedDB.open("futari-img", 1);
rq.onupgradeneeded = function () { rq.result.createObjectStore("img"); };
rq.onsuccess = function () { res(rq.result); };
rq.onerror = function () { res(null); };
rq.onblocked = function () { res(null); };
// If the phone's storage never answers, carry on without it rather than wait forever.
setTimeout(function () { res(null); }, 1500);
} catch (e) { res(null); }
});
}
function imgStore(id, data) {
imgMem[id] = data;
imgDb().then(function (db) { if (db) try { var tx = db.transaction("img", "readwrite"); if (data) tx.objectStore("img").put(data, id); else tx.objectStore("img").delete(id); } catch (e) {} });
}
function imgLoad(id) {
if (imgMem[id]) return Promise.resolve(imgMem[id]);
return imgDb().then(function (db) {
return new Promise(function (res) {
if (!db) { res(null); return; }
try { var g = db.transaction("img").objectStore("img").get(id); g.onsuccess = function () { res(g.result || null); }; g.onerror = function () { res(null); }; } catch (e) { res(null); }
});
}).then(function (hit) {
if (hit) { imgMem[id] = hit; return hit; }
return api("getImage", id).then(function (data) { imgStore(id, data); return data; });
});
}
function renderThumbs(it) {
var box = $("d-imgs"); box.textContent = "";
$("d-imgs-row").hidden = readOnly && !it.imgs.length;
$("d-imgs-label").textContent = "画像（" + it.imgs.length + " / " + IMG_MAX + "枚）";
it.imgs.forEach(function (m, i) {
var im = el("img", { alt: "", hidden: true });
var b = el("button", { type: "button", class: "thumb", "aria-label": "画像" + (i + 1) + "を大きく見る", on: { click: function () { openViewer(it.id, i); } } }, [im]);
box.appendChild(b);
imgLoad(m.id).then(function (data) { if (data) { im.src = data; im.hidden = false; } }).catch(function () {});
});
if (!readOnly && it.imgs.length < IMG_MAX) {
box.appendChild(el("button", { type: "button", class: "thumb-add", id: "img-add", on: { click: function () { $("img-file").value = ""; $("img-file").click(); } } }, [svg(ICON_PLUS), document.createTextNode("画像を足す")]));
}
}
// Cropping: the two handles are kept as fractions of the picture's height.
var crop = { top: 0, bottom: 1, item: null, busy: false };
function cropDraw() {
$("crop-m1").style.top = "0"; $("crop-m1").style.height = (crop.top * 100) + "%";
$("crop-m2").style.top = (crop.bottom * 100) + "%"; $("crop-m2").style.bottom = "0";
$("crop-h1").style.top = (crop.top * 100) + "%"; $("crop-h2").style.top = (crop.bottom * 100) + "%";
$("crop-save").textContent = crop.top < 0.005 && crop.bottom > 0.995 ? "このまま保存" : "この範囲で保存";
}
function openCrop(itemId, src) {
crop.item = itemId; crop.top = 0; crop.bottom = 1; crop.busy = false;
$("crop-img").src = src; $("crop-size").textContent = ""; $("crop-save").disabled = false;
cropDraw(); $("crop").hidden = false;
}
function closeCrop() { $("crop").hidden = true; $("crop-img").removeAttribute("src"); crop.item = null; }
// Shrinks hard and picks the smaller of WebP and JPEG.
function shrink(img, top, bottom) {
var sw = img.naturalWidth, sh = Math.max(1, Math.round(img.naturalHeight * (bottom - top))), sy = Math.round(img.naturalHeight * top);
// Small on purpose: about 540px across keeps a booking screen readable at roughly a tenth of the usual size.
var scale = Math.min(1, 540 / sw, 1400 / sh), w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale));
var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.imageSmoothingQuality = "high"; cx.drawImage(img, 0, sy, sw, sh, 0, 0, w, h);
var best = cv.toDataURL("image/jpeg", 0.4), webp = "";
try { webp = cv.toDataURL("image/webp", 0.25); } catch (e) {}
if (webp.indexOf("data:image/webp") === 0 && webp.length < best.length) best = webp;
return { data: best, w: w, h: h };
}
function saveImage(itemId, pic) {
return api("addImage", { item: itemId, data: pic.data, w: pic.w, h: pic.h }).then(function (r) {
imgStore(r.id, pic.data);
patchLocal(itemId, { imgs: r.imgs });
saveCache(); render();
if (detailOpen() && detailId === itemId) renderDetail();
toast("✓ 画像を保存しました（" + Math.max(1, Math.round(pic.data.length * 0.75 / 1024)) + "KB）");
});
}
function cropSave() {
if (crop.busy || !crop.item) return;
var pic;
try { pic = shrink($("crop-img"), crop.top, crop.bottom); } catch (e) { toast("この画像は読み込めませんでした"); return; }
crop.busy = true; $("crop-save").disabled = true; $("crop-size").textContent = "保存中…";
saveImage(crop.item, pic).then(closeCrop).catch(function (e) {
crop.busy = false; $("crop-save").disabled = false;
var m = String((e && e.message) || e);
$("crop-size").textContent = /too many/.test(m) ? "このカードはもう4枚あります。" : /too large/.test(m) ? "画像が大きすぎます。範囲をせまくしてください。" : "保存できませんでした。電波のよいところでもう一度お試しください。";
authFail(e);
});
}
// Viewer
var vw = { item: null, i: 0, sure: false };
function viewItem() { return items.find(function (x) { return x.id === vw.item; }) || null; }
function viewDraw() {
var it = viewItem();
if (!it || !it.imgs.length) { closeViewer(); return; }
vw.i = Math.max(0, Math.min(vw.i, it.imgs.length - 1));
vw.sure = false; $("vw-del").className = ""; $("vw-del").textContent = "消す"; $("vw-del").hidden = readOnly;
$("vw-title").textContent = it.title; $("vw-count").textContent = (vw.i + 1) + " / " + it.imgs.length;
$("vw-prev").disabled = vw.i === 0; $("vw-next").disabled = vw.i >= it.imgs.length - 1;
$("vw-stage").className = "vw-stage";
var want = it.imgs[vw.i].id, im = $("vw-img");
im.removeAttribute("src");
imgLoad(want).then(function (data) { var now = viewItem(); if (data && now && now.imgs[vw.i] && now.imgs[vw.i].id === want) im.src = data; }).catch(function () { toast("画像を読み込めませんでした"); });
}
function openViewer(itemId, i) { vw.item = itemId; vw.i = i; $("viewer").hidden = false; viewDraw(); }
function closeViewer() { $("viewer").hidden = true; vw.item = null; }
function viewDelete() {
var it = viewItem();
if (!it || readOnly) return;
if (!vw.sure) { vw.sure = true; $("vw-del").className = "sure"; $("vw-del").textContent = "もう一度押すと消します"; return; }
var id = it.imgs[vw.i].id, itemId = it.id;
$("vw-del").disabled = true;
api("removeImage", { item: itemId, id: id }).then(function (r) {
imgStore(id, null);
patchLocal(itemId, { imgs: r.imgs }); saveCache(); render();
if (detailOpen() && detailId === itemId) renderDetail();
toast("画像を消しました");
viewDraw();
}).catch(function (e) { if (!authFail(e)) toast("消せませんでした。電波のよいところでもう一度お試しください"); }).then(function () { $("vw-del").disabled = false; });
}
function openDetail(it) {
detailId = it.id;
renderDetail();
openSheet("detail", it.done ? (it.kind === "do" ? "やったこと" : "行ったところ") : it.kind === "do" ? "やりたいこと" : it.kind === "food" ? "食べたいもの" : "行きたいところ");
}
function setDone(it) {
justDone = it.id;
buzz(15);
// If a day was planned and has come, that is the day we went; otherwise today.
var today = ymd(new Date());
var p = { done: true, doneAt: Date.now(), doneBy: myName(), doneOn: it.plan && it.plan <= today ? it.plan : today };
patchLocal(it.id, p);
if (filter.status === "todo") filter.status = "all";
enqueue({ fn: "saveItem", arg: Object.assign({ id: it.id }, p) });
saveCache(); render();
return items.find(function (x) { return x.id === it.id; }) || it;
}
function onCheck(it) {
if (readOnly) return;
if (!it.done) it = setDone(it);
openReview(it);
}
function saveItem(ev) {
ev.preventDefault();
var rawUrl = $("i-url").value.trim(), rawInsta = $("i-insta").value.trim();
// An Instagram link typed or pasted into the main box belongs in the Instagram slot.
if (isInsta(rawUrl) && !rawInsta) { rawInsta = rawUrl; rawUrl = ""; }
var url = safeUrl(rawUrl), insta = safeUrl(rawInsta);
var title = $("i-title").value.trim().slice(0, 80);
if ((rawUrl && !url) || (rawInsta && !insta)) { $("i-err").textContent = "URLの形が正しくないようです。https:// から始まるリンクを貼ってください。"; return; }
if (!title && url) title = nameFromUrl(url);
if (!title && insta) title = NONAME;
if (!title) { $("i-err").textContent = "なまえを入れてください。"; return; }
var data = { title: title, url: url, insta: insta, kind: form.kind, tags: form.tags.slice(0, 12), memo: $("i-memo").value.trim().slice(0, 300), yomi: $("i-yomi").value.trim().slice(0, 80), by: $("i-by").value.trim().slice(0, 10) };
// Only a new card says who I am; fixing the other person's card must not turn me into them.
try { if (data.by && !form.id && !myName()) localStorage.setItem("futari-me", data.by); } catch (e) {}
if (form.id) {
var id = form.id;
patchLocal(id, data);
enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, data) });
} else {
var made = createLocal(data);
form.saved = true; draftClear();
toast("✓ リストに入れました"); buzz(12);
bothOnly = false; $("q").value = ""; $("q-wrap").hidden = true;
if (tab !== "list") setTab("list");
if (filter.status === "done") filter.status = "todo";
if (filter.kind !== "all" && filter.kind !== data.kind) filter.kind = "all";
flashId = made; flashUntil = Date.now() + 1800;
}
saveCache(); render();
// Show where the new card landed: bring it into view; it glows for a moment.
if (made) setTimeout(function () { try { var c = document.querySelector(".card.flash"); if (c) c.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {} }, 80);
if (backToDetail()) toast("変更をのこしました"); else closeSheet();
}
function saveReview(ev) {
ev.preventDefault();
var id = review.id;
var p = { rating: review.rating, comment: $("r-comment").value.trim().slice(0, 400) };
var before = items.find(function (x) { return x.id === id; });
if (before && (before.rating !== p.rating || before.comment !== p.comment) && (p.rating || p.comment)) { p.reviewBy = myName(); p.reviewAt = Date.now(); }
if (patchLocal(id, p)) enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, p) });
saveCache(); closeSheet(); render();
if (p.reviewAt) { toast("✓ 感想をのこしました"); buzz(12); }
}
function undoDone(id) {
var p = { done: false, doneAt: 0, doneBy: "", doneOn: "" };
if (!patchLocal(id, p)) return;
enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, p) });
saveCache(); closeSheet(); render();
}
// Deleting only moves a card to the trash; it stays recoverable for 30 days.
var trash = [];
function removeItem(id) {
var old = items.find(function (x) { return x.id === id; });
if (!old) return;
items = items.filter(function (x) { return x.id !== id; });
trash.unshift(normalize(id, Object.assign({}, old, { deleted: Date.now() })));
enqueue({ fn: "deleteItem", arg: id });
saveCache(); render();
toast("ごみ箱に入れました（30日間もどせます）", function () { restoreItem(id); });
}
function restoreItem(id) {
var t = trash.find(function (x) { return x.id === id; });
if (!t) return;
trash = trash.filter(function (x) { return x.id !== id; });
items.push(normalize(id, Object.assign({}, t, { deleted: 0 })));
enqueue({ fn: "saveItem", arg: { id: id, deleted: 0 } });
saveCache(); render();
if (!$("backdrop").hidden && !$("trash-view").hidden) renderTrash();
toast("リストにもどしました");
}
function renderTrash() {
var box = $("trash-list"); box.textContent = "";
if (!trash.length) { box.appendChild(el("p", { class: "hint", text: "ごみ箱は空です。" })); return; }
trash.slice().sort(function (a, b) { return b.deleted - a.deleted; }).forEach(function (it) {
var left = Math.max(0, 30 - Math.floor((Date.now() - it.deleted) / 864e5));
var p = el("p", { text: it.title });
p.appendChild(el("small", { text: KIND_LABEL[it.kind] + "・あと" + left + "日で消えます" }));
box.appendChild(el("div", { class: "trow" }, [p, el("button", { type: "button", text: "もどす", disabled: readOnly, on: { click: function () { restoreItem(it.id); } } })]));
});
}
// ---- connection status, visible on every tab ----
function netShow() {
var off = false;
try { off = navigator.onLine === false; } catch (e) {}
var n = outbox.length;
var text = off ? "オフライン" + (n ? "・送信待ち " + n + "件" : "（見ることはできます）") : stuck && n ? "送信待ち " + n + "件・つながると自動で送ります" : "";
$("net").textContent = text;
$("net").hidden = !text;
}
function deleteItem() {
var id = form.id;
closeSheet();
removeItem(id);
}
function addSwipe(card, it) {
var x0 = 0, y0 = 0, dx = 0, pid = null, decided = false, horiz = false;
function reset() { pid = null; card.style.transition = ""; card.style.transform = ""; card.dataset.swipe = ""; }
card.addEventListener("pointerdown", function (e) {
if (pid !== null || (e.pointerType === "mouse" && e.button !== 0) || e.target.closest("button, a")) return;
pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; decided = false; horiz = false;
});
card.addEventListener("pointermove", function (e) {
if (e.pointerId !== pid) return;
var mx = e.clientX - x0, my = e.clientY - y0;
if (!decided) {
if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
decided = true; horiz = Math.abs(mx) > Math.abs(my) * 1.5;
if (horiz) { try { card.setPointerCapture(pid); } catch (err) {} card.style.transition = "none"; }
}
if (!horiz) return;
dx = (it.done && mx > 0) ? mx / 5 : mx;
card.style.transform = "translateX(" + dx + "px)";
card.dataset.swipe = dx > 70 ? "done" : dx < -70 ? "del" : "";
});
card.addEventListener("pointerup", function (e) {
if (e.pointerId !== pid) return;
var go = horiz && Math.abs(dx) > 90, right = dx > 0;
if (horiz) swiped = Date.now();
reset();
if (!go) return;
if (!right) { removeItem(it.id); return; }
if (!it.done) { setDone(it); toast("✓「行った！」にしました", function () { undoDone(it.id); }); }
});
card.addEventListener("pointercancel", function (e) { if (e.pointerId === pid) reset(); });
}
// ---- wiring ----
function wireSeg(id, fn) {
$(id).addEventListener("click", function (e) {
var b = e.target.closest("button");
if (b) fn(b.dataset.v);
});
}
wireSeg("f-kind", function (v) { filter.kind = v; filter.tag = null; remember(); render(); });
wireSeg("f-view", function (v) { view = v; try { localStorage.setItem("futari-view", v); } catch (e) {} render(); });
wireSeg("f-status", function (v) { filter.status = filter.status === v ? "all" : v; remember(); render(); });
wireSeg("i-kind", function (v) { form.kind = v; setSeg("i-kind", v); renderFormTags(); });
$("add-btn").addEventListener("click", function () { openForm(null); });
$("item-form").addEventListener("submit", saveItem);
$("review-form").addEventListener("submit", saveReview);
$("i-newtag-btn").addEventListener("click", addNewTag);
$("i-newtag").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addNewTag(); } });
function setMore(open) { $("i-more").hidden = !open; $("i-more-btn").hidden = open; $("i-sum").hidden = open; }
function myName() { try { return (localStorage.getItem("futari-me") || "").slice(0, 10); } catch (e) { return ""; } }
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
if (GUESS[i][0].test(name)) { form.kind = GUESS[i][1]; form.tags = [GUESS[i][2]]; form.auto = true; setSeg("i-kind", form.kind); renderFormTags(); return; }
}
}
async function lookupTitle() {
if ($("i-title").value.trim()) return;
if (isInsta($("i-url").value)) { $("i-hint").textContent = "インスタのリンクですね。なまえは、あとからでも入れられます。"; return; }
var url = safeUrl($("i-url").value);
if (!url) return;
var n = nameFromUrl(url);
if (n) { $("i-title").value = n; $("i-hint").textContent = ""; applyGuess(n); return; }
if (!gas) return;
var seq = ++titleSeq;
$("i-hint").textContent = "なまえを調べています…";
try { n = await api("fetchTitle", url); } catch (e) { n = ""; }
if (seq !== titleSeq) return;
n = String(n || "").slice(0, 80);
if (n && !$("i-title").value.trim()) { $("i-title").value = n; applyGuess(n); }
$("i-hint").textContent = n ? "" : "なまえを取れませんでした。手で入れてください。";
}
$("i-url").addEventListener("change", lookupTitle);
// Opens the map to look for a place. If a name is already typed, the map starts with that search.
$("i-maps").addEventListener("click", function () {
var name = $("i-title").value.trim();
$("i-maps").href = name ? mapSearch(name) : "https://www.google.com/maps";
});
$("i-paste").addEventListener("click", async function () {
var txt = "";
try { txt = await navigator.clipboard.readText(); } catch (e) { txt = ""; }
txt = String(txt || "").trim();
var m = txt.match(/https?:\/\/\S+/);
var rest = (m ? txt.replace(m[0], "") : txt).trim().split("\n")[0].trim().slice(0, 80);
if (!txt) {
$("i-url").focus();
$("i-hint").textContent = "貼り付けできませんでした。入力欄を長押しして貼り付けてください。";
return;
}
$("i-hint").textContent = "";
if (rest && !$("i-title").value.trim()) { $("i-title").value = rest; applyGuess(rest); }
if (m) { $("i-url").value = m[0]; $("i-url").blur(); lookupTitle(); }
});
$("i-url").addEventListener("paste", function () { setTimeout(lookupTitle, 0); });
function showPick() {
var pool = items.filter(function (it) {
return !it.done && (filter.kind === "all" || it.kind === filter.kind) && (!filter.tag || it.tags.indexOf(filter.tag) >= 0);
});
if (!pool.length) { toast("「これから」のカードがありません"); return; }
var rest = pool.length > 1 ? pool.filter(function (it) { return it.id !== pickId; }) : pool;
// Places both people want come up far more often; ones nobody marked still get a turn.
var weights = rest.map(function (x) { return bothWant(x) ? 8 : x.want.length ? 2 : 1; });
var roll = Math.random() * weights.reduce(function (a, b) { return a + b; }, 0), idx = 0;
while (idx < rest.length - 1 && (roll -= weights[idx]) >= 0) idx++;
var it = rest[idx];
pickId = it.id;
$("pick-both").hidden = !bothWant(it);
var k = $("pick-kind"); k.className = "kind " + it.kind; k.textContent = ""; k.appendChild(el("i")); k.appendChild(document.createTextNode(KIND_LABEL[it.kind]));
$("pick-name").textContent = it.title;
var pt = $("pick-tags"); pt.textContent = ""; it.tags.forEach(function (t) { pt.appendChild(el("span", { text: t })); });
var a = $("pick-link"); a.href = findUrl(it); a.textContent = findLabel(it);
openSheet("pick", "今日はここ！");
}
$("q").addEventListener("input", render);
$("q").addEventListener("keydown", function (e) { if (e.key === "Enter") { try { $("q").blur(); } catch (err) {} } });
$("q-clear").addEventListener("click", function () { $("q").value = ""; $("q-wrap").hidden = true; render(); });
$("q-open").addEventListener("click", function () {
var w = $("q-wrap");
if (!w.hidden && !$("q").value) { w.hidden = true; return; }
w.hidden = false;
try { $("q").focus(); } catch (e) {}
});
$("opt-open").addEventListener("click", function () { openSheet("opt", "並び順と表示"); });
$("d-want").addEventListener("click", function () { var it = detailItem(); if (it) toggleWant(it); });
$("d-check").addEventListener("click", function () { var it = detailItem(); if (it) onCheck(it); });
$("d-edit").addEventListener("click", function () { var it = detailItem(); if (it) { openForm(it); returnTo = it.id; } });
$("tip-ok").addEventListener("click", function () { tipSeen = true; try { localStorage.setItem("futari-tip", "1"); } catch (e) {} render(); });
// The top bar steps aside while reading down the list and returns on the way back up.
var lastY = 0;
window.addEventListener("scroll", function () {
var y = window.scrollY || 0, cl = $("top").classList;
if (y > lastY + 6 && y > 140 && $("q-wrap").hidden) cl.add("away");
else if (y < lastY - 6 || y < 60) cl.remove("away");
lastY = y;
}, { passive: true });
// Pull down at the very top to fetch the other person's latest changes.
var pull = { on: false, y: 0, d: 0 };
function pullShow(text) { var p = $("ptr"); p.textContent = text; p.hidden = !text; }
window.addEventListener("touchstart", function (e) {
pull.on = (window.scrollY || 0) <= 0 && $("backdrop").hidden && !locked && e.touches.length === 1;
pull.y = pull.on ? e.touches[0].clientY : 0; pull.d = 0;
}, { passive: true });
window.addEventListener("touchmove", function (e) {
if (!pull.on) return;
pull.d = e.touches[0].clientY - pull.y;
if ((window.scrollY || 0) > 0) { pull.on = false; pullShow(""); return; }
pullShow(pull.d > 90 ? "はなして更新" : pull.d > 24 ? "ひっぱって更新" : "");
}, { passive: true });
window.addEventListener("touchend", function () {
if (!pull.on) return;
pull.on = false;
if (pull.d <= 90) { pullShow(""); return; }
pullShow("更新中…");
sync(); gLoad();
setTimeout(function () { pullShow(""); }, 900);
});
$("news").addEventListener("click", function () {
if (newOnly) { newOnly = false; newsOff = true; seenAt = Date.now(); markSeen(); }
else newOnly = true;
render();
});
// ---- something shared into the app from another app (e.g. a place from a maps app) ----
var sharedIn = null;
try {
var qs = new URLSearchParams(location.search);
var sT = (qs.get("title") || "").trim(), sX = (qs.get("text") || "").trim(), sU = (qs.get("url") || "").trim();
if (sT || sX || sU) {
var all = [sU, sX, sT].join("\n"), um = all.match(/https?:\/\/[^\s]+/);
var nm = (sT || sX.replace(/https?:\/\/[^\s]+/g, "")).split("\n").map(function (s) { return s.trim(); }).filter(Boolean)[0] || "";
sharedIn = { url: um ? um[0] : "", title: /^https?:\/\//.test(nm) ? "" : nm.slice(0, 80) };
history.replaceState(null, "", location.pathname);
}
} catch (e) {}
function consumeShared() {
if (!sharedIn || locked || readOnly) return;
var s = sharedIn; sharedIn = null;
openForm(null, true);
if (isInsta(s.url)) {
// Found on Instagram: keep the link, let the name wait.
$("i-insta").value = safeUrl(s.url);
setMore(true);
$("i-hint").textContent = "インスタから追加します。なまえは、あとからでも入れられます。";
return;
}
$("i-url").value = safeUrl(s.url);
if (s.title) { $("i-title").value = s.title; applyGuess(s.title); }
else if ($("i-url").value) lookupTitle();
$("i-hint").textContent = $("i-url").value || s.title ? "" : "共有された内容を読み取れませんでした。";
try { $("i-url").blur(); } catch (e) {}
}
$("pick-btn").addEventListener("click", showPick);
$("pick-again").addEventListener("click", showPick);
$("f-sort").addEventListener("change", function () { sortBy = $("f-sort").value; render(); });
// ---- the phone's back button: step back inside the app first, leave only from the home tab on a second press ----
var lastBack = 0;
function guard() { try { history.pushState({ guard: 1 }, ""); } catch (e) {} }
function onBack() {
if (!$("jp").hidden) { $("jp").hidden = true; return true; }
if (!$("crop").hidden) { closeCrop(); return true; }
if (!$("viewer").hidden) { closeViewer(); return true; }
if (!$("backdrop").hidden) { if (!(!$("item-form").hidden && backToDetail())) closeSheet(); return true; }
if (tab === "list" && !$("q-wrap").hidden) { $("q").value = ""; $("q-wrap").hidden = true; render(); return true; }
if (tab === "list" && (newOnly || bothOnly)) { newOnly = false; bothOnly = false; render(); return true; }
if (tab !== "home") { setTab("home"); return true; }
return false;
}
window.addEventListener("popstate", function () {
if (onBack()) { guard(); return; }
if (Date.now() - lastBack < 2500) { try { history.back(); } catch (e) {} return; }
lastBack = Date.now();
toast("もう一度「戻る」を押すと閉じます");
guard();
});
// A newer version fetched in the background is picked up the next time the app is brought back, never mid-task.
var updateReady = false;
if ("serviceWorker" in navigator) {
try {
navigator.serviceWorker.register("sw.js").catch(function () {});
navigator.serviceWorker.addEventListener("message", function (e) { if (e.data && e.data.type === "futari-updated") updateReady = true; });
} catch (e) {}
}
document.addEventListener("visibilitychange", function () {
if (document.visibilityState !== "visible" || !updateReady) return;
if (!$("backdrop").hidden || outbox.length || locked || $("q").value) return;
updateReady = false;
try { location.reload(); } catch (e) {}
});
$("i-undo").addEventListener("click", function () { undoDone(form.id); });
$("r-undo").addEventListener("click", function () { undoDone(review.id); });
$("i-more-btn").addEventListener("click", function () { setMore(true); });
$("i-title").addEventListener("input", function () { applyGuess($("i-title").value); });
$("i-del").addEventListener("click", deleteItem);
$("r-stars").addEventListener("click", function (e) {
var b = e.target.closest("button");
if (!b) return;
var n = Number(b.dataset.n);
setStars(review.rating === n ? 0 : n);
});
$("backdrop").addEventListener("click", function (e) {
if (e.target === $("backdrop")) { closeSheet(); return; }
if (e.target.closest("[data-close]")) { if (!(e.target.closest("#item-form") && backToDetail())) closeSheet(); }
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });
// ---- gacha: one draw a day per name; the server rolls and keeps the record ----
var G = null;
var gBusy = false;
function gMe() { var n = myName(); return G && G.members.indexOf(n) >= 0 ? n : ""; }
function gLabel(v) { return v === "s1" ? "スタンプ1個" : v === "s3" ? "スタンプ3個" : v === "big" ? "おねがい券" : ""; }
// A single stamp also tells a fortune. It is worked out from the name and the day, so both phones show the same one.
var LUCK = ["大吉", "中吉", "小吉", "レモンサワー"];
function hmix(s) {
var h = 2166136261;
for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
return h >>> 0;
}
function gLuck(name) {
return LUCK[hmix(name + "|" + ((G && G.today) || gDay())) % LUCK.length];
}
// A small ticket carries a fortune of its own, fixed by the ticket, so it reads the same on both phones.
function tLuck(t) { return LUCK[hmix("ticket|" + t.id) % 3]; }
function tName(t) { return t.size === "big" ? "おねがい券" : "ちいさなおねがい券・" + tLuck(t); }
// Both drawing on the same day earns each a bonus stamp; the server counts it. This is only the line that says where things stand.
function pairText() {
var me = gMe();
if (!me || !G.bonus || G.members.length !== 2) return "";
var other = G.members.filter(function (m) { return m !== me; })[0];
var mine = G.players[me].drawnToday, theirs = G.players[other].drawnToday;
if (mine && theirs) return "ふたりそろった！ボーナス +" + G.bonus;
if (mine) return other + " も引くと、ふたりに +" + G.bonus;
if (theirs) return other + " はもう引いたよ。引くとふたりに +" + G.bonus;
return "ふたりとも引くと、スタンプ +" + G.bonus;
}
// How many stamps one small ticket costs. The server says; a server that does not say yet still asks for ten.
function gNeed() { return (G && G.need) || 10; }
function gToday(name, v) { return v === "s1" ? gLuck(name) + "・スタンプ1個" : gLabel(v); }
// A wish the other person made with a ticket stays on the home screen until it is marked as granted.
// (A server that cannot record that yet shows it while new and for three days after.)
function recent(t) { return t > seenAt || Date.now() - t < 3 * 864e5; }
function wishes() {
var me = gMe(), out = [];
if (!me) return out;
G.members.forEach(function (m) {
if (m !== me) G.players[m].tickets.forEach(function (t) { if (t.usedAt && (G.grant ? !t.doneAt : recent(t.usedAt))) out.push({ who: m, t: t }); });
});
return out.sort(function (a, b) { return b.t.usedAt - a.t.usedAt; });
}
function wishNew() { return wishes().filter(function (w) { return w.t.usedAt > seenAt; }).length; }
// What the gacha has to tell on the home screen: my wish was granted, or the other person drew something worth showing.
function gNews() {
var me = gMe(), out = [];
if (!me) return out;
G.players[me].tickets.forEach(function (t) {
if (t.doneAt && recent(t.doneAt)) out.push({ at: t.doneAt, who: G.members.filter(function (m) { return m !== me; })[0] || "", text: " が叶えてくれた：" + t.wish, sub: tName(t) });
});
G.members.forEach(function (m) {
if (m === me) return;
var q = G.players[m];
q.tickets.forEach(function (t) { if (t.size === "big" && t.at > seenAt) out.push({ at: t.at, who: m, text: " が大当たり！「おねがい券」をゲット", sub: "ガチャ" }); });
if (q.drawnToday === "s1" && q.drawnAt > seenAt && gLuck(m) === "レモンサワー") out.push({ at: q.drawnAt, who: m, text: " の今日のおみくじは レモンサワー", sub: "ガチャ" });
});
return out.sort(function (a, b) { return b.at - a.at; });
}
function gNewsNew() { return gNews().filter(function (n) { return n.at > seenAt; }).length; }
// Marking a wish as granted cannot be undone, so the button asks for a second tap.
function grant(btn, t) {
if (gBusy) return;
if (!btn.dataset.sure) {
btn.dataset.sure = "1"; btn.className = "ok sure"; btn.textContent = "もう一度で確定";
setTimeout(function () { if (btn.dataset.sure) { btn.dataset.sure = ""; btn.className = "ok"; btn.textContent = "叶えた！"; } }, 3000);
return;
}
gBusy = true;
btn.dataset.sure = ""; btn.disabled = true; btn.textContent = "…";
api("grantTicket", { name: gMe(), id: t.id }).then(function (s) { G = s; toast("✓ 叶えたことにしました"); buzz([10, 40, 18]); }, gErr).then(function () {
gBusy = false; gBar(); if (tab === "gacha" && G && gMe()) gRender("");
});
}
function gErr(e) {
if (authFail(e)) { closeSheet(); return; }
toast("通信できませんでした。電波を確認して、もう一度どうぞ");
}
async function gLoad() {
if (!gas || locked) return;
try { G = await api("gachaState"); } catch (e) { if (authFail(e)) return; }
gBar();
askWho();
whatsNew();
}
// The last known gacha state is kept on the phone so the home card appears at once; the server still decides every draw.
function gDay() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
function gRecall() {
try {
var c = JSON.parse(localStorage.getItem("futari-gacha") || "null");
if (!c || !Array.isArray(c.members) || !c.players || typeof c.players !== "object") return;
for (var i = 0; i < c.members.length; i++) { var q = c.players[c.members[i]]; if (!q || !Array.isArray(q.tickets)) return; }
if (c.today !== gDay()) { c.today = gDay(); c.members.forEach(function (m) { c.players[m].drawnToday = false; }); }
G = c;
} catch (e) {}
}
function gBar() {
if (G) { try { localStorage.setItem("futari-gacha", JSON.stringify(G)); } catch (e) {} }
var me = G ? gMe() : "", p = me ? G.players[me] : null;
$("g-dot").hidden = !G || locked || (!!(p && p.drawnToday) && !wishNew() && !gNewsNew());
if (tab === "home") renderHome();
if (tab === "gacha" && !gBusy) { var ok = !!(G && me); $("gacha-view").hidden = !ok; $("g-empty").hidden = ok; }
}
function setMe(n) { try { localStorage.setItem("futari-me", n); } catch (e) {} gBar(); }
function openWho() {
var box = $("who-list");
box.textContent = "";
G.members.forEach(function (m) {
box.appendChild(el("button", { type: "button", class: "chip", text: m, on: { click: function () { setMe(m); afterWho(); } } }));
});
$("who-new").hidden = G.members.length >= 2;
$("who-name").value = "";
$("who-err").textContent = "";
openSheet("who", "あなたはどっち？");
}
async function whoAdd() {
var n = $("who-name").value.trim().slice(0, 10);
if (!n) return;
$("who-add").disabled = true;
try {
G = await api("joinMember", n);
setMe(G.members.indexOf(n) >= 0 ? n : G.members[G.members.length - 1]);
afterWho();
} catch (e) {
if (/members full/.test(String((e && e.message) || e))) { $("who-err").textContent = "もう2人登録されています。上の名前から選んでください。"; gLoad(); }
else gErr(e);
}
$("who-add").disabled = false;
}
function ticketNode(t, mine) {
var row = el("div", { class: "ticket" + (t.size === "big" ? " big" : "") + (t.usedAt ? " used" : "") });
var main = el("div", { class: "t-main" }, [el("b", { text: tName(t) })]);
if (t.usedAt) main.appendChild(el("span", { text: md(t.usedAt) + " に使用：" + t.wish }));
if (t.doneAt) main.appendChild(el("span", { class: "t-done", text: "✓ " + md(t.doneAt) + " に叶えた" }));
row.appendChild(main);
if (mine && !t.usedAt) row.appendChild(el("button", { type: "button", class: "ghost", text: "使う", on: { click: function () { useStart(row, t); } } }));
return row;
}
function useStart(row, t) {
if (row.dataset.open) return;
row.dataset.open = "1";
var inp = el("input", { type: "text", maxlength: "100", placeholder: "おねがいの内容", "aria-label": "おねがいの内容" });
var ok = el("button", { type: "button", class: "ghost", text: "決定", on: { click: async function () {
var w = inp.value.trim();
if (!w || gBusy) return;
gBusy = true;
ok.disabled = true; ok.textContent = "…";
try { G = await api("useTicket", { name: gMe(), id: t.id, wish: w }); toast("✓ 券を使いました"); buzz([10, 40, 18]); } catch (e) { gErr(e); }
ok.disabled = false; ok.textContent = "決定";
gBusy = false;
gBar();
if (G && gMe()) gRender("");
} } });
row.appendChild(el("div", { class: "t-use" }, [inp, ok]));
try { inp.focus(); } catch (e) {}
}
function gRender(msg) {
var me = gMe(), p = G.players[me];
// When today's fortune is the lemon sour, the capsule itself turns into one.
var cap = $("g-cap"), lemon = p.drawnToday === "s1" && gLuck(me) === "レモンサワー";
if (lemon) cap.className = "capsule lemon";
else if (/lemon/.test(cap.className)) cap.className = "capsule";
$("g-result").textContent = msg || (p.drawnToday ? "今日は「" + gToday(me, p.drawnToday) + "」でした。また明日！" : "1日1回ひけます");
$("g-draw").hidden = !!p.drawnToday;
var pt = pairText();
$("g-pair").textContent = pt; $("g-pair").hidden = !pt;
$("g-stamp-label").textContent = "スタンプ " + p.stamps + "個";
var dots = $("g-dots");
dots.textContent = "";
var need = gNeed();
dots.style.gridTemplateColumns = "repeat(" + need + ", 1fr)";
for (var i = 0; i < need; i++) dots.appendChild(el("i", { class: i < p.stamps ? "on" : "" }));
$("g-exchange").hidden = p.stamps < need;
$("g-exchange").textContent = need + "個で「ちいさなおねがい券」と交換";
var box = $("g-tickets");
box.textContent = "";
var mine = p.tickets.slice().sort(function (a, b) { return (a.usedAt ? 1 : 0) - (b.usedAt ? 1 : 0) || b.at - a.at; });
if (!mine.length) box.appendChild(el("p", { class: "hint", text: "まだありません" }));
mine.slice(0, 12).forEach(function (t) { box.appendChild(ticketNode(t, true)); });
var other = G.members.filter(function (m) { return m !== me; })[0];
$("g-other-label").textContent = other ? other + " のようす" : "あいてのようす";
var ob = $("g-other");
ob.textContent = "";
if (!other) { ob.appendChild(el("p", { class: "hint", text: "まだ登録されていません" })); return; }
var q = G.players[other];
ob.appendChild(el("p", { class: "hint", text: (q.drawnToday ? "今日は「" + gToday(other, q.drawnToday) + "」を引きました" : "今日はまだ引いていません") + "／スタンプ " + q.stamps + "個" }));
q.tickets.slice().sort(function (a, b) { return (b.usedAt || b.at) - (a.usedAt || a.at); }).slice(0, 6).forEach(function (t) { ob.appendChild(ticketNode(t, false)); });
}
// Who is holding this phone is asked once, right after the first unlock, with a button per person.
var whoAsked = false;
// Two short notes for the person who was not there when things were built: what changed lately (shown once per phone
// each time WHATS_V moves), and the gacha's rules. Edit WHATS and WHATS_V together when something worth telling ships.
var WHATS_V = "2026-12-12d";
// What changed, newest first. The first entry is what a phone is shown once (it goes with WHATS_V); all of them
// stay readable from the news sheet on home.
var UPDATES = [
{ day: "2026-12-12", title: "予定の時間と、記念日の変更", lines: [
"予定に時間とひとこと：カードの「行く日」を決めると、時間と「駅で待ち合わせ」などのひとことを入れられます。スマホのカレンダーにも時間入りで入ります。",
"カレンダーから日を変える：カレンダーで日を押して出る予定の「日を変える」から、別の日に移したり、日にちを消したりできます。",
"記念日：登録した記念日を押すと、名前や日にちを変えられます。「スマホのカレンダーに入れる」で、毎年の予定として入れられます。"
] },
{ day: "2026-12-12", title: "記念日とタグ", lines: [
"記念日：カレンダーの「記念日」から、つきあった日や誕生日を登録できます。カレンダーにピンクの点が付き、近づくとホームに「あと◯日」が出ます。",
"タグ：リストのタグは、右端の「タグ」ボタンにまとめました。押すと全部のタグが出ます。",
"お知らせ：ホーム右上のベルから、これまでのできごとと、アプリの更新を見返せます。"
] },
{ day: "2026-12-12", title: "カレンダーとお知らせ", lines: [
"カレンダー：下の「思い出」が「カレンダー」になりました。行く日と行った日がひと目でわかり、日を押して行くものを決められます。思い出は、その中の切り替えから見られます。",
"お知らせ：ホーム右上のベルから、ふたりの最近のできごとと、アプリの更新を見返せます。",
"行った日：「行った！」にすると、予定の日がそのまま行った日になります。カードを開いて直せます。予定は「スマホのカレンダーに入れる」で、Googleカレンダーに入れられます。"
] },
{ day: "2026-12-11", title: "ガチャとおねがい券", lines: [
"ガチャ：スタンプ1個の日はおみくじ付き。同じ日にふたりとも引くと、ふたりにスタンプが1個おまけ。スタンプは7個で券と交換できます。",
"おねがい券：使うと相手のホームに出ます。お願いされた人が「叶えた！」を押すと完了です。",
"ホーム：「あたらしいこと」がいちばん上に来ました。下から出る画面は、下にスワイプでも閉じられます。"
] }
];
var WHATS = UPDATES[0].lines;
function infoShow(title, lines, withRules) {
var box = $("info-body"); box.textContent = "";
lines.forEach(function (t) { box.appendChild(el("li", { text: t })); });
$("info-rules").hidden = !withRules;
openSheet("info", title);
}
function whatsNew() {
var seen = ""; try { seen = localStorage.getItem("futari-whatsnew") || ""; } catch (e) {}
if (seen === WHATS_V || locked || readOnly || sharedIn || !G || !gMe() || !$("backdrop").hidden) return;
try { localStorage.setItem("futari-whatsnew", WHATS_V); } catch (e) { return; }
infoShow("新しくなったこと", WHATS, true);
}
function openRules() {
var need = gNeed(), bonus = G && G.bonus;
var lines = [
"ガチャは1日1回。日付が変わると、また引けます。",
"出るもの：スタンプ1個（60%）、スタンプ3個（30%）、大当たり「おねがい券」（10%）。",
"スタンプ1個の日は、おみくじ付き。大吉・中吉・小吉・レモンサワーのどれかが出ます（もらえるのはどれもスタンプ1個）。",
"スタンプ" + need + "個で「ちいさなおねがい券」1枚と交換できます。"
];
if (bonus) lines.push("同じ日にふたりとも引くと、ふたりにスタンプが" + bonus + "個おまけで付きます。");
lines.push("券は使うまで持っていられます。使うときに、おねがいの内容を書きます（書き直しはできません）。");
lines.push("券を使うと、相手のホームにおねがいが出ます。お願いされた人が「叶えた！」を押すと完了です。");
infoShow("ガチャのルール", lines, false);
}
$("g-rules").addEventListener("click", openRules);
$("info-rules").addEventListener("click", openRules);
function askWho() {
if (whoAsked || locked || readOnly || !G || gMe() || sharedIn || !$("backdrop").hidden) return;
whoAsked = true;
openWho();
}
function afterWho() {
closeSheet();
toast(myName() + "さんで使います");
render();
if (tab === "gacha") gachaPage();
}
async function gDraw() {
if (gBusy) return;
gBusy = true;
var cap = $("g-cap");
cap.className = "capsule shake";
$("g-draw").disabled = true; $("g-draw").textContent = "ひいています…";
$("g-result").textContent = "ガラガラ…";
var t0 = Date.now(), res = null;
try { res = await api("drawGacha", gMe()); } catch (e) { gErr(e); }
// A jackpot announces itself before it opens: the capsule turns gold and rattles for a moment longer.
var bigWin = !!(res && res.result === "big" && !res.already);
if (bigWin) { cap.className = "capsule shake hot"; $("g-result").textContent = "……！？"; buzz([40, 70, 40, 70, 40, 70, 120]); }
setTimeout(function () {
gBusy = false;
$("g-draw").disabled = false; $("g-draw").textContent = "ガチャを引く";
if (!res) { cap.className = "capsule"; if (G && gMe() && !locked) gRender(""); return; }
G = res.state;
cap.className = "capsule open" + (res.result === "big" ? " big" : "");
gBar();
gRender(res.already ? "" : res.result === "big" ? "大当たり！「おねがい券」をゲット！" : (res.result === "s1" ? gLuck(gMe()) + "！" : "") + gLabel(res.result) + " ゲット！");
if (bigWin) jackpot();
else if (!res.already) { buzz(18); if (res.result === "s3") confetti(); }
}, bigWin ? 2300 : Math.max(0, 1300 - (Date.now() - t0)));
}
// One screen for both kinds of ticket: the jackpot in full, a small ticket in a quieter version of it.
function winShow(mini, title, kicker, name, tag) {
$("jp").className = "jp" + (mini ? " mini" : "");
$("jp-t").textContent = title; $("jp-k").textContent = kicker; $("jp-n").textContent = name; $("jp-f").textContent = tag;
$("jp-s").textContent = gMe() ? gMe() + "さん、おめでとう！" : "おめでとう！";
$("jp").hidden = false;
}
function jackpot() {
winShow(false, "大当たり！", "10% の大当たり", "おねがい券", "1枚ゲット！");
buzz([60, 80, 60, 80, 200]);
confetti(); setTimeout(confetti, 450); setTimeout(confetti, 1000); setTimeout(confetti, 1700);
}
async function gExchange() {
if (gBusy) return;
gBusy = true;
var had = {}, need = gNeed(), got = null;
G.players[gMe()].tickets.forEach(function (t) { had[t.id] = 1; });
$("g-exchange").disabled = true; $("g-exchange").textContent = "交換しています…";
try {
G = await api("exchangeStamps", gMe());
got = G.players[gMe()].tickets.filter(function (t) { return !had[t.id] && t.size !== "big"; })[0] || null;
} catch (e) { gErr(e); }
$("g-exchange").disabled = false;
gBusy = false;
gBar();
if (G && gMe()) gRender(got ? "「ちいさなおねがい券」ゲット！" : "");
if (got) { winShow(true, "ゲット！", "スタンプ" + need + "個と交換", "ちいさなおねがい券", tLuck(got)); buzz(18); confetti(); }
}
Array.prototype.forEach.call(TABS, function (t) { $("t-" + t).addEventListener("click", function () { setTab(t); }); });
$("hm-hero").addEventListener("click", function () { setTab("gacha"); });
$("jp-ok").addEventListener("click", function () { $("jp").hidden = true; });
$("img-file").addEventListener("change", function () {
var f = $("img-file").files && $("img-file").files[0], it = detailItem();
if (!f || !it) return;
if (!/^image\//.test(f.type)) { toast("画像を選んでください"); return; }
var rd = new FileReader();
rd.onload = function () { openCrop(it.id, rd.result); };
rd.onerror = function () { toast("この画像は読み込めませんでした"); };
rd.readAsDataURL(f);
});
$("crop-cancel").addEventListener("click", closeCrop);
$("crop-save").addEventListener("click", cropSave);
["crop-h1", "crop-h2"].forEach(function (hid, n) {
var h = $(hid);
function move(e) {
var box = $("crop-box").getBoundingClientRect();
if (!box.height) return;
var f = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
if (n === 0) crop.top = Math.min(f, crop.bottom - 0.08); else crop.bottom = Math.max(f, crop.top + 0.08);
cropDraw();
}
h.addEventListener("pointerdown", function (e) { try { h.setPointerCapture(e.pointerId); } catch (err) {} h.dataset.on = "1"; e.preventDefault(); });
h.addEventListener("pointermove", function (e) { if (h.dataset.on === "1") move(e); });
["pointerup", "pointercancel"].forEach(function (t) { h.addEventListener(t, function () { h.dataset.on = ""; }); });
});
$("vw-close").addEventListener("click", closeViewer);
$("vw-del").addEventListener("click", viewDelete);
$("vw-prev").addEventListener("click", function () { vw.i--; viewDraw(); });
$("vw-next").addEventListener("click", function () { vw.i++; viewDraw(); });
$("vw-img").addEventListener("click", function () { $("vw-stage").className = $("vw-stage").className === "vw-stage" ? "vw-stage zoom" : "vw-stage"; });
$("trash-open").addEventListener("click", function () { renderTrash(); openSheet("trash", "ごみ箱"); });
$("hm-next").addEventListener("click", function () { var it = items.find(function (x) { return x.id === nextId; }); if (it) openDetail(it); });
$("d-plan").addEventListener("change", function () { setPlan($("d-plan").value); });
function planExtra() {
var it = detailItem();
if (!it || !it.plan || it.done || readOnly) return;
var t = $("d-plan-time").value, n = $("d-plan-note").value.trim().slice(0, 40);
if (t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) t = "";
if (t === it.planTime && n === it.planNote) return;
patchLocal(it.id, { planTime: t, planNote: n });
enqueue({ fn: "saveItem", arg: { id: it.id, planTime: t, planNote: n } });
saveCache(); render(); renderDetail(); if (tab === "mem") renderCal();
toast("✓ 時間とひとことを保存しました");
}
$("d-plan-time").addEventListener("change", planExtra);
$("d-plan-note").addEventListener("change", planExtra);
$("d-went").addEventListener("change", function () {
var it = detailItem(), v = $("d-went").value;
if (!it || !it.done || readOnly || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v > ymd(new Date()) || v === it.doneOn) { renderDetail(); return; }
patchLocal(it.id, { doneOn: v });
enqueue({ fn: "saveItem", arg: { id: it.id, doneOn: v } });
saveCache(); render(); renderDetail(); if (tab === "mem") { renderCal(); renderMem(); }
buzz(12); toast("✓ 行った日を " + md(wentAt(detailItem())) + " にしました");
});
// Hand the planned day to the phone's own calendar, which can remind; this app cannot.
// It opens a ready-filled Google Calendar entry (an all-day event with the memo and the map link).
function gcal(title, dates, extra) { return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(title) + "&dates=" + dates + (extra || ""); }
function calLink(a, it) {
var d0 = it.plan.replace(/-/g, ""), n = planDate(it), dates, tz = "";
if (it.planTime) {
// a set time becomes a two-hour entry in Japan time
var h = Number(it.planTime.slice(0, 2)), m = it.planTime.slice(3), e = new Date(n.getFullYear(), n.getMonth(), n.getDate(), h + 2);
dates = d0 + "T" + it.planTime.replace(":", "") + "00/" + ymd(e).replace(/-/g, "") + "T" + ("0" + e.getHours()).slice(-2) + m + "00"; tz = "&ctz=Asia/Tokyo";
} else {
n = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
dates = d0 + "/" + ymd(n).replace(/-/g, "");
}
var note = [it.planNote, it.memo, it.url].filter(Boolean).join("\n");
a.href = gcal(it.title, dates, tz + (note ? "&details=" + encodeURIComponent(note) : ""));
}
$("d-plan-clear").addEventListener("click", function () { setPlan(""); });
$("pick-btn2").addEventListener("click", showPick);
$("g-draw").addEventListener("click", gDraw);
$("g-exchange").addEventListener("click", gExchange);
$("who-add").addEventListener("click", whoAdd);
$("g-switch").addEventListener("click", openWho);
// ---- start ----
async function refresh() {
var seq = writeSeq;
try {
var rows = await api("listItems", "all");
if (seq !== writeSeq || outbox.length) return;
var all = (rows || []).map(function (r) { return normalize(r.id, r); });
items = all.filter(function (x) { return !x.deleted; });
trash = all.filter(function (x) { return x.deleted; });
loaded = true; saveCache(); notice(""); render();
} catch (e) {
if (authFail(e)) return;
if (loaded) { if (gas) notice("通信できないため、前回の内容を表示しています。"); return; }
loaded = true;
if (gas) notice("リストを読み込めませんでした。通信を確認して、ページを開きなおしてください。");
else { notice("このページは、Googleで公開したURLから開くと使えます。"); setReadOnly(); }
render();
}
}
recall();
loadOutbox();
try { pass = localStorage.getItem("futari-pass") || ""; } catch (e) {}
try {
var cached = pass ? JSON.parse(localStorage.getItem("futari-cache") || "null") : null;
if (Array.isArray(cached)) { items = cached.filter(function (r) { return r && r.id; }).map(function (r) { return normalize(r.id, r); }); loaded = true; }
} catch (e) {}
if (pass) gRecall();
try { history.replaceState({ base: 1 }, ""); } catch (e) {}
guard();
setTab("home");
if (G) gBar();
render();
function sync() { if (locked) return; if (outbox.length) pump(); else refresh(); }
$("lock-form").addEventListener("submit", tryUnlock);
if (pass) sync(); else showLock("");
gLoad();
consumeShared();
setInterval(function () { if (gas && document.visibilityState === "visible") sync(); }, 20000);
document.addEventListener("visibilitychange", function () {
if (document.visibilityState === "hidden") { markSeen(); return; }
// Back after a real break: what was new last time is no longer new.
if (hiddenAt && Date.now() - hiddenAt > 60000 && !newOnly) { seenAt = hiddenAt; newsOff = false; render(); }
if (gas) { sync(); gLoad(); }
});
window.addEventListener("pagehide", markSeen);
window.addEventListener("pagehide", function () { if (!$("backdrop").hidden) draftKeep(); });
window.addEventListener("online", function () { netShow(); sync(); });
window.addEventListener("offline", netShow);
})();
