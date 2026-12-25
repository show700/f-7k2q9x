// ---- gacha: one draw a day per name; the server rolls and keeps the record ----
var G = null;
var gBusy = false;
function gMe() {
  var n = myName();
  return G && G.members.indexOf(n) >= 0 ? n : "";
}
function gLabel(v) {
  return v === "s1" ? "スタンプ1個" : v === "s3" ? "スタンプ3個" : v === "big" ? "おねがい券" : "";
}
// What a draw gives (one stamp, three stamps, a ticket) is the server's decision. Two more things are worked
// out here from the name and the day, so both phones show the same, and neither changes what is given:
// - the fortune: every draw except the big ticket tells one. LUCK_UPTO is the odds, as running totals out of 100.
// - the extra: a one-stamp day would be plain, so on some of them the capsule turns into something else.
//   `share` is how many of 100 one-stamp days get it; `cls` draws it (app.css).
//   The extras are found by drawing them and never announced: not in the rules sheet, not in UPDATES.
var LUCK = ["大吉", "中吉", "小吉"];
var LUCK_UPTO = [33, 66, 100];
var EXTRAS = [
  { name: "レモンサワー", cls: "lemon", share: 25 },
  { name: "マクドナルド", cls: "burger", share: 25 }
];
function hmix(s) {
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
}
function gLuck(name) {
  var n = hmix("luck|" + name + "|" + ((G && G.today) || gDay())) % 100;
  return LUCK[n < LUCK_UPTO[0] ? 0 : n < LUCK_UPTO[1] ? 1 : 2];
}
// The extra of a one-stamp day for this person today, or null on a plain day.
function gExtra(name) {
  var n = hmix("extra|" + name + "|" + ((G && G.today) || gDay())) % 100,
    upto = 0;
  for (var i = 0; i < EXTRAS.length; i++) {
    upto += EXTRAS[i].share;
    if (n < upto) return EXTRAS[i];
  }
  return null;
}
// The words that go with a draw: "レモンサワー・大吉" on an extra day, "大吉" otherwise, nothing for the big ticket.
function gWords(name, v) {
  if (v !== "s1" && v !== "s3") return "";
  var x = v === "s1" ? gExtra(name) : null;
  return (x ? x.name + "・" : "") + gLuck(name);
}
// A small ticket carries a fortune of its own, fixed by the ticket, so it reads the same on both phones.
function tLuck(t) {
  return LUCK[hmix("ticket|" + t.id) % 3];
}
function tName(t) {
  // The fortune belongs to the moment the ticket is won (winShow); a ticket in hand is just the ticket,
  // so that "小吉" does not read as a lesser kind of ticket.
  return t.size === "big" ? "おねがい券" : "ちいさなおねがい券";
}
// Both drawing on the same day earns each a bonus stamp; the server counts it. This is only the line that says where things stand.
function pairText() {
  var me = gMe();
  if (!me || !G.bonus || G.members.length !== 2) return "";
  var other = G.members.filter(function (m) {
    return m !== me;
  })[0];
  var mine = G.players[me].drawnToday,
    theirs = G.players[other].drawnToday;
  if (mine && theirs) return "ふたりそろった！ボーナス +" + G.bonus;
  if (mine) return other + " も引くと、ふたりに +" + G.bonus;
  if (theirs) return other + " はもう引いたよ。引くとふたりに +" + G.bonus;
  return "ふたりとも引くと、スタンプ +" + G.bonus;
}
// How many stamps one small ticket costs. The server says; a server that does not say yet still asks for ten.
function gNeed() {
  return (G && G.need) || 10;
}
function gToday(name, v) {
  var w = gWords(name, v);
  return (w ? w + "・" : "") + gLabel(v);
}
// A wish the other person made with a ticket stays on the home screen until it is marked as granted.
// (A server that cannot record that yet shows it while new and for three days after.)
function recent(t) {
  return t > seenAt || Date.now() - t < 3 * 864e5;
}
function wishes() {
  var me = gMe(),
    out = [];
  if (!me) return out;
  G.members.forEach(function (m) {
    if (m !== me)
      G.players[m].tickets.forEach(function (t) {
        if (t.usedAt && (G.grant ? !t.doneAt : recent(t.usedAt))) out.push({ who: m, t: t });
      });
  });
  return out.sort(function (a, b) {
    return b.t.usedAt - a.t.usedAt;
  });
}
function wishNew() {
  return wishes().filter(function (w) {
    return w.t.usedAt > seenAt;
  }).length;
}
// What the gacha has to tell on the home screen: my wish was granted, or the other person drew something worth showing.
function gNews() {
  var me = gMe(),
    out = [];
  if (!me) return out;
  G.players[me].tickets.forEach(function (t) {
    if (t.doneAt && recent(t.doneAt))
      out.push({
        at: t.doneAt,
        who:
          G.members.filter(function (m) {
            return m !== me;
          })[0] || "",
        text: " が叶えてくれた：" + t.wish,
        sub: tName(t)
      });
  });
  G.members.forEach(function (m) {
    if (m === me) return;
    var q = G.players[m];
    q.tickets.forEach(function (t) {
      if (t.size === "big" && t.at > seenAt)
        out.push({ at: t.at, who: m, text: " が大当たり！「おねがい券」をゲット", sub: "ガチャ" });
    });
    if (q.drawnToday === "s1" && q.drawnAt > seenAt && gExtra(m))
      out.push({ at: q.drawnAt, who: m, text: " の今日のおみくじは " + gExtra(m).name, sub: "ガチャ" });
  });
  return out.sort(function (a, b) {
    return b.at - a.at;
  });
}
function gNewsNew() {
  return gNews().filter(function (n) {
    return n.at > seenAt;
  }).length;
}
// Marking a wish as granted cannot be undone, so the button asks for a second tap.
function grant(btn, t) {
  if (gBusy) return;
  if (!btn.dataset.sure) {
    btn.dataset.sure = "1";
    btn.className = "ok sure";
    btn.textContent = "もう一度で確定";
    setTimeout(function () {
      if (btn.dataset.sure) {
        btn.dataset.sure = "";
        btn.className = "ok";
        btn.textContent = "叶えた！";
      }
    }, 3000);
    return;
  }
  gBusy = true;
  btn.dataset.sure = "";
  btn.disabled = true;
  btn.textContent = "…";
  api("grantTicket", { name: gMe(), id: t.id })
    .then(function (s) {
      G = s;
      toast("✓ 叶えたことにしました");
      buzz([10, 40, 18]);
    }, gErr)
    .then(function () {
      gBusy = false;
      gBar();
      if (tab === "gacha" && G && gMe()) gRender("");
    });
}
function gErr(e) {
  if (authFail(e)) {
    closeSheet();
    return;
  }
  toast("通信できませんでした。電波を確認して、もう一度どうぞ");
}
async function gLoad() {
  if (!gas || locked) return;
  try {
    G = await api("gachaState");
  } catch (e) {
    if (authFail(e)) return;
  }
  gBar();
  askWho();
  whatsNew();
}
// The last known gacha state is kept on the phone so the home card appears at once; the server still decides every draw.
function gDay() {
  return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
}
function gRecall() {
  try {
    var c = JSON.parse(localStorage.getItem("futari-gacha") || "null");
    if (!c || !Array.isArray(c.members) || !c.players || typeof c.players !== "object") return;
    for (var i = 0; i < c.members.length; i++) {
      var q = c.players[c.members[i]];
      if (!q || !Array.isArray(q.tickets)) return;
    }
    if (c.today !== gDay()) {
      c.today = gDay();
      c.members.forEach(function (m) {
        c.players[m].drawnToday = false;
      });
    }
    G = c;
  } catch (e) {}
}
function gBar() {
  if (G) {
    try {
      localStorage.setItem("futari-gacha", JSON.stringify(G));
    } catch (e) {}
  }
  var me = G ? gMe() : "",
    p = me ? G.players[me] : null;
  $("g-dot").hidden = !G || locked || (!!(p && p.drawnToday) && !wishNew() && !gNewsNew());
  if (tab === "home") renderHome();
  if (tab === "gacha" && !gBusy) {
    var ok = !!(G && me);
    $("gacha-view").hidden = !ok;
    $("g-empty").hidden = ok;
  }
}
function setMe(n) {
  try {
    localStorage.setItem("futari-me", n);
  } catch (e) {}
  gBar();
}
function openWho() {
  var box = $("who-list");
  box.textContent = "";
  G.members.forEach(function (m) {
    box.appendChild(
      el("button", {
        type: "button",
        class: "chip",
        text: m,
        on: {
          click: function () {
            setMe(m);
            afterWho();
          }
        }
      })
    );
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
    if (/members full/.test(String((e && e.message) || e))) {
      $("who-err").textContent = "もう2人登録されています。上の名前から選んでください。";
      gLoad();
    } else gErr(e);
  }
  $("who-add").disabled = false;
}
function ticketNode(t, mine) {
  var row = el("div", { class: "ticket" + (t.size === "big" ? " big" : "") + (t.usedAt ? " used" : "") });
  var main = el("div", { class: "t-main" }, [el("b", { text: tName(t) })]);
  if (t.usedAt) main.appendChild(el("span", { text: md(t.usedAt) + " に使用：" + t.wish }));
  if (t.doneAt) main.appendChild(el("span", { class: "t-done", text: "✓ " + md(t.doneAt) + " に叶えた" }));
  row.appendChild(main);
  if (mine && !t.usedAt)
    row.appendChild(
      el("button", {
        type: "button",
        class: "ghost",
        text: "使う",
        on: {
          click: function () {
            useStart(row, t);
          }
        }
      })
    );
  return row;
}
function useStart(row, t) {
  if (row.dataset.open) return;
  row.dataset.open = "1";
  var inp = el("input", {
    type: "text",
    maxlength: "100",
    placeholder: "おねがいの内容",
    "aria-label": "おねがいの内容"
  });
  var ok = el("button", {
    type: "button",
    class: "ghost",
    text: "決定",
    on: {
      click: async function () {
        var w = inp.value.trim();
        if (!w || gBusy) return;
        gBusy = true;
        ok.disabled = true;
        ok.textContent = "…";
        try {
          G = await api("useTicket", { name: gMe(), id: t.id, wish: w });
          toast("✓ 券を使いました");
          buzz([10, 40, 18]);
        } catch (e) {
          gErr(e);
        }
        ok.disabled = false;
        ok.textContent = "決定";
        gBusy = false;
        gBar();
        if (G && gMe()) gRender("");
      }
    }
  });
  row.appendChild(el("div", { class: "t-use" }, [inp, ok]));
  // Ideas to start from: what the two of us have asked for before, then a few usual ones. A tap fills the field.
  var ideas = el("div", { class: "t-ideas" });
  wishIdeas(t).forEach(function (w) {
    ideas.appendChild(
      el("button", {
        type: "button",
        class: "chip",
        text: w,
        on: {
          click: function () {
            inp.value = w;
          }
        }
      })
    );
  });
  row.appendChild(ideas);
  try {
    inp.focus();
  } catch (e) {}
}
var WISH_IDEAS = {
  small: ["肩もみ10分", "アイスを買ってきて", "洗いものをおねがい", "好きなごはんを作って"],
  big: ["行きたいお店に連れていって", "1日ゆっくりさせて", "次のおでかけの行き先を決めさせて"]
};
// Every ticket that has been used, by either of us, newest first.
function usedWishes() {
  var out = [];
  ((G && G.members) || []).forEach(function (m) {
    ((G.players[m] || {}).tickets || []).forEach(function (t) {
      if (t.usedAt) out.push({ who: m, t: t });
    });
  });
  return out.sort(function (a, b) {
    return b.t.usedAt - a.t.usedAt;
  });
}
function wishIdeas(t) {
  var size = t.size === "big" ? "big" : "small",
    n = {},
    past = [];
  usedWishes().forEach(function (w) {
    var k = w.t.wish;
    if (!k || k.length > 24 || (w.t.size === "big" ? "big" : "small") !== size) return;
    if (!n[k]) past.push(k);
    n[k] = (n[k] || 0) + 1;
  });
  past.sort(function (a, b) {
    return n[b] - n[a];
  });
  return past
    .slice(0, 3)
    .concat(
      WISH_IDEAS[size].filter(function (w) {
        return !n[w];
      })
    )
    .slice(0, 6);
}
// All the wishes so far, to look back on: who asked, what for, and whether it was granted.
function openWishes() {
  var box = $("wish-list"),
    all = usedWishes();
  box.textContent = "";
  if (!all.length) box.appendChild(el("p", { class: "hint", text: "まだ使った券はありません。" }));
  all.forEach(function (w) {
    var pp = el("p", { text: w.t.wish });
    pp.appendChild(
      el("small", {
        text: [
          w.who + " のおねがい",
          md(w.t.usedAt),
          tName(w.t),
          w.t.doneAt ? "✓ " + md(w.t.doneAt) + " に叶えた" : "まだ"
        ].join("・")
      })
    );
    box.appendChild(
      el("div", { class: "nrow" + (w.t.doneAt ? "" : " ask") }, [
        el("span", { class: "av", text: w.who.slice(0, 1) }),
        pp
      ])
    );
  });
  openSheet("wish", "これまでのおねがい");
}
$("g-wishes").addEventListener("click", openWishes);
function gRender(msg) {
  var me = gMe(),
    p = G.players[me];
  // When today's fortune is a hidden extra, the capsule itself turns into it.
  var cap = $("g-cap"),
    extra = p.drawnToday === "s1" ? gExtra(me) : null;
  if (extra) cap.className = "capsule " + extra.cls;
  else if (/lemon|burger/.test(cap.className)) cap.className = "capsule";
  $("g-result").textContent =
    msg || (p.drawnToday ? "今日は「" + gToday(me, p.drawnToday) + "」でした。また明日！" : "1日1回ひけます");
  $("g-draw").hidden = !!p.drawnToday;
  var pt = pairText();
  $("g-pair").textContent = pt;
  $("g-pair").hidden = !pt;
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
  var mine = p.tickets.slice().sort(function (a, b) {
    return (a.usedAt ? 1 : 0) - (b.usedAt ? 1 : 0) || b.at - a.at;
  });
  if (!mine.length) box.appendChild(el("p", { class: "hint", text: "まだありません" }));
  mine.slice(0, 12).forEach(function (t) {
    box.appendChild(ticketNode(t, true));
  });
  var nw = usedWishes().length;
  $("g-wishes").hidden = !nw;
  $("g-wishes").textContent = "これまでのおねがい（" + nw + "）";
  var other = G.members.filter(function (m) {
    return m !== me;
  })[0];
  $("g-other-label").textContent = other ? other + " のようす" : "あいてのようす";
  var ob = $("g-other");
  ob.textContent = "";
  if (!other) {
    ob.appendChild(el("p", { class: "hint", text: "まだ登録されていません" }));
    return;
  }
  var q = G.players[other];
  ob.appendChild(
    el("p", {
      class: "hint",
      text:
        (q.drawnToday ? "今日は「" + gToday(other, q.drawnToday) + "」を引きました" : "今日はまだ引いていません") +
        "／スタンプ " +
        q.stamps +
        "個"
    })
  );
  q.tickets
    .slice()
    .sort(function (a, b) {
      return (b.usedAt || b.at) - (a.usedAt || a.at);
    })
    .slice(0, 6)
    .forEach(function (t) {
      ob.appendChild(ticketNode(t, false));
    });
}
// Who is holding this phone is asked once, right after the first unlock, with a button per person.
var whoAsked = false;
// Two short notes for the person who was not there when things were built: what changed lately (shown once per phone
// each time WHATS_V moves), and the gacha's rules. Edit WHATS and WHATS_V together when something worth telling ships.
var WHATS_V = "2026-12-25a";
// What changed, newest first. The first entry is what a phone is shown once (it goes with WHATS_V); all of them
// stay readable from the news sheet on home.
var UPDATES = [
  {
    day: "2026-12-25",
    title: "こまかいところが使いやすくなりました",
    lines: [
      "おねがい券：使うときに、これまでのおねがいや例から選べます。ガチャの画面の「これまでのおねがい」で、叶えたかどうかも見返せます。",
      "リスト：しぼり込んでいるあいだ、何でしぼっているかが1行で出ます。「ぜんぶ外す」で元に戻ります。",
      "新しい版：アプリが新しくなると「新しい版があります」と出ます。押すとその場で切り替わります。"
    ]
  },
  {
    day: "2026-12-14",
    title: "スタンプは10個で交換になりました",
    lines: [
      "スタンプ：「ちいさなおねがい券」との交換は、スタンプ10個に戻しました（7個だと、すぐたまるため）。",
      "いま持っているスタンプは、そのまま残ります。"
    ]
  },
  {
    day: "2026-12-14",
    title: "ガチャのおみくじ",
    lines: [
      "おみくじ：スタンプ3個の日にも、大吉・中吉・小吉が出るようになりました。",
      "おみくじは、もらえるものとは関係なく決まります（おねがい券の日は出ません）。"
    ]
  },
  {
    day: "2026-12-12",
    title: "ほかのアプリからの追加が、かしこくなりました",
    lines: [
      "共有から追加：地図アプリなどの「共有」からこのアプリを選ぶと、種類とタグを名前から予想して入れます。合っていれば「リストに入れる」を押すだけです。",
      "ふたりのタグを覚えます：「沖縄」など、いつも使っているタグが共有された文に入っていれば、自動で付きます。",
      "二重に入れない：同じお店がもうリストにあるときは、追加の画面で知らせます。"
    ]
  },
  {
    day: "2026-12-12",
    title: "追加するときに行く日、過ぎた予定の片づけ",
    lines: [
      "追加で行く日：追加の画面の「くわしく」で、行く日と時間を最初から入れられます。",
      "過ぎた予定：日が過ぎた予定は、ホームから「行った！」「日を変える」「日にちを消す」を1回で選べます。"
    ]
  },
  {
    day: "2026-12-12",
    title: "予定の時間と、記念日の変更",
    lines: [
      "予定に時間とひとこと：カードの「行く日」を決めると、時間と「駅で待ち合わせ」などのひとことを入れられます。スマホのカレンダーにも時間入りで入ります。",
      "カレンダーから日を変える：カレンダーで日を押して出る予定の「日を変える」から、別の日に移したり、日にちを消したりできます。",
      "記念日：登録した記念日を押すと、名前や日にちを変えられます。「スマホのカレンダーに入れる」で、毎年の予定として入れられます。"
    ]
  },
  {
    day: "2026-12-12",
    title: "記念日とタグ",
    lines: [
      "記念日：カレンダーの「記念日」から、つきあった日や誕生日を登録できます。カレンダーにピンクの点が付き、近づくとホームに「あと◯日」が出ます。",
      "タグ：リストのタグは、右端の「タグ」ボタンにまとめました。押すと全部のタグが出ます。",
      "お知らせ：ホーム右上のベルから、これまでのできごとと、アプリの更新を見返せます。"
    ]
  },
  {
    day: "2026-12-12",
    title: "カレンダーとお知らせ",
    lines: [
      "カレンダー：下の「思い出」が「カレンダー」になりました。行く日と行った日がひと目でわかり、日を押して行くものを決められます。思い出は、その中の切り替えから見られます。",
      "お知らせ：ホーム右上のベルから、ふたりの最近のできごとと、アプリの更新を見返せます。",
      "行った日：「行った！」にすると、予定の日がそのまま行った日になります。カードを開いて直せます。予定は「スマホのカレンダーに入れる」で、Googleカレンダーに入れられます。"
    ]
  },
  {
    day: "2026-12-11",
    title: "ガチャとおねがい券",
    lines: [
      "ガチャ：スタンプ1個の日はおみくじ付き。同じ日にふたりとも引くと、ふたりにスタンプが1個おまけ。スタンプは7個で券と交換できます。",
      "おねがい券：使うと相手のホームに出ます。お願いされた人が「叶えた！」を押すと完了です。",
      "ホーム：「あたらしいこと」がいちばん上に来ました。下から出る画面は、下にスワイプでも閉じられます。"
    ]
  }
];
var WHATS = UPDATES[0].lines;
function infoShow(title, lines, withRules) {
  var box = $("info-body");
  box.textContent = "";
  lines.forEach(function (t) {
    box.appendChild(el("li", { text: t }));
  });
  $("info-rules").hidden = !withRules;
  openSheet("info", title);
}
function whatsNew() {
  var seen = "";
  try {
    seen = localStorage.getItem("futari-whatsnew") || "";
  } catch (e) {}
  if (seen === WHATS_V || locked || readOnly || sharedIn || !G || !gMe() || !$("backdrop").hidden) return;
  try {
    localStorage.setItem("futari-whatsnew", WHATS_V);
  } catch (e) {
    return;
  }
  infoShow("新しくなったこと", WHATS, true);
}
function openRules() {
  var need = gNeed(),
    bonus = G && G.bonus;
  var lines = [
    "ガチャは1日1回。日付が変わると、また引けます。",
    "出るもの：スタンプ1個（60%）、スタンプ3個（30%）、大当たり「おねがい券」（10%）。",
    "引くたびに、大吉・中吉・小吉のおみくじが出ます（おねがい券の日をのぞく）。おみくじは、もらえるものとは関係ありません。",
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
  $("g-draw").disabled = true;
  $("g-draw").textContent = "ひいています…";
  $("g-result").textContent = "ガラガラ…";
  var t0 = Date.now(),
    res = null;
  try {
    res = await api("drawGacha", gMe());
  } catch (e) {
    gErr(e);
  }
  // A jackpot announces itself before it opens: the capsule turns gold and rattles for a moment longer.
  var bigWin = !!(res && res.result === "big" && !res.already);
  if (bigWin) {
    cap.className = "capsule shake hot";
    $("g-result").textContent = "……！？";
    buzz([40, 70, 40, 70, 40, 70, 120]);
  }
  setTimeout(
    function () {
      gBusy = false;
      $("g-draw").disabled = false;
      $("g-draw").textContent = "ガチャを引く";
      if (!res) {
        cap.className = "capsule";
        if (G && gMe() && !locked) gRender("");
        return;
      }
      G = res.state;
      cap.className = "capsule open" + (res.result === "big" ? " big" : "");
      gBar();
      gRender(
        res.already
          ? ""
          : res.result === "big"
            ? "大当たり！「おねがい券」をゲット！"
            : (gWords(gMe(), res.result) ? gWords(gMe(), res.result) + "！" : "") + gLabel(res.result) + " ゲット！"
      );
      if (bigWin) jackpot();
      else if (!res.already) {
        buzz(18);
        if (res.result === "s3") confetti();
      }
    },
    bigWin ? 2300 : Math.max(0, 1300 - (Date.now() - t0))
  );
}
// One screen for both kinds of ticket: the jackpot in full, a small ticket in a quieter version of it.
function winShow(mini, title, kicker, name, tag) {
  $("jp").className = "jp" + (mini ? " mini" : "");
  $("jp-t").textContent = title;
  $("jp-k").textContent = kicker;
  $("jp-n").textContent = name;
  $("jp-f").textContent = tag;
  $("jp-s").textContent = gMe() ? gMe() + "さん、おめでとう！" : "おめでとう！";
  $("jp").hidden = false;
}
function jackpot() {
  winShow(false, "大当たり！", "10% の大当たり", "おねがい券", "1枚ゲット！");
  buzz([60, 80, 60, 80, 200]);
  confetti();
  setTimeout(confetti, 450);
  setTimeout(confetti, 1000);
  setTimeout(confetti, 1700);
}
async function gExchange() {
  if (gBusy) return;
  gBusy = true;
  var had = {},
    need = gNeed(),
    got = null;
  G.players[gMe()].tickets.forEach(function (t) {
    had[t.id] = 1;
  });
  $("g-exchange").disabled = true;
  $("g-exchange").textContent = "交換しています…";
  try {
    G = await api("exchangeStamps", gMe());
    got =
      G.players[gMe()].tickets.filter(function (t) {
        return !had[t.id] && t.size !== "big";
      })[0] || null;
  } catch (e) {
    gErr(e);
  }
  $("g-exchange").disabled = false;
  gBusy = false;
  gBar();
  if (G && gMe()) gRender(got ? "「ちいさなおねがい券」ゲット！" : "");
  if (got) {
    winShow(true, "ゲット！", "スタンプ" + need + "個と交換", "ちいさなおねがい券", tLuck(got));
    buzz(18);
    confetti();
  }
}
Array.prototype.forEach.call(TABS, function (t) {
  $("t-" + t).addEventListener("click", function () {
    setTab(t);
  });
});
$("hm-hero").addEventListener("click", function () {
  setTab("gacha");
});
$("jp-ok").addEventListener("click", function () {
  $("jp").hidden = true;
});
$("img-file").addEventListener("change", function () {
  var f = $("img-file").files && $("img-file").files[0],
    it = detailItem();
  if (!f || !it) return;
  if (!/^image\//.test(f.type)) {
    toast("画像を選んでください");
    return;
  }
  var rd = new FileReader();
  rd.onload = function () {
    openCrop(it.id, rd.result);
  };
  rd.onerror = function () {
    toast("この画像は読み込めませんでした");
  };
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
    if (n === 0) crop.top = Math.min(f, crop.bottom - 0.08);
    else crop.bottom = Math.max(f, crop.top + 0.08);
    cropDraw();
  }
  h.addEventListener("pointerdown", function (e) {
    try {
      h.setPointerCapture(e.pointerId);
    } catch (err) {}
    h.dataset.on = "1";
    e.preventDefault();
  });
  h.addEventListener("pointermove", function (e) {
    if (h.dataset.on === "1") move(e);
  });
  ["pointerup", "pointercancel"].forEach(function (t) {
    h.addEventListener(t, function () {
      h.dataset.on = "";
    });
  });
});
$("vw-close").addEventListener("click", closeViewer);
$("vw-del").addEventListener("click", viewDelete);
$("vw-prev").addEventListener("click", function () {
  vw.i--;
  viewDraw();
});
$("vw-next").addEventListener("click", function () {
  vw.i++;
  viewDraw();
});
$("vw-img").addEventListener("click", function () {
  $("vw-stage").className = $("vw-stage").className === "vw-stage" ? "vw-stage zoom" : "vw-stage";
});
$("trash-open").addEventListener("click", function () {
  renderTrash();
  openSheet("trash", "ごみ箱");
});
$("hm-next").addEventListener("click", function () {
  var it = items.find(function (x) {
    return x.id === nextId;
  });
  if (it) openDetail(it);
});
$("d-plan").addEventListener("change", function () {
  setPlan($("d-plan").value);
});
function planExtra() {
  var it = detailItem();
  if (!it || !it.plan || it.done || readOnly) return;
  var t = $("d-plan-time").value,
    n = $("d-plan-note").value.trim().slice(0, 40);
  if (t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) t = "";
  if (t === it.planTime && n === it.planNote) return;
  patchLocal(it.id, { planTime: t, planNote: n });
  enqueue({ fn: "saveItem", arg: { id: it.id, planTime: t, planNote: n } });
  saveCache();
  render();
  renderDetail();
  if (tab === "mem") renderCal();
  toast("✓ 時間とひとことを保存しました");
}
$("d-plan-time").addEventListener("change", planExtra);
$("d-plan-note").addEventListener("change", planExtra);
$("d-went").addEventListener("change", function () {
  var it = detailItem(),
    v = $("d-went").value;
  if (!it || !it.done || readOnly || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v > ymd(new Date()) || v === it.doneOn) {
    renderDetail();
    return;
  }
  patchLocal(it.id, { doneOn: v });
  enqueue({ fn: "saveItem", arg: { id: it.id, doneOn: v } });
  saveCache();
  render();
  renderDetail();
  if (tab === "mem") {
    renderCal();
    renderMem();
  }
  buzz(12);
  toast("✓ 行った日を " + md(wentAt(detailItem())) + " にしました");
});
// Hand the planned day to the phone's own calendar, which can remind; this app cannot.
// It opens a ready-filled Google Calendar entry (an all-day event with the memo and the map link).
function gcal(title, dates, extra) {
  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" +
    encodeURIComponent(title) +
    "&dates=" +
    dates +
    (extra || "")
  );
}
function calLink(a, it) {
  var d0 = it.plan.replace(/-/g, ""),
    n = planDate(it),
    dates,
    tz = "";
  if (it.planTime) {
    // a set time becomes a two-hour entry in Japan time
    var h = Number(it.planTime.slice(0, 2)),
      m = it.planTime.slice(3),
      e = new Date(n.getFullYear(), n.getMonth(), n.getDate(), h + 2);
    dates =
      d0 +
      "T" +
      it.planTime.replace(":", "") +
      "00/" +
      ymd(e).replace(/-/g, "") +
      "T" +
      ("0" + e.getHours()).slice(-2) +
      m +
      "00";
    tz = "&ctz=Asia/Tokyo";
  } else {
    n = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    dates = d0 + "/" + ymd(n).replace(/-/g, "");
  }
  var note = [it.planNote, it.memo, it.url].filter(Boolean).join("\n");
  a.href = gcal(it.title, dates, tz + (note ? "&details=" + encodeURIComponent(note) : ""));
}
$("d-plan-clear").addEventListener("click", function () {
  setPlan("");
});
$("pick-btn2").addEventListener("click", showPick);
$("g-draw").addEventListener("click", gDraw);
$("g-exchange").addEventListener("click", gExchange);
$("who-add").addEventListener("click", whoAdd);
$("g-switch").addEventListener("click", openWho);
