# web-kit

<!-- visual:start -->
<p align="center">
  <img src="assets/readme/card.svg" alt="web-kit: The shared offline-first runtime for drsamonline apps: storage, i18n (EN/HI/GU), CSV, PWA, theme, SEO and accessibility." width="100%">
</p>
<!-- visual:end -->

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-2e7d32)](LICENSE)

[![test](https://github.com/drsamonline/web-kit/actions/workflows/test.yml/badge.svg)](https://github.com/drsamonline/web-kit/actions/workflows/test.yml)

**The shared offline-first runtime for drsamonline apps.** One file, no build
step, no CDN. Works from `file://` and from GitHub Pages.

Every single-file app was re-implementing the same things — storage, languages,
CSV export, theming, SEO. This is that code, once.

## Use it

Drop `web-kit.js` next to your `index.html` and include it:

```html
<script src="web-kit.js"></script>
<script>
  Loom.theme.apply();            // light/dark from the system, remembered
  Loom.storage.set("count", 1);  // namespaced, JSON-safe
  document.body.textContent = Loom.i18n.t("app_ready");
</script>
```

For a truly single-file app, inline the contents of `web-kit.js` in a `<script>`
block. Nothing else is required.

## What's in it

| API | Does |
|---|---|
| `Loom.storage` | `get/set/remove/clear` on localStorage (namespaced), plus a small IndexedDB wrapper (`put/getItem/all`) for larger data. |
| `Loom.i18n` | `t(key)`, `setLang`, `langs`, `extend` — English, Hindi and Gujarati built in. `tools/i18n.mjs` extracts the keys to gettext `.po` files and fails CI when a language is incomplete. |
| `Loom.csv` | `toCSV(rows)`, `fromCSV(text)`, `download(name, text)`. |
| `Loom.theme` | `apply`, `set`, `toggle` — light/dark tokens as CSS variables. |
| `Loom.a11y` | `trapFocus(el)`, `announce(msg)`. |
| `Loom.pwa` | `register(sw)`, `themeColor(color)`. |
| `Loom.seo` | `title`, `description`, `jsonld`. |
| `Loom.ui` | `el(tag, props, children)` — a tiny DOM helper. |
| `Loom.screen` | `ratio(cap)`, `fit(canvas)`, `observe(canvas, cb)`, `visible(cb)`, `wake()`, `sleep()`, `keepAwake()`, `fullscreen(el)` — canvas DPR sizing, tab visibility, a wake lock that re-acquires, fullscreen. |

## Canvas, tabs and phones *(1.1.0)*

The five things a canvas app gets wrong once — and a phone game gets wrong every release.

```js
// the backing store is CSS size x a CAPPED dpr: a 3x phone is 9x the pixels
const r = Loom.screen.fit(canvas);          // { w, h, dpr, changed }
if (r.changed) redrawPrerenderedLayers();   // assigning canvas.width CLEARS it

Loom.screen.observe(canvas, (r) => { /* resized, or the dpr changed */ });

Loom.screen.visible((isVisible) => isVisible ? game.start() : game.stop());

Loom.screen.keepAwake();                    // re-acquired after the tab comes back
Loom.screen.fullscreen(canvas);
```

| Rule | Why |
| --- | --- |
| The DPR is capped (2 by default) | Uncapped is a game that runs at 30 fps on exactly the phones with the best screens |
| `fit` reports `changed` | Assigning `canvas.width` clears the canvas even when the value is identical, so a resize wipes anything prerendered unless the caller redraws |
| `observe` watches the dpr media query, not just `resize` | Dragging a window to a second monitor or zooming changes the ratio while the page is open |
| A hidden tab is not a running game | `visible(cb)` lets the loop pause instead of burning battery and drifting |
| The wake lock is re-acquired on the way back | The browser releases it when the tab hides, silently, and the phone dims mid-run |
| No API is `false`, not a throw | Older Safari has no wake lock, and a game must still boot there |

Every function takes an optional `{ win }` so it is testable in Node; in a page it uses yours.

## Conventions it follows

- **Offline-first:** no network calls, no CDN, no telemetry.
- **No accounts:** all data stays on the device.
- **Small:** one dependency-free file you can read in one sitting.

## Demo and tests

- `demo/index.html` — a working mini-app (counter, theme toggle, language
  switch, CSV export).
- `test/index.html` — a tiny assertion page; open it and check the console.
- `node test-node.js` — the headless suite:

  ```
  37 passed, 0 failed
  ```

## Reading a drift report about this kit

If `kit-drift` reports a vendored copy whose extra names are **`del`** and **`dicts`**,
nothing has been lost: `del` was renamed **`remove`** and `dicts` was an internal of the
older i18n. That copy is simply an earlier generation of this kit. Kits are one-way
(`PROMPTS/retrofit.md`) — a stale copy is a reason to update the **kit**, never to rewire
an app — so the copy is left alone and the report stands as history, not as a defect.

## Support

<img src="docs/assets/support-portrait.jpg" width="72" height="72" alt="Dr. Sohil Momin" align="left" style="border-radius:50%;margin-right:1rem">

Free, offline, accountless — and staying that way. If it earned its keep:

| | |
|---|---|
| UPI (India) | `drsohilboi@ybl` — payee Dr. Sohil Momin, open amount, or scan [the QR](docs/assets/upi-qr.svg) |
| GitHub Sponsors | [github.com/sponsors/drsamonline](https://github.com/sponsors/drsamonline) |
| Ko-fi | [ko-fi.com/matneo](https://ko-fi.com/matneo) |
| PayPal | [paypal.me/drsohilmomin](https://paypal.me/drsohilmomin?locale.x=en_GB&country.x=IN) |
| My books | [Amazon author store](https://www.amazon.com/stores/author/B08ZT331LY/allbooks?ccs_id=aed72b9f-71d9-41dc-adee-e9368a317acc) |
| More apps | [drsamonline.github.io](https://drsamonline.github.io/) |
| Email | [sohilmomin2000@gmail.com](mailto:sohilmomin2000@gmail.com) |

Nothing is gated behind it: no accounts, no tracking, no network requests.

## Licence

PolyForm Noncommercial 1.0.0. (c) 2026 Dr Sohil Momin.

Part of the Forge system. Kits are open; the orchestrator is licensed.

## Assets

Every binary asset in this repository is declared in `ASSETS.json` with a source and a
licence, and `node tools/check-assets.mjs` — run in CI — fails on an undeclared file, a
missing source, or a copyleft licence this licence cannot carry.

---

## Translating an app

The runtime ships three languages. The workflow around it is gettext's, because that is
what a translator already knows:

```sh
node tools/i18n.mjs extract    # -> i18n/messages.pot   (every key, with its call sites)
node tools/i18n.mjs merge      # -> i18n/<lang>.po      (keeps existing translations)
node tools/i18n.mjs check      # coverage; exits 1 on a gap
```

`check` is the part that matters. `Loom.i18n.t()` falls back to English, so an app with
forty new keys and three stale Hindi strings looks finished and is not. The gate treats a
msgstr that still equals the English text as untranslated, which is the failure worth
catching.

`merge` never throws work away: it keeps a translator's msgstr, and it seeds from the
translations that already exist in `web-kit.js`, so the kit's own Hindi and Gujarati are
never lost to a re-extract. Nothing here machine-translates — a filled-in msgstr that is
still English would make coverage read 100% while the Hindi was English.
