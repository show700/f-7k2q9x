// ---- start ----
async function refresh() {
  var seq = writeSeq;
  try {
    var rows = await api("listItems", "all");
    if (seq !== writeSeq || outbox.length) return;
    var all = (rows || []).map(function (r) {
      return normalize(r.id, r);
    });
    items = all.filter(function (x) {
      return !x.deleted;
    });
    trash = all.filter(function (x) {
      return x.deleted;
    });
    loaded = true;
    saveCache();
    notice("");
    render();
    sharedRecheck();
  } catch (e) {
    if (authFail(e)) return;
    if (loaded) {
      if (gas) notice("通信できないため、前回の内容を表示しています。");
      return;
    }
    loaded = true;
    if (gas) notice("リストを読み込めませんでした。通信を確認して、ページを開きなおしてください。");
    else {
      notice("このページは、Googleで公開したURLから開くと使えます。");
      setReadOnly();
    }
    render();
  }
}
recall();
loadOutbox();
try {
  pass = localStorage.getItem("futari-pass") || "";
} catch (e) {}
try {
  var cached = pass ? JSON.parse(localStorage.getItem("futari-cache") || "null") : null;
  if (Array.isArray(cached)) {
    items = cached
      .filter(function (r) {
        return r && r.id;
      })
      .map(function (r) {
        return normalize(r.id, r);
      });
    loaded = true;
  }
} catch (e) {}
if (pass) gRecall();
try {
  history.replaceState({ base: 1 }, "");
} catch (e) {}
guard();
setTab("home");
if (G) gBar();
render();
function sync() {
  if (locked) return;
  if (outbox.length) pump();
  else refresh();
}
$("lock-form").addEventListener("submit", tryUnlock);
if (pass) sync();
else showLock("");
gLoad();
consumeShared();
setInterval(function () {
  if (gas && document.visibilityState === "visible") sync();
}, 20000);
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") {
    markSeen();
    return;
  }
  // Back after a real break: what was new last time is no longer new.
  if (hiddenAt && Date.now() - hiddenAt > 60000 && !newOnly) {
    seenAt = hiddenAt;
    newsOff = false;
    render();
  }
  if (gas) {
    sync();
    gLoad();
  }
});
window.addEventListener("pagehide", markSeen);
window.addEventListener("pagehide", function () {
  if (!$("backdrop").hidden) draftKeep();
});
window.addEventListener("online", function () {
  netShow();
  sync();
});
window.addEventListener("offline", netShow);
