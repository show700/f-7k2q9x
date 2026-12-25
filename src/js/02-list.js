// ---- rendering ----
function setSeg(id, v) {
  Array.prototype.forEach.call($(id).querySelectorAll("button"), function (b) {
    b.setAttribute("aria-pressed", b.dataset.v === v ? "true" : "false");
  });
}
// Search ignores letter width, case and hiragana/katakana, so "すし" finds "スシ" and "ＳＵＳＨＩ" finds "sushi".
function fold(s) {
  s = String(s || "");
  try {
    s = s.normalize("NFKC");
  } catch (e) {}
  return s.toLowerCase().replace(/[ァ-ヶ]/g, function (c) {
    return String.fromCharCode(c.charCodeAt(0) - 96);
  });
}
function queryWords() {
  return fold($("q").value).split(/\s+/).filter(Boolean);
}
// Common words whose kanji people type in kana when searching. Names outside this list use the card's own reading field.
var READ = (
  "寿司:すし,鮨:すし,焼肉:やきにく,焼鳥:やきとり,焼き鳥:やきとり,居酒屋:いざかや,食堂:しょくどう,定食:ていしょく,蕎麦:そば,饂飩:うどん,鰻:うなぎ,餃子:ぎょうざ,中華:ちゅうか,和食:わしょく,洋食:ようしょく,韓国:かんこく,天ぷら:てんぷら,天麩羅:てんぷら,鍋:なべ,丼:どん,肉:にく,魚:さかな,海鮮:かいせん,牡蠣:かき,蟹:かに,鉄板:てっぱん,串:くし,酒:さけ,珈琲:こーひー,喫茶:きっさ,茶:ちゃ,抹茶:まっちゃ,甘味:かんみ,菓子:かし,氷:こおり,苺:いちご,桃:もも,朝食:ちょうしょく,朝:あさ,昼:ひる,夜:よる," +
  "温泉:おんせん,銭湯:せんとう,水族館:すいぞくかん,動物園:どうぶつえん,美術館:びじゅつかん,博物館:はくぶつかん,科学館:かがくかん,遊園地:ゆうえんち,映画:えいが,公園:こうえん,庭園:ていえん,神社:じんじゃ,神宮:じんぐう,寺:てら,城:しろ,海:うみ,山:やま,川:かわ,湖:みずうみ,島:しま,滝:たき,森:もり,花:はな,花火:はなび,桜:さくら,紅葉:もみじ,夜景:やけい,星:ほし,雪:ゆき,祭:まつり,旅行:りょこう,旅館:りょかん,宿:やど,牧場:ぼくじょう,市場:いちば,商店街:しょうてんがい,展望:てんぼう,灯台:とうだい,橋:はし,港:みなと,駅:えき,体験:たいけん,教室:きょうしつ,陶芸:とうげい,記念日:きねんび,誕生日:たんじょうび," +
  "東京:とうきょう,大阪:おおさか,京都:きょうと,神戸:こうべ,兵庫:ひょうご,奈良:なら,沖縄:おきなわ,北海道:ほっかいどう,札幌:さっぽろ,福岡:ふくおか,博多:はかた,名古屋:なごや,横浜:よこはま,鎌倉:かまくら,箱根:はこね,熱海:あたみ,伊豆:いず,日光:にっこう,軽井沢:かるいざわ,金沢:かなざわ,広島:ひろしま,仙台:せんだい,長野:ながの,千葉:ちば,埼玉:さいたま,神奈川:かながわ,静岡:しずおか,淡路:あわじ,姫路:ひめじ,渋谷:しぶや,新宿:しんじゅく,銀座:ぎんざ,浅草:あさくさ,梅田:うめだ,難波:なんば,三宮:さんのみや"
)
  .split(",")
  .map(function (s) {
    return s.split(":");
  });
function readings(s) {
  var out = "";
  READ.forEach(function (p) {
    if (s.indexOf(p[0]) >= 0) out += " " + p[1];
  });
  return out;
}
function matches(it, words) {
  var text = [it.title, it.memo, it.tags.join(" "), it.comment, it.by, KIND_LABEL[it.kind], it.yomi].join("\n");
  var hay = fold(text + readings(text));
  return words.every(function (w) {
    return hay.indexOf(w) >= 0;
  });
}
function visibleItems() {
  var words = queryWords();
  return items
    .filter(function (it) {
      if (words.length) return matches(it, words);
      if (newOnly) return newsOf(it).length > 0;
      if (filter.kind !== "all" && it.kind !== filter.kind) return false;
      if (filter.status === "todo" && it.done) return false;
      if (filter.status === "done" && !it.done) return false;
      if (filter.tag && it.tags.indexOf(filter.tag) < 0) return false;
      if (bothOnly && !(bothWant(it) && !it.done)) return false;
      return true;
    })
    .sort(function (a, b) {
      var pa = planDays(a),
        pb = planDays(b),
        ua = pa !== null && pa >= 0,
        ub = pb !== null && pb >= 0;
      if (ua !== ub) return ua ? -1 : 1;
      if (ua && pa !== pb) return pa - pb;
      var wa = !a.done && bothWant(a),
        wb = !b.done && bothWant(b);
      if (wa !== wb) return wa ? -1 : 1;
      if (sortBy === "old") return a.createdAt - b.createdAt;
      if (sortBy === "rating") return b.rating - a.rating || wentAt(b) - wentAt(a) || b.createdAt - a.createdAt;
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.done ? wentAt(b) - wentAt(a) : b.createdAt - a.createdAt;
    });
}
function usedTags() {
  var seen = [];
  items.forEach(function (it) {
    if (filter.kind !== "all" && it.kind !== filter.kind) return;
    it.tags.forEach(function (t) {
      if (seen.indexOf(t) < 0) seen.push(t);
    });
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
  var card = el("article", {
    class:
      "card" +
      (it.done ? " done" : "") +
      (sample ? " sample" : "") +
      (both ? " both" : "") +
      (fresh && shownReady ? " enter" : "") +
      (it.id && it.id === justDone ? " just-done" : "") +
      (it.id && it.id === flashId && Date.now() < flashUntil ? " flash" : "")
  });
  if (sample) card.appendChild(el("div", { class: "sample-label", text: "サンプル（追加すると消えます）" }));
  var check = el(
    "button",
    {
      type: "button",
      class: "check",
      "aria-label": it.done ? "感想を書きなおす" : "行った！にする",
      disabled: sample || readOnly,
      on: sample
        ? {}
        : {
            click: function () {
              onCheck(it);
            }
          }
    },
    [svg(ICON_CHECK)]
  );
  card.appendChild(check);
  var body = el("div", { class: "body" });
  var kind = el("div", { class: "kind " + it.kind }, [el("i")]);
  kind.appendChild(el("span", { class: "kl", text: KIND_LABEL[it.kind] }));
  if (!sample) {
    var nw = newsOf(it);
    if (nw.length)
      kind.appendChild(
        el("span", {
          class: "nb",
          text: nw[0] === "add" ? "NEW" : nw[0] === "done" ? (it.kind === "do" ? "やった" : "行った") : "感想"
        })
      );
    var pn = planDays(it);
    if (pn !== null)
      kind.appendChild(el("span", { class: "pl" + (pn < 0 ? " past" : pn <= 3 ? " soon" : ""), text: planLabel(it) }));
  }
  body.appendChild(kind);
  body.appendChild(el("h3", { class: "title" + (noName(it) ? " noname" : ""), text: it.title }));
  if (it.memo) body.appendChild(el("p", { class: "memo", text: it.memo }));
  if (it.tags.length)
    body.appendChild(
      el(
        "div",
        { class: "ctags" },
        it.tags.map(function (t) {
          return el("span", { text: t });
        })
      )
    );
  var byParts = [];
  if (it.by) byParts.push(el("span", { text: it.by + " が追加" }));
  if (!sample && !it.done && it.want.length)
    byParts.push(
      el("span", { class: "w" }, [svg(ICON_HEART_S), document.createTextNode(both ? "ふたりとも" : it.want.join("・"))])
    );
  if (!sample && it.imgs.length) byParts.push(el("span", { text: "画像" + it.imgs.length }));
  if (byParts.length) body.appendChild(el("div", { class: "by" }, byParts));
  if (!sample && unsent(it))
    body.appendChild(el("div", { class: "by", text: stuck ? "未送信（つながると自動で送ります）" : "保存中…" }));
  card.appendChild(body);
  if (it.done) {
    card.appendChild(
      el("div", { class: "stamp", text: it.kind === "do" ? "やった！" : "行った！", "aria-hidden": "true" })
    );
    if (it.rating || it.comment || it.doneAt) {
      var rv = el("div", { class: "review" });
      if (it.rating) rv.appendChild(starsNode(it.rating));
      if (it.comment) rv.appendChild(el("p", { text: it.comment }));
      if (it.doneAt)
        rv.appendChild(el("small", { text: md(wentAt(it)) + (it.kind === "do" ? " にやった" : " に行った") }));
      card.appendChild(rv);
    }
  }
  // One column of round buttons on the right; everything else lives in the detail sheet.
  var side = el("div", { class: "side" });
  var actions = el("div", { class: "actions" });
  if (!sample) {
    if (hasMap(it))
      actions.appendChild(
        el(
          "a",
          {
            class: "link",
            href: findUrl(it),
            target: "_blank",
            rel: "noopener noreferrer",
            "aria-label": findLabel(it)
          },
          [svg(ICON_PIN)]
        )
      );
    if (it.insta)
      actions.appendChild(
        el(
          "a",
          {
            class: "link insta",
            href: it.insta,
            target: "_blank",
            rel: "noopener noreferrer",
            "aria-label": "Instagramでみる"
          },
          [svg(ICON_CAM)]
        )
      );
  }
  if (!sample && !it.done && (!readOnly || it.want.length)) {
    var mine = it.want.indexOf(myName()) >= 0;
    var wt = el(
      "button",
      {
        type: "button",
        class: "want-tile" + (both ? " both" : it.want.length ? " some" : "") + (it.id === popId ? " pop" : ""),
        "aria-pressed": mine ? "true" : "false",
        disabled: readOnly,
        "aria-label":
          (mine ? "行きたい！をはずす" : "行きたい！をつける") +
          (it.want.length ? "（" + it.want.join("・") + "）" : ""),
        on: {
          click: function () {
            toggleWant(it);
          }
        }
      },
      [svg(ICON_HEART)]
    );
    if (both) wt.appendChild(el("b", { text: "2" }));
    side.appendChild(wt);
  }
  if (actions.childNodes.length) side.appendChild(actions);
  if (side.childNodes.length) card.appendChild(side);
  if (!sample) {
    card.classList.add("tap");
    card.addEventListener("click", function (e) {
      if (Date.now() - swiped > 400 && !e.target.closest("button, a")) openDetail(it);
    });
    if (!readOnly) addSwipe(card, it);
  }
  return card;
}
// One line under the filters that says what the list is narrowed to right now, with one button to undo all of it.
// Search and "new only" each replace the other filters (visibleItems), so the line says only that.
function filterNow(shown) {
  var words = queryWords(),
    parts = [];
  if (words.length) parts.push("「" + $("q").value.trim() + "」でさがしています");
  else if (newOnly) parts.push("あたらしいものだけ");
  else {
    if (filter.kind !== "all") parts.push(KIND_LABEL[filter.kind]);
    if (filter.tag) parts.push("#" + filter.tag);
    if (bothOnly) parts.push("ふたりとも行きたい");
  }
  $("f-now").hidden = !parts.length;
  $("f-now-t").textContent = parts.length ? parts.join("・") + "：" + shown + "件" : "";
}
function filterClear() {
  $("q").value = "";
  $("q-wrap").hidden = true;
  newOnly = false;
  bothOnly = false;
  filter.kind = "all";
  filter.tag = null;
  remember();
  render();
}
function render() {
  netShow();
  $("trash-open").textContent = "ごみ箱（" + trash.length + "）";
  $("n-todo").textContent = items.filter(function (i) {
    return !i.done;
  }).length;
  $("n-done").textContent = items.filter(function (i) {
    return i.done;
  }).length;
  setSeg("f-kind", filter.kind);
  setSeg("f-status", filter.status);
  setSeg("f-view", view);
  var counts = {};
  items.forEach(function (it) {
    if (filter.kind !== "all" && it.kind !== filter.kind) return;
    if (filter.status === "todo" && it.done) return;
    if (filter.status === "done" && !it.done) return;
    it.tags.forEach(function (t) {
      counts[t] = (counts[t] || 0) + 1;
    });
  });
  var tags = usedTags();
  if (filter.kind !== "all")
    PRESETS[filter.kind].forEach(function (t) {
      if (tags.indexOf(t) < 0) tags.push(t);
    });
  tags.sort(function (a, b) {
    return (counts[b] || 0) - (counts[a] || 0);
  });
  if (filter.tag && tags.indexOf(filter.tag) < 0) filter.tag = null;
  var tagRow = $("f-tags"),
    bothBox = $("f-both");
  tagRow.textContent = "";
  bothBox.textContent = "";
  // The second row is only about state (to go / went / both want). Tags live behind one button that says which is chosen.
  var tb = $("f-tag-btn");
  tb.hidden = !tags.length;
  tb.textContent = filter.tag ? "#" + filter.tag : "タグ";
  tb.setAttribute("aria-pressed", filter.tag ? "true" : "false");
  $("f-tag-clear").hidden = !filter.tag;
  var nBoth = items.filter(function (it) {
    return !it.done && bothWant(it);
  }).length;
  if (!nBoth) bothOnly = false;
  if (nBoth)
    bothBox.appendChild(
      el(
        "button",
        {
          type: "button",
          class: "chip",
          "aria-pressed": bothOnly ? "true" : "false",
          on: {
            click: function () {
              bothOnly = !bothOnly;
              render();
            }
          }
        },
        [svg(ICON_HEART_S), document.createTextNode("ふたりとも " + nBoth)]
      )
    );
  tags.forEach(function (t) {
    tagRow.appendChild(
      el("button", {
        type: "button",
        class: "chip" + (counts[t] ? "" : " zero"),
        text: counts[t] ? t + " " + counts[t] : t,
        "aria-pressed": filter.tag === t ? "true" : "false",
        on: {
          click: function () {
            filter.tag = filter.tag === t ? null : t;
            render();
            if (!$("tag-view").hidden) closeSheet();
          }
        }
      })
    );
  });
  var nAdd = 0,
    nDone = 0,
    nRev = 0,
    who = [];
  if (loaded)
    items.forEach(function (it) {
      var nw = newsOf(it);
      if (!nw.length) return;
      if (nw.indexOf("add") >= 0) {
        nAdd++;
        if (it.by && who.indexOf(it.by) < 0) who.push(it.by);
      }
      if (nw.indexOf("done") >= 0) {
        nDone++;
        if (who.indexOf(it.doneBy) < 0) who.push(it.doneBy);
      }
      if (nw.indexOf("review") >= 0) {
        nRev++;
        if (who.indexOf(it.reviewBy) < 0) who.push(it.reviewBy);
      }
    });
  if (!(nAdd + nDone + nRev)) newOnly = false;
  var parts = [];
  if (nAdd) parts.push("追加 " + nAdd + "件");
  if (nDone) parts.push("行った " + nDone + "件");
  if (nRev) parts.push("感想 " + nRev + "件");
  $("news").hidden = !parts.length || (newsOff && !newOnly);
  $("news-text").textContent = newOnly
    ? "新着だけ表示しています"
    : (who.length ? who.join("・") + " から：" : "新着：") + parts.join("・");
  $("news-act").textContent = newOnly ? "もどす" : "見る";
  var list = $("list");
  list.className = view === "grid" ? "list grid" : "list";
  list.textContent = "";
  if (!loaded) {
    for (var sk = 0; sk < 3; sk++) list.appendChild(el("div", { class: "skel" }));
    renderPages();
    return;
  }
  renderPages();
  if (!items.length) {
    SAMPLES.forEach(function (s) {
      if (filter.kind !== "all" && s.kind !== filter.kind) return;
      list.appendChild(cardNode(normalize(null, s), true));
    });
    var e0 = el("p", { class: "empty" }, [el("b", { text: "まだ何も入っていません" })]);
    e0.appendChild(
      document.createTextNode(
        readOnly ? "追加されるとここに並びます。" : "下のボタンから、最初のひとつを入れてみてください。"
      )
    );
    list.appendChild(e0);
    return;
  }
  var vis = visibleItems();
  filterNow(vis.length);
  var searching = queryWords().length > 0;
  $("q-info").hidden = !searching;
  $("tip").hidden = tipSeen || readOnly || !loaded || !items.length || searching;
  $("q-info").textContent = searching ? "ぜんぶの中から " + vis.length + "件（行ったものも含む）" : "";
  if (!vis.length) {
    var e1 = el("p", { class: "empty" }, [
      el("b", { text: searching ? "見つかりませんでした" : "ここには何もありません" })
    ]);
    e1.appendChild(
      document.createTextNode(
        searching
          ? "ことばを短くするか、別のことばで試してみてください。"
          : "上のボタンでしぼりこみを変えてみてください。"
      )
    );
    list.appendChild(e1);
    return;
  }
  vis.forEach(function (it) {
    list.appendChild(cardNode(it, false));
  });
  justDone = null;
  popId = null;
  shownReady = true;
}
