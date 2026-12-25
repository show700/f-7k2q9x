// ---- sheet ----
// Everything the sheet can show, by short name. One is shown at a time: openSheet("move", "…").
// A new view needs its element in src/index.template.html (hidden) and its line here; test/cases/structure.test.js
// fails if the two disagree.
var SHEET_VIEWS = {
  item: "item-form",
  review: "review-form",
  pick: "pick-view",
  who: "who-view",
  detail: "detail-view",
  trash: "trash-view",
  opt: "opt-view",
  info: "info-view",
  day: "day-view",
  feed: "feed-view",
  move: "move-view",
  wish: "wish-view",
  tag: "tag-view",
  ann: "ann-view"
};
function openSheet(which, title) {
  Object.keys(SHEET_VIEWS).forEach(function (k) {
    $(SHEET_VIEWS[k]).hidden = k !== which;
  });
  $("sheet-title").textContent = title;
  $("backdrop").hidden = false;
}
function closeSheet() {
  if (!$("backdrop").hidden) draftKeep();
  $("backdrop").hidden = true;
  titleSeq++;
  sheetRest();
}
// The sheet comes up from the bottom, so it also goes back down: drag it down from its top and let go.
// A short or slow drag springs back; closing this way does what the close button does.
var drag = null;
function sheetRest() {
  var s = $("sheet").style;
  s.transition = "";
  s.transform = "";
  s.animation = "";
  drag = null;
}
function sheetDismiss() {
  if (!(!$("item-form").hidden && backToDetail())) closeSheet();
}
$("sheet").addEventListener(
  "touchstart",
  function (e) {
    drag =
      e.touches.length === 1 && ($("sheet").scrollTop || 0) <= 0
        ? { y: e.touches[0].clientY, t: Date.now(), d: 0, on: false }
        : null;
  },
  { passive: true }
);
$("sheet").addEventListener(
  "touchmove",
  function (e) {
    if (!drag) return;
    var d = e.touches[0].clientY - drag.y;
    if (!drag.on) {
      if (d < 8) {
        if (d < -8) drag = null;
        return;
      }
      drag.on = true;
      $("sheet").style.animation = "none";
      $("sheet").style.transition = "none";
    }
    drag.d = Math.max(0, d);
    $("sheet").style.transform = "translateY(" + drag.d + "px)";
    if (e.cancelable) e.preventDefault();
  },
  { passive: false }
);
function sheetDrop() {
  if (!drag || !drag.on) {
    drag = null;
    return;
  }
  var fast = drag.d > 40 && drag.d / Math.max(1, Date.now() - drag.t) > 0.6,
    go = drag.d > 110 || fast;
  drag = null;
  $("sheet").style.transition = "transform .18s ease-out";
  $("sheet").style.transform = go ? "translateY(100%)" : "";
  if (go)
    setTimeout(function () {
      if (!$("backdrop").hidden) sheetDismiss();
      sheetRest();
    }, 170);
}
$("sheet").addEventListener("touchend", sheetDrop);
$("sheet").addEventListener("touchcancel", sheetDrop);
function renderFormTags() {
  var box = $("i-tags");
  box.textContent = "";
  $("i-sum").textContent =
    KIND_LABEL[form.kind] + (form.tags.length ? "・" + form.tags.join("・") : "") + " で登録します";
  var pool = PRESETS[form.kind].slice();
  items.forEach(function (it) {
    if (it.kind === form.kind)
      it.tags.forEach(function (t) {
        if (pool.indexOf(t) < 0) pool.push(t);
      });
  });
  form.extraTags.concat(form.tags).forEach(function (t) {
    if (pool.indexOf(t) < 0) pool.push(t);
  });
  pool.forEach(function (t) {
    box.appendChild(
      el("button", {
        type: "button",
        class: "chip",
        text: t,
        "aria-pressed": form.tags.indexOf(t) >= 0 ? "true" : "false",
        on: {
          click: function () {
            var i = form.tags.indexOf(t);
            form.auto = false;
            if (i >= 0) form.tags.splice(i, 1);
            else if (form.tags.length < 12) form.tags.push(t);
            renderFormTags();
          }
        }
      })
    );
  });
}
// Editing reached from the detail sheet goes back to it afterwards, so "back" always means one step.
var returnTo = null;
function backToDetail() {
  var id = returnTo;
  returnTo = null;
  var it =
    id &&
    items.find(function (x) {
      return x.id === id;
    });
  if (!it) return false;
  openDetail(it);
  return true;
}
// A new card that was closed half-written is kept on this phone and offered back the next time the form opens.
function draftRead() {
  try {
    return JSON.parse(localStorage.getItem("futari-draft") || "null");
  } catch (e) {
    return null;
  }
}
function draftClear() {
  try {
    localStorage.removeItem("futari-draft");
  } catch (e) {}
}
function draftKeep() {
  if (form.id || form.saved || $("item-form").hidden) return;
  var d = {
    url: $("i-url").value.trim(),
    insta: $("i-insta").value.trim(),
    title: $("i-title").value.trim(),
    memo: $("i-memo").value.trim(),
    yomi: $("i-yomi").value.trim(),
    plan: $("i-plan").value,
    planTime: $("i-plan-time").value,
    kind: form.kind,
    tags: form.tags.slice(),
    extraTags: form.extraTags.slice()
  };
  if (!(d.url || d.insta || d.title || d.memo || d.yomi || d.plan || d.tags.length)) {
    draftClear();
    return;
  }
  try {
    localStorage.setItem("futari-draft", JSON.stringify(d));
  } catch (e) {}
}
function draftFill(d) {
  $("i-url").value = d.url || "";
  $("i-insta").value = d.insta || "";
  $("i-title").value = d.title || "";
  $("i-memo").value = d.memo || "";
  $("i-yomi").value = d.yomi || "";
  $("i-plan").value = /^\d{4}-\d{2}-\d{2}$/.test(d.plan) ? d.plan : "";
  $("i-plan-time").value = d.plan && /^\d{2}:\d{2}$/.test(d.planTime) ? d.planTime : "";
  form.kind = d.kind || form.kind;
  form.tags = (d.tags || []).slice(0, 12);
  form.extraTags = (d.extraTags || []).slice(0, 12);
  $("i-maps").hidden = !!d.url;
  setMore(!!(d.insta || d.memo || d.yomi || d.plan || form.tags.length));
  setSeg("i-kind", form.kind);
  renderFormTags();
}
function openForm(it, blank) {
  sharedMore = "";
  dupHint = false;
  returnTo = null;
  form.saved = false;
  form.id = it ? it.id : null;
  form.kind = it ? it.kind : filter.kind === "all" ? "food" : filter.kind;
  form.tags = it ? it.tags.slice() : [];
  form.extraTags = [];
  $("i-url").value = it ? it.url : "";
  $("i-insta").value = it ? it.insta : "";
  $("i-maps").hidden = !!(it && it.url);
  $("i-maps-hint").hidden = !!it;
  $("i-title").value = it && !noName(it) ? it.title : "";
  $("i-memo").value = it ? it.memo : "";
  $("i-yomi").value = it ? it.yomi : "";
  $("i-newtag").value = "";
  // The day (and time) can be set while adding; an existing card changes them on its own screen.
  $("i-plan").value = "";
  $("i-plan-time").value = "";
  $("i-plan").min = ymd(new Date());
  $("f-plan").hidden = !!it;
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
    toast("書きかけを戻しました", function () {
      draftClear();
      if (!$("item-form").hidden && !form.id) openForm(null, true);
    });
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
var flashId = null,
  flashUntil = 0;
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
  var cur =
    items.find(function (x) {
      return x.id === it.id;
    }) || it;
  var on = cur.want.indexOf(me) < 0;
  var next = cur.want.filter(function (n) {
    return n !== me;
  });
  if (on) next.push(me);
  patchLocal(it.id, { want: next });
  enqueue({ fn: "saveItem", arg: { id: it.id, wantSet: { name: me, on: on } } });
  if (on) {
    popId = it.id;
    buzz(12);
  }
  saveCache();
  render();
  if (detailOpen()) {
    renderDetail();
    if (on) {
      $("d-want").className += " pop";
    }
  }
  if (on && next.length >= 2) {
    toast("ふたりとも行きたい！");
    confetti();
    buzz([10, 40, 18]);
  }
}
// ---- small pleasures: a tap you can feel, a burst when something good happens ----
var popId = null,
  shown = {},
  shownReady = false,
  bothOnly = false;
function buzz(p) {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch (e) {}
}
function confetti() {
  if (!document.body) return;
  var box = el("div", { class: "confetti", "aria-hidden": "true" }),
    colors = ["#FF7C9C", "#FFB57A", "#FFD76A", "#9ED3B7", "#BFA8E8"];
  for (var i = 0; i < 26; i++) {
    var p = el("i"),
      ang = Math.random() * Math.PI * 2,
      dist = 90 + Math.random() * 170;
    p.style.background = colors[i % colors.length];
    p.style.setProperty("--x", Math.round(Math.cos(ang) * dist) + "px");
    p.style.setProperty("--y", Math.round(Math.sin(ang) * dist - 60) + "px");
    p.style.setProperty("--r", Math.round(Math.random() * 720 - 360) + "deg");
    p.style.animationDelay = Math.round(Math.random() * 90) + "ms";
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(function () {
    try {
      box.remove();
    } catch (e) {}
  }, 1500);
}
