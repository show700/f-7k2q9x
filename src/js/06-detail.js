// ---- detail sheet: look first, edit only on purpose ----
var detailId = null;
function detailOpen() {
  return detailId && !$("backdrop").hidden && !$("detail-view").hidden;
}
function detailItem() {
  return (
    items.find(function (x) {
      return x.id === detailId;
    }) || null
  );
}
function renderDetail() {
  var it = detailItem();
  if (!it) return;
  var k = $("d-kind");
  k.className = "kind " + it.kind;
  k.textContent = "";
  k.appendChild(el("i"));
  k.appendChild(document.createTextNode(KIND_LABEL[it.kind]));
  $("d-name").textContent = it.title;
  var dt = $("d-tags");
  dt.textContent = "";
  it.tags.forEach(function (t) {
    dt.appendChild(el("span", { text: t }));
  });
  $("d-memo").textContent = it.memo;
  $("d-by").textContent = [it.by ? it.by + " が追加" : "", it.createdAt ? md(it.createdAt) : ""]
    .filter(Boolean)
    .join("・");
  var rv = $("d-review");
  rv.textContent = "";
  rv.hidden = !(it.done && (it.rating || it.comment || it.doneAt));
  if (!rv.hidden) {
    if (it.rating) rv.appendChild(starsNode(it.rating));
    if (it.comment) rv.appendChild(el("p", { text: it.comment }));
    if (it.doneAt)
      rv.appendChild(el("small", { text: md(wentAt(it)) + (it.kind === "do" ? " にやった" : " に行った") }));
  }
  $("d-went-row").hidden = !it.done || readOnly;
  $("d-went").value = it.done && wentAt(it) ? ymd(new Date(wentAt(it))) : "";
  $("d-went").max = ymd(new Date());
  $("d-plan-more").hidden = !it.plan || it.done || readOnly;
  $("d-plan-time").value = it.planTime;
  $("d-plan-note").value = it.planNote;
  var co = $("d-cal");
  co.hidden = !it.plan || it.done;
  if (!co.hidden) calLink(co, it);
  var w = $("d-want"),
    both = bothWant(it),
    mine = it.want.indexOf(myName()) >= 0;
  w.hidden = it.done || readOnly;
  w.className = "want d-want" + (both ? " both" : "");
  w.setAttribute("aria-pressed", mine ? "true" : "false");
  w.textContent = "";
  w.appendChild(svg(ICON_HEART));
  w.appendChild(
    document.createTextNode(
      both ? "ふたりとも行きたい！" : it.want.length ? it.want.join("・") + " が行きたい" : "行きたい！をつける"
    )
  );
  $("d-plan-row").hidden = it.done || readOnly;
  renderThumbs(it);
  $("d-plan").value = it.plan;
  $("d-plan-clear").hidden = !it.plan;
  // The line under the date says plainly that it is saved, so there is no wondering whether to press something more.
  var pt = $("d-plan-text");
  pt.className = "hint" + (it.plan ? " ok" : "") + (it.plan && planJust === it.id ? " flash" : "");
  pt.textContent = it.plan
    ? "✓ " +
      planDay(it) +
      " に決まっています（" +
      (planDays(it) === 0 ? "今日！" : planDays(it) > 0 ? "あと" + planDays(it) + "日" : "すぎました") +
      "）・このまま閉じてOK"
    : "日にちを選ぶと、その場で保存されます。";
  $("d-plan").className = it.plan && planJust === it.id ? "flash" : "";
  planJust = null;
  var a = $("d-link");
  a.href = findUrl(it);
  a.textContent = findLabel(it);
  a.hidden = !hasMap(it);
  $("d-name").className = "pick-name" + (noName(it) ? " noname" : "");
  $("d-insta").hidden = !it.insta;
  $("d-insta").href = it.insta || "#";
  $("d-line").href = "https://line.me/R/share?text=" + encodeURIComponent(shareText(it));
  $("d-check").hidden = readOnly;
  $("d-edit").hidden = readOnly;
  $("d-check").textContent = it.done ? "感想を書きなおす" : it.kind === "do" ? "やった！にする" : "行った！にする";
}
var planJust = null;
function setPlan(v, quiet) {
  var it = detailItem();
  if (!it || readOnly || it.done) return;
  v = String(v || "");
  if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  if (it.plan === v) return;
  var prev = it.plan,
    id = it.id;
  var pp = v ? { plan: v } : { plan: "", planTime: "", planNote: "" };
  patchLocal(id, pp);
  enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, pp) });
  planJust = v ? id : null;
  saveCache();
  render();
  renderDetail();
  if (quiet) {
    toast(prev ? "元の日にちに戻しました" : "日にちを消しました");
    return;
  }
  buzz(12);
  toast(v ? "✓ 行く日を " + planDay(detailItem()) + " に決めました" : "行く日を消しました", function () {
    if (detailId !== id) detailId = id;
    setPlan(prev, true);
  });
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
var imgMem = {},
  IMG_MAX = 4;
function imgDb() {
  return new Promise(function (res) {
    try {
      var rq = indexedDB.open("futari-img", 1);
      rq.onupgradeneeded = function () {
        rq.result.createObjectStore("img");
      };
      rq.onsuccess = function () {
        res(rq.result);
      };
      rq.onerror = function () {
        res(null);
      };
      rq.onblocked = function () {
        res(null);
      };
      // If the phone's storage never answers, carry on without it rather than wait forever.
      setTimeout(function () {
        res(null);
      }, 1500);
    } catch (e) {
      res(null);
    }
  });
}
function imgStore(id, data) {
  imgMem[id] = data;
  imgDb().then(function (db) {
    if (db)
      try {
        var tx = db.transaction("img", "readwrite");
        if (data) tx.objectStore("img").put(data, id);
        else tx.objectStore("img").delete(id);
      } catch (e) {}
  });
}
function imgLoad(id) {
  if (imgMem[id]) return Promise.resolve(imgMem[id]);
  return imgDb()
    .then(function (db) {
      return new Promise(function (res) {
        if (!db) {
          res(null);
          return;
        }
        try {
          var g = db.transaction("img").objectStore("img").get(id);
          g.onsuccess = function () {
            res(g.result || null);
          };
          g.onerror = function () {
            res(null);
          };
        } catch (e) {
          res(null);
        }
      });
    })
    .then(function (hit) {
      if (hit) {
        imgMem[id] = hit;
        return hit;
      }
      return api("getImage", id).then(function (data) {
        imgStore(id, data);
        return data;
      });
    });
}
function renderThumbs(it) {
  var box = $("d-imgs");
  box.textContent = "";
  $("d-imgs-row").hidden = readOnly && !it.imgs.length;
  $("d-imgs-label").textContent = "画像（" + it.imgs.length + " / " + IMG_MAX + "枚）";
  it.imgs.forEach(function (m, i) {
    var im = el("img", { alt: "", hidden: true });
    var b = el(
      "button",
      {
        type: "button",
        class: "thumb",
        "aria-label": "画像" + (i + 1) + "を大きく見る",
        on: {
          click: function () {
            openViewer(it.id, i);
          }
        }
      },
      [im]
    );
    box.appendChild(b);
    imgLoad(m.id)
      .then(function (data) {
        if (data) {
          im.src = data;
          im.hidden = false;
        }
      })
      .catch(function () {});
  });
  if (!readOnly && it.imgs.length < IMG_MAX) {
    box.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "thumb-add",
          id: "img-add",
          on: {
            click: function () {
              $("img-file").value = "";
              $("img-file").click();
            }
          }
        },
        [svg(ICON_PLUS), document.createTextNode("画像を足す")]
      )
    );
  }
}
// Cropping: the two handles are kept as fractions of the picture's height.
var crop = { top: 0, bottom: 1, item: null, busy: false };
function cropDraw() {
  $("crop-m1").style.top = "0";
  $("crop-m1").style.height = crop.top * 100 + "%";
  $("crop-m2").style.top = crop.bottom * 100 + "%";
  $("crop-m2").style.bottom = "0";
  $("crop-h1").style.top = crop.top * 100 + "%";
  $("crop-h2").style.top = crop.bottom * 100 + "%";
  $("crop-save").textContent = crop.top < 0.005 && crop.bottom > 0.995 ? "このまま保存" : "この範囲で保存";
}
function openCrop(itemId, src) {
  crop.item = itemId;
  crop.top = 0;
  crop.bottom = 1;
  crop.busy = false;
  $("crop-img").src = src;
  $("crop-size").textContent = "";
  $("crop-save").disabled = false;
  cropDraw();
  $("crop").hidden = false;
}
function closeCrop() {
  $("crop").hidden = true;
  $("crop-img").removeAttribute("src");
  crop.item = null;
}
// Shrinks hard and picks the smaller of WebP and JPEG.
function shrink(img, top, bottom) {
  var sw = img.naturalWidth,
    sh = Math.max(1, Math.round(img.naturalHeight * (bottom - top))),
    sy = Math.round(img.naturalHeight * top);
  // Small on purpose: about 540px across keeps a booking screen readable at roughly a tenth of the usual size.
  var scale = Math.min(1, 540 / sw, 1400 / sh),
    w = Math.max(1, Math.round(sw * scale)),
    h = Math.max(1, Math.round(sh * scale));
  var cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  var cx = cv.getContext("2d");
  cx.fillStyle = "#fff";
  cx.fillRect(0, 0, w, h);
  cx.imageSmoothingQuality = "high";
  cx.drawImage(img, 0, sy, sw, sh, 0, 0, w, h);
  var best = cv.toDataURL("image/jpeg", 0.4),
    webp = "";
  try {
    webp = cv.toDataURL("image/webp", 0.25);
  } catch (e) {}
  if (webp.indexOf("data:image/webp") === 0 && webp.length < best.length) best = webp;
  return { data: best, w: w, h: h };
}
function saveImage(itemId, pic) {
  return api("addImage", { item: itemId, data: pic.data, w: pic.w, h: pic.h }).then(function (r) {
    imgStore(r.id, pic.data);
    patchLocal(itemId, { imgs: r.imgs });
    saveCache();
    render();
    if (detailOpen() && detailId === itemId) renderDetail();
    toast("✓ 画像を保存しました（" + Math.max(1, Math.round((pic.data.length * 0.75) / 1024)) + "KB）");
  });
}
function cropSave() {
  if (crop.busy || !crop.item) return;
  var pic;
  try {
    pic = shrink($("crop-img"), crop.top, crop.bottom);
  } catch (e) {
    toast("この画像は読み込めませんでした");
    return;
  }
  crop.busy = true;
  $("crop-save").disabled = true;
  $("crop-size").textContent = "保存中…";
  saveImage(crop.item, pic)
    .then(closeCrop)
    .catch(function (e) {
      crop.busy = false;
      $("crop-save").disabled = false;
      var m = String((e && e.message) || e);
      $("crop-size").textContent = /too many/.test(m)
        ? "このカードはもう4枚あります。"
        : /too large/.test(m)
          ? "画像が大きすぎます。範囲をせまくしてください。"
          : "保存できませんでした。電波のよいところでもう一度お試しください。";
      authFail(e);
    });
}
// Viewer
var vw = { item: null, i: 0, sure: false };
function viewItem() {
  return (
    items.find(function (x) {
      return x.id === vw.item;
    }) || null
  );
}
function viewDraw() {
  var it = viewItem();
  if (!it || !it.imgs.length) {
    closeViewer();
    return;
  }
  vw.i = Math.max(0, Math.min(vw.i, it.imgs.length - 1));
  vw.sure = false;
  $("vw-del").className = "";
  $("vw-del").textContent = "消す";
  $("vw-del").hidden = readOnly;
  $("vw-title").textContent = it.title;
  $("vw-count").textContent = vw.i + 1 + " / " + it.imgs.length;
  $("vw-prev").disabled = vw.i === 0;
  $("vw-next").disabled = vw.i >= it.imgs.length - 1;
  $("vw-stage").className = "vw-stage";
  var want = it.imgs[vw.i].id,
    im = $("vw-img");
  im.removeAttribute("src");
  imgLoad(want)
    .then(function (data) {
      var now = viewItem();
      if (data && now && now.imgs[vw.i] && now.imgs[vw.i].id === want) im.src = data;
    })
    .catch(function () {
      toast("画像を読み込めませんでした");
    });
}
function openViewer(itemId, i) {
  vw.item = itemId;
  vw.i = i;
  $("viewer").hidden = false;
  viewDraw();
}
function closeViewer() {
  $("viewer").hidden = true;
  vw.item = null;
}
function viewDelete() {
  var it = viewItem();
  if (!it || readOnly) return;
  if (!vw.sure) {
    vw.sure = true;
    $("vw-del").className = "sure";
    $("vw-del").textContent = "もう一度押すと消します";
    return;
  }
  var id = it.imgs[vw.i].id,
    itemId = it.id;
  $("vw-del").disabled = true;
  api("removeImage", { item: itemId, id: id })
    .then(function (r) {
      imgStore(id, null);
      patchLocal(itemId, { imgs: r.imgs });
      saveCache();
      render();
      if (detailOpen() && detailId === itemId) renderDetail();
      toast("画像を消しました");
      viewDraw();
    })
    .catch(function (e) {
      if (!authFail(e)) toast("消せませんでした。電波のよいところでもう一度お試しください");
    })
    .then(function () {
      $("vw-del").disabled = false;
    });
}
function openDetail(it) {
  detailId = it.id;
  renderDetail();
  openSheet(
    "detail",
    it.done
      ? it.kind === "do"
        ? "やったこと"
        : "行ったところ"
      : it.kind === "do"
        ? "やりたいこと"
        : it.kind === "food"
          ? "食べたいもの"
          : "行きたいところ"
  );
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
  saveCache();
  render();
  return (
    items.find(function (x) {
      return x.id === it.id;
    }) || it
  );
}
function onCheck(it) {
  if (readOnly) return;
  if (!it.done) it = setDone(it);
  openReview(it);
}
function saveItem(ev) {
  ev.preventDefault();
  var rawUrl = $("i-url").value.trim(),
    rawInsta = $("i-insta").value.trim();
  // An Instagram link typed or pasted into the main box belongs in the Instagram slot.
  if (isInsta(rawUrl) && !rawInsta) {
    rawInsta = rawUrl;
    rawUrl = "";
  }
  var url = safeUrl(rawUrl),
    insta = safeUrl(rawInsta);
  var title = $("i-title").value.trim().slice(0, 80);
  if ((rawUrl && !url) || (rawInsta && !insta)) {
    $("i-err").textContent = "URLの形が正しくないようです。https:// から始まるリンクを貼ってください。";
    return;
  }
  if (!title && url) title = nameFromUrl(url);
  if (!title && insta) title = NONAME;
  if (!title) {
    $("i-err").textContent = "なまえを入れてください。";
    return;
  }
  var data = {
    title: title,
    url: url,
    insta: insta,
    kind: form.kind,
    tags: form.tags.slice(0, 12),
    memo: $("i-memo").value.trim().slice(0, 300),
    yomi: $("i-yomi").value.trim().slice(0, 80),
    by: $("i-by").value.trim().slice(0, 10)
  };
  // Only a new card says who I am; fixing the other person's card must not turn me into them.
  try {
    if (data.by && !form.id && !myName()) localStorage.setItem("futari-me", data.by);
  } catch (e) {}
  if (!form.id) {
    var pl = $("i-plan").value,
      pt = $("i-plan-time").value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(pl)) {
      data.plan = pl;
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(pt)) data.planTime = pt;
    }
  }
  if (form.id) {
    var id = form.id;
    patchLocal(id, data);
    enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, data) });
  } else {
    var made = createLocal(data);
    form.saved = true;
    draftClear();
    toast("✓ リストに入れました");
    buzz(12);
    bothOnly = false;
    $("q").value = "";
    $("q-wrap").hidden = true;
    if (tab !== "list") setTab("list");
    if (filter.status === "done") filter.status = "todo";
    if (filter.kind !== "all" && filter.kind !== data.kind) filter.kind = "all";
    flashId = made;
    flashUntil = Date.now() + 1800;
  }
  saveCache();
  render();
  // Show where the new card landed: bring it into view; it glows for a moment.
  if (made)
    setTimeout(function () {
      try {
        var c = document.querySelector(".card.flash");
        if (c) c.scrollIntoView({ block: "center", behavior: "smooth" });
      } catch (e) {}
    }, 80);
  if (backToDetail()) toast("変更をのこしました");
  else closeSheet();
}
function saveReview(ev) {
  ev.preventDefault();
  var id = review.id;
  var p = { rating: review.rating, comment: $("r-comment").value.trim().slice(0, 400) };
  var before = items.find(function (x) {
    return x.id === id;
  });
  if (before && (before.rating !== p.rating || before.comment !== p.comment) && (p.rating || p.comment)) {
    p.reviewBy = myName();
    p.reviewAt = Date.now();
  }
  if (patchLocal(id, p)) enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, p) });
  saveCache();
  closeSheet();
  render();
  if (p.reviewAt) {
    toast("✓ 感想をのこしました");
    buzz(12);
  }
}
function undoDone(id) {
  var p = { done: false, doneAt: 0, doneBy: "", doneOn: "" };
  if (!patchLocal(id, p)) return;
  enqueue({ fn: "saveItem", arg: Object.assign({ id: id }, p) });
  saveCache();
  closeSheet();
  render();
}
// Deleting only moves a card to the trash; it stays recoverable for 30 days.
var trash = [];
function removeItem(id) {
  var old = items.find(function (x) {
    return x.id === id;
  });
  if (!old) return;
  items = items.filter(function (x) {
    return x.id !== id;
  });
  trash.unshift(normalize(id, Object.assign({}, old, { deleted: Date.now() })));
  enqueue({ fn: "deleteItem", arg: id });
  saveCache();
  render();
  toast("ごみ箱に入れました（30日間もどせます）", function () {
    restoreItem(id);
  });
}
function restoreItem(id) {
  var t = trash.find(function (x) {
    return x.id === id;
  });
  if (!t) return;
  trash = trash.filter(function (x) {
    return x.id !== id;
  });
  items.push(normalize(id, Object.assign({}, t, { deleted: 0 })));
  enqueue({ fn: "saveItem", arg: { id: id, deleted: 0 } });
  saveCache();
  render();
  if (!$("backdrop").hidden && !$("trash-view").hidden) renderTrash();
  toast("リストにもどしました");
}
function renderTrash() {
  var box = $("trash-list");
  box.textContent = "";
  if (!trash.length) {
    box.appendChild(el("p", { class: "hint", text: "ごみ箱は空です。" }));
    return;
  }
  trash
    .slice()
    .sort(function (a, b) {
      return b.deleted - a.deleted;
    })
    .forEach(function (it) {
      var left = Math.max(0, 30 - Math.floor((Date.now() - it.deleted) / 864e5));
      var p = el("p", { text: it.title });
      p.appendChild(el("small", { text: KIND_LABEL[it.kind] + "・あと" + left + "日で消えます" }));
      box.appendChild(
        el("div", { class: "trow" }, [
          p,
          el("button", {
            type: "button",
            text: "もどす",
            disabled: readOnly,
            on: {
              click: function () {
                restoreItem(it.id);
              }
            }
          })
        ])
      );
    });
}
