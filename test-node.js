/* Node test for web-kit: the parts that do not need a DOM — namespaced storage,
 * CSV, and i18n. The browser-only parts (theme, ui, a11y, seo, pwa) are covered
 * by test/index.html, which needs a real document.
 *
 * This is the file the `Test` workflow runs (`node test-node.js`).
 */
"use strict";

/* ---- a minimal localStorage so Loom.storage works outside the browser ---- */
(function () {
  // a Storage-like object: stored keys are own enumerable properties, so
  // web-kit's clear() (which iterates Object.keys(localStorage)) behaves as in a browser.
  const ls = {
    getItem(k) { k = String(k); return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; },
    setItem(k, v) { this[String(k)] = String(v); },
    removeItem(k) { delete this[String(k)]; },
    clear() { for (const k of Object.keys(this)) if (typeof this[k] !== "function") delete this[k]; },
    key(i) { return Object.keys(this).filter((k) => typeof this[k] !== "function")[i] ?? null; },
    get length() { return Object.keys(this).filter((k) => typeof this[k] !== "function").length; },
  };
  global.localStorage = ls;
})();

const Loom = require("./web-kit.js").Loom;

let pass = 0, fail = 0;
function ok(cond, label, extra) {
  if (cond) { pass++; console.log("PASS  " + label); }
  else { fail++; console.log("FAIL  " + label + (extra !== undefined ? "  " + JSON.stringify(extra) : "")); }
}

ok(!!Loom && typeof Loom.version === "string", "exposes Loom with a version", Loom && Loom.version);

/* ---- storage: namespaced, JSON-safe ---- */
Loom.storage.set("t", { a: 1 });
ok(JSON.stringify(Loom.storage.get("t")) === '{"a":1}', "storage set/get roundtrip (JSON)");
ok(Loom.storage.get("nope", "x") === "x", "storage get fallback");
ok(localStorage.getItem("loom:t") === '{"a":1}', "storage is namespaced under loom:");
Loom.storage.remove("t");
ok(Loom.storage.get("t") === undefined, "storage remove");
Loom.storage.set("a", 1); Loom.storage.set("b", 2);
Loom.storage.clear();
ok(Loom.storage.get("a") === undefined && Loom.storage.get("b") === undefined, "storage clear wipes only namespaced keys");

/* ---- csv ---- */
{
  const inj = Loom.csv.toCSV([{ a: "=1+1", b: "-5", c: "@x" }]);
  ok(inj.indexOf("'=1+1") !== -1, "csv injection: a leading = is neutralised");
  ok(inj.indexOf("'@x") !== -1, "csv injection: a leading @ is neutralised");
  // A quoted field may contain commas, doubled quotes and newlines. toCSV writes
  // them correctly; fromCSV used to split on every newline and lose the row.
  const round = [{ note: "line one\nline two", qty: "2" }, { note: 'a, b', qty: "3" }, { note: 'say "hi"', qty: "4" }];
  const back = Loom.csv.fromCSV(Loom.csv.toCSV(round));
  ok(back.length === round.length, "csv: a multi-line field is one row, not two", back.length);
  ok(JSON.stringify(back) === JSON.stringify(round), "csv: toCSV -> fromCSV round-trips", JSON.stringify(back));
  ok(Loom.csv.fromCSV("a,b\n1,2\n\n3,4").length === 2, "csv: a blank line is still skipped");
  ok(inj.indexOf("-5") !== -1 && inj.indexOf("'-5") === -1, "csv injection: a negative NUMBER is left alone");
  ok(typeof Loom.csv.csvSafe === "function", "csvSafe is exported");
}

const rows = [{ a: "x", b: 'q,"z"' }, { a: "1", b: "2" }];
const csv = Loom.csv.toCSV(rows);
const back = Loom.csv.fromCSV(csv);
ok(back.length === 2 && back[0].b === 'q,"z"' && back[1].a === "1", "csv roundtrip");
ok(csv.indexOf('"q,""z"""') !== -1, "csv escapes quotes and commas");

/* ---- i18n ---- */
ok(Loom.i18n.t("save") === "Save", "i18n en", Loom.i18n.t("save"));
Loom.i18n.setLang("hi");
ok(Loom.i18n.t("save") === "सहेजें", "i18n hi", Loom.i18n.t("save"));
Loom.i18n.setLang("gu");
ok(Loom.i18n.t("save") === "સાચવો", "i18n gu", Loom.i18n.t("save"));
ok(Loom.i18n.t("missing_key") === "missing_key", "i18n fallback to the key");
Loom.i18n.setLang("en");

/* ---- screen: canvas sizing, visibility, wake lock (1.1.0) ---- */
function fakeWin(o) {
  o = o || {};
  const listeners = {};
  const doc = {
    hidden: false,
    listeners: {},
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); },
    dispatch(t) { (this.listeners[t] || []).slice().forEach((f) => f()); },
  };
  const win = {
    devicePixelRatio: o.dpr == null ? 1 : o.dpr,
    document: doc,
    navigator: o.navigator || {},
    listeners,
    addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
    removeEventListener(t, f) { listeners[t] = (listeners[t] || []).filter((x) => x !== f); },
    dispatch(t) { (listeners[t] || []).slice().forEach((f) => f()); },
  };
  return win;
}

const screen = Loom.screen;
ok("screen: dpr is capped at 2 by default", screen.ratio({ win: fakeWin({ dpr: 3 }) }) === 2, "3x phone");
ok("screen: dpr is never below 1", screen.ratio({ win: fakeWin({ dpr: 0.5 }) }) === 1, "zoomed out");
ok("screen: the cap can be raised", screen.ratio({ win: fakeWin({ dpr: 3 }), cap: 3 }) === 3);

const cv = { width: 0, height: 0, clientWidth: 800, clientHeight: 600, style: {} };
const f1 = screen.fit(cv, { win: fakeWin({ dpr: 2 }) });
ok("screen: the backing store is css size x dpr", f1.w === 1600 && f1.h === 1200 && f1.dpr === 2);
ok("screen: the css box is set to the css size", cv.style.width === "800px" && cv.style.height === "600px");
ok("screen: the first fit reports a change", f1.changed === true);
const f2 = screen.fit(cv, { win: fakeWin({ dpr: 2 }) });
ok("screen: a fit that changes nothing reports no change", f2.changed === false);
const cv2 = { width: 0, height: 0, clientWidth: 400, clientHeight: 300, style: {} };
screen.fit(cv2, { win: fakeWin({ dpr: 1 }) });
ok("screen: a smaller box shrinks the store", cv2.width === 400 && cv2.height === 300);
ok("screen: a zero-size canvas is left alone", screen.fit({ width: 0, height: 0, clientWidth: 0, clientHeight: 0, style: {} }, { win: fakeWin() }).changed === false);

let seen = [];
const wv = fakeWin();
const off = screen.visible((v) => seen.push(v), { win: wv });
ok("screen: visible() reports the current state at once", seen.length === 1 && seen[0] === true);
wv.document.hidden = true;
wv.document.dispatch("visibilitychange");
ok("screen: a hidden tab reports false", seen[seen.length - 1] === false);
wv.document.hidden = false;
wv.document.dispatch("visibilitychange");
ok("screen: coming back reports true", seen[seen.length - 1] === true);
off();
wv.document.dispatch("visibilitychange");
ok("screen: unsubscribe stops the reports", seen.length === 3);

(async function () {
  ok("screen: no wake lock API reports false, does not throw", (await screen.wake({ win: fakeWin() })) === false);

  let requests = 0;
  const sentinel = { released: 0, release() { this.released++; }, addEventListener() {} };
  const wakeNav = { wakeLock: { request() { requests++; return Promise.resolve(sentinel); } } };
  const wk = fakeWin({ navigator: wakeNav });
  ok("screen: a wake lock is taken where the API exists", (await screen.wake({ win: wk })) === true && requests === 1);
  screen.sleep();
  ok("screen: sleep releases the lock", sentinel.released === 1);

  requests = 0;
  const ka = fakeWin({ navigator: wakeNav });
  const stopAwake = screen.keepAwake({ win: ka });
  await Promise.resolve();
  const afterStart = requests;
  ka.document.hidden = true;
  ka.document.dispatch("visibilitychange");
  ka.document.hidden = false;
  ka.document.dispatch("visibilitychange");
  await Promise.resolve();
  ok("screen: the lock is re-acquired after the tab comes back", requests === afterStart + 1, requests + " requests");
  stopAwake();

  ok("screen: fullscreen without the API reports false", (await screen.fullscreen(null, { win: fakeWin() })) === false);

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();

