#!/usr/bin/env node
/* test-i18n.mjs — the translation tool has to fail when a language is incomplete.
 *
 * The failure this guards against is quiet: Loom.i18n.t() falls back to English, so an app
 * with forty new keys and three stale Hindi strings looks finished. The tool is only worth
 * having if `check` exits non-zero on that, so that is what these tests assert — plus the
 * two ways a merge can lose work (dropping a translator's msgstr, or dropping the kit's own
 * translations that already exist in web-kit.js).
 *
 *   node test-i18n.mjs
 */

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, "tools", "i18n.mjs");
let passed = 0;

function ok(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.log(`FAIL  ${name}\n      ${err.message.split("\n")[0]}`);
    process.exitCode = 1;
  }
}

function fixture({ kitDict, appKeys = [], translations = {} }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-"));
  fs.writeFileSync(path.join(dir, "web-kit.js"), `
  Loom.i18n = (function () {
    var dict = ${kitDict};
    return { t: function (k, f) { return k; } };
  })();
  `);
  fs.writeFileSync(path.join(dir, "app.js"),
    appKeys.map((k) => `document.title = Loom.i18n.t("${k}");`).join("\n") + "\n");
  fs.mkdirSync(path.join(dir, "i18n"), { recursive: true });
  for (const [lang, pairs] of Object.entries(translations)) {
    const body = Object.entries(pairs)
      .map(([k, v]) => `msgid "${k}"\nmsgstr "${v}"`).join("\n\n");
    fs.writeFileSync(path.join(dir, "i18n", `${lang}.po`), `msgid ""\nmsgstr ""\n\n${body}\n`);
  }
  return dir;
}

const run = (dir, args) => spawnSync(process.execPath, [TOOL, ...args, "--root", dir],
  { encoding: "utf8" });

ok("extract finds keys from code, markup and the kit dictionary", () => {
  const dir = fixture({ kitDict: '{ en: { save: "Save", cancel: "Cancel" }, hi: {}, gu: {} }',
                         appKeys: ["app_ready"] });
  fs.writeFileSync(path.join(dir, "index.html"), '<button data-i18n="export">Export</button>');
  const r = run(dir, ["extract"]);
  assert.equal(r.status, 0, r.stderr);
  const pot = fs.readFileSync(path.join(dir, "i18n", "messages.pot"), "utf8");
  for (const key of ["app_ready", "save", "cancel", "export"]) {
    assert.match(pot, new RegExp(`msgid "${key}"`), `missing ${key} in the template`);
  }
});

ok("an app that publishes from docs/play is scanned, not skipped as documentation", () => {
  // Every repo in this fleet publishes its app from docs/play/ (PAGES.json: landing
  // docs/index.html, app docs/play/index.html). `docs` is in the skip list because a
  // t("...") quoted in a README is not a string to translate — which meant the one
  // directory that IS the app was skipped. base-bench extracted as 0 keys because of it.
  const dir = fixture({ kitDict: '{ en: { save: "Save" }, hi: {}, gu: {} }', appKeys: [] });
  fs.mkdirSync(path.join(dir, "docs", "play"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "play", "index.html"),
    '<button data-i18n="ui_save">Save</button><span data-i18n="ui_clear">Clear</span>');
  // a README example must still be ignored
  fs.writeFileSync(path.join(dir, "docs", "README.md"), 'Call `Loom.i18n.t("not_a_real_key")`.');
  const r = run(dir, ["extract"]);
  assert.equal(r.status, 0, r.stderr);
  const pot = fs.readFileSync(path.join(dir, "i18n", "messages.pot"), "utf8");
  assert.match(pot, /msgid "ui_save"/, "the app in docs/play must be scanned");
  assert.match(pot, /msgid "ui_clear"/);
  assert.match(pot, /docs\/play\/index\.html/, "call sites must name the page");
  assert.doesNotMatch(pot, /not_a_real_key/, "markdown docs must stay skipped");
});

ok("a key used only by a test file is not a string to translate", () => {
  const dir = fixture({ kitDict: '{ en: { save: "Save" }, hi: {}, gu: {} }', appKeys: ["save"] });
  fs.writeFileSync(path.join(dir, "test-node.js"),
    'ok(Loom.i18n.t("missing_key") === "missing_key");\n');
  run(dir, ["extract"]);
  const pot = fs.readFileSync(path.join(dir, "i18n", "messages.pot"), "utf8");
  assert.doesNotMatch(pot, /msgid "missing_key"/);
});

ok("merge seeds translations that already exist in web-kit.js", () => {
  const dir = fixture({
    kitDict: '{ en: { save: "Save" }, hi: { save: "सहेजें" }, gu: { save: "સાચવો" } }',
    appKeys: [],
  });
  const r = run(dir, ["merge"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(fs.readFileSync(path.join(dir, "i18n", "hi.po"), "utf8"), /msgstr "सहेजें"/);
  assert.match(fs.readFileSync(path.join(dir, "i18n", "gu.po"), "utf8"), /msgstr "સાચવો"/);
});

ok("merge keeps a translator's existing msgstr", () => {
  const dir = fixture({
    kitDict: '{ en: { save: "Save", cancel: "Cancel" }, hi: {}, gu: {} }',
    appKeys: ["save"],
    translations: { hi: { save: "सहेजें" } },
  });
  run(dir, ["merge"]);
  assert.match(fs.readFileSync(path.join(dir, "i18n", "hi.po"), "utf8"), /msgstr "सहेजें"/);
});

ok("check fails when a language has no file at all", () => {
  const dir = fixture({ kitDict: '{ en: { save: "Save" }, hi: {}, gu: {} }', appKeys: ["save"] });
  run(dir, ["extract"]);
  const r = run(dir, ["check"]);
  assert.notEqual(r.status, 0, "a missing language file must fail the gate");
  assert.match(r.stdout, /MISSING/);
});

ok("check fails when a translation is still the English text", () => {
  const dir = fixture({
    kitDict: '{ en: { save: "Save" }, hi: {}, gu: {} }',
    appKeys: ["save"],
    translations: { en: { save: "Save" }, hi: { save: "Save" }, gu: { save: "સાચવો" } },
  });
  const r = run(dir, ["check"]);
  assert.notEqual(r.status, 0, "Hindi identical to English must not count as translated");
  assert.match(r.stdout, /hi is \d+%/);
});

ok("check passes when every language is complete", () => {
  const dir = fixture({
    kitDict: '{ en: { save: "Save" }, hi: { save: "सहेजें" }, gu: { save: "સાચવો" } }',
    appKeys: [],
  });
  run(dir, ["merge"]);
  const r = run(dir, ["check"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /OK — every language/);
});

ok("an unknown command is a usage error, not a silent success", () => {
  const dir = fixture({ kitDict: '{ en: {}, hi: {}, gu: {} }' });
  const r = run(dir, ["frobnicate"]);
  assert.equal(r.status, 2);
});

console.log(`\n${passed} passed`);
if (process.exitCode) console.log("FAILURES ABOVE");
