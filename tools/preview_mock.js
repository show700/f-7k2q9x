// Stand-in data and a fake server reply for tools/screens.py. Nothing here is real data.
// The clock is fixed so two runs draw the same dates.
(function () {
  var T = new Date(2026, 11, 10, 12, 0, 0).getTime(),
    D = Date;
  function F(a, b, c, d, e, f, g) {
    return arguments.length ? new D(...arguments) : new D(T);
  }
  F.now = function () {
    return T;
  };
  F.prototype = D.prototype;
  F.UTC = D.UTC;
  F.parse = D.parse;
  window.Date = F;
  Math.random = function () {
    return 0.42;
  };
})();
localStorage.setItem("futari-pass", "x");
localStorage.setItem("futari-me", "たろう");
localStorage.setItem("futari-seen", String(Date.now() - 3600e3));
localStorage.setItem("futari-filter", JSON.stringify({ kind: "all", status: "all", tag: null }));
localStorage.setItem("futari-view", "list");
var now = Date.now(),
  IT = [
    {
      id: "a1",
      title: "鮨 さいとう",
      kind: "food",
      tags: ["寿司", "記念日"],
      memo: "予約は1か月前から",
      by: "たろう",
      createdAt: now - 9e7,
      want: ["たろう", "はな"]
    },
    {
      id: "a2",
      plan: new Date(now + 10 * 864e5 + 9 * 36e5).toISOString().slice(0, 10),
      title: "美ら海水族館",
      planTime: "10:30",
      planNote: "駅の改札で待ち合わせ",
      kind: "place",
      tags: ["沖縄"],
      by: "はな",
      createdAt: now - 6e5,
      want: ["はな"]
    },
    {
      id: "a5",
      plan: new Date(now + 24 * 864e5 + 9 * 36e5).toISOString().slice(0, 10),
      title: "海の見えるカフェ",
      kind: "food",
      tags: ["カフェ"],
      memo: "テラス席がいい",
      by: "はな",
      createdAt: now - 5e7,
      want: ["たろう"]
    },
    {
      id: "a8",
      plan: new Date(now - 2 * 864e5 + 9 * 36e5).toISOString().slice(0, 10),
      title: "プラネタリウム",
      kind: "place",
      tags: [],
      by: "たろう",
      createdAt: now - 6e7,
      want: ["たろう"]
    },
    { id: "a3", title: "陶芸体験", kind: "do", tags: [], by: "たろう", createdAt: now - 8e7, want: ["たろう", "はな"] },
    {
      id: "a6",
      title: "森のパンケーキ",
      kind: "food",
      tags: ["カフェ"],
      by: "はな",
      createdAt: now - 40 * 864e5,
      done: true,
      doneAt: now - 17 * 864e5,
      doneBy: "たろう",
      rating: 4,
      comment: ""
    },
    {
      id: "a7",
      title: "まわる寿司 海",
      kind: "food",
      tags: ["寿司"],
      by: "たろう",
      createdAt: now - 20 * 864e5,
      done: true,
      doneAt: now - 4 * 864e5,
      doneBy: "たろう",
      rating: 4,
      comment: "炙りサーモンがおいしい"
    },
    {
      id: "a4",
      title: "神戸の夜景",
      kind: "place",
      tags: ["兵庫"],
      by: "たろう",
      createdAt: now - 7e7,
      done: true,
      doneAt: now - 3e5,
      doneBy: "はな",
      rating: 5,
      comment: "きれいだった！",
      reviewBy: "はな",
      reviewAt: now - 3e5
    }
  ];
window.fetch = function (u, o) {
  var b = JSON.parse(o.body),
    r =
      b.fn === "listItems"
        ? IT
        : b.fn === "gachaState"
          ? {
              members: ["たろう", "はな"],
              need: 10,
              bonus: 1,
              pair: false,
              grant: true,
              days: [
                { id: "d1", title: "つきあった日", date: "2024-12-24", yearly: true, by: "たろう" },
                { id: "d2", title: "はなの誕生日", date: "1996-03-08", yearly: true, by: "たろう" }
              ],
              today: "2026-12-09",
              players: {
                たろう: {
                  stamps: 3,
                  drawnToday: false,
                  tickets: [
                    { id: "t1", size: "small", at: now - 9 * 864e5 },
                    {
                      id: "t2",
                      size: "small",
                      at: now - 20 * 864e5,
                      usedAt: now - 12 * 864e5,
                      wish: "肩もみ10分",
                      doneAt: now - 11 * 864e5
                    }
                  ]
                },
                はな: {
                  stamps: 1,
                  drawnToday: false,
                  tickets: [
                    {
                      id: "t3",
                      size: "big",
                      at: now - 30 * 864e5,
                      usedAt: now - 3 * 864e5,
                      wish: "行きたいお店に連れていって"
                    }
                  ]
                }
              }
            }
          : true;
  return Promise.resolve({
    ok: true,
    json: function () {
      return Promise.resolve({ ok: true, result: r });
    }
  });
};
