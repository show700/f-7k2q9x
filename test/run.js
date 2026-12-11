#!/usr/bin/env node
// Runs every test of the app's behaviour, one after the other, and says how it went.
//
//   node test/run.js              (or: npm test)
//   node test/run.js calendar     only the files whose name contains "calendar"
//
// A test file is any test/*.test.js or test/cases/*.test.js. Each runs on its own, from a clean start,
// and prints "ok" or "FAIL" lines. The real-browser test (test/browser.test.py) is separate: npm run test:browser.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const here = __dirname;
const list = dir =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter(f => f.endsWith(".test.js"))
        .sort()
        .map(f => path.join(dir, f))
    : [];
const only = process.argv.slice(2);
const files = list(here)
  .concat(list(path.join(here, "cases")))
  .filter(f => !only.length || only.some(o => path.basename(f).includes(o)));

let ok = 0;
let fail = 0;
files.forEach(f => {
  const name = path.relative(path.join(here, ".."), f);
  const r = spawnSync(process.execPath, [f], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const lines = (r.stdout || "").split("\n");
  const good = lines.filter(l => l.startsWith("ok")).length;
  const bad = lines.filter(l => l.startsWith("FAIL"));
  // A file that stops without saying so (a crash, an early exit) counts as a failure too.
  const died = r.status !== 0 && !bad.length;
  ok += good;
  fail += bad.length + (died ? 1 : 0);
  console.log(`${bad.length || died ? "FAIL" : "ok  "} ${name}: ${good} ok, ${bad.length} failed`);
  bad.forEach(l => console.log("     " + l));
  if (died)
    console.log("     stopped with status " + r.status + "\n" + (r.stderr || "").split("\n").slice(0, 8).join("\n"));
});
console.log(`${ok} ok, ${fail} failed, in ${files.length} file(s)`);
process.exit(fail || !files.length ? 1 : 0);
