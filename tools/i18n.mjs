#!/usr/bin/env node
/* tools/i18n.mjs — extraction, translation files and coverage for Loom.i18n.
 *
 * WHY THIS EXISTS. web-kit ships three languages (en, hi, gu) and a `t(key)` lookup, and
 * that is the right runtime. What it has never had is the other half of a translation
 * workflow: a way to get the strings OUT of the code for a translator, and a way to prove
 * that a language is actually complete. Without that, a new app adds forty keys, Hindi gets
 * the eight the kit started with, and nobody can tell — `t()` silently falls back to
 * English, which looks like a working app and is not a translated one.
 *
 * The model is gettext's, because translators already know it: a .pot template is the
 * source of truth for what must be translated, one .po per language holds the answers, and
 * a coverage check is the gate. No dependencies — the kit is vanilla and this stays vanilla.
 *
 *   node tools/i18n.mjs extract --root .            # -> i18n/messages.pot
 *   node tools/i18n.mjs merge   --root .            # -> i18n/<lang>.po (keeps existing msgstr)
 *   node tools/i18n.mjs check   --root .            # coverage, exit 1 on a gap
 *   node tools/i18n.mjs check   --root . --min 90   # tolerate 10% missing, still exit 1 on a
 *                                                   #   language with no file at all
 *
 * WHAT IT DOES NOT DO. It does not translate. A machine-filled msgstr would make coverage
 * read 100% while the Hindi was still English, which is worse than an honest 0%.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (name, dflt = "") => {
  const i = argv.indexOf(name);
  return i > -1 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : dflt;
};
const ROOT = path.resolve(process.cwd(), flag("--root", path.resolve(HERE, "..")));
const OUTDIR = path.join(ROOT, "i18n");
const POT = path.join(OUTDIR, "messages.pot");
const MIN = Number(flag("--min", "100"));

/* Languages the kit ships. A new one is added here, once, and `merge` creates its file. */
const LANGS = ["en", "hi", "gu"];

const SKIP_DIRS = new Set([".git", "node_modules", "i18n", "assets", "test", "tools", "docs"]);
/* `docs/` is skipped because it is usually documentation, and a `t("...")` quoted in a README
 * is not a string to translate. But every app in this fleet publishes from `docs/play/` (see
 * PAGES.json in each repo: landing `docs/index.html`, app `docs/play/index.html`) — so the one
 * directory that IS the app was being skipped. base-bench, whose page has 28 `data-i18n`
 * attributes, extracted as **0 keys** until this was fixed. */
const APP_DIRS = new Set(["docs/play"]);
const SOURCE_EXT = new Set([".html", ".htm", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx"]);

/* Three ways a key reaches the runtime, and all three are used in the wild:
 *   Loom.i18n.t("save")   i18n.t('save')   t(`save`)
 *   data-i18n="save"      data-i18n-title="save"      (declarative, in markup)
 * The kit's own dictionary is the fourth source: a key that exists only in dict and is
 * called nowhere is still a string a translator must have. */
const CALL_RE = /\b(?:Loom\s*\.\s*)?i18n\s*\.\s*t\s*\(\s*(["'`])([A-Za-z0-9_.:-]+)\1/g;
const ATTR_RE = /\bdata-i18n(?:-[a-z-]+)?\s*=\s*(["'])([A-Za-z0-9_.:-]+)\1/g;
const DICT_BLOCK_RE = /\b(en|hi|gu)\s*:\s*\{([^}]*)\}/g;

function walk(dir, out = [], root = ROOT) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") && entry.name !== ".") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const relDir = path.relative(root, full).split(path.sep).join("/");
      // A skipped directory may still be the ANCESTOR of an app directory: `docs` is skipped,
      // but `docs/play` is the app, so we must descend through `docs` to reach it. Checking
      // only `APP_DIRS.has(relDir)` never fired, because the skip happened one level up.
      const ancestorOfApp = [...APP_DIRS].some((d) => d.startsWith(relDir + "/"));
      if (SKIP_DIRS.has(entry.name) && !APP_DIRS.has(relDir) && !ancestorOfApp) continue;
      walk(full, out, root);
    } else if (SOURCE_EXT.has(path.extname(entry.name).toLowerCase())) {
      // A key used only to prove the fallback works (`t("missing_key")`) is not a string
      // anybody translates. Test files never contribute msgids.
      const low = entry.name.toLowerCase();
      if (low.startsWith("test") || low.includes(".test.") || low.includes(".spec.")) continue;
      out.push(full);
    }
  }
  return out;
}

function rel(p) {
  return path.relative(ROOT, p).split(path.sep).join("/");
}

/* The kit's own dictionary, every language. English gives each msgid its meaning; hi and gu
 * are translations that already exist and must not be thrown away by a `merge`. */
function kitDictionary() {
  const kit = path.join(ROOT, "web-kit.js");
  const empty = { en: {}, hi: {}, gu: {} };
  if (!fs.existsSync(kit)) return empty;
  const text = fs.readFileSync(kit, "utf8");
  const out = { en: {}, hi: {}, gu: {} };
  let block;
  DICT_BLOCK_RE.lastIndex = 0;
  while ((block = DICT_BLOCK_RE.exec(text)) !== null) {
    const lang = block[1];
    const pair = /([A-Za-z0-9_.:-]+)\s*:\s*"((?:[^"\\]|\\.)*)"/g;
    let hit;
    while ((hit = pair.exec(block[2])) !== null) out[lang][hit[1]] = hit[2].replace(/\\"/g, '"');
  }
  return out;
}

function extract() {
  const refs = new Map(); // key -> [{file,line}]
  const note = (key, file, line) => {
    if (!refs.has(key)) refs.set(key, []);
    const list = refs.get(key);
    if (!list.some((r) => r.file === file && r.line === line)) list.push({ file, line });
  };
  for (const file of walk(ROOT)) {
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      for (const re of [CALL_RE, ATTR_RE]) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(line)) !== null) note(m[2], rel(file), i + 1);
      }
    });
  }
  const dict = kitDictionary();
  for (const key of Object.keys(dict.en)) note(key, "web-kit.js", 0);
  return { refs, dict };
}

function potText({ refs, dict }) {
  const keys = [...refs.keys()].sort();
  const out = [
    "# Translation template for web-kit apps. Generated by tools/i18n.mjs — do not edit.",
    "#",
    "# Every msgid is a Loom.i18n.t() key. Translate the msgstr in i18n/<lang>.po, never here.",
    'msgid ""',
    'msgstr ""',
    '"Project-Id-Version: web-kit\\n"',
    '"Content-Type: text/plain; charset=UTF-8\\n"',
    '"Content-Transfer-Encoding: 8bit\\n"',
    "",
  ];
  for (const key of keys) {
    const where = refs.get(key).filter((r) => r.line > 0).slice(0, 4)
      .map((r) => `${r.file}:${r.line}`).join(" ");
    if (where) out.push(`#: ${where}`);
    if (dict.en[key]) out.push(`#. English: ${dict.en[key]}`);
    out.push(`msgid "${key}"`, 'msgstr ""', "");
  }
  return out.join("\n");
}

/* A .po parser that only understands what this tool writes plus what a translator's editor
 * writes: comments, msgid, msgstr, and escaped quotes. Deliberately not a full gettext
 * implementation — plural forms are not a thing in Loom.i18n.t(). */
function parsePo(text) {
  const entries = new Map();
  let id = null;
  let refs = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) { id = null; continue; }
    if (line.startsWith("#:")) { refs.push(line.slice(2).trim()); continue; }
    if (line.startsWith("#")) continue;
    const m = /^(msgid|msgstr)\s+"((?:[^"\\]|\\.)*)"$/.exec(line);
    if (!m) continue;
    const value = m[2].replace(/\\"/g, '"').replace(/\\n/g, "\n");
    if (m[1] === "msgid") {
      id = value;
      if (id === "") { id = null; continue; }
      entries.set(id, { msgid: id, msgstr: "", refs });
      refs = [];
    } else if (id && entries.has(id)) {
      entries.get(id).msgstr = value;
    }
  }
  return entries;
}

function poText(entries, lang) {
  const out = [
    `# Translation of web-kit apps into ${lang}. Generated by tools/i18n.mjs;`,
    "# fill in every msgstr. An empty msgstr falls back to English at runtime.",
    'msgid ""',
    'msgstr ""',
    `"Language: ${lang}\\n"`,
    '"Content-Type: text/plain; charset=UTF-8\\n"',
    "",
  ];
  for (const key of [...entries.keys()].sort()) {
    const e = entries.get(key);
    if (e.refs && e.refs.length) out.push(`#: ${e.refs.slice(0, 3).join(" ")}`);
    out.push(`msgid "${key}"`, `msgstr "${(e.msgstr || "").replace(/"/g, '\\"')}"`, "");
  }
  return out.join("\n");
}

function loadPo(lang) {
  const p = path.join(OUTDIR, `${lang}.po`);
  if (!fs.existsSync(p)) return null;
  return parsePo(fs.readFileSync(p, "utf8"));
}

function coverage() {
  const { refs, dict } = extract();
  const keys = [...refs.keys()].sort();
  const rows = [];
  for (const lang of LANGS) {
    const entries = loadPo(lang);
    if (!entries) { rows.push({ lang, file: false, total: keys.length, done: 0, missing: keys }); continue; }
    const missing = keys.filter((k) => {
      const e = entries.get(k);
      const str = e ? e.msgstr.trim() : "";
      if (!str) return true;
      // For the source language the msgstr IS the English text, so equality is correct.
      // For every other language, a msgstr equal to the English one is untranslated —
      // that is the failure this check exists to catch.
      if (lang === "en") return false;
      return str === k || str === (dict.en[k] || "");
    });
    rows.push({ lang, file: true, total: keys.length, done: keys.length - missing.length, missing });
  }
  return { keys, rows };
}

function main() {
  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log("usage: node tools/i18n.mjs <extract|merge|check> [--root DIR] [--min PCT]");
    return 0;
  }
  fs.mkdirSync(OUTDIR, { recursive: true });

  if (cmd === "extract") {
    const found = extract();
    fs.writeFileSync(POT, potText(found));
    console.log(`wrote ${rel(POT)} — ${found.refs.size} keys`);
    return 0;
  }

  if (cmd === "merge") {
    const found = extract();
    fs.writeFileSync(POT, potText(found));
    for (const lang of LANGS) {
      const existing = loadPo(lang) || new Map();
      const merged = new Map();
      for (const key of [...found.refs.keys()].sort()) {
        const prev = existing.get(key);
        const seeded = (prev && prev.msgstr) || (found.dict[lang] && found.dict[lang][key]) || "";
        // refs are {file,line} objects from extract(); a .po comment needs "file:line".
        // A kit-dictionary key has no line (it is defined, not called) — name the file only.
        const where = (found.refs.get(key) || []).slice(0, 3)
          .map((r) => (r.line > 0 ? `${r.file}:${r.line}` : r.file));
        merged.set(key, { msgid: key, msgstr: seeded, refs: where });
      }
      fs.writeFileSync(path.join(OUTDIR, `${lang}.po`), poText(merged, lang));
      const dropped = [...existing.keys()].filter((k) => !merged.has(k)).length;
      console.log(`wrote i18n/${lang}.po — ${merged.size} keys${dropped ? `, ${dropped} obsolete dropped` : ""}`);
    }
    return 0;
  }

  if (cmd === "check") {
    const { keys, rows } = coverage();
    console.log(`keys: ${keys.length}\n`);
    console.log("| language | file | translated | coverage |");
    console.log("|---|---|---|---|");
    let failed = false;
    for (const r of rows) {
      const pct = r.total ? Math.round((r.done / r.total) * 100) : 100;
      console.log(`| ${r.lang} | ${r.file ? "yes" : "MISSING"} | ${r.done}/${r.total} | ${pct}% |`);
      if (!r.file) { failed = true; continue; }
      if (pct < MIN) {
        failed = true;
        console.log(`\n${r.lang} is ${pct}% (minimum ${MIN}%). Missing: ${r.missing.slice(0, 20).join(", ")}${r.missing.length > 20 ? ", …" : ""}`);
      }
    }
    if (!keys.length) { console.log("\nno keys found — did --root point at the right folder?"); return 1; }
    console.log(failed ? "\nFAILED" : "\nOK — every language is at or above the minimum");
    return failed ? 1 : 0;
  }

  console.error(`unknown command: ${cmd}`);
  return 2;
}

process.exit(main());
