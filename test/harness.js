// The stand-in world the behaviour tests run in: the real page script (taken from the built index.html)
// against a small stand-in for the browser, talking to the real server code (server/Code.gs) through
// stand-ins for the Google services. Nothing here touches the network or real data.
//
// Each test file makes its own world, so files do not affect each other:
//
//   const { run } = require("../harness");
//   run(async (w, check) => {
//     const a = await w.phone("たろう");           // a phone, signed in and loaded
//     a.tap("add-btn");                             // press the element with this id
//     a.el("i-title").value = "すし屋";
//     a.submit("item-form");
//     await w.sleep(80);                            // let the save reach the server
//     check(w.post("listItems", null).result.length === 1, "the card is saved");
//   });
//
// See test/cases/ for examples and CLAUDE.md for the list of helpers.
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
const RealDate = Date;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function createWorld(opts) {
  opts = opts || {};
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
  // The clock and the dice belong to the test: set world.clock.now / world.clock.random to move them.
  const clock = { now: new Date(opts.now || "2026-12-09T12:00:00+09:00").getTime(), random: 0.5 };
  class FDate extends RealDate {
    constructor(...a) {
      if (a.length) super(...a);
      else super(clock.now);
    }
    static now() {
      return clock.now;
    }
  }
  const env = {
    Math: Object.assign(Object.create(Math), { random: () => clock.random }),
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
          ["backdrop", "jp", "q-wrap", "lock", "tip", "news", "crop", "viewer", "upd", "f-now", "g-wishes"].includes(id)
            ? { hidden: true }
            : {}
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
    // The page reloading itself is only counted; the background script's messages are sent with c.swSay().
    const sw = { listeners: [], reloads: 0 };
    const location = {
      search: search || "",
      pathname: "/f/",
      reload() {
        sw.reloads++;
      }
    };
    const navigator = {
      serviceWorker: {
        register: () => Promise.resolve(),
        addEventListener: (type, f) => sw.listeners.push(f)
      }
    };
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
      // What the background script tells the page, and how often the page has reloaded itself.
      swSay(data) {
        sw.listeners.forEach(f => f({ data }));
      },
      get reloads() {
        return sw.reloads;
      },
      boot() {
        sw.listeners.length = 0;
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
        )(document, window, localStorage, navigator, () => 0, fetch, location, history, FDate, URLSearchParams);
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
    // Shorthand for the common moves, by element id.
    c.el = id => els[id];
    c.tap = (id, ev) => els[id].h.click(ev);
    c.submit = id => els[id].h.submit({ preventDefault() {} });
    c.type = (id, v) => {
      els[id].value = v;
      if (els[id].h.input) els[id].h.input();
      if (els[id].h.change) els[id].h.change();
    };
    c.text = id => (els[id] && !els[id].hidden ? allText(els[id]) : "");
    c.find = (id, f) => findNode(els[id], f);
    c.allText = allText;
    // The first thing under the element `id` whose class contains `cls` and whose text contains `words`.
    c.row = (id, cls, words) =>
      findNode(
        els[id],
        n => (" " + (n.className || "") + " ").includes(" " + cls + " ") && allText(n).includes(words || "")
      );
    // Opens a card from the list by (part of) its name.
    c.openCard = async title => {
      els["t-list"].h.click();
      const card = findNode(els.list, n => /^card/.test(n.className || "") && allText(n).includes(title));
      if (!card) throw new Error("no card in the list with: " + title);
      clock.now += 1000;
      card.h.click({ target: { closest: () => null } });
      await sleep(20);
    };
    // The calendar's cell for a day ("YYYY-MM-DD") of this month or the next; opens the calendar tab.
    c.calCell = key => {
      els["t-mem"].h.click();
      els["cal-today"].h.click();
      if (key.slice(0, 7) !== dayStr(clock.now).slice(0, 7)) els["cal-next"].h.click();
      return els["cal-grid"].childNodes.filter(n => /^cd(?! off)/.test(n.className))[+key.slice(8) - 1];
    };
    // The button with exactly this label inside a node.
    c.button = (node, label) => findNode(node, n => n.textContent === label && n.h && n.h.click);
    return c;
  }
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
  const post = (fn, arg) =>
    JSON.parse(server.doPost({ postData: { contents: JSON.stringify({ fn, arg, pass: P }) } }).t);
  // ---- helpers for reading the stand-in page ----
  // All the text under a node, joined (text set on the node itself, and on everything inside it).
  const allText = n => (n ? (n.textContent || n.text || "") + (n.childNodes || []).map(allText).join("") : "");
  // The first node at or under n that f accepts.
  const findNode = (n, f) => (n ? (f(n) ? n : (n.childNodes || []).reduce((a, c) => a || findNode(c, f), null)) : null);
  // The Japanese calendar day ("YYYY-MM-DD") of a time, or of now plus so many days.
  const dayStr = t => new RealDate(t + 9 * 3600e3).toISOString().slice(0, 10);
  const day = n => dayStr(clock.now + (n || 0) * 864e5);
  // What the page will say for this person on a day ("YYYY-MM-DD"), worked out by the page's own code:
  // { luck: "大吉" | "中吉" | "小吉", extra: "" or the name of the one-stamp day's extra }.
  const piece = re => (src.match(re) || [""])[0];
  const fortuneCode =
    piece(/var LUCK = [\s\S]*?;\n/) +
    piece(/var LUCK_UPTO = [\s\S]*?;\n/) +
    piece(/var EXTRAS = [\s\S]*?;\n/) +
    piece(/function hmix[\s\S]*?\n}/) +
    piece(/function gLuck[\s\S]*?\n}/) +
    piece(/function gExtra[\s\S]*?\n}/);
  const fortune = (name, dayKey) =>
    new Function("G", "gDay", "NAME", fortuneCode + ';var x=gExtra(NAME);return {luck:gLuck(NAME),extra:x?x.name:""}')(
      { today: dayKey },
      null,
      name
    );
  // A phone that is signed in (password and name stored) and has loaded the list.
  const phone = async (name, o) => {
    o = o || {};
    const c = client(o.search);
    c.store["futari-pass"] = P;
    if (name) c.store["futari-me"] = name;
    c.store["futari-filter"] = JSON.stringify(o.filter || { kind: "all", status: "all", tag: null });
    Object.assign(c.store, o.store || {});
    c.boot();
    await sleep(o.wait || 60);
    return c;
  };
  return {
    P,
    clock,
    sheets,
    props,
    server,
    RealDate,
    FDate,
    WHATS_V,
    src,
    client,
    phone,
    post,
    rows,
    sleep,
    assert,
    cards,
    flat,
    txt,
    btn,
    allText,
    findNode,
    dayStr,
    day,
    fortune
  };
}
// One test file = one run(): a fresh world, a check() that prints ok/FAIL, and a clear message if it stops early.
function run(body, opts) {
  const w = createWorld(opts);
  return Promise.resolve()
    .then(() => body(w, w.assert))
    .catch(e => {
      console.log("FAIL the test stopped early: " + ((e && e.stack) || e));
      process.exitCode = 1;
    });
}
module.exports = { createWorld, run, sleep };
