const fs = require("fs");
const src = fs.readFileSync(require("path").join(__dirname, "..", "sw.js"), "utf8");
const store = new Map();
let NET = "v1",
  online = true,
  told = 0;
const h = {};
class Resp {
  constructor(b, o) {
    this.b = b;
    this.ok = true;
    this.headers = o && o.headers;
  }
  clone() {
    return new Resp(this.b);
  }
  text() {
    return Promise.resolve(this.b);
  }
}
const cache = {
  match: k => Promise.resolve(store.has(String(k.url || k)) ? store.get(String(k.url || k)).clone() : undefined),
  put: (k, v) => {
    store.set(String(k.url || k), v);
    return Promise.resolve();
  },
  addAll: () => Promise.resolve()
};
const self = {
  addEventListener: (t, f) => (h[t] = f),
  location: { origin: "https://x.test" },
  skipWaiting() {},
  clients: {
    claim() {},
    matchAll: () =>
      Promise.resolve([
        {
          postMessage() {
            told++;
          }
        }
      ])
  }
};
const fetch = () => (online ? Promise.resolve(new Resp(NET)) : Promise.reject(new Error("offline")));
new Function("self", "caches", "fetch", "Response", "URL", src)(
  self,
  { open: () => Promise.resolve(cache), keys: () => Promise.resolve([]), delete() {} },
  fetch,
  Resp,
  URL
);
async function nav() {
  let out,
    w = [];
  h.fetch({
    request: { method: "GET", mode: "navigate", url: "https://x.test/f/?a=1" },
    respondWith(p) {
      out = p;
    },
    waitUntil(p) {
      w.push(p);
    }
  });
  const r = await out;
  const t = await r.text();
  await Promise.all(w);
  return t;
}
const ok = (c, m) => console.log(c ? "ok  " : "FAIL", m);
(async () => {
  ok((await nav()) === "v1", "first open with nothing saved loads from the network");
  ok((await nav()) === "v1" && told === 0, "second open serves the saved page, no update notice when unchanged");
  NET = "v2";
  ok(
    (await nav()) === "v1" && told === 1,
    "when a new version exists the saved page still opens instantly and the window is told"
  );
  ok((await nav()) === "v2", "the next open shows the new version");
  online = false;
  ok((await nav()) === "v2", "offline opens the saved page");
})();
