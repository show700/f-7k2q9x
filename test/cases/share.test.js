// Something shared into the app from another app: the form opens filled in, with kind and tags guessed,
// so that one press on "リストに入れる" is enough.
const { run } = require("../harness");
const q = o =>
  "?" +
  Object.keys(o)
    .map(k => k + "=" + encodeURIComponent(o[k]))
    .join("&");

run(async (w, check) => {
  w.post("joinMember", "たろう");
  w.post("saveItem", {
    id: "known-000001",
    create: true,
    title: "古宇利島",
    kind: "place",
    tags: ["沖縄"],
    by: "たろう"
  });
  w.post("saveItem", {
    id: "known-000002",
    create: true,
    title: "万座毛",
    kind: "place",
    tags: ["沖縄"],
    by: "たろう"
  });
  w.post("saveItem", {
    id: "known-000003",
    create: true,
    title: "すし処 みなと",
    kind: "food",
    tags: ["寿司"],
    url: "https://maps.app.goo.gl/Known1",
    by: "たろう"
  });
  const pressed = c => Object.keys(c.el("i-kind").childNodes).length; // (the stand-in has no pressed state to read)
  const sum = c => c.el("i-sum").textContent;

  // a place whose name says what it is
  let c = await w.phone("たろう", { search: q({ text: "美ら海水族館\nhttps://maps.app.goo.gl/AbCd1" }) });
  check(
    c.el("backdrop").hidden === false &&
      c.el("i-title").value === "美ら海水族館" &&
      c.el("i-url").value === "https://maps.app.goo.gl/AbCd1",
    "a shared place opens the add form filled in"
  );
  check(/^場所/.test(sum(c)), "an aquarium is guessed to be a place: " + sum(c));
  check(/このまま「リストに入れる」でOK/.test(c.el("i-hint").textContent), "it says one press is enough");
  c.submit("item-form");
  await w.sleep(80);
  const saved = w.post("listItems", null).result.find(x => x.title === "美ら海水族館");
  check(
    saved && saved.kind === "place" && saved.url === "https://maps.app.goo.gl/AbCd1",
    "one press saves it with the guessed kind"
  );

  // our own tags teach the guess: the area named in the shared text comes along
  c = await w.phone("たろう", {
    search: q({ title: "瀬長島ウミカジテラス", text: "沖縄県豊見城市 https://maps.app.goo.gl/AbCd2" })
  });
  check(
    /沖縄/.test(sum(c)) && /^場所/.test(sum(c)),
    "a tag we already use, found in the shared text, is added: " + sum(c)
  );

  // food words
  c = await w.phone("たろう", { search: q({ text: "トラットリア ルーチェ\nhttps://maps.app.goo.gl/AbCd3" }) });
  check(/^ごはん/.test(sum(c)), "a trattoria is food: " + sum(c));
  c = await w.phone("たろう", { search: q({ text: "ドライブイン鳥\nhttps://maps.app.goo.gl/AbCd4" }) });
  check(!/ライブ/.test(sum(c)), "ドライブ is not mistaken for ライブ: " + sum(c));

  // already in the list: say so instead of quietly making a second card
  c = await w.phone("たろう", { search: q({ text: "すし処　みなと\nhttps://maps.app.goo.gl/Other" }) });
  check(/もうリストにあります/.test(c.el("i-hint").textContent), "the same name (spaces aside) is noticed");
  c = await w.phone("たろう", { search: q({ text: "べつのなまえ\nhttps://maps.app.goo.gl/Known1" }) });
  check(/「すし処 みなと」は、もうリストにあります/.test(c.el("i-hint").textContent), "the same link is noticed");

  // opening the form by hand does not carry the shared text over
  c.el("backdrop").h.click({ target: c.el("backdrop") });
  c.tap("add-btn");
  c.el("i-title").value = "なにか";
  check(!/共有から/.test(c.el("i-hint").textContent), "a form opened by hand does not talk about sharing");

  // typed by hand: the same notice, and it goes away when the name stops matching
  c.el("i-url").value = ""; // the link left in the form is itself in the list; this part is about the name
  c.type("i-title", "すし処 みなと");
  check(
    /「すし処 みなと」は、もうリストにあります/.test(c.el("i-hint").textContent),
    "a name typed by hand that is already in the list is pointed out"
  );
  c.type("i-title", "すし処 みなと 別館");
  check(c.el("i-hint").textContent === "", "and the notice goes when the name no longer matches");
  c.submit("item-form");
  await w.sleep(80);
  check(
    w.post("listItems", null).result.some(x => x.title === "すし処 みなと 別館"),
    "it never stops the card from being added"
  );
  void pressed;
});
