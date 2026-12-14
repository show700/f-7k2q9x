/** ふたりのいきたいリスト — 保存先はこのスプレッドシートの「items」シート */
var SHEET = 'items';
var HEAD = ['id', 'なまえ', '種類', 'いった', 'data', '更新'];
var PASS = 'CHANGE-ME'; // 本物の値は Apps Script のプロジェクト側にだけ置く（この控えには書かない）
var MAX_FAILS = 30;

/** パスワード確認。まちがいが続くと、最後のまちがいから10分間すべて止める（総当たり対策） */
function check_(pass) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails') || 0);
  if (fails >= MAX_FAILS) throw new Error('locked');
  if (typeof pass !== 'string' || !pass) throw new Error('bad pass');
  if (pass !== PASS) {
    cache.put('fails', String(fails + 1), 600);
    throw new Error('bad pass');
  }
}

function checkPass(_, pass) {
  check_(pass);
  return true;
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('ふたりのいきたいリスト')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET);
  if (!sh) sh = ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) { sh.appendRow(HEAD); sh.setFrozenRows(1); }
  return sh;
}

function rows_(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, HEAD.length).getValues() : [];
}

function str_(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }

/** 受け取った値のうち、決めた項目だけを決めた型・長さで通す */
function clean_(p, base) {
  var d = base || { title: '', url: '', kind: 'food', tags: [], memo: '', done: false, doneAt: 0, rating: 0, comment: '', by: '', createdAt: Date.now() };
  if (!Array.isArray(d.want)) d.want = [];
  if ('by' in p) d.by = str_(p.by, 10);
  if (!base && typeof p.createdAt === 'number' && p.createdAt > 0) d.createdAt = p.createdAt;
  if ('title' in p) d.title = str_(p.title, 80);
  if ('url' in p) d.url = /^https?:\/\//i.test(str_(p.url, 2000)) ? str_(p.url, 2000) : '';
  if ('insta' in p) d.insta = /^https?:\/\//i.test(str_(p.insta, 2000)) ? str_(p.insta, 2000) : '';
  if ('kind' in p) d.kind = (p.kind === 'place' || p.kind === 'do') ? p.kind : 'food';
  if ('tags' in p && Array.isArray(p.tags)) {
    d.tags = p.tags.filter(function (t) { return typeof t === 'string' && t; }).slice(0, 12).map(function (t) { return t.slice(0, 12); });
  }
  if ('memo' in p) d.memo = str_(p.memo, 300);
  if ('yomi' in p) d.yomi = str_(p.yomi, 80);
  if ('deleted' in p) d.deleted = typeof p.deleted === 'number' && p.deleted > 0 ? p.deleted : 0;
  if ('plan' in p) d.plan = /^\d{4}-\d{2}-\d{2}$/.test(str_(p.plan, 10)) ? p.plan : '';
  if ('planTime' in p) d.planTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(str_(p.planTime, 5)) ? p.planTime : '';
  if ('planNote' in p) d.planNote = str_(p.planNote, 40);
  if ('done' in p) d.done = p.done === true;
  if ('doneAt' in p) d.doneAt = typeof p.doneAt === 'number' ? p.doneAt : 0;
  if ('doneOn' in p) d.doneOn = /^\d{4}-\d{2}-\d{2}$/.test(str_(p.doneOn, 10)) ? p.doneOn : '';
  if ('rating' in p) d.rating = typeof p.rating === 'number' ? Math.max(0, Math.min(5, Math.round(p.rating))) : 0;
  if ('comment' in p) d.comment = str_(p.comment, 400);
  if ('doneBy' in p) d.doneBy = str_(p.doneBy, 10);
  if ('reviewBy' in p) d.reviewBy = str_(p.reviewBy, 10);
  if ('reviewAt' in p) d.reviewAt = typeof p.reviewAt === 'number' ? p.reviewAt : 0;
  // 「行きたい！」は1人分ずつ足し引きする（2人が同時に押しても、相手の分を消さない）
  if (p.wantSet && typeof p.wantSet === 'object') {
    var who = str_(p.wantSet.name, 10);
    if (who) {
      d.want = d.want.filter(function (n) { return n !== who; });
      if (p.wantSet.on === true && d.want.length < 4) d.want.push(who);
    }
  } else if (!base && Array.isArray(p.want)) {
    d.want = p.want.filter(function (n, i, a) { return typeof n === 'string' && n && a.indexOf(n) === i; }).slice(0, 4).map(function (n) { return n.slice(0, 10); });
  }
  return d;
}

function row_(id, d) {
  // 2〜4列目は人が見るための控え。先頭の記号を外して数式として解釈されないようにする
  var label = String(d.title).replace(/^[=+\-@\s]+/, '');
  return [id, label, d.kind === 'place' ? '場所' : d.kind === 'do' ? 'やりたいこと' : 'ごはん', d.done ? '✓' : '', JSON.stringify(d), new Date()];
}

function listItems(scope, pass) {
  check_(pass);
  // ごみ箱の中身は、ごみ箱を扱える新しい画面（'all' を指定）にだけ返す
  return rows_(sheet_()).map(function (r) {
    try { var d = JSON.parse(r[4]); d.id = String(r[0]); return d; } catch (e) { return null; }
  }).filter(function (d) { return d && (scope === 'all' || !d.deleted); });
}

/** その日の最初の変更の直前に、シートの控えを残す（14日分）。ごみ箱の30日を過ぎたカードもここで片づける */
function backup_() {
  var props = PropertiesService.getScriptProperties();
  var day = today_();
  if (props.getProperty('backupDay') === day) return;
  props.setProperty('backupDay', day);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    [SHEET, G_SHEET].forEach(function (name) {
      var sh = ss.getSheetByName(name);
      if (!sh || ss.getSheetByName('控え_' + name + '_' + day)) return;
      var copy = sh.copyTo(ss);
      copy.setName('控え_' + name + '_' + day);
      copy.hideSheet();
    });
    var olds = ss.getSheets().filter(function (s) { return /^控え_/.test(s.getName()); })
      .sort(function (a, b) { return a.getName().slice(-10) < b.getName().slice(-10) ? -1 : 1; });
    while (olds.length > 28) ss.deleteSheet(olds.shift());
  } catch (e) {}
  // 月に1回、長く残す控えも取る（その月の最初の変更の直前の写し。12か月分）
  try {
    var ss2 = SpreadsheetApp.getActiveSpreadsheet(), month = day.slice(0, 7);
    [SHEET, G_SHEET].forEach(function (name) {
      var sh = ss2.getSheetByName(name);
      if (!sh || ss2.getSheetByName('月控え_' + name + '_' + month)) return;
      var copy = sh.copyTo(ss2);
      copy.setName('月控え_' + name + '_' + month);
      copy.hideSheet();
    });
    var oldm = ss2.getSheets().filter(function (s) { return /^月控え_/.test(s.getName()); })
      .sort(function (a, b) { return a.getName().slice(-7) < b.getName().slice(-7) ? -1 : 1; });
    while (oldm.length > 24) ss2.deleteSheet(oldm.shift());
  } catch (e) {}
  // 控えづくりでつまずいても、ごみ箱の片づけは止めない
  try {
    var sh2 = sheet_(), rows = rows_(sh2), limit = Date.now() - 30 * 864e5;
    for (var i = rows.length - 1; i >= 0; i--) {
      try {
        var d = JSON.parse(rows[i][4]);
        if (d.deleted && d.deleted < limit) {
          (d.imgs || []).forEach(function (m) { dropImage_(m.id); });
          sh2.deleteRow(i + 2);
        }
      } catch (e) {}
    }
  } catch (e) {}
}

function saveItem(p, pass) {
  check_(pass);
  if (!p || typeof p !== 'object') throw new Error('bad request');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    backup_();
    var sh = sheet_();
    var rows = rows_(sh);
    var d, id;
    if (p.id) {
      id = String(p.id);
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === id) {
          d = clean_(p, JSON.parse(rows[i][4]));
          sh.getRange(i + 2, 1, 1, HEAD.length).setValues([row_(id, d)]);
          d.id = id;
          return d;
        }
      }
      // 端末側で決めたIDでの新規作成（送り直しても二重にならない）
      if (p.create !== true || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) throw new Error('not found');
    } else {
      id = Utilities.getUuid();
    }
    if (rows.length >= 2000) throw new Error('full');
    d = clean_(p, null);
    if (!d.title) throw new Error('title required');
    sh.appendRow(row_(id, d));
    d.id = id;
    return d;
  } finally {
    lock.releaseLock();
  }
}

/** URLからお店や場所の名前を調べる（Googleマップの短縮リンクは転送先をたどる） */
function fetchTitle(url, pass) {
  check_(pass);
  url = str_(url, 2000);
  try {
    for (var i = 0; i < 5; i++) {
      if (!/^https?:\/\//i.test(url)) return '';
      var m = url.match(/\/maps\/place\/([^\/?#]+)/);
      if (m) return decodeURIComponent(m[1].replace(/\+/g, ' ')).slice(0, 80);
      var res = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true, headers: { 'Accept-Language': 'ja' } });
      var code = res.getResponseCode();
      var h = res.getHeaders();
      var loc = h['Location'] || h['location'];
      if (code >= 300 && code < 400 && loc) {
        url = String(loc).charAt(0) === '/' ? url.match(/^https?:\/\/[^\/]+/i)[0] + loc : String(loc);
        continue;
      }
      var html = res.getContentText().slice(0, 300000);
      var t = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (!t) return '';
      var s = t[1].replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      s = s.split(' · ')[0].replace(/\s*[-|｜]\s*Google\s*(マップ|Maps)\s*$/i, '').trim();
      if (/^Google\s*(マップ|Maps)$/i.test(s)) return '';
      return s.slice(0, 80);
    }
  } catch (e) {}
  return '';
}

function deleteItem(id, pass) {
  check_(pass);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    backup_();
    var sh = sheet_();
    var rows = rows_(sh);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === String(id)) {
        // すぐには消さず、ごみ箱に入れる（30日後に backup_ が片づける）
        var d = JSON.parse(rows[i][4]);
        d.deleted = Date.now();
        sh.getRange(i + 2, 1, 1, HEAD.length).setValues([row_(String(id), d)]);
        break;
      }
    }
    return true;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- ガチャ（1日1回・名前ごと。結果はこのシートの「gacha」に残る） ---------- */
var G_SHEET = 'gacha';
var G_HEAD = ['id', '日時', 'なまえ', '種類', '値', 'おねがい', '使った日時', '叶えた日時'];
var G_BONUS = 1; // 同じ日に2人ともガチャを引いたら、2人それぞれにおまけで付くスタンプの数
var G_BONUS_FROM = '2026-12-11'; // この日（日本時間）より前の分には、おまけを付けない
var G_NEED = 10; // 「ちいさなおねがい券」1枚に必要なスタンプの数（2026-12-11〜14 は 7 だった。交換の行は、そのとき引いた数のまま数える）

/* ---------- カードに付ける画像（スプレッドシートの中に、文字のかたまりに分けて置く） ---------- */
var I_SHEET = 'images';
var I_HEAD = ['id', 'カード', '順番', 'data', '日時'];
var I_CHUNK = 45000;      // 1マスに入れる文字数（上限5万の手前）
var I_MAX_CHARS = 400000; // 1枚の上限（縮小後の画像でおよそ300KB）
var I_MAX_PER_ITEM = 4;

function isheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(I_SHEET);
  if (!sh) sh = ss.insertSheet(I_SHEET);
  if (sh.getLastRow() === 0) { sh.appendRow(I_HEAD); sh.setFrozenRows(1); }
  return sh;
}

function irows_(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, I_HEAD.length).getValues() : [];
}

/** 画像1枚ぶんの行をすべて消す（下から消して行番号のずれを避ける） */
function dropImage_(id) {
  var sh = isheet_(), rows = irows_(sh);
  for (var i = rows.length - 1; i >= 0; i--) if (String(rows[i][0]) === String(id)) sh.deleteRow(i + 2);
}

/** カードの行を探して {row, d} を返す。なければ null */
function findItem_(sh, id) {
  var rows = rows_(sh);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === String(id)) return { row: i + 2, d: JSON.parse(rows[i][4]) };
  }
  return null;
}

function addImage(p, pass) {
  check_(pass);
  if (!p || typeof p !== 'object' || typeof p.data !== 'string') throw new Error('bad request');
  if (!/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+\/=]+$/.test(p.data)) throw new Error('bad image');
  if (p.data.length > I_MAX_CHARS) throw new Error('image too large');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    backup_();
    var sh = sheet_(), hit = findItem_(sh, p.item);
    if (!hit || hit.d.deleted) throw new Error('not found');
    var imgs = Array.isArray(hit.d.imgs) ? hit.d.imgs : [];
    if (imgs.length >= I_MAX_PER_ITEM) throw new Error('too many images');
    var id = Utilities.getUuid(), ish = isheet_(), now = new Date();
    for (var i = 0, seq = 0; i < p.data.length; i += I_CHUNK, seq++) {
      ish.appendRow([id, String(p.item), seq, p.data.substr(i, I_CHUNK), now]);
    }
    imgs.push({ id: id, w: Math.round(Number(p.w)) || 0, h: Math.round(Number(p.h)) || 0 });
    hit.d.imgs = imgs;
    sh.getRange(hit.row, 1, 1, HEAD.length).setValues([row_(String(p.item), hit.d)]);
    return { id: id, imgs: imgs };
  } finally {
    lock.releaseLock();
  }
}

function getImage(id, pass) {
  check_(pass);
  var parts = irows_(isheet_()).filter(function (r) { return String(r[0]) === String(id); })
    .sort(function (a, b) { return a[2] - b[2]; });
  if (!parts.length) throw new Error('not found');
  return parts.map(function (r) { return String(r[3]); }).join('');
}

function removeImage(p, pass) {
  check_(pass);
  if (!p || typeof p !== 'object') throw new Error('bad request');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(), hit = findItem_(sh, p.item);
    if (!hit) throw new Error('not found');
    var imgs = (Array.isArray(hit.d.imgs) ? hit.d.imgs : []).filter(function (m) { return m.id !== p.id; });
    dropImage_(p.id);
    hit.d.imgs = imgs;
    sh.getRange(hit.row, 1, 1, HEAD.length).setValues([row_(String(p.item), hit.d)]);
    return { imgs: imgs };
  } finally {
    lock.releaseLock();
  }
}

function gsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(G_SHEET);
  if (!sh) sh = ss.insertSheet(G_SHEET);
  if (sh.getLastRow() === 0) { sh.appendRow(G_HEAD); sh.setFrozenRows(1); }
  return sh;
}

function grows_(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, G_HEAD.length).getValues() : [];
}

function members_() {
  try {
    var m = JSON.parse(PropertiesService.getScriptProperties().getProperty('members') || '[]');
    return Array.isArray(m) ? m : [];
  } catch (e) { return []; }
}

function today_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'); }
function day_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Tokyo', 'yyyy-MM-dd') : ''; }
function ms_(v) { return v instanceof Date ? v.getTime() : 0; }
function plain_(v, max) { return str_(v, max).replace(/^[=+\-@\s]+/, '').trim(); }

/** 記念日：シート days に、1行に1つ。列は id, なまえ, 日付(YYYY-MM-DD), 毎年(TRUE/FALSE), 登録した人, 登録日時 */
var D_SHEET = 'days';
var D_HEAD = ['id', 'なまえ', '日付', '毎年', '登録した人', '登録日時'];
function dsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(D_SHEET);
  if (!sh) sh = ss.insertSheet(D_SHEET);
  if (sh.getLastRow() === 0) { sh.appendRow(D_HEAD); sh.setFrozenRows(1); }
  return sh;
}
function drows_(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, D_HEAD.length).getValues() : [];
}
// シートが日付の文字を「日付」に変えてしまっても、同じ YYYY-MM-DD に戻す
function dstr_(v) { return v instanceof Date ? day_(v) : String(v || '').slice(0, 10); }
function days_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(D_SHEET);
  if (!sh) return [];
  return drows_(sh).map(function (r) {
    return { id: String(r[0]), title: String(r[1] || ''), date: dstr_(r[2]), yearly: r[3] === true || String(r[3]).toUpperCase() === 'TRUE', by: String(r[4] || '') };
  }).filter(function (d) { return d.id && /^\d{4}-\d{2}-\d{2}$/.test(d.date); });
}
/** 記念日を足す・直す（id があれば直す）。30個まで */
function saveDay(p, pass) {
  check_(pass);
  if (!p || typeof p !== 'object') throw new Error('bad request');
  var title = plain_(p.title, 30), date = str_(p.date, 10), id = String(p.id || '');
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('bad request');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = dsheet_(), rows = drows_(sh);
    for (var i = 0; i < rows.length; i++) {
      if (id && String(rows[i][0]) === id) {
        sh.getRange(i + 2, 2, 1, 3).setValues([[title, date, p.yearly === true]]);
        return gstate_();
      }
    }
    if (rows.length >= 30) throw new Error('full');
    sh.appendRow([/^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : Utilities.getUuid(), title, date, p.yearly === true, plain_(p.by, 10), new Date()]);
    return gstate_();
  } finally {
    lock.releaseLock();
  }
}
function deleteDay(p, pass) {
  check_(pass);
  var id = String((p && p.id) || '');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = dsheet_(), rows = drows_(sh);
    for (var i = rows.length - 1; i >= 0; i--) if (String(rows[i][0]) === id) sh.deleteRow(i + 2);
    return gstate_();
  } finally {
    lock.releaseLock();
  }
}

/** いまの状態（スタンプ数・今日引いたか・券）を、記録の行から数えなおす */
function gstate_() {
  var members = members_();
  var today = today_();
  var players = {};
  var days = {}; // 名前ごとの「引いた日」
  members.forEach(function (m) { players[m] = { stamps: 0, drawnToday: '', tickets: [] }; days[m] = {}; });
  grows_(gsheet_()).forEach(function (r) {
    var p = players[String(r[2])];
    if (!p) return;
    var ev = String(r[3]), val = String(r[4]);
    if (ev === 'draw') {
      if (val === 's1') p.stamps += 1;
      if (val === 's3') p.stamps += 3;
      var d = day_(r[1]);
      if (d === today) { p.drawnToday = val; p.drawnAt = ms_(r[1]); }
      if (d >= G_BONUS_FROM) days[String(r[2])][d] = 1;
    } else if (ev === 'exchange') {
      p.stamps -= Math.abs(Number(val)) || 10;
    } else if (ev === 'ticket') {
      p.tickets.push({ id: String(r[0]), size: val === 'big' ? 'big' : 'small', at: ms_(r[1]), usedAt: ms_(r[6]), wish: String(r[5] || ''), doneAt: ms_(r[7]) });
    }
  });
  // 2人そろって引いた日ごとに、2人ともおまけ。記録は増やさず、引いた記録から毎回数える
  var pair = false;
  if (members.length === 2) {
    Object.keys(days[members[0]]).forEach(function (d) {
      if (!days[members[1]][d]) return;
      players[members[0]].stamps += G_BONUS;
      players[members[1]].stamps += G_BONUS;
      if (d === today) pair = true;
    });
  }
  return { members: members, today: today, players: players, need: G_NEED, bonus: G_BONUS, pair: pair, grant: true, days: days_() };
}

function gachaState(_, pass) {
  check_(pass);
  return gstate_();
}

/** 名前の登録（2人まで） */
function joinMember(name, pass) {
  check_(pass);
  name = plain_(name, 10);
  if (!name) throw new Error('bad request');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var m = members_();
    if (m.indexOf(name) < 0) {
      if (m.length >= 2) throw new Error('members full');
      m.push(name);
      PropertiesService.getScriptProperties().setProperty('members', JSON.stringify(m));
    }
    return gstate_();
  } finally {
    lock.releaseLock();
  }
}

/** 1日1回。6割スタンプ1個、3割スタンプ3個、1割おねがい券 */
function drawGacha(name, pass) {
  check_(pass);
  name = plain_(name, 10);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var st = gstate_();
    var p = st.players[name];
    if (!p) throw new Error('bad request');
    if (p.drawnToday) return { result: p.drawnToday, already: true, state: st };
    var r = Math.random();
    var result = r < 0.6 ? 's1' : r < 0.9 ? 's3' : 'big';
    var sh = gsheet_();
    var now = new Date();
    sh.appendRow([Utilities.getUuid(), now, name, 'draw', result, '', '']);
    if (result === 'big') sh.appendRow([Utilities.getUuid(), now, name, 'ticket', 'big', '', '']);
    return { result: result, already: false, state: gstate_() };
  } finally {
    lock.releaseLock();
  }
}

/** スタンプ G_NEED 個を「ちいさなおねがい券」1枚に */
function exchangeStamps(name, pass) {
  check_(pass);
  name = plain_(name, 10);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var p = gstate_().players[name];
    if (!p || p.stamps < G_NEED) throw new Error('bad request');
    var sh = gsheet_();
    var now = new Date();
    sh.appendRow([Utilities.getUuid(), now, name, 'exchange', -G_NEED, '', '']);
    sh.appendRow([Utilities.getUuid(), now, name, 'ticket', 'small', '', '']);
    return gstate_();
  } finally {
    lock.releaseLock();
  }
}

/** 券を使う（おねがいの内容と日時を残す） */
/** おねがいを叶えた、と記録する。押せるのは、お願いされた側（券の持ち主ではないほう）だけ */
function grantTicket(p, pass) {
  check_(pass);
  if (!p || typeof p !== 'object') throw new Error('bad request');
  var name = plain_(p.name, 10), id = String(p.id || '');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (members_().indexOf(name) < 0) throw new Error('bad request');
    var sh = gsheet_();
    var rows = grows_(sh);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === id && String(rows[i][3]) === 'ticket') {
        if (String(rows[i][2]) === name || !rows[i][6]) throw new Error('bad request');
        if (!rows[i][7]) {
          sh.getRange(1, G_HEAD.length).setValue(G_HEAD[G_HEAD.length - 1]);
          sh.getRange(i + 2, G_HEAD.length).setValue(new Date());
        }
        return gstate_();
      }
    }
    throw new Error('not found');
  } finally {
    lock.releaseLock();
  }
}
function useTicket(p, pass) {
  check_(pass);
  if (!p || typeof p !== 'object') throw new Error('bad request');
  var name = plain_(p.name, 10), id = String(p.id || ''), wish = plain_(p.wish, 100);
  if (!wish) throw new Error('bad request');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = gsheet_();
    var rows = grows_(sh);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === id && String(rows[i][2]) === name && String(rows[i][3]) === 'ticket') {
        if (!rows[i][6]) sh.getRange(i + 2, 6, 1, 2).setValues([[wish, new Date()]]);
        return gstate_();
      }
    }
    throw new Error('not found');
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Googleの外に置いた画面からの通信口 ---------- */
function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents);
    var api = { listItems: listItems, saveItem: saveItem, deleteItem: deleteItem, fetchTitle: fetchTitle, checkPass: checkPass,
      gachaState: gachaState, joinMember: joinMember, drawGacha: drawGacha, exchangeStamps: exchangeStamps, useTicket: useTicket, grantTicket: grantTicket, saveDay: saveDay, deleteDay: deleteDay,
      addImage: addImage, getImage: getImage, removeImage: removeImage };
    if (!req || typeof req.fn !== 'string' || !Object.prototype.hasOwnProperty.call(api, req.fn)) throw new Error('bad request');
    out = { ok: true, result: api[req.fn](req.arg === undefined ? null : req.arg, req.pass) };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
