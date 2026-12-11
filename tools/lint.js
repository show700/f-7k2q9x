#!/usr/bin/env node
// Reads the code without running it and points at mistakes a test may never reach: a name that is
// used but defined nowhere, a variable defined twice, a function or variable nobody uses.
//
//   node tools/lint.js        (or: npm run lint)
//
// The app's files (src/js/) are one script once joined, so they are checked joined, the way they ship;
// each finding is reported at its place in the file it came from. The server copy (server/Code.gs)
// and the test and tool scripts are checked too, each with the names its own world provides.
const fs = require("fs");
const path = require("path");
const { ESLint } = require("eslint");
const js = require("@eslint/js");
const globals = require("globals");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

const rules = {
  ...js.configs.recommended.rules,
  "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
  "no-empty": ["error", { allowEmptyCatch: true }],
  "no-redeclare": "error",
  "no-shadow-restricted-names": "error",
  "no-prototype-builtins": "off"
};

async function check(label, text, config, where) {
  const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: [{ files: ["**/*"], ...config }] });
  // The name only tells the checker "this is JavaScript"; nothing is read from or written to it.
  const [res] = await eslint.lintText(text, { filePath: path.join(root, "tools", "checked.js") });
  res.messages.forEach(m => {
    const at = where ? where(m.line) : { file: label, line: m.line };
    console.log(`FAIL ${at.file}:${at.line}  ${m.message}${m.ruleId ? "  (" + m.ruleId + ")" : ""}`);
  });
  if (!res.messages.length) console.log(`ok   ${label}`);
  return res.messages.length;
}

(async () => {
  let bad = 0;

  // The app, joined in name order (tools/build.py adds the same wrapper).
  const dir = path.join(root, "src", "js");
  const parts = fs
    .readdirSync(dir)
    .filter(f => f.endsWith(".js"))
    .sort()
    .map(f => ({ file: "src/js/" + f, text: fs.readFileSync(path.join(dir, f), "utf8") }));
  const head = '(function () {\n"use strict";\n';
  let line = head.split("\n").length;
  parts.forEach(p => {
    p.from = line;
    line += p.text.split("\n").length - 1;
  });
  const where = n => {
    const p = parts.filter(x => x.from <= n).pop() || parts[0];
    return { file: p.file, line: n - p.from + 1 };
  };
  bad += await check(
    "src/js (joined)",
    head + parts.map(p => p.text).join("") + "})();\n",
    { languageOptions: { ecmaVersion: 2020, sourceType: "script", globals: globals.browser }, rules },
    where
  );

  // The server copy. Apps Script calls its top-level functions by name, so "unused" does not apply to them.
  const gas = {};
  "SpreadsheetApp LockService Utilities CacheService PropertiesService ContentService HtmlService UrlFetchApp ScriptApp Session Logger console"
    .split(" ")
    .forEach(n => (gas[n] = "readonly"));
  bad += await check("server/Code.gs", read("server/Code.gs"), {
    languageOptions: { ecmaVersion: 2020, sourceType: "script", globals: gas },
    // The copy is kept letter for letter the same as what is live, so matters of style are left alone here.
    rules: {
      ...rules,
      "no-unused-vars": ["error", { vars: "local", args: "none", caughtErrors: "none" }],
      "no-useless-escape": "off"
    }
  });

  // Scripts that run in Node (tests and tools) and the phone's background script.
  const node = { languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: globals.node }, rules };
  const files = ["tools/lint.js", "test/run.js"]
    .concat(
      fs
        .readdirSync(path.join(root, "test"))
        .filter(f => f.endsWith(".js") && f !== "run.js")
        .map(f => "test/" + f)
    )
    .concat(
      fs.existsSync(path.join(root, "test", "cases"))
        ? fs
            .readdirSync(path.join(root, "test", "cases"))
            .filter(f => f.endsWith(".js"))
            .map(f => "test/cases/" + f)
        : []
    )
    .filter(f => fs.existsSync(path.join(root, f)));
  for (const f of files) bad += await check(f, read(f), node);
  bad += await check("sw.js", read("sw.js"), {
    languageOptions: { ecmaVersion: 2020, sourceType: "script", globals: globals.serviceworker },
    rules
  });
  bad += await check("tools/preview_mock.js", read("tools/preview_mock.js"), {
    languageOptions: { ecmaVersion: 2020, sourceType: "script", globals: globals.browser },
    rules
  });

  console.log(`${bad} finding(s)`);
  process.exit(bad ? 1 : 0);
})();
