// Runs the real page script against a small stand-in for the browser, talking to the real server code
// (server/Code.gs) through stand-ins for the Google services. Two or more simulated phones share one sheet.
// Run from the repository root:  python3 tools/build.py && node test/app.test.js
const fs = require("fs");
const path = require("path"),
  root = path.join(__dirname, "..");
// The page is tested exactly as shipped: the script is taken out of the built index.html.
const src = fs.readFileSync(path.join(root, "index.html"), "utf8").match(/<script>([\s\S]*?)<\/script>/)[1],
  gsrc = fs.readFileSync(path.join(root, "server", "Code.gs"), "utf8");
function mkEl(id) {
  const o = mk0(id);
  let t = "";
  Object.defineProperty(o, "textContent", {
    get() {
      return t;
    },
    set(v) {
      t = v;
      o.childNodes.length = 0;
    }
  });
  return o;
}
function mk0(id) {
  return {
    id,
    value: "",
    hidden: false,
    dataset: {},
    style: {},
    h: {},
    childNodes: [],
    className: "",
    disabled: false,
    attrs: {},
    classList: { add() {}, toggle() {}, remove() {} },
    appendChild(c) {
      this.childNodes.push(c);
      return c;
    },
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    removeAttribute() {},
    addEventListener(t, f) {
      this.h[t] = f;
    },
    querySelectorAll() {
      return [];
    },
    focus() {},
    blur() {},
    closest() {
      return null;
    },
    content: { firstChild: {} },
    offsetWidth: 320,
    setPointerCapture() {}
  };
}
const sheets = {},
  props = {},
  cacheStore = {};
function mkSheet(nm) {
  const rows = [];
  let head = false;
  const o = {
    rows,
    name: nm,
    getName: () => o.name,
    setName(n) {
      if (sheets[n]) throw new Error("dup");
      delete sheets[o.name];
      o.name = n;
      sheets[n] = o;
    },
    hideSheet() {},
    copyTo() {
      const c = mkSheet("copy" + Math.random());
      c.appendRow(["h"]);
      rows.forEach(r => c.appendRow(r));
      sheets[c.name] = c;
      return c;
    },
    getLastRow: () => rows.length + (head ? 1 : 0),
    appendRow(r) {
      if (!head) {
        head = true;
        return;
      }
      rows.push(r.slice());
    },
    setFrozenRows() {},
    getRange(r, c, n, w) {
      return {
        setValue(v) {
          if (r >= 2) rows[r - 2][c - 1] = v;
        },
        getValues: () => rows.slice(r - 2, r - 2 + n).map(x => x.slice(c - 1, c - 1 + w)),
        setValues(v) {
          v.forEach((vr, i) =>
            vr.forEach((x, j) => {
              rows[r - 2 + i][c - 1 + j] = x;
            })
          );
        }
      };
    },
    deleteRow(r) {
      rows.splice(r - 2, 1);
    }
  };
  return o;
}
const ss = {
  getSheetByName: n => sheets[n] || null,
  insertSheet: n => (sheets[n] = mkSheet(n)),
  getSheets: () => Object.values(sheets),
  deleteSheet: s => {
    delete sheets[s.getName()];
  }
};
let T = new Date("2026-12-09T12:00:00+09:00").getTime();
const RealDate = Date;
class FDate extends RealDate {
  constructor(...a) {
    if (a.length) super(...a);
    else super(T);
  }
  static now() {
    return T;
  }
}
let RND = 0.5;
const env = {
  Math: Object.assign(Object.create(Math), { random: () => RND }),
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: {
    getUuid: () => "u" + Math.floor(Math.random() * 1e12),
    formatDate: d => new RealDate(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10)
  },
  CacheService: {
    getScriptCache: () => ({
      get: k => cacheStore[k] || null,
      put(k, v) {
        cacheStore[k] = v;
      }
    })
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: k => props[k] || null,
      setProperty(k, v) {
        props[k] = v;
      }
    })
  },
  ContentService: {
    MimeType: { JSON: "json" },
    createTextOutput: t => ({
      t,
      setMimeType() {
        return this;
      }
    })
  },
  Date: FDate
};
const names = Object.keys(env);
const server = new Function(...names, gsrc + ";return {doPost,listItems,saveItem};")(...names.map(k => env[k]));
const P = "CHANGE-ME";
const fetch = async (u, o) => {
  await new Promise(r => setTimeout(r, 3));
  const out = server.doPost({ postData: { contents: o.body } });
  return { ok: true, status: 200, json: async () => JSON.parse(out.t) };
};
const WHATS_V = (src.match(/var WHATS_V = "([^"]+)"/) || [])[1];
function client(search) {
  const els = {},
    store = { "futari-whatsnew": WHATS_V },
    win = {};
  let vis = "visible";
  const dh = {};
  const document = {
    getElementById: id =>
      els[id] ||
      (els[id] = Object.assign(
        mkEl(id),
        ["backdrop", "jp", "q-wrap", "lock", "tip", "news", "crop", "viewer"].includes(id) ? { hidden: true } : {}
      )),
    createElement: t => mkEl(t),
    createTextNode: t => ({ text: t }),
    addEventListener(t, f) {
      dh[t] = f;
    },
    get visibilityState() {
      return vis;
    }
  };
  const location = { search: search || "", pathname: "/f/" };
  let replaced = null;
  let depth = 0,
    left = false;
  const history = {
    pushState() {
      depth++;
    },
    replaceState(a, b, c) {
      if (c !== undefined) replaced = c;
      location.search = "";
    },
    back() {
      left = true;
    }
  };
  const window = {
    addEventListener(t, f) {
      win[t] = f;
    }
  };
  const localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem(k, v) {
      store[k] = String(v);
    },
    removeItem(k) {
      delete store[k];
    }
  };
  const c = {
    els,
    store,
    boot() {
      for (const k in els) delete els[k];
      new Function(
        "document",
        "window",
        "localStorage",
        "navigator",
        "setInterval",
        "fetch",
        "location",
        "history",
        "Date",
        "URLSearchParams",
        src
      )(document, window, localStorage, {}, () => 0, fetch, location, history, FDate, URLSearchParams);
    },
    back() {
      depth--;
      win.popstate();
    },
    get depth() {
      return depth;
    },
    get left() {
      return left;
    },
    hide() {
      vis = "hidden";
      dh.visibilitychange();
    },
    show() {
      vis = "visible";
      dh.visibilitychange();
    },
    get replaced() {
      return replaced;
    }
  };
  return c;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const assert = (c, m) => {
  if (!c) {
    console.log("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok  ", m);
};
const cards = c => c.els.list.childNodes.filter(n => /card/.test(n.className));
const flat = n => [n].concat(...(n.childNodes || []).map(flat));
const txt = n =>
  flat(n)
    .map(x => x.textContent || x.text || "")
    .join("|");
const btn = (card, cls) => flat(card).find(x => x.className && x.className.split(" ").includes(cls));
const rows = () => server.listItems(null, P);
const post = (fn, arg) => JSON.parse(server.doPost({ postData: { contents: JSON.stringify({ fn, arg, pass: P }) } }).t);
(async () => {
  const A = client(),
    B = client();
  A.store["futari-pass"] = P;
  A.store["futari-me"] = "たろう";
  A.store["futari-filter"] = JSON.stringify({ kind: "all", status: "all", tag: null });
  B.store["futari-pass"] = P;
  B.store["futari-me"] = "はな";
  B.store["futari-filter"] = A.store["futari-filter"];
  server.saveItem({ title: "すし屋", kind: "food", by: "たろう", createdAt: T - 9e6 }, P);
  server.saveItem({ title: "水族館", kind: "place", by: "はな", createdAt: T - 8e6 }, P);
  post("joinMember", "たろう");
  post("joinMember", "はな");
  A.boot();
  B.boot();
  await sleep(60);
  assert(!A.els["who-list"] || A.els["who-list"].childNodes.length === 0, "a known person is not asked who they are");
  assert(cards(A).length === 2, "list loads over the new connection");
  assert(A.els.news.hidden === true, "first visit shows no news banner");
  // hearts
  let sushiA = cards(A).find(c => /すし屋/.test(txt(c)));
  btn(sushiA, "want-tile").h.click();
  await sleep(40);
  assert(JSON.stringify(rows().find(r => r.title === "すし屋").want) === '["たろう"]', "heart saved for one person");
  // B is stale (has not reloaded) and hearts the same card: A's heart must survive
  let sushiB = cards(B).find(c => /すし屋/.test(txt(c)));
  btn(sushiB, "want-tile").h.click();
  await sleep(40);
  assert(
    rows()
      .find(r => r.title === "すし屋")
      .want.sort()
      .join() === "たろう,はな",
    "second heart from a stale phone keeps the first"
  );
  // editing the card elsewhere keeps hearts
  server.saveItem({ id: rows().find(r => r.title === "すし屋").id, memo: "予約いる" }, P);
  assert(rows().find(r => r.title === "すし屋").want.length === 2, "editing a card keeps hearts");
  A.hide();
  T += 5 * 60e3;
  A.show();
  await sleep(60);
  sushiA = cards(A)[0];
  assert(
    /すし屋/.test(txt(sushiA)) && /both/.test(sushiA.className) && /ふたりとも/.test(txt(sushiA)),
    "both-wanted card is marked and first"
  );
  // pick prefers both-wanted
  let hit = 0;
  for (let i = 0; i < 200; i++) {
    A.els["pick-btn"].h.click();
    if (A.els["pick-name"].textContent === "すし屋") hit++;
    A.els["pick-again"] && 0;
  }
  assert(
    A.els["pick-both"].hidden === (A.els["pick-name"].textContent !== "すし屋"),
    "pick view says when both want it"
  );
  // un-heart
  btn(cards(A)[0], "want-tile").h.click();
  await sleep(40);
  assert(
    rows()
      .find(r => r.title === "すし屋")
      .want.join() === "はな",
    "heart can be removed, other stays"
  );
  // news: B adds + marks done + reviews while A is away
  A.hide();
  T += 60 * 60e3;
  B.els["i-title"].value = "カフェ";
  B.els["add-btn"] && 0;
  server.saveItem({ title: "パン屋", kind: "food", by: "はな", createdAt: T }, P);
  const aq = cards(B).find(c => /水族館/.test(txt(c)));
  btn(aq, "check").h.click();
  await sleep(40);
  B.els["r-comment"].value = "たのしかった";
  B.els["review-form"].h.submit({ preventDefault() {} });
  await sleep(40);
  const r = rows().find(x => x.title === "水族館");
  assert(r.done && r.doneBy === "はな" && r.reviewBy === "はな" && r.reviewAt === T, "done/review record who did it");
  T += 10 * 60e3;
  A.show();
  await sleep(60);
  assert(
    A.els.news.hidden === false &&
      /はな/.test(A.els["news-text"].textContent) &&
      /追加 1件/.test(A.els["news-text"].textContent) &&
      /行った 1件/.test(A.els["news-text"].textContent) &&
      /感想 1件/.test(A.els["news-text"].textContent),
    "banner: " + A.els["news-text"].textContent
  );
  assert(cards(A).filter(c => flat(c).some(x => x.className === "nb")).length === 2, "two cards carry a badge");
  assert(B.els.news.hidden === true, "the person who did it sees no banner");
  A.els.news.h.click();
  console.log(
    cards(A).length,
    A.els["news-text"].textContent,
    cards(A).map(c => txt(c).slice(0, 40))
  );
  assert(
    cards(A).length === 2 && /新着だけ/.test(A.els["news-text"].textContent),
    "tapping the banner shows only the new ones"
  );
  A.els.news.h.click();
  assert(cards(A).length === 3 && A.els.news.hidden === true, "tapping again returns and clears the banner");
  // share target
  const C = client(
    "?title=" +
      encodeURIComponent("ラーメン一番") +
      "&text=" +
      encodeURIComponent("ラーメン一番\nhttps://maps.app.goo.gl/AbCd123")
  );
  C.store["futari-pass"] = P;
  C.store["futari-me"] = "たろう";
  C.boot();
  await sleep(40);
  assert(
    C.els["i-url"].value === "https://maps.app.goo.gl/AbCd123" &&
      C.els["i-title"].value === "ラーメン一番" &&
      C.els.backdrop.hidden === false,
    "shared place opens the add form filled in"
  );
  assert(C.replaced === "/f/", "shared text is removed from the address");
  const D = client("?text=" + encodeURIComponent("https://maps.app.goo.gl/Zz9"));
  D.boot();
  await sleep(20);
  assert(D.els.lock.hidden === false && D.els["i-url"].value === "", "locked: share waits for the password");
  D.els["lock-pass"].value = P;
  await D.els["lock-form"].h.submit({ preventDefault() {} });
  await sleep(40);
  assert(D.els["i-url"].value === "https://maps.app.goo.gl/Zz9", "after unlocking the shared link is filled in");
  // search
  A.els.q.value = "スイゾク";
  A.els.q.h.input();
  assert(cards(A).length === 1, "katakana reading of a common word finds the kanji name");
  A.els.q.value = "ぱん";
  A.els.q.h.input();
  assert(cards(A).length === 1 && /パン屋/.test(txt(cards(A)[0])), "hiragana finds katakana");
  A.els.q.value = "たのしかった";
  A.els.q.h.input();
  assert(cards(A).length === 1 && /水族館/.test(txt(cards(A)[0])), "search reaches comments and done cards");
  A.els.q.value = "はな ごはん";
  A.els.q.h.input();
  assert(cards(A).length === 1 && /パン屋/.test(txt(cards(A)[0])), "two words must both match");
  A.els.q.value = "zzz";
  A.els.q.h.input();
  assert(cards(A).length === 0 && /見つかりません/.test(txt(A.els.list)), "no match message");
  A.els["q-clear"].h.click();
  assert(cards(A).length === 3 && A.els["q-info"].hidden === true, "clearing restores the list");
  // readings
  A.els.q.value = "すいぞくかん";
  A.els.q.h.input();
  assert(cards(A).length === 1 && /水族館/.test(txt(cards(A)[0])), "a common kana reading finds the kanji name");
  A.els.q.value = "すし";
  A.els.q.h.input();
  assert(cards(A).length === 1 && /すし屋/.test(txt(cards(A)[0])), "kana still matches kana");
  A.els.q.value = "";
  A.els.q.h.input();
  // own reading field
  const pan = cards(A).find(c => /パン屋/.test(txt(c)));
  pan.h.click({
    target: {
      closest() {
        return null;
      }
    }
  });
  assert(
    A.els["detail-view"].hidden === false &&
      A.els["d-name"].textContent === "パン屋" &&
      A.els["item-form"].hidden === true,
    "tapping a card opens the read-only detail, not the editor"
  );
  const sent = decodeURIComponent((A.els["d-line"].href || "").split("text=")[1] || "");
  assert(
    /^https:\/\/line\.me\/R\/share\?text=/.test(A.els["d-line"].href) &&
      /^パン屋\nhttps:\/\/www\.google\.com\/maps\/search/.test(sent),
    "detail offers a LINE link carrying only the name and a map link: " + sent.replace(/\n/g, " / ").slice(0, 60)
  );
  A.els["d-want"].h.click();
  await sleep(40);
  assert(
    rows()
      .find(r => r.title === "パン屋")
      .want.join() === "たろう" && /たろう が行きたい/.test(txt(A.els["d-want"])),
    "heart works from the detail sheet"
  );
  A.els["d-edit"].h.click();
  assert(
    A.els["item-form"].hidden === false && A.els["i-title"].value === "パン屋",
    "edit opens from the detail sheet"
  );
  A.els["i-yomi"].value = "ぶーらんじぇりー";
  A.els["item-form"].h.submit({ preventDefault() {} });
  await sleep(40);
  assert(
    rows().find(r => r.title === "パン屋").yomi === "ぶーらんじぇりー" &&
      rows().find(r => r.title === "パン屋").want.length === 1,
    "reading is saved and hearts survive an edit"
  );
  A.els.q.value = "ブーランジェリー";
  A.els.q.h.input();
  assert(cards(A).length === 1 && /パン屋/.test(txt(cards(A)[0])), "the reading field is searchable");
  A.els["q-clear"].h.click();
  assert(A.els.tip.hidden === false, "swipe hint shows until dismissed");
  A.els["tip-ok"].h.click();
  assert(A.els.tip.hidden === true && A.store["futari-tip"] === "1", "swipe hint stays dismissed");
  // tabs
  assert(A.els["pg-home"].hidden === false && A.els["pg-list"].hidden === true, "app opens on the home tab");
  A.els["t-home"].h.click();
  assert(
    /たろうさん/.test(A.els["hm-hi"].textContent) && txt(A.els["hm-stats"]).replace(/\|/g, "").includes("これから"),
    "home greets by name and shows counts: " + txt(A.els["hm-stats"])
  );
  A.els["t-mem"].h.click();
  assert(
    A.els["pg-mem"].hidden === false &&
      /水族館/.test(txt(A.els["mem-body"])) &&
      /たのしかった/.test(txt(A.els["mem-body"])),
    "memories lists what was visited with its comment"
  );
  A.els["t-gacha"].h.click();
  await sleep(40);
  assert(A.els["pg-gacha"].hidden === false, "gacha has its own tab");
  A.els["t-list"].h.click();
  assert(
    A.els["pg-list"].hidden === false &&
      A.els["pg-gacha"].hidden === true &&
      A.els["t-list"].attrs["aria-current"] === "page",
    "list tab shows the list"
  );
  // planned day
  const kf = cards(A).find(c => /パン屋/.test(txt(c)));
  kf.h.click({
    target: {
      closest() {
        return null;
      }
    }
  });
  const dd = new Date(T + 9 * 3600e3 + 10 * 864e5).toISOString().slice(0, 10);
  A.els["d-plan"].value = dd;
  A.els["d-plan"].h.change();
  await sleep(40);
  assert(rows().find(r => r.title === "パン屋").plan === dd, "planned day is saved");
  assert(
    /✓/.test(A.els["d-plan-text"].textContent) &&
      /このまま閉じてOK/.test(A.els["d-plan-text"].textContent) &&
      /決めました/.test(txt(A.els.toast)),
    "after choosing a date the sheet says it is saved: " + A.els["d-plan-text"].textContent
  );
  flat(A.els.toast)
    .find(x => x.className === "undo")
    .h.click();
  await sleep(40);
  assert(
    rows().find(r => r.title === "パン屋").plan === "" && A.els["d-plan"].value === "",
    "undo takes the date back"
  );
  A.els["d-plan"].value = dd;
  A.els["d-plan"].h.change();
  await sleep(40);
  assert(
    /あと10日/.test(txt(cards(A)[0])) && /パン屋/.test(txt(cards(A)[0])),
    "card with a date shows the countdown and moves to the top: " + txt(cards(A)[0]).slice(0, 60)
  );
  A.els["t-home"].h.click();
  assert(
    A.els["hm-next"].hidden === false &&
      A.els["hm-next-n"].textContent === "10" &&
      A.els["hm-next-t"].textContent === "パン屋",
    "home shows the next outing with days left"
  );
  T += 10 * 864e5;
  A.els["t-home"].h.click();
  assert(A.els["hm-next-n"].textContent === "今日！", "on the day it says today");
  T += 864e5;
  A.els["t-home"].h.click();
  assert(
    A.els["hm-next"].hidden === true && /もう行った/.test(txt(A.els["hm-plans"])),
    "after the day passes it asks whether you went"
  );
  server.saveItem({ id: rows().find(r => r.title === "パン屋").id, plan: "not-a-date" }, P);
  assert(rows().find(r => r.title === "パン屋").plan === "", "server refuses a malformed date");
  T -= 11 * 864e5;
  // back button
  A.els.jp = A.els.jp || { hidden: true };
  A.els.jp.hidden = true;
  A.els["q-wrap"].hidden = true;
  A.els["q-clear"].h.click();
  A.els["t-list"].h.click();
  const bc = cards(A)[0];
  bc.h.click({
    target: {
      closest() {
        return null;
      }
    }
  });
  assert(A.els.backdrop.hidden === false, "(setup) a sheet is open on the list tab");
  A.els["d-edit"].h.click();
  assert(A.els["item-form"].hidden === false, "(setup) editor opened from the detail sheet");
  A.back();
  assert(
    A.els.backdrop.hidden === false && A.els["detail-view"].hidden === false && A.els["item-form"].hidden === true,
    "back from the editor returns to the detail sheet"
  );
  A.back();
  assert(
    A.els.backdrop.hidden === true && A.els["pg-list"].hidden === false && !A.left && A.depth === 1,
    "back closes the sheet and stays in the app"
  );
  A.els["q-open"].h.click();
  A.back();
  assert(A.els["q-wrap"].hidden === true && A.els["pg-list"].hidden === false, "back closes the search");
  A.back();
  assert(A.els["pg-home"].hidden === false && !A.left && A.depth === 1, "back from another tab returns to home");
  A.back();
  assert(
    !A.left && /もう一度/.test(A.els.toast.textContent) && A.depth === 1,
    "back on home asks once more instead of closing"
  );
  A.back();
  assert(A.left === true, "a second back right away leaves the app");
  // trash + backup
  A.els["t-list"].h.click();
  const before = rows().length,
    tid = rows().find(r => r.title === "すし屋").id;
  A.els["i-title"] && 0;
  // delete through the app (same call the swipe makes)
  post("deleteItem", tid);
  assert(
    rows().length === before - 1 && post("listItems", "all").result.find(r => r.id === tid).deleted > 0,
    "deleting moves the card to the trash: hidden from old screens, kept for the new one"
  );
  A.hide();
  T += 120e3;
  A.show();
  await sleep(60);
  assert(
    !cards(A).some(c => /すし屋/.test(txt(c))) && /ごみ箱（1）/.test(A.els["trash-open"].textContent),
    "the trashed card leaves the list and is counted in the trash"
  );
  A.els["trash-open"].h.click();
  assert(
    /すし屋/.test(txt(A.els["trash-list"])) && /あと30日/.test(txt(A.els["trash-list"])),
    "trash shows the card and the days left"
  );
  flat(A.els["trash-list"])
    .find(x => x.textContent === "もどす")
    .h.click();
  await sleep(40);
  assert(
    rows().some(r => r.id === tid) && cards(A).some(c => /すし屋/.test(txt(c))),
    "restore brings it back for both people"
  );
  const nb = () => Object.keys(sheets).filter(n => /^控え_items_/.test(n)).length,
    nb0 = nb();
  assert(
    nb0 >= 1 && sheets[Object.keys(sheets).find(n => /^控え_items_/.test(n))].rows.length > 0,
    "a copy of the sheet is kept on the first change of the day: " + Object.keys(sheets).join(",")
  );
  post("deleteItem", tid);
  T += 31 * 864e5;
  post("saveItem", { title: "あたらしい", kind: "food" });
  assert(
    !post("listItems", "all").result.some(r => r.id === tid) && nb() === nb0 + 1,
    "after 30 days the trash is emptied, and a new daily copy is made"
  );
  T -= 31 * 864e5;
  // asked who you are
  const F = client();
  F.store["futari-pass"] = P;
  F.els;
  F.boot();
  await sleep(80);
  assert(
    F.els.backdrop.hidden === false && F.els["who-view"].hidden === false && F.els["who-list"].childNodes.length === 2,
    "a new phone is asked who is using it, with a button per person"
  );
  F.els["who-list"].childNodes[1].h.click();
  assert(F.store["futari-me"] === "はな" && F.els.backdrop.hidden === true, "one tap picks the name");
  // found on Instagram: link kept, name can wait
  const I = client("?text=" + encodeURIComponent("https://www.instagram.com/reel/AbC123/?igsh=xyz"));
  I.store["futari-pass"] = P;
  I.store["futari-me"] = "たろう";
  I.boot();
  await sleep(60);
  assert(
    I.els["i-insta"].value === "https://www.instagram.com/reel/AbC123/?igsh=xyz" &&
      I.els["i-url"].value === "" &&
      I.els.backdrop.hidden === false,
    "a link shared from Instagram lands in the Instagram slot of the add form"
  );
  I.els["item-form"].h.submit({ preventDefault() {} });
  await sleep(60);
  const ig = post("listItems", "all").result.find(r => r.insta);
  assert(
    ig &&
      ig.title === "（なまえはあとで）" &&
      ig.insta === "https://www.instagram.com/reel/AbC123/?igsh=xyz" &&
      ig.url === "",
    "it can be saved without a name"
  );
  const igc = cards(I).find(c => /なまえはあとで/.test(txt(c)));
  const links = flat(igc).filter(x => x.className && /\blink\b/.test(x.className));
  assert(
    links.length === 1 && /insta/.test(links[0].className) && links[0].attrs.href === ig.insta,
    "its card has an Instagram button and no map button yet"
  );
  igc.h.click({
    target: {
      closest() {
        return null;
      }
    }
  });
  I.els["d-edit"].h.click();
  assert(
    I.els["i-title"].value === "" && I.els["i-insta"].value === ig.insta,
    "editing shows an empty name box, not the placeholder"
  );
  I.els["i-title"].value = "レモンのカフェ";
  I.els["item-form"].h.submit({ preventDefault() {} });
  await sleep(60);
  const ig2 = post("listItems", "all").result.find(r => r.id === ig.id);
  assert(ig2.title === "レモンのカフェ" && ig2.insta === ig.insta, "adding the name later keeps the Instagram link");
  const c2 = cards(I).find(c => /レモンのカフェ/.test(txt(c)));
  assert(
    flat(c2).filter(x => x.className && /\blink\b/.test(x.className)).length === 2,
    "once named, the card has both a map button and an Instagram button"
  );
  I.els["i-url"] && 0;
  // an Instagram link pasted into the main box is moved to the right slot
  I.els["add-btn"].h.click();
  I.els["i-url"].value = "https://instagram.com/p/ZZZ/";
  I.els["i-title"].value = "夜パフェ";
  I.els["item-form"].h.submit({ preventDefault() {} });
  await sleep(60);
  const ig3 = post("listItems", "all").result.find(r => r.title === "夜パフェ");
  assert(
    ig3.insta === "https://instagram.com/p/ZZZ/" && ig3.url === "",
    "an Instagram link put in the main link box is filed as Instagram"
  );
  // open the map from the add form
  I.els["add-btn"].h.click();
  assert(
    I.els["i-maps"].hidden === false && I.els["i-maps-hint"].hidden === false,
    "the add form offers to open the map"
  );
  I.els["i-title"].value = "";
  I.els["i-maps"].h.click();
  assert(I.els["i-maps"].href === "https://www.google.com/maps", "with no name typed it opens the map itself");
  I.els["i-title"].value = "うなぎ 川";
  I.els["i-maps"].h.click();
  assert(
    /maps\/search\/\?api=1&query=/.test(I.els["i-maps"].href) &&
      decodeURIComponent(I.els["i-maps"].href).endsWith("うなぎ 川"),
    "with a name typed it opens the map searching for that name"
  );
  I.els["i-title"].value = "";
  // pictures on a card
  const pid = rows().find(r => r.title === "レモンのカフェ").id;
  const big = "data:image/jpeg;base64," + "A".repeat(100000); // spans three cells on the sheet
  const up = post("addImage", { item: pid, data: big, w: 1080, h: 1500 });
  assert(
    up.ok && up.result.imgs.length === 1 && sheets.images.rows.filter(r => r[0] === up.result.id).length === 3,
    "a picture is stored in pieces on its own sheet"
  );
  assert(post("getImage", up.result.id).result === big, "and comes back exactly as it went in");
  assert(rows().find(r => r.id === pid).imgs[0].id === up.result.id, "the card remembers which pictures it has");
  post("saveItem", { id: pid, memo: "窓ぎわの席" });
  assert(rows().find(r => r.id === pid).imgs.length === 1, "editing the card keeps its pictures");
  assert(
    post("saveItem", { id: pid, imgs: [] }).ok && rows().find(r => r.id === pid).imgs.length === 1,
    "a card edit cannot drop or forge pictures"
  );
  assert(
    post("addImage", { item: pid, data: "<script>", w: 1, h: 1 }).error === "bad image" &&
      post("addImage", { item: pid, data: "data:image/jpeg;base64," + "A".repeat(400000), w: 1, h: 1 }).error ===
        "image too large",
    "things that are not small pictures are refused"
  );
  for (let k = 0; k < 3; k++) post("addImage", { item: pid, data: "data:image/webp;base64,QUJD", w: 10, h: 10 });
  assert(
    post("addImage", { item: pid, data: "data:image/webp;base64,QUJD", w: 10, h: 10 }).error === "too many images",
    "a fifth picture on one card is refused"
  );
  assert(
    JSON.parse(
      server.doPost({ postData: { contents: JSON.stringify({ fn: "getImage", arg: up.result.id, pass: "x" }) } }).t
    ).error === "bad pass",
    "pictures are not handed out without the password"
  );
  // the phone
  I.hide();
  T += 120e3;
  I.show();
  await sleep(60);
  const pc = cards(I).find(c => /レモンのカフェ/.test(txt(c)));
  assert(/画像4/.test(txt(pc)), "the list card says how many pictures it has");
  pc.h.click({
    target: {
      closest() {
        return null;
      }
    }
  });
  await sleep(40);
  const th = I.els["d-imgs"].childNodes;
  assert(
    th.length === 4 &&
      th.every(b => b.className === "thumb") &&
      th[0].childNodes[0].src === big &&
      /4 \/ 4/.test(I.els["d-imgs-label"].textContent),
    "opening the card shows its pictures, and no add button once it is full"
  );
  th[1].h.click();
  await sleep(20);
  assert(
    I.els.viewer.hidden === false &&
      I.els["vw-count"].textContent === "2 / 4" &&
      I.els["vw-img"].src === "data:image/webp;base64,QUJD",
    "tapping a picture opens it large"
  );
  I.els["vw-del"].h.click();
  assert(
    /もう一度/.test(I.els["vw-del"].textContent) && rows().find(r => r.id === pid).imgs.length === 4,
    "deleting asks once more first"
  );
  I.els["vw-del"].h.click();
  await sleep(60);
  assert(
    rows().find(r => r.id === pid).imgs.length === 3 &&
      I.els["vw-count"].textContent === "2 / 3" &&
      I.els["d-imgs"].childNodes.length === 4 &&
      I.els["d-imgs"].childNodes[3].className === "thumb-add",
    "after deleting one, three remain and the add button is back"
  );
  I.back();
  assert(
    I.els.viewer.hidden === true && I.els.backdrop.hidden === false,
    "back closes the large picture and returns to the card"
  );
  // the picture viewer must not disturb the list/tile setting (they once shared a variable name)
  I.back();
  I.els["t-list"].h.click();
  const gv = { dataset: { v: "grid" } };
  I.els["f-view"].h.click({
    target: {
      closest() {
        return gv;
      }
    }
  });
  assert(
    I.els.list.className === "list grid" && I.store["futari-view"] === "grid",
    "after using the viewer, switching to tiles still works"
  );
  const lv = { dataset: { v: "list" } };
  I.els["f-view"].h.click({
    target: {
      closest() {
        return lv;
      }
    }
  });
  assert(I.els.list.className === "list", "and back to the list");
  // cleanup when the card is finally purged
  const imgRows = sheets.images.rows.length;
  post("deleteItem", pid);
  T += 31 * 864e5;
  post("saveItem", { title: "そのあと", kind: "food" });
  assert(
    imgRows > 0 && sheets.images.rows.length === 0,
    "when a trashed card is finally removed, its pictures go with it"
  );
  T -= 31 * 864e5;
  // jackpot
  const E = client();
  E.store["futari-pass"] = P;
  E.store["futari-me"] = "たろう";
  E.boot();
  await sleep(60);
  E.els["t-gacha"].h.click();
  await sleep(40);
  RND = 0.95;
  E.els["g-draw"].h.click();
  await sleep(60);
  assert(
    /hot/.test(E.els["g-cap"].className) && E.els.jp === undefined,
    "a jackpot is teased first: capsule turns gold, overlay not yet shown"
  );
  await sleep(2400);
  assert(E.els.jp.hidden === false && /たろうさん/.test(E.els["jp-s"].textContent), "then the jackpot screen appears");
  E.els["jp-ok"].h.click();
  assert(
    E.els.jp.hidden === true && /おねがい券/.test(E.els["g-result"].textContent),
    "closing it returns to the gacha page with the result"
  );
  RND = 0.5;
  // instant gacha card from the phone's saved copy
  assert(/"drawnToday":"big"/.test(E.store["futari-gacha"] || ""), "gacha state is kept on the phone");
  E.boot();
  assert(
    E.els["hm-hero"].hidden === false && /おねがい券/.test(E.els["hm-hero-t"].textContent),
    "home gacha card shows immediately on reopen, before any reply: " + E.els["hm-hero-t"].textContent
  );
  await sleep(60);
  T += 864e5;
  E.boot();
  assert(
    E.els["hm-hero-t"].textContent === "今日のガチャ" && E.els["g-dot"].hidden === false,
    "next day the saved copy offers a new draw"
  );
  await sleep(60);
  T -= 864e5;
  E.store["futari-gacha"] = '{"members":["x"],"players":{}}';
  E.boot();
  assert(
    E.els["hm-hero"].hidden !== false ? true : !/undefined/.test(E.els["hm-hero-t"].textContent),
    "a broken saved copy is ignored"
  );
  await sleep(60);
  // a wish made with a ticket is shown to the other person
  const allText = n =>
    (typeof n.textContent === "string" ? n.textContent : "") + (n.childNodes || []).map(allText).join("");
  post("joinMember", "はな");
  RND = 0.95;
  post("drawGacha", "はな");
  RND = 0.5;
  const tk = post("gachaState", null).result.players["はな"].tickets[0];
  E.store["futari-gacha"] = "";
  E.boot();
  await sleep(60);
  const cnt = c => +(c.els["hm-sub"].textContent.match(/あたらしいことが(\d+)件/) || [0, 0])[1],
    c0 = cnt(E);
  assert(
    !/おねがい：/.test(allText(E.els["hm-news"])) && E.els["g-dot"].hidden === true,
    "an unused ticket shows nothing on the other phone"
  );
  T += 5000;
  post("useTicket", { name: "はな", id: tk.id, wish: "肩もみ" });
  E.boot();
  await sleep(60);
  assert(
    /はな からのおねがい：肩もみ/.test(allText(E.els["hm-news"])) && E.els["hm-news-h"].hidden === false,
    "a wish from the other person appears on home: " + allText(E.els["hm-news"])
  );
  assert(
    cnt(E) === c0 + 1 && E.els["g-dot"].hidden === false,
    "it counts as news and puts a dot on the gacha tab: " +
      E.els["hm-sub"].textContent +
      " dot " +
      E.els["g-dot"].hidden
  );
  const H = client();
  H.store["futari-pass"] = P;
  H.store["futari-me"] = "はな";
  H.boot();
  await sleep(60);
  assert(!/おねがい：/.test(allText(H.els["hm-news"])), "the person who made the wish is not told about their own");
  E.store["futari-seen"] = String(T + 1000);
  T += 2 * 864e5;
  E.boot();
  await sleep(60);
  assert(
    /肩もみ/.test(allText(E.els["hm-news"])) && cnt(E) === E.els["hm-news"].childNodes.length - 1,
    "two days later it is still on home, no longer counted as new: " +
      E.els["hm-sub"].textContent +
      " / " +
      allText(E.els["hm-news"])
  );
  T += 2 * 864e5;
  E.boot();
  await sleep(60);
  assert(/肩もみ/.test(allText(E.els["hm-news"])), "an ungranted wish stays on home however long it takes");
  const findNode = (n, f) => (f(n) ? n : (n.childNodes || []).reduce((a, c) => a || findNode(c, f), null));
  const okb = () => findNode(E.els["hm-news"], n => n.className === "ok" || n.className === "ok sure");
  assert(
    post("grantTicket", { name: "はな", id: tk.id }).ok === false,
    "the person who made the wish cannot mark it granted"
  );
  okb().h.click();
  assert(
    okb().textContent === "もう一度で確定" && !post("gachaState", null).result.players["はな"].tickets[0].doneAt,
    "the first tap only asks again"
  );
  okb().h.click();
  await sleep(60);
  assert(
    post("gachaState", null).result.players["はな"].tickets[0].doneAt > 0 && !/肩もみ/.test(allText(E.els["hm-news"])),
    "the second tap records it and the wish leaves home"
  );
  H.boot();
  await sleep(60);
  assert(
    /たろう が叶えてくれた：肩もみ/.test(allText(H.els["hm-news"])),
    "the person who wished is told it was granted: " + allText(H.els["hm-news"])
  );
  H.els["t-gacha"].h.click();
  await sleep(40);
  assert(/に叶えた/.test(allText(H.els["g-tickets"])), "and the ticket says so");
  E.store["futari-gacha"] = JSON.stringify({
    members: ["たろう", "はな"],
    today: new RealDate(T + 9 * 3600e3).toISOString().slice(0, 10),
    players: {
      たろう: { stamps: 0, drawnToday: false, tickets: [] },
      はな: {
        stamps: 0,
        drawnToday: false,
        tickets: [{ id: "z", size: "small", at: T - 9 * 864e5, usedAt: T - 8 * 864e5, wish: "むかしの" }]
      }
    }
  });
  E.boot();
  assert(
    !/むかしの/.test(allText(E.els["hm-news"])),
    "with a server that cannot record it, an old wish still leaves after three days"
  );
  await sleep(60);
  // a single stamp comes with a fortune
  E.els["t-gacha"].h.click();
  await sleep(40);
  E.els["g-draw"].h.click();
  await sleep(1500);
  const lk = (E.els["g-result"].textContent.match(/^(大吉|中吉|小吉|レモンサワー)！スタンプ1個 ゲット！$/) || [])[1];
  assert(!!lk, "one stamp announces a fortune: " + E.els["g-result"].textContent);
  E.boot();
  assert(
    E.els["hm-hero-t"].textContent === "今日は「" + lk + "・スタンプ1個」でした",
    "the same fortune is shown for the rest of the day: " + E.els["hm-hero-t"].textContent
  );
  await sleep(60);
  H.boot();
  await sleep(60);
  H.els["t-gacha"].h.click();
  await sleep(40);
  assert(
    allText(H.els["g-other"]).indexOf("今日は「" + lk + "・スタンプ1個」を引きました") >= 0,
    "and the other phone sees the same one"
  );
  const seen = {};
  for (let i = 0; i < 400; i++) {
    const m = src.match(/function hmix[\s\S]*?\n}/)[0] + src.match(/function gLuck[\s\S]*?\n}/)[0];
    seen[
      new Function("G", "gDay", "LUCK", m + ";return gLuck")({ today: "2026-" + i }, null, [
        "大吉",
        "中吉",
        "小吉",
        "レモンサワー"
      ])("たろう")
    ] = 1;
  }
  assert(Object.keys(seen).length === 4, "all four fortunes come up over time");
  // the lemon sour day swaps the capsule for a glass
  const luckOf = (n, day) =>
    new Function(
      "G",
      "gDay",
      "LUCK",
      src.match(/function hmix[\s\S]*?\n}/)[0] + src.match(/function gLuck[\s\S]*?\n}/)[0] + ";return gLuck"
    )({ today: day }, null, ["大吉", "中吉", "小吉", "レモンサワー"])(n);
  const jst = t => new RealDate(t + 9 * 3600e3).toISOString().slice(0, 10);
  let dl = 1;
  while (luckOf("たろう", jst(T + dl * 864e5)) !== "レモンサワー") dl++;
  T += dl * 864e5;
  E.boot();
  await sleep(60);
  E.els["t-gacha"].h.click();
  await sleep(40);
  E.els["g-draw"].h.click();
  await sleep(1500);
  assert(
    /^レモンサワー！/.test(E.els["g-result"].textContent) && E.els["g-cap"].className === "capsule lemon",
    "on a lemon sour day the capsule turns into a glass: " +
      E.els["g-result"].textContent +
      " / " +
      E.els["g-cap"].className
  );
  T += 864e5;
  RND = 0.7;
  E.boot();
  await sleep(60);
  E.els["t-gacha"].h.click();
  await sleep(40);
  assert(E.els["g-cap"].className === "capsule", "next day it is a capsule again");
  RND = 0.5;
  // seven stamps buy a small ticket; the ticket has a fortune and is announced on a quieter win screen
  const day = n => new RealDate(T - n * 864e5);
  sheets.gacha.rows.push(
    ["s1", day(9), "はな", "draw", "s3", "", ""],
    ["s2", day(8), "はな", "draw", "s3", "", ""],
    ["s3", day(7), "はな", "draw", "s1", "", ""]
  );
  assert(
    post("gachaState", null).result.need === 7 && post("gachaState", null).result.players["はな"].stamps === 7,
    "the server asks for seven stamps"
  );
  H.boot();
  await sleep(60);
  assert(
    /スタンプ 7 \/ 7/.test(H.els["hm-hero-s"].textContent),
    "home counts stamps out of seven: " + H.els["hm-hero-s"].textContent
  );
  H.els["t-gacha"].h.click();
  await sleep(40);
  assert(
    H.els["g-exchange"].hidden === false &&
      /^7個で/.test(H.els["g-exchange"].textContent) &&
      H.els["g-dots"].childNodes.length === 7,
    "the exchange opens at seven, with seven dots"
  );
  H.els["g-exchange"].h.click();
  await sleep(60);
  const sf = H.els["jp-f"].textContent;
  assert(
    H.els.jp.hidden === false &&
      H.els.jp.className === "jp mini" &&
      H.els["jp-n"].textContent === "ちいさなおねがい券" &&
      /^(大吉|中吉|小吉)$/.test(sf),
    "a small ticket is announced with its fortune: " + sf
  );
  assert(
    /スタンプ 0個/.test(H.els["g-stamp-label"].textContent) &&
      allText(H.els["g-tickets"]).indexOf("ちいさなおねがい券・" + sf) >= 0,
    "seven stamps are spent and the ticket keeps that fortune"
  );
  H.els["jp-ok"].h.click();
  E.boot();
  await sleep(60);
  E.els["t-gacha"].h.click();
  await sleep(40);
  assert(
    allText(E.els["g-other"]).indexOf("ちいさなおねがい券・" + sf) >= 0,
    "the other phone reads the same fortune on it"
  );
  const st0 = post("gachaState", null).result.players["たろう"].stamps;
  sheets.gacha.rows.push(["s4", day(6), "たろう", "exchange", -10, "", ""]);
  assert(
    post("gachaState", null).result.players["たろう"].stamps === st0 - 10,
    "an exchange made under the old rule still counts as ten"
  );
  sheets.gacha.rows.pop();
  E.store["futari-gacha"] = JSON.stringify({
    members: ["たろう"],
    today: jst(T),
    players: { たろう: { stamps: 3, drawnToday: false, tickets: [] } }
  });
  E.boot();
  assert(
    /スタンプ 3 \/ 10/.test(E.els["hm-hero-s"].textContent),
    "with a server that does not say, the page still counts to ten"
  );
  await sleep(60);
  // both drawing on the same day gives each a bonus stamp
  T += 864e5;
  RND = 0.5;
  const stOf = n => post("gachaState", null).result.players[n].stamps,
    t0 = stOf("たろう"),
    h0 = stOf("はな");
  E.store["futari-gacha"] = "";
  E.boot();
  await sleep(60);
  assert(
    E.els["hm-hero-p"].hidden === false && /ふたりとも引くと、スタンプ \+1/.test(E.els["hm-hero-p"].textContent),
    "home says what the pair bonus is: " + E.els["hm-hero-p"].textContent
  );
  const hd = post("drawGacha", "はな");
  assert(
    hd.result.state.pair === false && stOf("はな") === h0 + 1 && stOf("たろう") === t0,
    "one person drawing gives no bonus yet"
  );
  E.boot();
  await sleep(60);
  assert(
    /はな はもう引いたよ。引くとふたりに \+1/.test(E.els["hm-hero-p"].textContent),
    "the other phone is told a draw would complete the pair"
  );
  E.els["t-gacha"].h.click();
  await sleep(40);
  E.els["g-draw"].h.click();
  await sleep(1500);
  assert(
    stOf("たろう") === t0 + 2 && stOf("はな") === h0 + 2 && post("gachaState", null).result.pair === true,
    "when the second person draws, both get one extra stamp"
  );
  assert(
    E.els["g-pair"].hidden === false &&
      /ふたりそろった！ボーナス \+1/.test(E.els["g-pair"].textContent) &&
      /^(大吉|中吉|小吉|レモンサワー)！スタンプ1個 ゲット！$/.test(E.els["g-result"].textContent),
    "and the gacha page says so"
  );
  H.boot();
  await sleep(60);
  assert(
    /ふたりそろった/.test(H.els["hm-hero-p"].textContent) &&
      new RegExp("スタンプ " + (h0 + 2) + " / 7").test(H.els["hm-hero-s"].textContent),
    "the first person sees the bonus arrive: " + H.els["hm-hero-s"].textContent
  );
  sheets.gacha.rows.push(
    ["o1", new RealDate("2026-12-01T12:00:00+09:00"), "たろう", "draw", "s1", "", ""],
    ["o2", new RealDate("2026-12-01T13:00:00+09:00"), "はな", "draw", "s1", "", ""]
  );
  assert(stOf("たろう") === t0 + 3 && stOf("はな") === h0 + 3, "days before the bonus began earn none");
  sheets.gacha.rows.pop();
  sheets.gacha.rows.pop();
  E.store["futari-gacha"] = JSON.stringify({
    members: ["たろう", "はな"],
    need: 7,
    today: jst(T),
    players: {
      たろう: { stamps: 3, drawnToday: false, tickets: [] },
      はな: { stamps: 1, drawnToday: false, tickets: [] }
    }
  });
  E.boot();
  assert(E.els["hm-hero-p"].hidden === true, "with a server that has no bonus, nothing is promised");
  await sleep(60);
  // the sheet that comes up from the bottom can be dragged back down
  E.boot();
  await sleep(60);
  const sh = () => E.els.sheet,
    touch = y => ({ touches: [{ clientY: y }], cancelable: true, preventDefault() {} });
  E.els["add-btn"].h.click();
  assert(E.els.backdrop.hidden === false, "the add sheet is open");
  sh().h.touchstart(touch(200));
  sh().h.touchmove(touch(230));
  sh().h.touchend({});
  await sleep(220);
  assert(E.els.backdrop.hidden === false && !sh().style.transform, "a short drag lets the sheet spring back");
  sh().h.touchstart(touch(200));
  sh().h.touchmove(touch(260));
  sh().h.touchmove(touch(360));
  assert(/translateY\(160px\)/.test(sh().style.transform), "the sheet follows the finger: " + sh().style.transform);
  sh().h.touchend({});
  await sleep(220);
  assert(E.els.backdrop.hidden === true && !sh().style.transform, "a long drag down closes it");
  E.els["add-btn"].h.click();
  sh().scrollTop = 120;
  sh().h.touchstart(touch(200));
  sh().h.touchmove(touch(400));
  sh().h.touchend({});
  await sleep(220);
  assert(E.els.backdrop.hidden === false, "dragging while the sheet is scrolled down only scrolls");
  sh().scrollTop = 0;
  sh().h.touchstart(touch(300));
  sh().h.touchmove(touch(200));
  sh().h.touchmove(touch(500));
  sh().h.touchend({});
  await sleep(220);
  assert(E.els.backdrop.hidden === false, "a drag that starts upward is a scroll, not a close");
  E.els.backdrop.hidden = true;
  // the other person's jackpot and lemon sour show up on home
  T += 864e5;
  E.store["futari-seen"] = String(T - 1000);
  RND = 0.95;
  post("drawGacha", "はな");
  RND = 0.5;
  E.boot();
  await sleep(60);
  assert(
    /はな が大当たり！「おねがい券」をゲット/.test(allText(E.els["hm-news"])) && E.els["g-dot"].hidden === false,
    "the other person's jackpot is news: " + allText(E.els["hm-news"])
  );
  let dh = 1;
  while (luckOf("はな", jst(T + dh * 864e5)) !== "レモンサワー") dh++;
  T += dh * 864e5;
  E.store["futari-seen"] = String(T - 1000);
  post("drawGacha", "はな");
  E.boot();
  await sleep(60);
  assert(/はな の今日のおみくじは レモンサワー/.test(allText(E.els["hm-news"])), "so is the other person's lemon sour");
  H.boot();
  await sleep(60);
  assert(!/レモンサワー/.test(allText(H.els["hm-news"])), "nobody is given news about their own draw");
  // a half-written new card comes back the next time the form opens
  E.boot();
  await sleep(60);
  E.els["add-btn"].h.click();
  E.els["i-title"].value = "かきかけのお店";
  E.els["i-memo"].value = "あとで調べる";
  E.els.sheet.h.touchstart(touch(200));
  E.els.sheet.h.touchmove(touch(260));
  E.els.sheet.h.touchmove(touch(400));
  E.els.sheet.h.touchend({});
  await sleep(220);
  assert(
    E.els.backdrop.hidden === true && /かきかけのお店/.test(E.store["futari-draft"] || ""),
    "closing a half-written card keeps it"
  );
  E.els["add-btn"].h.click();
  assert(
    E.els["i-title"].value === "かきかけのお店" &&
      E.els["i-memo"].value === "あとで調べる" &&
      /書きかけを戻しました/.test(E.els.toast.textContent),
    "opening the form again brings it back: " + E.els["i-title"].value
  );
  const nBefore = sheets.items.rows.length;
  E.els["item-form"].h.submit({ preventDefault() {} });
  await sleep(80);
  assert(!E.store["futari-draft"] && sheets.items.rows.length === nBefore + 1, "saving it clears the kept copy");
  const fl = findNode(E.els.list, n => / flash/.test(n.className || ""));
  assert(
    !!fl && /かきかけのお店/.test(allText(fl)) && E.els.backdrop.hidden === true,
    "the new card is marked to glow in the list: " + (fl && fl.className)
  );
  E.els["add-btn"].h.click();
  assert(E.els["i-title"].value === "", "a fresh form is empty after that");
  E.els["i-title"].value = "やめるやつ";
  E.els.backdrop.h.click({ target: E.els.backdrop });
  E.els["add-btn"].h.click();
  findNode(E.els.toast, n => n.className === "undo").h.click();
  assert(E.els["i-title"].value === "" && !E.store["futari-draft"], "the kept copy can be thrown away from the notice");
  E.els.backdrop.h.click({ target: E.els.backdrop });
  // buttons that wait for the server say so
  H.boot();
  await sleep(60);
  H.els["t-gacha"].h.click();
  await sleep(40);
  if (!H.els["g-draw"].hidden) {
    H.els["g-draw"].h.click();
    assert(
      H.els["g-draw"].disabled === true && H.els["g-draw"].textContent === "ひいています…",
      "the draw button says it is working"
    );
    await sleep(1500);
    assert(H.els["g-draw"].textContent === "ガチャを引く", "and goes back afterwards");
  }
  // home shows four news rows and keeps the rest behind one line
  E.store["futari-seen"] = String(T - 1000);
  for (let i = 0; i < 6; i++)
    post("saveItem", {
      id: "newsrow-" + i,
      create: true,
      title: "しんちゃく" + i,
      kind: "food",
      by: "はな",
      createdAt: T + i
    });
  E.boot();
  await sleep(80);
  const nr = E.els["hm-news"].childNodes,
    shownRows = nr.filter(n => /nrow/.test(n.className) && !n.hidden).length,
    more = nr.find(n => n.className === "more");
  assert(
    shownRows === 4 && !!more && /^ほか \d+件を見る$/.test(more.textContent),
    "only four news rows show at first: " + shownRows + " / " + (more && more.textContent)
  );
  more.h.click();
  assert(
    E.els["hm-news"].childNodes.filter(n => /nrow/.test(n.className) && !n.hidden).length >= 6 &&
      !E.els["hm-news"].childNodes.find(n => n.className === "more"),
    "the line opens the rest"
  );
  // wording: the list and the add sheet are not only about places to go
  E.boot();
  await sleep(80);
  E.els["add-btn"].h.click();
  assert(
    E.els["sheet-title"].textContent === "追加",
    "the add sheet is simply called add: " + E.els["sheet-title"].textContent
  );
  E.els.backdrop.h.click({ target: E.els.backdrop });
  // the gacha explains itself, and a phone is told once what changed
  E.els["t-gacha"].h.click();
  await sleep(40);
  E.els["g-rules"].h.click();
  assert(
    E.els["info-view"].hidden === false &&
      E.els["sheet-title"].textContent === "ガチャのルール" &&
      /スタンプ7個で「ちいさなおねがい券」1枚/.test(allText(E.els["info-body"])) &&
      /ふたりとも引くと/.test(allText(E.els["info-body"])),
    "the rules sheet states the current numbers"
  );
  E.els.backdrop.h.click({ target: E.els.backdrop });
  delete E.store["futari-whatsnew"];
  E.boot();
  await sleep(80);
  assert(
    E.els.backdrop.hidden === false &&
      E.els["sheet-title"].textContent === "新しくなったこと" &&
      E.els["info-body"].childNodes.length >= 2 &&
      E.store["futari-whatsnew"] === WHATS_V,
    "what changed is shown once after an update"
  );
  E.boot();
  await sleep(80);
  assert(E.els.backdrop.hidden === true, "and not again");
  // calendar: planned days and days we went, a month at a time; a day can be given something from the list
  E.boot();
  await sleep(80);
  E.els["t-mem"].h.click();
  const jd = new RealDate(T + 9 * 3600e3),
    ymdT = jd.toISOString().slice(0, 10);
  assert(
    E.els["cal-view"].hidden === false &&
      E.els["mem-body"].hidden === true &&
      E.els["cal-month"].textContent === jd.getUTCFullYear() + "年" + (jd.getUTCMonth() + 1) + "月",
    "the calendar opens on this month: " + E.els["cal-month"].textContent
  );
  const cells = () => E.els["cal-grid"].childNodes.filter(n => /^cd(?! off)/.test(n.className));
  const dim = new RealDate(Date.UTC(jd.getUTCFullYear(), jd.getUTCMonth() + 1, 0)).getUTCDate();
  assert(
    cells().length === dim &&
      cells().filter(n => / now/.test(n.className)).length === 1 &&
      / on/.test(cells()[jd.getUTCDate() - 1].className),
    "one cell per day, today marked and chosen"
  );
  post("saveItem", {
    id: "calplan-1",
    create: true,
    title: "カレンダーのよてい",
    kind: "place",
    by: "はな",
    createdAt: T
  });
  E.boot();
  await sleep(80);
  E.els["t-mem"].h.click();
  const addB = () => findNode(E.els["cal-day"], n => /cal-add/.test(n.className || ""));
  assert(!!addB() && /予定はまだありません/.test(allText(E.els["cal-day"])), "an empty day offers to pick something");
  addB().h.click();
  assert(
    E.els["day-view"].hidden === false && /カレンダーのよてい/.test(allText(E.els["day-list"])),
    "the picker lists cards that have no day yet"
  );
  findNode(E.els["day-list"], n => /nrow/.test(n.className || "") && /カレンダーのよてい/.test(allText(n))).h.click();
  await sleep(80);
  assert(
    E.els.backdrop.hidden === true && JSON.parse(sheets.items.rows.find(r => r[0] === "calplan-1")[4]).plan === ymdT,
    "picking one sets that day as its planned day"
  );
  assert(
    /カレンダーのよてい/.test(allText(E.els["cal-day"])) &&
      cells()[jd.getUTCDate() - 1].childNodes[1].childNodes.length === 1,
    "the day now lists it and shows a dot"
  );
  E.els["cal-next"].h.click();
  assert(
    cells().filter(n => / on| now/.test(n.className)).length === 0 &&
      E.els["cal-month"].textContent !== jd.getUTCFullYear() + "年" + (jd.getUTCMonth() + 1) + "月",
    "the next month has neither today nor the chosen day"
  );
  E.els["cal-today"].h.click();
  assert(/ on/.test(cells()[jd.getUTCDate() - 1].className), "the today button comes back");
  E.els["mv-mem"].h.click();
  assert(E.els["cal-view"].hidden === true && E.els["mem-body"].hidden === false, "memories are one tap away");
  // the day we went is the planned day, and can be corrected; the phone's calendar can take a planned day
  const dayStr = t => new RealDate(t + 9 * 3600e3).toISOString().slice(0, 10),
    past = dayStr(T - 2 * 864e5);
  post("saveItem", {
    id: "wentday-1",
    create: true,
    title: "おとといのよてい",
    kind: "place",
    by: "はな",
    createdAt: T - 5 * 864e5,
    plan: past
  });
  E.boot();
  await sleep(80);
  const openCard = async title => {
    E.els["t-list"].h.click();
    const c = findNode(E.els.list, n => /^card/.test(n.className || "") && allText(n).indexOf(title) >= 0);
    T += 1000;
    c.h.click({ target: { closest: () => null } });
    await sleep(20);
  };
  await openCard("おとといのよてい");
  assert(
    E.els["d-cal"].hidden === false &&
      /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=/.test(E.els["d-cal"].href) &&
      E.els["d-cal"].href.indexOf("dates=" + past.replace(/-/g, "") + "/" + dayStr(T - 864e5).replace(/-/g, "")) > 0,
    "a planned card offers a filled-in calendar entry: " + E.els["d-cal"].href
  );
  E.els["d-check"].h.click();
  await sleep(80);
  const stored = () => JSON.parse(sheets.items.rows.find(r => r[0] === "wentday-1")[4]);
  assert(
    stored().done === true && stored().doneOn === past && Math.abs(stored().doneAt - T) < 5000,
    "marking it done records the planned day as the day we went: " + stored().doneOn
  );
  E.els.backdrop.hidden = true;
  E.els["t-mem"].h.click();
  const cellOf = key => {
    const d = +key.slice(8);
    return cells()[d - 1];
  };
  if (past.slice(0, 7) === dayStr(T).slice(0, 7))
    assert(
      cellOf(past).childNodes[1].childNodes.some(n => n.className === "d"),
      "the calendar puts the dot on that day, not on today"
    );
  await openCard("おとといのよてい");
  assert(
    E.els["d-went-row"].hidden === false && E.els["d-went"].value === past && E.els["d-cal"].hidden === true,
    "a done card shows the day we went"
  );
  const fix = dayStr(T - 864e5);
  E.els["d-went"].value = fix;
  E.els["d-went"].h.change();
  await sleep(80);
  assert(stored().doneOn === fix, "and it can be corrected: " + stored().doneOn);
  E.els["d-went"].value = dayStr(T + 864e5);
  E.els["d-went"].h.change();
  await sleep(60);
  assert(stored().doneOn === fix && E.els["d-went"].value === fix, "but not to a day that has not come");
  E.els.backdrop.hidden = true;
  // news that has left home can be read again
  E.store["futari-seen"] = String(T + 1000);
  E.boot();
  await sleep(80);
  assert(!/おとといのよてい/.test(allText(E.els["hm-news"])), "old news is gone from home");
  E.els["hm-feed"].h.click();
  assert(
    E.els["feed-view"].hidden === false &&
      /おとといのよてい に行った/.test(allText(E.els["feed-list"])) &&
      /おとといのよてい を追加/.test(allText(E.els["feed-list"])) &&
      /おねがい：肩もみ/.test(allText(E.els["feed-list"])) &&
      /おねがいを叶えた：肩もみ/.test(allText(E.els["feed-list"])),
    "the news sheet keeps the recent history of both people"
  );
  E.els.backdrop.hidden = true;
  // once a month a longer-lived copy is kept as well
  const mk = () => Object.keys(sheets).filter(n => /^月控え_items_/.test(n));
  assert(
    mk().length >= 1 && mk().every(n => /^月控え_items_\d{4}-\d{2}$/.test(n)) && new Set(mk()).size === mk().length,
    "a monthly copy exists, one per month: " + mk().join(",")
  );
  const m0 = mk().length;
  delete props.backupDay;
  post("saveItem", { id: "wentday-1", memo: "x" });
  assert(mk().length === m0, "the same month is not copied twice");
  // app updates are part of the news sheet and can be opened again
  E.boot();
  await sleep(80);
  E.els["hm-feed"].h.click();
  const upRow = findNode(
    E.els["feed-list"],
    n => /nrow/.test(n.className || "") && /アプリの更新：カレンダーとお知らせ/.test(allText(n))
  );
  assert(
    !!upRow && /アプリの更新：ガチャとおねがい券/.test(allText(E.els["feed-list"])),
    "the news sheet lists app updates, old ones too"
  );
  upRow.h.click();
  assert(
    E.els["info-view"].hidden === false &&
      E.els["sheet-title"].textContent === "新しくなったこと" &&
      E.els["info-body"].childNodes.length === 3,
    "an update opens its notes again"
  );
  E.els.backdrop.hidden = true;
  // tags sit behind one button on the list, not in a scrolling strip
  post("saveItem", {
    id: "tagcard-01",
    create: true,
    title: "タグのおみせ",
    kind: "food",
    tags: ["やきにく"],
    by: "はな",
    createdAt: T
  });
  E.boot();
  await sleep(80);
  E.els["t-list"].h.click();
  assert(
    E.els["f-tag-btn"].hidden === false && E.els["f-tag-btn"].textContent === "タグ",
    "the list shows one tag button"
  );
  E.els["f-tag-btn"].h.click();
  const chipOf = t =>
    findNode(E.els["f-tags"], n => /chip/.test(n.className || "") && (n.textContent || "").indexOf(t) === 0);
  assert(E.els["tag-view"].hidden === false && !!chipOf("やきにく"), "it opens the full list of tags");
  chipOf("やきにく").h.click();
  assert(
    E.els.backdrop.hidden === true &&
      E.els["f-tag-btn"].textContent === "#やきにく" &&
      /タグのおみせ/.test(allText(E.els.list)) &&
      E.els.list.childNodes.filter(n => /^card/.test(n.className || "")).length === 1,
    "choosing a tag filters the list and the button says which"
  );
  E.els["f-tag-btn"].h.click();
  E.els["f-tag-clear"].h.click();
  assert(
    E.els["f-tag-btn"].textContent === "タグ" &&
      E.els.list.childNodes.filter(n => /^card/.test(n.className || "")).length > 1,
    "and it can be taken off again"
  );
  // anniversaries: kept on the server, marked on the calendar, counted down on home
  const soon = dayStr(T + 5 * 864e5),
    annDate = Number(soon.slice(0, 4)) - 2 + soon.slice(4);
  assert(
    post("saveDay", { title: "", date: annDate, yearly: true }).ok === false &&
      post("saveDay", { title: "x", date: "12/24" }).ok === false,
    "a day needs a name and a proper date"
  );
  const sd = post("saveDay", { id: "annivers-01", title: "つきあった日", date: annDate, yearly: true, by: "たろう" });
  assert(
    sd.ok === true &&
      sd.result.days.length === 1 &&
      sd.result.days[0].date === annDate &&
      sd.result.days[0].yearly === true,
    "the server keeps it and returns it with the state"
  );
  E.boot();
  await sleep(80);
  assert(
    /つきあった日（2年） まで あと5日/.test(allText(E.els["hm-days"])),
    "home counts down to it: " + allText(E.els["hm-days"])
  );
  E.els["t-mem"].h.click();
  const mdays = k => {
    E.els["cal-today"].h.click();
    if (k.slice(0, 7) !== dayStr(T).slice(0, 7)) E.els["cal-next"].h.click();
    return cells()[+k.slice(8) - 1];
  };
  const cellA = mdays(soon);
  assert(
    cellA.childNodes[1].childNodes.some(n => n.className === "a"),
    "the calendar marks the day"
  );
  cellA.h.click();
  assert(/つきあった日（2年）/.test(allText(E.els["cal-day"])), "and names it when the day is chosen");
  E.els["ann-open"].h.click();
  assert(
    E.els["ann-view"].hidden === false &&
      /つきあった日/.test(allText(E.els["ann-list"])) &&
      /あと5日/.test(allText(E.els["ann-list"])),
    "the anniversaries sheet lists it"
  );
  E.els["ann-title"].value = "たんじょうび";
  E.els["ann-date"].value = dayStr(T + 100 * 864e5);
  E.els["ann-yearly"].checked = false;
  E.els["ann-form"].h.submit({ preventDefault() {} });
  await sleep(80);
  assert(
    post("gachaState", null).result.days.length === 2 && /たんじょうび/.test(allText(E.els["ann-list"])),
    "a new one can be registered from the sheet"
  );
  const rowOf = t => findNode(E.els["ann-list"], n => /nrow/.test(n.className || "") && new RegExp(t).test(allText(n)));
  // tapping one loads it into the form: it can be changed, handed to the phone calendar, or removed
  rowOf("たんじょうび").h.click();
  assert(
    E.els["ann-title"].value === "たんじょうび" &&
      E.els["ann-save"].textContent === "変更する" &&
      E.els["ann-sub"].hidden === false &&
      E.els["ann-cal"].hidden === false,
    "tapping an anniversary loads it for changing"
  );
  assert(
    /dates=\d{8}%2F\d{8}|dates=\d{8}\/\d{8}/.test(E.els["ann-cal"].href) && !/recur=/.test(E.els["ann-cal"].href),
    "a one-off day goes to the phone calendar without repeating: " + E.els["ann-cal"].href
  );
  E.els["ann-title"].value = "たんじょうび会";
  E.els["ann-yearly"].checked = true;
  E.els["ann-form"].h.submit({ preventDefault() {} });
  await sleep(80);
  const dz = post("gachaState", null).result.days;
  assert(
    dz.length === 2 &&
      dz.some(d => d.title === "たんじょうび会" && d.yearly === true) &&
      !dz.some(d => d.title === "たんじょうび") &&
      E.els["ann-save"].textContent === "登録する",
    "changing keeps one entry and updates it"
  );
  rowOf("つきあった日").h.click();
  assert(
    /recur=RRULE%3AFREQ%3DYEARLY/.test(E.els["ann-cal"].href) &&
      new RegExp("dates=" + soon.replace(/-/g, "")).test(E.els["ann-cal"].href),
    "a yearly day repeats in the phone calendar from its next date: " + E.els["ann-cal"].href
  );
  E.els["ann-new"].h.click();
  assert(E.els["ann-title"].value === "" && E.els["ann-sub"].hidden === true, "and the form can go back to a new one");
  rowOf("たんじょうび会").h.click();
  E.els["ann-del"].h.click();
  assert(post("gachaState", null).result.days.length === 2, "one tap on remove does nothing yet");
  E.els["ann-del"].h.click();
  await sleep(80);
  assert(
    post("gachaState", null).result.days.length === 1 && !/たんじょうび/.test(allText(E.els["ann-list"])),
    "and removed with two taps"
  );
  // a plan can carry a time and a short note, and be moved from the calendar
  E.els.backdrop.hidden = true;
  const pd = dayStr(T + 3 * 864e5),
    pd2 = dayStr(T + 4 * 864e5);
  post("saveItem", { id: "plantime-01", create: true, title: "よるごはん", kind: "food", plan: pd, by: "たろう" });
  post("saveItem", {
    id: "plantime-02",
    create: true,
    title: "ひるさんぽ",
    kind: "do",
    plan: pd,
    planTime: "11:00",
    by: "たろう"
  });
  assert(
    post("saveItem", { id: "plantime-01", planTime: "25:00", planNote: "x".repeat(60) }).ok === true,
    "the server takes the new fields"
  );
  const srv = () => post("listItems", null).result.find(x => x.id === "plantime-01");
  assert(
    srv().planTime === "" && srv().planNote.length === 40,
    "the server drops a wrong time and cuts a long note: " + JSON.stringify([srv().planTime, srv().planNote.length])
  );
  post("saveItem", { id: "plantime-01", planNote: "" });
  E.boot();
  await sleep(80);
  await openCard("よるごはん");
  assert(E.els["d-plan-more"].hidden === false, "a planned card shows the time and note fields");
  E.els["d-plan-time"].value = "19:30";
  E.els["d-plan-note"].value = "えきで待ち合わせ";
  E.els["d-plan-time"].h.change();
  await sleep(80);
  assert(
    srv().planTime === "19:30" && srv().planNote === "えきで待ち合わせ",
    "time and note are saved: " + JSON.stringify(srv())
  );
  assert(
    /dates=\d{8}T193000(%2F|\/)\d{8}T213000/.test(E.els["d-cal"].href) &&
      /ctz=Asia/.test(E.els["d-cal"].href) &&
      /details=.*%E3%81%88%E3%81%8D/.test(E.els["d-cal"].href),
    "the phone calendar gets the time and the note: " + E.els["d-cal"].href
  );
  E.els.backdrop.hidden = true;
  E.els["t-home"].h.click();
  const hp = allText(E.els["hm-next"]) + allText(E.els["hm-plans"]);
  assert(
    /19:30/.test(hp) && hp.indexOf("ひるさんぽ") < hp.indexOf("よるごはん"),
    "home shows the time and puts the earlier plan of a day first: " + hp
  );
  E.els["t-mem"].h.click();
  mdays(pd).h.click();
  assert(
    /19:30/.test(allText(E.els["cal-day"])) && /えきで待ち合わせ/.test(allText(E.els["cal-day"])),
    "the calendar day shows time and note"
  );
  const mvB = findNode(
    findNode(E.els["cal-day"], n => /nrow/.test(n.className || "") && /よるごはん/.test(allText(n))),
    n => /^ok/.test(n.className || "")
  );
  mvB.h.click();
  assert(
    E.els["move-view"].hidden === false && E.els["move-date"].value === pd,
    "a planned card can be moved from the calendar"
  );
  E.els["move-date"].value = pd2;
  E.els["move-save"].h.click();
  await sleep(80);
  assert(
    srv().plan === pd2 && srv().planTime === "19:30" && /よるごはん/.test(allText(E.els["cal-day"])),
    "moving keeps the time and shows the new day: " + allText(E.els["cal-day"])
  );
  findNode(
    findNode(E.els["cal-day"], n => /nrow/.test(n.className || "") && /よるごはん/.test(allText(n))),
    n => /^ok/.test(n.className || "")
  ).h.click();
  E.els["move-clear"].h.click();
  await sleep(80);
  assert(
    srv().plan === "" && srv().planTime === "" && srv().planNote === "",
    "taking the day away clears the time and note too"
  );
  // the day and time can be given while adding; an existing card changes them on its own screen
  E.els.backdrop.hidden = true;
  E.els["t-home"].h.click();
  const byTitle = t => post("listItems", null).result.find(x => x.title === t);
  E.els["add-btn"].h.click();
  assert(
    E.els["f-plan"].hidden === false && E.els["i-plan"].value === "" && E.els["i-plan"].min === dayStr(T),
    "the add form offers a day, not before today"
  );
  E.els["i-title"].value = "あたらしい店";
  E.els["i-plan"].value = dayStr(T + 6 * 864e5);
  E.els["i-plan-time"].value = "18:00";
  E.els.backdrop.h.click({ target: E.els.backdrop });
  E.els["i-plan"].value = "";
  E.els["i-plan-time"].value = "";
  E.els["add-btn"].h.click();
  assert(
    E.els["i-plan"].value === dayStr(T + 6 * 864e5) &&
      E.els["i-plan-time"].value === "18:00" &&
      E.els["i-more"].hidden === false,
    "a half-written day comes back with the draft"
  );
  E.els["item-form"].h.submit({ preventDefault() {} });
  await sleep(80);
  assert(
    byTitle("あたらしい店") &&
      byTitle("あたらしい店").plan === dayStr(T + 6 * 864e5) &&
      byTitle("あたらしい店").planTime === "18:00",
    "a new card is saved with its day and time: " + JSON.stringify(byTitle("あたらしい店"))
  );
  E.els["add-btn"].h.click();
  E.els["i-title"].value = "じかんだけ";
  E.els["i-plan-time"].value = "09:00";
  E.els["item-form"].h.submit({ preventDefault() {} });
  await sleep(80);
  assert(
    byTitle("じかんだけ") && !byTitle("じかんだけ").plan && !byTitle("じかんだけ").planTime,
    "a time without a day is not kept"
  );
  await openCard("あたらしい店");
  E.els["d-edit"].h.click();
  assert(E.els["f-plan"].hidden === true, "the edit form leaves the day to the card screen");
  E.els.backdrop.hidden = true;
  // a plan whose day has passed is settled from home with one tap
  const lateRow = async (title, days) => {
    post("saveItem", {
      id: ("late-" + title + "-000000").slice(0, 16).replace(/[^A-Za-z0-9_-]/g, "x") + days,
      create: true,
      title,
      kind: "place",
      plan: dayStr(T - days * 864e5),
      planTime: "10:00",
      by: "たろう"
    });
    E.boot();
    await sleep(80);
    return findNode(E.els["hm-plans"], n => /late/.test(n.className || "") && allText(n).indexOf(title) >= 0);
  };
  const act = (row, t) => findNode(row, n => /^ok/.test(n.className || "") && n.textContent === t);
  let lr = await lateRow("すぎたA", 1);
  assert(
    lr && act(lr, "行った！") && act(lr, "日を変える") && act(lr, "日にちを消す"),
    "a passed plan shows three ways to settle it"
  );
  act(lr, "日にちを消す").h.click();
  await sleep(80);
  assert(
    byTitle("すぎたA").plan === "" && byTitle("すぎたA").planTime === "" && !/すぎたA/.test(allText(E.els["hm-plans"])),
    "the day can be taken off"
  );
  lr = await lateRow("すぎたB", 1);
  act(lr, "日を変える").h.click();
  assert(
    E.els["move-view"].hidden === false && E.els["move-date"].value === dayStr(T),
    "moving starts from today, not from the passed day"
  );
  E.els["move-date"].value = dayStr(T + 2 * 864e5);
  E.els["move-save"].h.click();
  await sleep(80);
  assert(
    byTitle("すぎたB").plan === dayStr(T + 2 * 864e5) && byTitle("すぎたB").planTime === "10:00",
    "the plan moves and keeps its time"
  );
  lr = await lateRow("すぎたC", 1);
  act(lr, "行った！").h.click();
  await sleep(80);
  assert(
    byTitle("すぎたC").done === true &&
      byTitle("すぎたC").doneOn === dayStr(T - 864e5) &&
      E.els["review-form"].hidden === false,
    "or it is marked as gone on its planned day, and asks how it was: " + JSON.stringify(byTitle("すぎたC"))
  );
  E.els.backdrop.hidden = true;
  T += 5 * 864e5;
  E.store["futari-dayfx"] = "";
  E.boot();
  await sleep(80);
  assert(
    /今日は つきあった日（2年）！/.test(allText(E.els["hm-days"])) && E.store["futari-dayfx"] === dayStr(T),
    "on the day, home says so"
  );
  console.log("pick hit rate for both-wanted (of 2 cards):", hit / 200);
})().catch(e => {
  console.log("FAIL the test run stopped early: " + ((e && e.stack) || e));
  process.exit(1);
});
