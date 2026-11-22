# web-kit — API reference

**Version 1.1.0.** The shared offline-first runtime for drsamonline apps: one file, no
build step, no CDN, works from `file://` and from GitHub Pages.

Generated from `web-kit.js`: every name and argument below is read out of the source.
The kit is organised as namespaces — `Loom.storage`, `Loom.ui`, `Loom.i18n` — each one
a closure that returns its methods, which is why the surface is two levels deep.

```js
<script src="web-kit.js"></script>
Loom.storage.get('theme', 'light')
```

## `Loom.storage` (9 methods)

| Method | Arguments |
|---|---|
| `Loom.storage.get` | `(name, fallback)` |
| `Loom.storage.set` | `(name, value)` |
| `Loom.storage.remove` | `(name)` |
| `Loom.storage.clear` | `()` |
| `Loom.storage.put` | `(db, store, k, v)` |
| `Loom.storage.getItem` | `(db, store, k)` |
| `Loom.storage.all` | `(db, store)` |
| `Loom.storage.namespace` | `(name)` |
| `Loom.storage.prefix` | `()` |

## `Loom.i18n` (4 methods)

| Method | Arguments |
|---|---|
| `Loom.i18n.langs` | `()` |
| `Loom.i18n.setLang` | `(l)` |
| `Loom.i18n.t` | `(key, fallback)` |
| `Loom.i18n.extend` | `(l, obj)` |

## `Loom.csv` (4 methods)

| Method | Arguments |
|---|---|
| `Loom.csv.csvSafe` | `()` |
| `Loom.csv.toCSV` | `(rows)` |
| `Loom.csv.fromCSV` | `(text)` |
| `Loom.csv.download` | `(filename, text)` |

## `Loom.theme` (4 methods)

| Method | Arguments |
|---|---|
| `Loom.theme.tokens` | `()` |
| `Loom.theme.apply` | `(mode)` |
| `Loom.theme.set` | `(mode)` |
| `Loom.theme.toggle` | `()` |

## `Loom.a11y` (2 methods)

| Method | Arguments |
|---|---|
| `Loom.a11y.trapFocus` | `(el)` |
| `Loom.a11y.announce` | `(msg)` |

## `Loom.pwa` (2 methods)

| Method | Arguments |
|---|---|
| `Loom.pwa.register` | `(swPath)` |
| `Loom.pwa.themeColor` | `(color)` |

## `Loom.seo` (3 methods)

| Method | Arguments |
|---|---|
| `Loom.seo.title` | `(t)` |
| `Loom.seo.description` | `(d)` |
| `Loom.seo.jsonld` | `(obj)` |

## `Loom.ui` (1 methods)

| Method | Arguments |
|---|---|
| `Loom.ui.el` | `(tag, props, children)` |

## `Loom.screen` (9 methods)

Canvas sizing for a real screen, and the four browser behaviours a game needs.
Each takes an optional `{ win }` so it runs in Node.

| Method | Arguments |
|---|---|
| `Loom.screen.ratio` | `(cap)` — the device pixel ratio, never below 1, capped (default 2) |
| `Loom.screen.fit` | `(canvas, { dpr, cap, width, height, scale })` -> `{ w, h, dpr, changed }` |
| `Loom.screen.observe` | `(canvas, cb, opts)` — resize + dpr change; returns a stop function |
| `Loom.screen.visible` | `(cb, opts)` — `cb(isVisible)` at once and on every change |
| `Loom.screen.wake` | `(opts)` -> `Promise<boolean>` — screen wake lock, `false` where absent |
| `Loom.screen.sleep` | `()` — release the lock |
| `Loom.screen.keepAwake` | `(opts)` — take it now and re-acquire on every return to the tab |
| `Loom.screen.fullscreen` | `(el, opts)` -> `Promise<boolean>` |
| `Loom.screen.exitFullscreen` | `(opts)` -> `Promise<boolean>` |

## Notes

- Zero dependencies. `Loom.storage` prefers IndexedDB and falls back to localStorage;
  `Loom.ui` builds elements without a framework; `Loom.pwa` and `Loom.seo` write the
  head tags a static page needs.
- `Loom.screen.fit` reports `changed` because assigning `canvas.width` clears the
  canvas even when the value is the same — the caller has to redraw what it prerendered.
