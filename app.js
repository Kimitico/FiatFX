(function (global) {
  "use strict";

  const catalog = global.CurrencyCatalog;
  if (!catalog) {
    throw new Error("CurrencyCatalog must be loaded before app.js");
  }

  const STORAGE_KEYS = Object.freeze({
    THEME: "color-scheme",
    STATE: "fiatfx:state",
    RATES_PREFIX: "fiatfx:rates:",
    HISTORY_PREFIX: "fiatfx:history:",
  });

  const VALID_PROVIDERS = new Set(["auto", "open-er", "frankfurter"]);
  const VALID_HISTORY_RANGES = new Set([7, 30, 90]);
  const CACHE_TTL_MS = 10 * 60 * 1000;
  const AUTO_REFRESH_INTERVAL_MS = 10 * 60 * 1000;
  const AUTO_REFRESH_TICK_MS = 30 * 1000;

  const FRANKFURTER_API_BASE = "https://api.frankfurter.dev/v1";
  const FRANKFURTER_HISTORY_DAYS = 90;
  const HISTORY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
  // Snapshot of https://api.frankfurter.dev/v1/currencies (ECB fiat dataset).
  const FRANKFURTER_CURRENCIES = new Set([
    "AUD", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD",
    "HUF", "IDR", "ILS", "INR", "ISK", "JPY", "KRW", "MXN", "MYR", "NOK",
    "NZD", "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "USD", "ZAR",
  ]);

  const SVG_NS = "http://www.w3.org/2000/svg";
  const HISTORY_CHART_WIDTH = 600;
  const HISTORY_CHART_HEIGHT = 160;
  const HISTORY_CHART_PADDING = Object.freeze({ top: 12, right: 8, bottom: 12, left: 8 });
  const DAY_MS = 24 * 60 * 60 * 1000;

  const elements = {
    colorSchemeMeta: document.querySelector('meta[name="color-scheme"]'),
    themeToggle: document.getElementById("theme-toggle"),
    refreshBtn: document.getElementById("refresh-btn"),
    refreshLabel: document.getElementById("refresh-label"),
    autoRefreshToggle: document.getElementById("auto-refresh-toggle"),
    autoRefreshLabel: document.getElementById("auto-refresh-label"),
    converterCard: document.getElementById("converter-card"),
    watchlistCard: document.getElementById("watchlist-card"),
    providerSelect: document.getElementById("provider-select"),
    converterForm: document.getElementById("converter-form"),
    amountInput: document.getElementById("amount-input"),
    amountError: document.getElementById("amount-error"),
    baseSymbol: document.getElementById("base-symbol"),
    baseCombobox: document.getElementById("base-combobox"),
    targetCombobox: document.getElementById("target-combobox"),
    swapBtn: document.getElementById("swap-btn"),
    rateStatusBadge: document.getElementById("rate-status-badge"),
    rateStatusBadgeText: document.getElementById("rate-status-badge-text"),
    rateStatusText: document.getElementById("rate-status-text"),
    rateUpdatedTime: document.getElementById("rate-updated-time"),
    conversionEquation: document.getElementById("conversion-equation"),
    unitRateForward: document.getElementById("unit-rate-forward"),
    unitRateInverse: document.getElementById("unit-rate-inverse"),
    historySubtitle: document.getElementById("history-subtitle"),
    historyChartWrap: document.getElementById("history-chart-wrap"),
    historyRangeBtns: Array.from(document.querySelectorAll(".history-range-btn")),
    fetchError: document.getElementById("fetch-error"),
    fetchErrorText: document.getElementById("fetch-error-text"),
    retryBtn: document.getElementById("retry-btn"),
    watchlistBaseSummary: document.getElementById("watchlist-base-summary"),
    watchlistForm: document.getElementById("watchlist-form"),
    watchlistCombobox: document.getElementById("watchlist-combobox"),
    watchlistAddBtn: document.getElementById("watchlist-add-btn"),
    watchlistList: document.getElementById("watchlist-list"),
    watchlistEmpty: document.getElementById("watchlist-empty"),
    statusAnnouncer: document.getElementById("status-announcer"),
  };

  /** @type {{ amount: number, rawAmount: string, baseCurrency: string, targetCurrency: string, provider: "auto" | "open-er" | "frankfurter", watchlist: string[], autoRefresh: boolean, historyRange: 7 | 30 | 90, rates: Record<string, number>, updatedAt: number | null, source: string, isCached: boolean, isLoading: boolean }} */
  const state = {
    amount: 100,
    rawAmount: "100",
    baseCurrency: catalog.DEFAULT_BASE,
    targetCurrency: catalog.DEFAULT_TARGET,
    provider: "auto",
    watchlist: [...catalog.DEFAULT_WATCHLIST],
    autoRefresh: false,
    historyRange: 30,
    rates: Object.create(null),
    updatedAt: null,
    source: "",
    isCached: false,
    isLoading: false,
  };

  const historyState = {
    status: "idle",
    base: "",
    target: "",
    series: [],
    cached: false,
    notice: "",
    message: "",
  };

  let activeAbortController = null;
  let activeHistoryAbortController = null;
  let autoRefreshTimer = null;
  let lastRateSyncAt = 0;
  let baseCombobox = null;
  let targetCombobox = null;
  let watchlistCombobox = null;
  const darkMediaQuery = global.matchMedia("(prefers-color-scheme: dark)");

  function safeStorageGet(key) {
    try {
      return global.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota or privacy restrictions.
    }
  }

  function safeStorageRemove(key) {
    try {
      global.localStorage.removeItem(key);
    } catch {
      // Ignore storage restrictions.
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Theme management (3-state storage model + 2-state header toggle)         */
  /* ------------------------------------------------------------------------ */

  function getStoredTheme() {
    const stored = safeStorageGet(STORAGE_KEYS.THEME);
    return stored === "light" || stored === "dark" ? stored : null;
  }

  function getSystemTheme() {
    return darkMediaQuery.matches ? "dark" : "light";
  }

  function getRenderedTheme() {
    return getStoredTheme() ?? getSystemTheme();
  }

  function syncThemeUI() {
    const stored = getStoredTheme();
    if (elements.colorSchemeMeta) {
      elements.colorSchemeMeta.content = stored ?? "light dark";
    }
    const rendered = stored ?? getSystemTheme();
    const nextAction = rendered === "dark" ? "Switch to light theme" : "Switch to dark theme";
    elements.themeToggle.setAttribute("aria-label", nextAction);
  }

  function handleThemeToggle() {
    const target = getRenderedTheme() === "dark" ? "light" : "dark";
    if (target === getSystemTheme()) {
      safeStorageRemove(STORAGE_KEYS.THEME);
    } else {
      safeStorageSet(STORAGE_KEYS.THEME, target);
    }
    syncThemeUI();
    announce(`Switched to ${target} theme.`);
  }

  /* ------------------------------------------------------------------------ */
  /* State persistence                                                        */
  /* ------------------------------------------------------------------------ */

  function loadSavedState() {
    const raw = safeStorageGet(STORAGE_KEYS.STATE);
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (catalog.isFiatCurrency(parsed.baseCurrency)) {
          state.baseCurrency = parsed.baseCurrency;
        }
        if (catalog.isFiatCurrency(parsed.targetCurrency)) {
          state.targetCurrency = parsed.targetCurrency;
        }
        if (state.baseCurrency === state.targetCurrency) {
          state.targetCurrency =
            state.baseCurrency === catalog.DEFAULT_TARGET
              ? catalog.DEFAULT_BASE
              : catalog.DEFAULT_TARGET;
        }
        if (VALID_PROVIDERS.has(parsed.provider)) {
          state.provider = parsed.provider;
        }
        if (typeof parsed.amount === "number" && Number.isFinite(parsed.amount) && parsed.amount >= 0) {
          state.amount = parsed.amount;
          state.rawAmount = String(parsed.amount);
        }
        if (typeof parsed.autoRefresh === "boolean") {
          state.autoRefresh = parsed.autoRefresh;
        }
        if (VALID_HISTORY_RANGES.has(parsed.historyRange)) {
          state.historyRange = parsed.historyRange;
        }
        if (Array.isArray(parsed.watchlist)) {
          const filtered = [];
          const seen = new Set();
          for (const code of parsed.watchlist) {
            if (catalog.isFiatCurrency(code) && !seen.has(code)) {
              seen.add(code);
              filtered.push(code);
            }
          }
          state.watchlist = filtered;
        }
      }
    } catch {
      // Malformed saved state; fall back to defaults.
    }
  }

  function persistState() {
    safeStorageSet(
      STORAGE_KEYS.STATE,
      JSON.stringify({
        amount: state.amount,
        baseCurrency: state.baseCurrency,
        targetCurrency: state.targetCurrency,
        provider: state.provider,
        watchlist: state.watchlist,
        autoRefresh: state.autoRefresh,
        historyRange: state.historyRange,
      })
    );
  }

  function getCacheKey(provider, base) {
    return `${STORAGE_KEYS.RATES_PREFIX}${provider}:${base}`;
  }

  function readCachedRates(provider, base) {
    const raw = safeStorageGet(getCacheKey(provider, base));
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !parsed.rates || typeof parsed.rates !== "object") {
        return null;
      }
      const fetchedAt = Number.isFinite(parsed.fetchedAt) ? parsed.fetchedAt : 0;
      const updatedAt = Number.isFinite(parsed.updatedAt)
        ? parsed.updatedAt
        : fetchedAt > 0
          ? fetchedAt
          : null;
      return {
        rates: parsed.rates,
        updatedAt,
        source: typeof parsed.source === "string" && parsed.source ? parsed.source : "Local cache",
        fetchedAt,
      };
    } catch {
      return null;
    }
  }

  function writeCachedRates(provider, base, payload) {
    safeStorageSet(getCacheKey(provider, base), JSON.stringify(payload));
  }

  function getHistoryCacheKey(base, target) {
    return `${STORAGE_KEYS.HISTORY_PREFIX}${base}:${target}`;
  }

  function readCachedHistory(base, target) {
    const raw = safeStorageGet(getHistoryCacheKey(base, target));
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.series)) {
        return null;
      }
      const series = parsed.series
        .filter(
          (point) =>
            point &&
            isValidIsoDate(point.date) &&
            typeof point.rate === "number" &&
            Number.isFinite(point.rate) &&
            point.rate > 0
        )
        .map((point) => ({ date: point.date, rate: point.rate }))
        .sort((a, b) => a.date.localeCompare(b.date));
      if (series.length === 0) return null;
      return {
        series,
        fetchedAt: Number.isFinite(parsed.fetchedAt) ? parsed.fetchedAt : 0,
      };
    } catch {
      return null;
    }
  }

  function writeCachedHistory(base, target, series) {
    safeStorageSet(
      getHistoryCacheKey(base, target),
      JSON.stringify({ series, fetchedAt: Date.now() })
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Live fiat rate fetching                                                  */
  /* ------------------------------------------------------------------------ */

  function isOffline() {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  }

  function applyCachedState(base, cached) {
    state.rates = catalog.filterFiatRates(cached.rates, base);
    state.updatedAt = cached.updatedAt;
    state.source = cached.source;
    state.isCached = true;
  }

  function resetRatesForBase(base) {
    state.rates = catalog.filterFiatRates(null, base);
    state.updatedAt = null;
    state.source = "";
    state.isCached = false;
  }

  async function fetchFromOpenErApi(base, signal) {
    const url = `https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`;
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`open.er-api.com responded with HTTP ${response.status}`);
    }
    const data = await response.json();
    if (data.result !== "success" || !data.rates) {
      throw new Error("Unexpected payload from open.er-api.com");
    }
    const parsedTime = Date.parse(data.time_last_update_utc);
    return {
      rates: catalog.filterFiatRates(data.rates, base),
      updatedAt: Number.isFinite(parsedTime) ? parsedTime : Date.now(),
      source: "open.er-api.com",
    };
  }

  async function fetchFromFrankfurter(base, signal) {
    const url = `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}`;
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Frankfurter API responded with HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || !data.rates) {
      throw new Error("Unexpected payload from Frankfurter API");
    }
    const parsedTime = Date.parse(data.date);
    return {
      rates: catalog.filterFiatRates(data.rates, base),
      updatedAt: Number.isFinite(parsedTime) ? parsedTime : Date.now(),
      source: "Frankfurter (ECB)",
    };
  }

  async function fetchRatesByProvider(provider, base, signal) {
    if (provider === "open-er") {
      return fetchFromOpenErApi(base, signal);
    }
    if (provider === "frankfurter") {
      return fetchFromFrankfurter(base, signal);
    }

    try {
      return await fetchFromOpenErApi(base, signal);
    } catch (primaryError) {
      if (signal.aborted) throw primaryError;
      return fetchFromFrankfurter(base, signal);
    }
  }

  function setLoadingState(loading) {
    state.isLoading = loading;
    elements.refreshBtn.disabled = loading;
    elements.refreshBtn.dataset.loading = loading ? "true" : "false";
    elements.refreshLabel.textContent = loading ? "Refreshing…" : "Refresh";
    elements.retryBtn.disabled = loading;
    elements.retryBtn.textContent = loading ? "Retrying…" : "Retry";

    elements.converterCard.setAttribute("aria-busy", String(loading));
    elements.watchlistCard.setAttribute("aria-busy", String(loading));
    elements.converterCard.classList.toggle("is-loading", loading);
    elements.watchlistCard.classList.toggle("is-loading", loading);
  }

  async function loadRates(base, { forceRefresh = false, announceSuccess = false } = {}) {
    const provider = state.provider;
    const cached = readCachedRates(provider, base);

    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }

    if (isOffline()) {
      setLoadingState(false);
      if (cached) {
        applyCachedState(base, cached);
        lastRateSyncAt = cached.fetchedAt || 0;
        setFetchError(
          `You're offline. Showing cached fiat rates for ${base}. Reconnect to refresh.`,
          "warning"
        );
      } else {
        state.rates = catalog.filterFiatRates(null, base);
        state.updatedAt = null;
        state.source = "";
        state.isCached = false;
        setFetchError(
          "You're offline and no cached fiat rates are available yet. Connect to the internet, then select Retry."
        );
      }
      renderAll();
      return;
    }

    if (!forceRefresh && cached && cached.fetchedAt > 0 && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      setLoadingState(false);
      applyCachedState(base, cached);
      lastRateSyncAt = cached.fetchedAt;
      setFetchError("");
      renderAll();
      return;
    }

    activeAbortController = new AbortController();
    const { signal } = activeAbortController;

    setFetchError("");
    setLoadingState(true);
    lastRateSyncAt = Date.now();
    renderRateMeta();

    try {
      const result = await fetchRatesByProvider(provider, base, signal);
      if (signal.aborted) return;

      state.rates = result.rates;
      state.updatedAt = result.updatedAt;
      state.source = result.source;
      state.isCached = false;
      lastRateSyncAt = Date.now();

      writeCachedRates(provider, base, {
        rates: result.rates,
        updatedAt: result.updatedAt,
        source: result.source,
        fetchedAt: Date.now(),
      });

      if (announceSuccess) {
        announce(`Exchange rates refreshed for ${base} from ${result.source}.`);
      }
    } catch (error) {
      if (signal.aborted) return;
      lastRateSyncAt = Date.now();

      if (cached) {
        applyCachedState(base, cached);
        setFetchError(
          isOffline()
            ? `You're offline. Showing cached fiat rates for ${base}. Reconnect to refresh.`
            : "Live rate update failed. Showing your most recently cached fiat rates. Select Retry to try again.",
          "warning"
        );
      } else {
        state.rates = catalog.filterFiatRates(null, base);
        state.updatedAt = null;
        state.source = "";
        state.isCached = false;
        const message = isOffline()
          ? "You're offline and no cached fiat rates are available yet. Connect to the internet, then select Retry."
          : provider === "frankfurter"
            ? `Unable to load ${base} from Frankfurter (ECB). Try switching Rate source to Auto or open.er-api.com, or select Retry.`
            : "Unable to reach live fiat rate services. Check your connection and select Retry, or try another Rate source.";
        setFetchError(message);
      }
    } finally {
      if (!signal.aborted) {
        setLoadingState(false);
        renderAll();
      }
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Historical exchange-rate chart (Frankfurter ECB)                         */
  /* ------------------------------------------------------------------------ */

  function toIsoDateUtc(date) {
    return date.toISOString().slice(0, 10);
  }

  // True only for a real calendar date in YYYY-MM-DD form (rejects 2026-13-45, 2026-02-30, etc.).
  function isValidIsoDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    const parsed = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
  }

  function getHistoryRequestRange(days) {
    const end = new Date();
    end.setUTCHours(0, 0, 0, 0);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (days - 1));
    return { start: toIsoDateUtc(start), end: toIsoDateUtc(end) };
  }

  function formatHistoryDate(dateString) {
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${dateString}T00:00:00Z`));
    } catch {
      return dateString;
    }
  }

  async function fetchFrankfurterHistory(base, target, days, signal) {
    const { start, end } = getHistoryRequestRange(days);
    const url = `${FRANKFURTER_API_BASE}/${start}..${end}?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(target)}`;
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Frankfurter historical API responded with HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || !data.rates || typeof data.rates !== "object") {
      throw new Error("Unexpected payload from Frankfurter historical API");
    }

    const series = Object.entries(data.rates)
      .map(([date, rateMap]) => ({
        date,
        rate: rateMap && typeof rateMap[target] === "number" ? rateMap[target] : NaN,
      }))
      .filter(
        (point) =>
          isValidIsoDate(point.date) &&
          Number.isFinite(point.rate) &&
          point.rate > 0
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    if (series.length === 0) {
      throw new Error("No historical rates were returned for this pair.");
    }
    return series;
  }

  async function loadHistory(base, target, { forceRefresh = false } = {}) {
    if (!catalog.isFiatCurrency(base) || !catalog.isFiatCurrency(target) || base === target) {
      return;
    }

    if (activeHistoryAbortController) {
      activeHistoryAbortController.abort();
      activeHistoryAbortController = null;
    }

    historyState.base = base;
    historyState.target = target;

    const uncovered = [...new Set([base, target].filter((code) => !FRANKFURTER_CURRENCIES.has(code)))];
    if (uncovered.length > 0) {
      const subject = uncovered.join(" and ");
      const verb = uncovered.length === 1 ? "is" : "are";
      historyState.status = "uncovered";
      historyState.series = [];
      historyState.cached = false;
      historyState.notice = "";
      historyState.message =
        `${subject} ${verb} not covered by Frankfurter's ECB fiat dataset. ` +
        `Historical charts are unavailable for ${base} → ${target}; live conversion still works.`;
      renderHistory();
      return;
    }

    const cached = readCachedHistory(base, target);
    if (
      !forceRefresh &&
      cached &&
      cached.fetchedAt > 0 &&
      Date.now() - cached.fetchedAt < HISTORY_CACHE_TTL_MS
    ) {
      historyState.status = "ready";
      historyState.series = cached.series;
      historyState.cached = true;
      historyState.notice = "";
      historyState.message = "";
      renderHistory();
      return;
    }

    if (isOffline()) {
      if (cached) {
        historyState.status = "ready";
        historyState.series = cached.series;
        historyState.cached = true;
        historyState.notice = "You're offline — showing cached historical rates.";
        historyState.message = "";
      } else {
        historyState.status = "error";
        historyState.series = [];
        historyState.cached = false;
        historyState.notice = "";
        historyState.message =
          "You're offline and no cached historical rates are available for this pair. Connect to the internet, then select Retry.";
      }
      renderHistory();
      return;
    }

    activeHistoryAbortController = new AbortController();
    const { signal } = activeHistoryAbortController;
    historyState.status = "loading";
    historyState.series = [];
    historyState.cached = false;
    historyState.notice = "";
    historyState.message = "";
    renderHistory();

    try {
      const series = await fetchFrankfurterHistory(base, target, FRANKFURTER_HISTORY_DAYS, signal);
      if (signal.aborted) return;
      historyState.status = "ready";
      historyState.series = series;
      historyState.cached = false;
      historyState.notice = "";
      historyState.message = "";
      writeCachedHistory(base, target, series);
    } catch (error) {
      if (signal.aborted) return;
      if (cached) {
        historyState.status = "ready";
        historyState.series = cached.series;
        historyState.cached = true;
        historyState.notice = "Live history update failed. Showing cached historical rates.";
        historyState.message = "";
      } else {
        historyState.status = "error";
        historyState.series = [];
        historyState.cached = false;
        historyState.notice = "";
        historyState.message = isOffline()
          ? "You're offline and no cached historical rates are available for this pair. Connect to the internet, then select Retry."
          : `Unable to load historical rates for ${base} → ${target} from Frankfurter (ECB). Select Retry to try again.`;
      }
    } finally {
      if (!signal.aborted) renderHistory();
    }
  }

  function getHistorySlice() {
    const series = historyState.series;
    if (!Array.isArray(series) || series.length === 0) return [];
    const days = VALID_HISTORY_RANGES.has(state.historyRange) ? state.historyRange : 30;
    const lastMs = Date.parse(`${series[series.length - 1].date}T00:00:00Z`);
    if (!Number.isFinite(lastMs)) return series.slice();
    const cutoffMs = lastMs - (days - 1) * DAY_MS;
    return series.filter((point) => {
      const pointMs = Date.parse(`${point.date}T00:00:00Z`);
      return Number.isFinite(pointMs) && pointMs >= cutoffMs;
    });
  }

  function renderHistoryControls() {
    const uncovered = historyState.status === "uncovered";
    for (const button of elements.historyRangeBtns) {
      const days = Number(button.dataset.days);
      button.setAttribute("aria-pressed", String(days === state.historyRange));
      button.disabled = uncovered;
    }
  }

  function createSvgElement(tagName, attributes = {}) {
    const element = document.createElementNS(SVG_NS, tagName);
    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, value);
    }
    return element;
  }

  function createHistoryStateMessage(kind, message, { spinner = false, retry = false } = {}) {
    const box = document.createElement("div");
    box.className = `history-state history-state--${kind}`;

    if (spinner) {
      const spinnerEl = document.createElement("span");
      spinnerEl.className = "history-spinner";
      spinnerEl.setAttribute("aria-hidden", "true");
      box.appendChild(spinnerEl);
    }

    const text = document.createElement("p");
    text.textContent = message;
    box.appendChild(text);

    if (retry) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "btn btn-retry history-retry-btn";
      retryBtn.dataset.action = "history-retry";
      retryBtn.textContent = "Retry";
      box.appendChild(retryBtn);
    }

    return box;
  }

  function renderHistoryChart(points) {
    const base = historyState.base;
    const target = historyState.target;
    const days = state.historyRange;
    const rates = points.map((point) => point.rate);
    const first = rates[0];
    const last = rates[rates.length - 1];
    const minRate = Math.min(...rates);
    const maxRate = Math.max(...rates);
    const pctChange = first > 0 ? ((last - first) / first) * 100 : 0;
    const pctText = `${new Intl.NumberFormat(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      signDisplay: pctChange === 0 ? "auto" : "always",
    }).format(pctChange)}%`;
    const trendClass = pctChange > 0 ? "positive" : pctChange < 0 ? "negative" : "neutral";

    const summary = document.createElement("div");
    summary.className = "history-summary-row";

    const latestPill = document.createElement("span");
    latestPill.className = "history-pill";
    const latestStrong = document.createElement("strong");
    latestStrong.textContent = `1 ${base} = ${catalog.formatRate(last)} ${target}`;
    latestPill.appendChild(latestStrong);

    const changePill = document.createElement("span");
    changePill.className = `history-pill history-pill--${trendClass}`;
    changePill.textContent = `${pctText} · ${days}D`;

    const rangePill = document.createElement("span");
    rangePill.className = "history-pill";
    rangePill.textContent = `Low ${catalog.formatRate(minRate)} · High ${catalog.formatRate(maxRate)}`;

    summary.append(latestPill, changePill, rangePill);

    const width = HISTORY_CHART_WIDTH;
    const height = HISTORY_CHART_HEIGHT;
    const pad = HISTORY_CHART_PADDING;
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;
    const bottomY = pad.top + plotHeight;

    let displayMin = minRate;
    let displayMax = maxRate;
    if (displayMax === displayMin) {
      const padValue = Math.abs(displayMin) * 0.01 || 0.01;
      displayMin -= padValue;
      displayMax += padValue;
    }

    const coords = points.map((point, index) => {
      const x =
        points.length === 1
          ? pad.left + plotWidth / 2
          : pad.left + (index / (points.length - 1)) * plotWidth;
      const y = pad.top + ((displayMax - point.rate) / (displayMax - displayMin)) * plotHeight;
      return { x, y };
    });

    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${width} ${height}`,
      preserveAspectRatio: "none",
      class: "history-chart",
      role: "img",
      "aria-label":
        `${base} to ${target} exchange rate over ${days} days. ` +
        `Latest ${catalog.formatRate(last)}, change ${pctText}, ` +
        `low ${catalog.formatRate(minRate)}, high ${catalog.formatRate(maxRate)}.`,
    });

    for (const fraction of [0, 0.5, 1]) {
      const y = pad.top + fraction * plotHeight;
      svg.appendChild(
        createSvgElement("line", {
          x1: String(pad.left),
          x2: String(width - pad.right),
          y1: String(y),
          y2: String(y),
          class: "history-grid",
          "vector-effect": "non-scaling-stroke",
        })
      );
    }

    if (coords.length === 1) {
      svg.appendChild(
        createSvgElement("path", {
          d: `M ${pad.left} ${coords[0].y.toFixed(2)} L ${(width - pad.right).toFixed(2)} ${coords[0].y.toFixed(2)}`,
          class: "history-line",
          "vector-effect": "non-scaling-stroke",
        })
      );
    } else {
      const linePath = coords
        .map((coord, index) => `${index === 0 ? "M" : "L"} ${coord.x.toFixed(2)} ${coord.y.toFixed(2)}`)
        .join(" ");
      const areaPath =
        `M ${coords[0].x.toFixed(2)} ${bottomY} ` +
        coords.map((coord) => `L ${coord.x.toFixed(2)} ${coord.y.toFixed(2)}`).join(" ") +
        ` L ${coords[coords.length - 1].x.toFixed(2)} ${bottomY} Z`;
      svg.appendChild(createSvgElement("path", { d: areaPath, class: "history-area" }));
      svg.appendChild(
        createSvgElement("path", {
          d: linePath,
          class: "history-line",
          "vector-effect": "non-scaling-stroke",
        })
      );
    }

    const lastCoord = coords[coords.length - 1];
    svg.appendChild(
      createSvgElement("circle", {
        cx: lastCoord.x.toFixed(2),
        cy: lastCoord.y.toFixed(2),
        r: "3.5",
        class: "history-dot",
      })
    );

    const meta = document.createElement("div");
    meta.className = "history-chart-meta";
    const startLabel = document.createElement("span");
    startLabel.textContent = formatHistoryDate(points[0].date);
    const endLabel = document.createElement("span");
    endLabel.textContent = formatHistoryDate(points[points.length - 1].date);
    meta.append(startLabel, endLabel);

    const nodes = [];
    if (historyState.notice) {
      const note = document.createElement("p");
      note.className = "history-note";
      note.textContent = historyState.notice;
      nodes.push(note);
    }
    nodes.push(summary, svg, meta);

    elements.historyChartWrap.dataset.status = "ready";
    elements.historyChartWrap.replaceChildren(...nodes);
  }

  function renderHistory() {
    const base = historyState.base || state.baseCurrency;
    const target = historyState.target || state.targetCurrency;
    const pair = `${base} → ${target}`;
    const cacheSuffix = historyState.status === "ready" && historyState.cached ? " · cached" : "";
    elements.historySubtitle.textContent = `${pair} · Frankfurter (ECB)${cacheSuffix}`;
    renderHistoryControls();

    const wrap = elements.historyChartWrap;
    wrap.setAttribute("aria-busy", String(historyState.status === "loading"));

    if (historyState.status === "loading") {
      wrap.dataset.status = "loading";
      wrap.replaceChildren(
        createHistoryStateMessage("loading", `Loading ${pair} historical rates…`, { spinner: true })
      );
      return;
    }

    if (historyState.status === "uncovered") {
      wrap.dataset.status = "uncovered";
      wrap.replaceChildren(createHistoryStateMessage("uncovered", historyState.message));
      return;
    }

    if (historyState.status === "error") {
      wrap.dataset.status = "error";
      wrap.replaceChildren(
        createHistoryStateMessage("error", historyState.message, { retry: true })
      );
      return;
    }

    if (historyState.status !== "ready") return;

    const points = getHistorySlice();
    if (points.length === 0) {
      wrap.dataset.status = "error";
      wrap.replaceChildren(
        createHistoryStateMessage(
          "error",
          `No historical rates are available for ${pair} in the selected range.`,
          { retry: true }
        )
      );
      return;
    }

    renderHistoryChart(points);
  }

  function handleHistoryRangeSelect(days) {
    if (!VALID_HISTORY_RANGES.has(days) || days === state.historyRange) return;
    state.historyRange = days;
    persistState();
    if (historyState.status === "error") {
      loadHistory(state.baseCurrency, state.targetCurrency, { forceRefresh: true });
    } else {
      renderHistory();
    }
    announce(`Showing ${days}-day exchange rate history.`);
  }

  /* ------------------------------------------------------------------------ */
  /* Searchable currency combobox                                             */
  /* ------------------------------------------------------------------------ */

  function createCurrencyCombobox(root, { onChange } = {}) {
    const input = root.querySelector(".combobox-input");
    const toggle = root.querySelector(".combobox-toggle");
    const listbox = root.querySelector(".combobox-listbox");
    const listPrefix = listbox.id || "combobox";

    let allOptions = [];
    let filteredOptions = [];
    let selectedCode = "";
    let activeIndex = -1;
    let isOpen = false;
    let isDisabled = false;
    let isQuerying = false;

    function optionLabel(currency) {
      return `${currency.flag} ${currency.code} — ${currency.name}`;
    }

    function getSelectedLabel() {
      const selected = allOptions.find((currency) => currency.code === selectedCode);
      return selected ? optionLabel(selected) : "";
    }

    function normalizeSearch(value) {
      return String(value)
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    }

    function filterCurrencies(query) {
      const normalized = normalizeSearch(query);
      if (!normalized) return allOptions.slice();
      const tokens = normalized.split(/\s+/);
      return allOptions.filter((currency) => {
        const haystack = normalizeSearch(`${currency.code} ${currency.name} ${currency.symbol}`);
        return tokens.every((token) => haystack.includes(token));
      });
    }

    function optionId(currency) {
      return `${listPrefix}-option-${currency.code}`;
    }

    function setActiveIndex(nextIndex, { scroll = true } = {}) {
      if (filteredOptions.length === 0) {
        activeIndex = -1;
      } else {
        activeIndex = (nextIndex + filteredOptions.length) % filteredOptions.length;
      }

      const optionEls = listbox.querySelectorAll(".combobox-option");
      optionEls.forEach((el, index) => {
        const active = index === activeIndex;
        el.classList.toggle("is-active", active);
        if (active && scroll && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "nearest" });
        }
      });

      if (activeIndex >= 0 && filteredOptions[activeIndex]) {
        input.setAttribute("aria-activedescendant", optionId(filteredOptions[activeIndex]));
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    }

    function renderList() {
      const fragment = document.createDocumentFragment();
      if (filteredOptions.length === 0) {
        const empty = document.createElement("li");
        empty.className = "combobox-empty";
        empty.setAttribute("role", "presentation");
        empty.textContent = isQuerying
          ? `No currencies match “${input.value.trim()}”`
          : "No currencies available";
        fragment.appendChild(empty);
        listbox.replaceChildren(fragment);
        input.removeAttribute("aria-activedescendant");
        return;
      }

      filteredOptions.forEach((currency, index) => {
        const li = document.createElement("li");
        li.id = optionId(currency);
        li.className = "combobox-option";
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", currency.code === selectedCode ? "true" : "false");
        li.dataset.code = currency.code;
        if (index === activeIndex) li.classList.add("is-active");

        const flag = document.createElement("span");
        flag.className = "combobox-option-flag";
        flag.setAttribute("aria-hidden", "true");
        flag.textContent = currency.flag;

        const code = document.createElement("span");
        code.className = "combobox-option-code";
        code.textContent = currency.code;

        const name = document.createElement("span");
        name.className = "combobox-option-name";
        name.textContent = currency.name;

        li.append(flag, code, name);
        fragment.appendChild(li);
      });

      listbox.replaceChildren(fragment);

      if (activeIndex >= 0 && filteredOptions[activeIndex]) {
        input.setAttribute("aria-activedescendant", optionId(filteredOptions[activeIndex]));
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    }

    function openList({ showAll = false, selectText = false } = {}) {
      if (isDisabled || allOptions.length === 0) return;

      if (showAll) {
        isQuerying = false;
        filteredOptions = allOptions.slice();
        input.value = getSelectedLabel();
      } else {
        filteredOptions = filterCurrencies(input.value);
      }

      isOpen = true;
      listbox.hidden = false;
      input.setAttribute("aria-expanded", "true");
      root.classList.add("is-open");

      if (showAll) {
        const selectedIndex = filteredOptions.findIndex((currency) => currency.code === selectedCode);
        activeIndex = selectedIndex >= 0 ? selectedIndex : filteredOptions.length > 0 ? 0 : -1;
      } else {
        activeIndex = filteredOptions.length > 0 ? 0 : -1;
      }

      renderList();
      if (selectText) input.select();
    }

    function closeList({ restore = true } = {}) {
      if (!isOpen) {
        if (restore && input.value !== getSelectedLabel()) {
          input.value = getSelectedLabel();
        }
        return;
      }
      isOpen = false;
      isQuerying = false;
      activeIndex = -1;
      listbox.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      root.classList.remove("is-open");
      if (restore) input.value = getSelectedLabel();
    }

    function selectCurrency(code, { notify = true } = {}) {
      const currency = allOptions.find((item) => item.code === code);
      if (!currency) return;
      selectedCode = currency.code;
      input.value = optionLabel(currency);
      closeList({ restore: false });
      if (notify && typeof onChange === "function") {
        onChange(currency.code);
      }
    }

    input.addEventListener("focus", () => {
      if (!isOpen && !isDisabled) {
        input.select();
      }
    });

    input.addEventListener("click", () => {
      if (isDisabled) return;
      if (!isOpen) openList({ showAll: true, selectText: true });
    });

    input.addEventListener("input", () => {
      if (isDisabled) return;
      isQuerying = true;
      openList({ showAll: false });
    });

    input.addEventListener("keydown", (event) => {
      if (isDisabled) return;

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!isOpen) {
          openList({ showAll: true });
          return;
        }
        if (filteredOptions.length === 0) return;
        const delta = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex(activeIndex < 0 ? 0 : activeIndex + delta);
        return;
      }

      if (event.key === "Enter") {
        if (isOpen) {
          event.preventDefault();
          if (activeIndex >= 0 && filteredOptions[activeIndex]) {
            selectCurrency(filteredOptions[activeIndex].code);
          }
        }
        return;
      }

      if (event.key === "Escape") {
        if (isOpen) {
          event.preventDefault();
          closeList({ restore: true });
        } else if (input.value !== getSelectedLabel()) {
          input.value = getSelectedLabel();
        }
        return;
      }

      if (event.key === "Tab") {
        closeList({ restore: true });
      }
    });

    input.addEventListener("blur", () => {
      closeList({ restore: true });
    });

    toggle.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });

    toggle.addEventListener("click", () => {
      if (isDisabled) return;
      if (isOpen) {
        closeList({ restore: true });
      } else {
        input.focus();
        openList({ showAll: true, selectText: true });
      }
    });

    listbox.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });

    listbox.addEventListener("click", (event) => {
      const option = event.target.closest(".combobox-option");
      if (option && option.dataset.code) {
        selectCurrency(option.dataset.code);
      }
    });

    listbox.addEventListener("mousemove", (event) => {
      const option = event.target.closest(".combobox-option");
      if (!option || !option.dataset.code) return;
      const index = filteredOptions.findIndex((currency) => currency.code === option.dataset.code);
      if (index >= 0 && index !== activeIndex) {
        setActiveIndex(index, { scroll: false });
      }
    });

    document.addEventListener("pointerdown", (event) => {
      if (isOpen && !root.contains(event.target)) {
        closeList({ restore: true });
      }
    });

    function setOptions(currencies, value, options = {}) {
      allOptions = Array.isArray(currencies) ? currencies.slice() : [];
      isDisabled = Boolean(options.disabled);
      input.disabled = isDisabled;
      toggle.disabled = isDisabled;
      root.classList.toggle("is-disabled", isDisabled);
      input.placeholder = options.placeholder || "Search currency…";

      selectedCode = allOptions.some((currency) => currency.code === value)
        ? value
        : allOptions.length > 0
          ? allOptions[0].code
          : "";

      if (isDisabled) {
        isQuerying = false;
        input.value = getSelectedLabel();
        closeList({ restore: false });
        return;
      }

      if (isOpen) {
        // A background render (for example, a rate refresh finishing) must not
        // wipe out text the user is actively typing into an open combobox.
        if (isQuerying) {
          filteredOptions = filterCurrencies(input.value);
          activeIndex = filteredOptions.length > 0 ? 0 : -1;
        } else {
          input.value = getSelectedLabel();
          filteredOptions = allOptions.slice();
          const selectedIndex = filteredOptions.findIndex((currency) => currency.code === selectedCode);
          activeIndex = selectedIndex >= 0 ? selectedIndex : filteredOptions.length > 0 ? 0 : -1;
        }
        renderList();
      } else {
        isQuerying = false;
        input.value = getSelectedLabel();
      }
    }

    return {
      getValue: () => selectedCode,
      setOptions,
      close: () => closeList({ restore: true }),
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Rendering                                                                */
  /* ------------------------------------------------------------------------ */

  function announce(message) {
    if (!elements.statusAnnouncer) return;
    elements.statusAnnouncer.textContent = "";
    global.requestAnimationFrame(() => {
      elements.statusAnnouncer.textContent = message;
    });
  }

  function setFetchError(message, tone = "error") {
    if (!message) {
      elements.fetchError.hidden = true;
      elements.fetchErrorText.textContent = "";
      elements.fetchError.removeAttribute("data-tone");
    } else {
      elements.fetchError.dataset.tone = tone === "warning" ? "warning" : "error";
      elements.fetchErrorText.textContent = message;
      elements.fetchError.hidden = false;
    }
  }

  function renderSelects() {
    elements.providerSelect.value = state.provider;
    baseCombobox.setOptions(catalog.FIAT_CURRENCIES, state.baseCurrency);
    targetCombobox.setOptions(catalog.FIAT_CURRENCIES, state.targetCurrency);

    const availableForWatchlist = catalog.FIAT_CURRENCIES.filter(
      (currency) => currency.code !== state.baseCurrency && !state.watchlist.includes(currency.code)
    );

    if (availableForWatchlist.length === 0) {
      watchlistCombobox.setOptions([], "", {
        disabled: true,
        placeholder: "All fiat currencies added",
      });
      elements.watchlistAddBtn.disabled = true;
    } else {
      const current = watchlistCombobox.getValue();
      const selected = availableForWatchlist.some((currency) => currency.code === current)
        ? current
        : availableForWatchlist[0].code;
      watchlistCombobox.setOptions(availableForWatchlist, selected, {
        placeholder: "Search currency to add…",
      });
      elements.watchlistAddBtn.disabled = false;
    }
  }

  function setStatusBadge(status, label) {
    if (!elements.rateStatusBadge) return;
    elements.rateStatusBadge.dataset.state = status;
    elements.rateStatusBadgeText.textContent = label;
  }

  function renderRateMeta() {
    const offline = isOffline();

    if (state.isLoading) {
      setStatusBadge("loading", "Updating");
      elements.rateStatusText.textContent = `Fetching live ${state.baseCurrency} rates…`;
      elements.rateUpdatedTime.hidden = true;
      return;
    }

    if (!state.updatedAt) {
      setStatusBadge(offline ? "offline" : "unavailable", offline ? "Offline" : "Unavailable");
      elements.rateStatusText.textContent = offline
        ? "Offline — no cached rates"
        : "Live rates unavailable";
      elements.rateUpdatedTime.hidden = true;
      return;
    }

    if (offline) {
      setStatusBadge("offline", "Offline · Cached");
    } else if (state.isCached) {
      setStatusBadge("cached", "Cached");
    } else {
      setStatusBadge("live", "Live");
    }

    const updatedDate = new Date(state.updatedAt);
    const formattedDate = new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(updatedDate);

    const cacheLabel = state.isCached || offline ? " (cached)" : "";
    elements.rateStatusText.textContent = `${state.source}${cacheLabel} · Last updated `;
    elements.rateUpdatedTime.dateTime = updatedDate.toISOString();
    elements.rateUpdatedTime.textContent = formattedDate;
    elements.rateUpdatedTime.hidden = false;
  }

  function renderConverter() {
    const baseInfo = catalog.getCurrency(state.baseCurrency);
    elements.baseSymbol.textContent = baseInfo ? baseInfo.symbol : state.baseCurrency;

    const rate = state.rates[state.targetCurrency];
    const formattedInputAmount = catalog.formatAmount(state.amount, state.baseCurrency);

    elements.watchlistBaseSummary.textContent = `${formattedInputAmount} ${state.baseCurrency}`;

    const converted = typeof rate === "number" && Number.isFinite(rate) && rate > 0 ? state.amount * rate : NaN;
    if (Number.isFinite(converted)) {
      const formattedConverted = catalog.formatAmount(converted, state.targetCurrency);
      elements.conversionEquation.textContent =
        `${formattedInputAmount} ${state.baseCurrency} = ${formattedConverted} ${state.targetCurrency}`;
      elements.unitRateForward.textContent =
        `1 ${state.baseCurrency} = ${catalog.formatRate(rate)} ${state.targetCurrency}`;
      elements.unitRateInverse.textContent =
        `1 ${state.targetCurrency} = ${catalog.formatRate(1 / rate)} ${state.baseCurrency}`;
    } else {
      elements.conversionEquation.textContent =
        `${formattedInputAmount} ${state.baseCurrency} = — ${state.targetCurrency}`;
      elements.unitRateForward.textContent = `1 ${state.baseCurrency} = — ${state.targetCurrency}`;
      elements.unitRateInverse.textContent = `1 ${state.targetCurrency} = — ${state.baseCurrency}`;
    }
  }

  function createWatchlistCard(code) {
    const currency = catalog.getCurrency(code);
    if (!currency) return null;

    const rate = state.rates[code];
    const hasRate = typeof rate === "number" && Number.isFinite(rate) && rate > 0;
    const converted = hasRate ? state.amount * rate : NaN;
    const convertedText = Number.isFinite(converted)
      ? `${catalog.formatAmount(converted, code)} ${code}`
      : hasRate
        ? "Amount too large"
        : "Unavailable in feed";
    const unitRateText = hasRate
      ? `1 ${state.baseCurrency} = ${catalog.formatRate(rate)} ${code}`
      : `${code} not provided by ${state.source || "feed"}`;

    const li = document.createElement("li");
    li.className = "watchlist-item";
    li.dataset.currency = code;

    const top = document.createElement("div");
    top.className = "watchlist-item-top";

    const meta = document.createElement("div");
    meta.className = "watchlist-currency-meta";

    const flag = document.createElement("span");
    flag.className = "currency-flag";
    flag.setAttribute("aria-hidden", "true");
    flag.textContent = currency.flag;

    const nameBlock = document.createElement("div");
    const codeEl = document.createElement("div");
    codeEl.className = "currency-code";
    codeEl.textContent = currency.code;

    const nameEl = document.createElement("div");
    nameEl.className = "currency-name";
    nameEl.textContent = currency.name;

    nameBlock.append(codeEl, nameEl);
    meta.append(flag, nameBlock);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn btn-ghost-danger";
    removeBtn.dataset.action = "remove";
    removeBtn.dataset.currency = code;
    removeBtn.setAttribute("aria-label", `Remove ${code} from watchlist`);
    removeBtn.textContent = "✕";

    top.append(meta, removeBtn);

    const values = document.createElement("div");
    values.className = "watchlist-item-values";

    const convertedEl = document.createElement("div");
    convertedEl.className = "watchlist-converted";
    convertedEl.textContent = convertedText;

    const rateEl = document.createElement("div");
    rateEl.className = "watchlist-rate";
    rateEl.textContent = unitRateText;

    values.append(convertedEl, rateEl);

    const actions = document.createElement("div");
    actions.className = "watchlist-item-actions";

    const isActiveTarget = code === state.targetCurrency;
    const useTargetBtn = document.createElement("button");
    useTargetBtn.type = "button";
    useTargetBtn.className = "btn-use-target";
    useTargetBtn.dataset.action = "set-target";
    useTargetBtn.dataset.currency = code;
    // Accessible name starts with the visible label (WCAG 2.5.3 Label in Name).
    useTargetBtn.setAttribute(
      "aria-label",
      isActiveTarget ? `Active target: ${code}` : `Set as target: ${code}`
    );
    useTargetBtn.textContent = isActiveTarget ? "Active target" : "Set as target";
    useTargetBtn.disabled = isActiveTarget;

    actions.appendChild(useTargetBtn);
    li.append(top, values, actions);
    return li;
  }

  function renderWatchlist() {
    const visibleTargets = state.watchlist.filter((code) => code !== state.baseCurrency);
    const fragment = document.createDocumentFragment();

    for (const code of visibleTargets) {
      const card = createWatchlistCard(code);
      if (card) fragment.appendChild(card);
    }

    elements.watchlistList.replaceChildren(fragment);
    elements.watchlistEmpty.hidden = visibleTargets.length > 0;
  }

  function renderAll() {
    renderSelects();
    renderRateMeta();
    renderConverter();
    renderWatchlist();
  }

  /* ------------------------------------------------------------------------ */
  /* Event handlers                                                           */
  /* ------------------------------------------------------------------------ */

  function parseAmountInput(rawValue) {
    const normalized = rawValue.trim().replaceAll(/\s+/g, "");
    if (normalized === "") {
      return { valid: true, empty: true, value: 0 };
    }

    let numeric = null;
    if (/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
      // Plain decimal using a dot: "250.50", "100", ".5".
      numeric = normalized;
    } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(normalized)) {
      // Strictly grouped thousands: "1,000" or "1,250,000.75".
      numeric = normalized.replaceAll(",", "");
    } else if (/^\d+,\d{1,2}$/.test(normalized)) {
      // Decimal comma for visitors who type "12,50".
      numeric = normalized.replace(",", ".");
    }

    if (numeric === null) {
      return { valid: false, empty: false, value: state.amount };
    }
    const parsed = Number(numeric);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > Number.MAX_SAFE_INTEGER) {
      return { valid: false, empty: false, value: state.amount };
    }
    return { valid: true, empty: false, value: parsed };
  }

  function showAmountError(message) {
    if (!message) {
      elements.amountError.hidden = true;
      elements.amountError.textContent = "";
      elements.amountInput.removeAttribute("aria-invalid");
    } else {
      elements.amountError.hidden = false;
      elements.amountError.textContent = message;
      elements.amountInput.setAttribute("aria-invalid", "true");
    }
  }

  function handleAmountInput() {
    const raw = elements.amountInput.value;
    state.rawAmount = raw;
    const parsed = parseAmountInput(raw);

    if (parsed.valid) {
      showAmountError("");
      state.amount = parsed.value;
      persistState();
      renderConverter();
      renderWatchlist();
    }
  }

  function handleAmountBlur() {
    const parsed = parseAmountInput(elements.amountInput.value);
    if (!parsed.valid) {
      showAmountError("Enter a valid non-negative number (for example, 100 or 250.50).");
      return;
    }

    showAmountError("");
    if (parsed.empty) {
      state.amount = 0;
      elements.amountInput.value = "0";
      state.rawAmount = "0";
      persistState();
      renderConverter();
      renderWatchlist();
    }
  }

  function handleProviderChange() {
    const nextProvider = elements.providerSelect.value;
    if (!VALID_PROVIDERS.has(nextProvider) || nextProvider === state.provider) return;

    state.provider = nextProvider;
    persistState();
    loadRates(state.baseCurrency, { forceRefresh: true });
  }

  function handleBaseCurrencyChange(nextBase) {
    if (!catalog.isFiatCurrency(nextBase) || nextBase === state.baseCurrency) return;

    const previousBase = state.baseCurrency;
    state.baseCurrency = nextBase;

    if (state.targetCurrency === nextBase) {
      state.targetCurrency = previousBase;
    }

    resetRatesForBase(state.baseCurrency);
    persistState();
    renderAll();
    loadRates(state.baseCurrency);
    loadHistory(state.baseCurrency, state.targetCurrency);
    announce(`Base currency changed to ${nextBase}.`);
  }

  function handleTargetCurrencyChange(nextTarget) {
    if (!catalog.isFiatCurrency(nextTarget) || nextTarget === state.targetCurrency) return;

    if (nextTarget === state.baseCurrency) {
      handleSwap();
      return;
    }

    state.targetCurrency = nextTarget;
    persistState();
    renderConverter();
    renderWatchlist();
    loadHistory(state.baseCurrency, state.targetCurrency);
    announce(`Target currency changed to ${nextTarget}.`);
  }

  function handleSwap() {
    const oldBase = state.baseCurrency;
    const oldTarget = state.targetCurrency;
    state.baseCurrency = oldTarget;
    state.targetCurrency = oldBase;

    resetRatesForBase(state.baseCurrency);
    persistState();
    renderAll();
    loadRates(state.baseCurrency);
    loadHistory(state.baseCurrency, state.targetCurrency);
    announce(`Swapped currencies: now converting from ${state.baseCurrency} to ${state.targetCurrency}.`);
  }

  function handleWatchlistAdd(event) {
    event.preventDefault();
    const code = watchlistCombobox.getValue();
    if (!catalog.isFiatCurrency(code) || code === state.baseCurrency || state.watchlist.includes(code)) {
      return;
    }

    state.watchlist.push(code);
    persistState();
    renderAll();
    announce(`Added ${code} to your watchlist.`);
  }

  function handleWatchlistClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    const code = button.dataset.currency;
    if (!code) return;

    if (action === "remove") {
      const removeButtons = Array.from(
        elements.watchlistList.querySelectorAll('button[data-action="remove"]')
      );
      const removedIndex = removeButtons.indexOf(button);
      state.watchlist = state.watchlist.filter((item) => item !== code);
      persistState();
      renderAll();

      const remainingButtons = elements.watchlistList.querySelectorAll('button[data-action="remove"]');
      const nextFocus =
        remainingButtons[Math.min(removedIndex, remainingButtons.length - 1)] ||
        elements.watchlistCombobox.querySelector(".combobox-input");
      if (nextFocus && typeof nextFocus.focus === "function") {
        nextFocus.focus();
      }
      announce(`Removed ${code} from your watchlist.`);
      return;
    }

    if (action === "set-target" && catalog.isFiatCurrency(code) && code !== state.baseCurrency) {
      state.targetCurrency = code;
      persistState();
      renderAll();
      loadHistory(state.baseCurrency, state.targetCurrency);
      const targetInput = elements.targetCombobox.querySelector(".combobox-input");
      if (targetInput && typeof targetInput.focus === "function") {
        targetInput.focus({ preventScroll: true });
      }
      announce(`Set target currency to ${code}.`);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Auto-refresh and connectivity                                            */
  /* ------------------------------------------------------------------------ */

  function syncAutoRefreshUI() {
    const enabled = state.autoRefresh;
    elements.autoRefreshToggle.setAttribute("aria-pressed", String(enabled));
    elements.autoRefreshToggle.classList.toggle("is-active", enabled);
    elements.autoRefreshLabel.textContent = enabled ? "Auto-refresh: On" : "Auto-refresh: Off";
  }

  function stopAutoRefreshTimer() {
    if (autoRefreshTimer !== null) {
      global.clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
  }

  function startAutoRefreshTimer() {
    stopAutoRefreshTimer();
    autoRefreshTimer = global.setInterval(maybeAutoRefresh, AUTO_REFRESH_TICK_MS);
  }

  function maybeAutoRefresh() {
    if (!state.autoRefresh || state.isLoading) return;
    if (document.visibilityState !== "visible") return;
    if (isOffline()) return;
    if (Date.now() - lastRateSyncAt < AUTO_REFRESH_INTERVAL_MS) return;
    loadRates(state.baseCurrency, { forceRefresh: true });
  }

  function handleAutoRefreshToggle() {
    state.autoRefresh = !state.autoRefresh;
    persistState();
    syncAutoRefreshUI();

    if (state.autoRefresh) {
      startAutoRefreshTimer();
      announce(
        `Auto-refresh enabled. Rates refresh every ${AUTO_REFRESH_INTERVAL_MS / 60000} minutes while this tab is visible.`
      );
      maybeAutoRefresh();
    } else {
      stopAutoRefreshTimer();
      announce("Auto-refresh disabled.");
    }
  }

  function handleOffline() {
    if (state.isLoading) {
      loadRates(state.baseCurrency, { forceRefresh: true });
      return;
    }

    const cached = readCachedRates(state.provider, state.baseCurrency);
    if (cached) {
      applyCachedState(state.baseCurrency, cached);
      lastRateSyncAt = cached.fetchedAt || lastRateSyncAt;
      setFetchError(
        `You're offline. Showing cached fiat rates for ${state.baseCurrency}. Reconnect to refresh.`,
        "warning"
      );
    } else if (state.updatedAt) {
      state.isCached = true;
      setFetchError(
        `You're offline. Showing the rates already loaded for ${state.baseCurrency}. Reconnect to refresh.`,
        "warning"
      );
    } else {
      setFetchError(
        "You're offline and no cached fiat rates are available yet. Connect to the internet, then select Retry."
      );
    }
    if (historyState.status === "loading" || historyState.status === "idle") {
      loadHistory(state.baseCurrency, state.targetCurrency);
    }
    renderAll();
  }

  function handleOnline() {
    if (state.isLoading) return;
    const shouldReload = !elements.fetchError.hidden || state.autoRefresh;
    if (shouldReload) {
      loadRates(state.baseCurrency, { forceRefresh: true, announceSuccess: true });
    } else {
      renderAll();
    }
    if (
      historyState.status === "error" ||
      (historyState.status === "ready" && historyState.notice)
    ) {
      loadHistory(state.baseCurrency, state.targetCurrency, { forceRefresh: true });
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Initialization                                                           */
  /* ------------------------------------------------------------------------ */

  function init() {
    loadSavedState();
    baseCombobox = createCurrencyCombobox(elements.baseCombobox, {
      onChange: handleBaseCurrencyChange,
    });
    targetCombobox = createCurrencyCombobox(elements.targetCombobox, {
      onChange: handleTargetCurrencyChange,
    });
    watchlistCombobox = createCurrencyCombobox(elements.watchlistCombobox);

    elements.amountInput.value = state.rawAmount;
    syncThemeUI();
    syncAutoRefreshUI();
    renderAll();
    loadRates(state.baseCurrency);
    loadHistory(state.baseCurrency, state.targetCurrency);
    if (state.autoRefresh) startAutoRefreshTimer();

    elements.themeToggle.addEventListener("click", handleThemeToggle);
    elements.refreshBtn.addEventListener("click", () =>
      loadRates(state.baseCurrency, { forceRefresh: true, announceSuccess: true })
    );
    elements.autoRefreshToggle.addEventListener("click", handleAutoRefreshToggle);
    elements.retryBtn.addEventListener("click", () => {
      announce("Retrying live rate update.");
      loadRates(state.baseCurrency, { forceRefresh: true, announceSuccess: true });
    });
    for (const button of elements.historyRangeBtns) {
      button.addEventListener("click", () => handleHistoryRangeSelect(Number(button.dataset.days)));
    }
    elements.historyChartWrap.addEventListener("click", (event) => {
      const retryBtn = event.target.closest('button[data-action="history-retry"]');
      if (!retryBtn) return;
      announce("Retrying historical rate update.");
      loadHistory(state.baseCurrency, state.targetCurrency, { forceRefresh: true });
    });
    elements.providerSelect.addEventListener("change", handleProviderChange);
    elements.converterForm.addEventListener("submit", (event) => event.preventDefault());
    elements.amountInput.addEventListener("input", handleAmountInput);
    elements.amountInput.addEventListener("blur", handleAmountBlur);
    elements.swapBtn.addEventListener("click", handleSwap);
    elements.watchlistForm.addEventListener("submit", handleWatchlistAdd);
    elements.watchlistList.addEventListener("click", handleWatchlistClick);

    global.addEventListener("online", handleOnline);
    global.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") maybeAutoRefresh();
    });

    global.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEYS.THEME) {
        syncThemeUI();
      }
    });

    darkMediaQuery.addEventListener("change", () => {
      syncThemeUI();
    });
  }

  init();
})(globalThis);
