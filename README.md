# FiatFX — Live Fiat-Only Currency Converter

FiatFX is a zero-build, static web app for converting currencies using live exchange rates and tracking a personal watchlist. It deliberately covers **only active, government-issued ISO 4217 fiat currencies** — no crypto, no stablecoins, no metals, no synthetic units.

It is a handful of plain HTML, CSS, and JavaScript files. No frameworks, no bundler, no npm install, no server code.

---

## Why it is comfortable to use

- **Open and convert immediately.** The base currency is USD, the target is EUR, and the amount is 100 — the converter works on first load without configuration.
- **Fast searchable currency pickers.** Instead of scrolling a 153-item `<select>`, every currency field is a searchable combobox: type a code (`jpy`), a name (`swiss`), or a symbol (`€`) and pick with mouse, keyboard, or touch.
- **Your setup is remembered.** Amount, base/target pair, rate source, watchlist, chart range, and theme persist in `localStorage`, so returning to the tab feels like picking up where you left off.
- **Watchlist with one-tap actions.** Save currencies you care about, see live conversions for your current amount, and set any card as the target or remove it without leaving the page.
- **History at a glance.** The 7D / 30D / 90D chart shows the latest rate, percentage change, and the low/high range, with a summary sentence for screen readers.
- **Stays useful when the network is flaky.** Rates and history are cached locally. If a refresh fails or you go offline, the app keeps showing cached data with a clear banner and status badge, and recovers automatically when you're back online.
- **Works on phones and desktops.** Responsive layout with no horizontal scrolling down to 320 px, large touch targets on touch screens, and keyboard-friendly controls with visible focus outlines.
- **Light and dark themes.** Follows your system preference by default, with a one-click override.
- **Accessible by design.** Semantic landmarks and headings, labelled controls, a skip link, live status announcements, `aria-pressed` states, proper combobox/listbox ARIA wiring, and a `role="alert"` amount error. Verified with Lighthouse (100 Accessibility, 100 Best Practices, 100 SEO) and Chrome's accessibility tree.

---

## What makes it unique

### Strict fiat-only policy, enforced at every layer

Most converters show whatever the API returns. FiatFX filters **everything** through a 153-entry ISO 4217 allowlist in `currencies.js`:

- non-fiat tickers such as `BTC`, `ETH`, `USDT`, `USDC`, `XAU`, `XAG`, `XDR`, or `XXX` are dropped even if an API sends them;
- retired or unofficial codes like `HRK`, `ANG`, `CNH`, or `FOK` are excluded;
- the allowlist is applied to UI options, live API responses, cached rates, and saved state;
- a non-fiat base currency is rejected outright.

So crypto and other non-fiat codes cannot leak into the picker, conversion output, watchlist, or cache.

### Zero build, zero dependencies, GitHub Pages ready

There is no toolchain to install or maintain. All asset paths are relative (`./styles.css`, `./app.js`, `./favicon.svg`), so the app works from a GitHub Pages project subpath like `https://<user>.github.io/<repo>/` as well as from a local folder.

### Free APIs only, with automatic fallback

- **Live rates:** [open.er-api.com](https://open.er-api.com/) first; if it fails, FiatFX automatically falls back to [Frankfurter](https://frankfurter.dev/).
- **Rate source selector:** choose Auto, open.er-api.com, or Frankfurter manually.
- **Historical charts:** Frankfurter's ECB dataset, with a clear explanation when a fiat currency isn't covered by Frankfurter (conversion still works for that pair).

### Honest handling of bad data

- malformed or impossible dates (`2026-13-45`, `2026-02-30`, …) are rejected before charting;
- incomplete history days are skipped instead of distorting the chart;
- oversized or malformed amounts are rejected with an inline alert;
- stale rates are cleared immediately when you change the base currency or swap, so you never see a conversion computed against the wrong base.

### Offline-aware, not offline-fragile

Rates and history are cached separately with TTLs and validated on read. On reconnect the app refreshes failed or stale data automatically instead of making you hunt for a Retry button (though Retry is always there when you want it).

---

## Features

| Area | What you get |
|---|---|
| Converter | Live conversion, inverse and unit rates, amount validation (`12,50`, `1,000.50`, `.5` supported; malformed input rejected) |
| Currencies | 153 active ISO 4217 fiat currencies with flags, names, symbols, and currency-appropriate decimal places |
| Search | Searchable comboboxes by code, name, or symbol; keyboard navigation with Arrow keys, Enter, Escape, Tab; touch-friendly options |
| Watchlist | Add/remove currencies, live converted cards, “Set as target”, focus restoration after removal, empty state |
| History | Frankfurter ECB chart (90 days fetched, sliced to 7D/30D/90D), change %, low/high pills, loading/error/retry/uncovered states |
| Providers | Auto fallback, manual source selection, forced refresh with cached-result fallback |
| Resilience | Rate/history caching, cached/offline badges, warning banner, automatic retry on reconnect |
| UX | Auto-refresh toggle (every 10 minutes while visible), persisted state, light/dark theme, reduced-motion support |
| Accessibility | Skip link, landmarks, heading hierarchy, labelled controls, live announcements, WCAG 2.5.3 label-in-name watchlist actions |

---

## Tech stack

- **HTML5**, **CSS** (layered styles, custom properties, `light-dark()`, container queries, `:has()`), **vanilla JavaScript** (ES2020+, no libraries).
- **Storage:** `localStorage` for preferences, rate cache, and history cache.
- **APIs:** `open.er-api.com/v6/latest/<BASE>` and `api.frankfurter.dev/v1/...`.

### Files

```
index.html      Markup, metadata, inline theme bootstrap, favicon link
styles.css      Responsive layout, themes, accessibility and touch styles
currencies.js   Fiat allowlist, filtering helpers, formatting utilities
app.js          State, API fetching, caching, comboboxes, chart, watchlist
favicon.svg     App icon
.nojekyll       Tells GitHub Pages to serve files as-is
```

---

## Run locally

The app is fully static. For a realistic test (including GitHub Pages-style subpaths), serve the folder over HTTP:

```powershell
# from the project folder
python -m http.server 8080
# open http://localhost:8080/
```

To test the project-subpath behaviour, place the files in a subfolder, serve the parent, and open `http://localhost:8080/fiatfx/`.

---

## Deploy to GitHub Pages

1. Create an empty repository on GitHub.
2. From this folder:

```powershell
git init -b main
git add -A
git commit -m "Initial commit: FiatFX fiat-only currency converter"
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

3. In the repository: **Settings → Pages → Build and deployment**
   - **Source:** `Deploy from a branch`
   - **Branch:** `main`, folder `/ (root)`
   - **Save**
4. Visit `https://<your-username>.github.io/<repo-name>/`.

No build step or environment variables are required. The relative paths, favicon, and `.nojekyll` make the app work directly from the subpath.

---

## Privacy and limitations

- **No tracking, no accounts, no backend.** Preferences and caches stay in your browser's `localStorage`.
- **Rates are indicative.** They come from free public APIs and may differ from bank or card spreads; not financial advice.
- **History coverage:** Frankfurter's ECB dataset covers 30 currencies. Other fiat currencies still convert live; their history panel explains the limitation.
- **Offline scope:** cached rates and history remain available while the page is loaded or served from the browser cache. There is no service worker, so a full cold reload with no network needs the app shell to be available.
- **Browser support:** current evergreen browsers (Chrome, Edge, Firefox, Safari) are recommended for the full styling experience.

---

## License

No license file is bundled yet. Add one (for example MIT) before redistributing if that matches your intent.
