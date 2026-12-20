/**
 * Strict ISO 4217 government-issued circulating fiat currency allowlist.
 *
 * Policy:
 * - ALLOWS only active, sovereign/central-bank-issued ISO 4217 circulating fiat currencies.
 * - EXCLUDES all cryptocurrencies & stablecoins (e.g., BTC, ETH, SOL, USDT, USDC),
 *   NFTs/digital collectibles, precious metals (XAU, XAG, XPT, XPD),
 *   special/synthetic units of account (XDR, CLF, XTS, XXX, XSU, XUA),
 *   offshore/unofficial territory codes (CNH, FOK, GGP, IMP, JEP, KID, TVD),
 *   and retired currencies (HRK, SLL, ZWL, ANG).
 */
(function (global) {
  "use strict";

  /** @type {ReadonlyArray<{code: string, name: string, symbol: string, flag: string, decimals: number}>} */
  const FIAT_CURRENCIES = Object.freeze([
    // Major global reserve & G10 currencies
    { code: "USD", name: "US Dollar", symbol: "$", flag: "🇺🇸", decimals: 2 },
    { code: "EUR", name: "Euro", symbol: "€", flag: "🇪🇺", decimals: 2 },
    { code: "GBP", name: "British Pound", symbol: "£", flag: "🇬🇧", decimals: 2 },
    { code: "JPY", name: "Japanese Yen", symbol: "¥", flag: "🇯🇵", decimals: 0 },
    { code: "CHF", name: "Swiss Franc", symbol: "CHF", flag: "🇨🇭", decimals: 2 },
    { code: "CAD", name: "Canadian Dollar", symbol: "CA$", flag: "🇨🇦", decimals: 2 },
    { code: "AUD", name: "Australian Dollar", symbol: "A$", flag: "🇦🇺", decimals: 2 },
    { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$", flag: "🇳🇿", decimals: 2 },
    { code: "CNY", name: "Chinese Yuan", symbol: "¥", flag: "🇨🇳", decimals: 2 },
    { code: "HKD", name: "Hong Kong Dollar", symbol: "HK$", flag: "🇭🇰", decimals: 2 },
    { code: "SGD", name: "Singapore Dollar", symbol: "S$", flag: "🇸🇬", decimals: 2 },
    { code: "INR", name: "Indian Rupee", symbol: "₹", flag: "🇮🇳", decimals: 2 },

    // Active ISO 4217 fiat currencies (alphabetical)
    { code: "AED", name: "UAE Dirham", symbol: "د.إ", flag: "🇦🇪", decimals: 2 },
    { code: "AFN", name: "Afghan Afghani", symbol: "؋", flag: "🇦🇫", decimals: 2 },
    { code: "ALL", name: "Albanian Lek", symbol: "L", flag: "🇦🇱", decimals: 2 },
    { code: "AMD", name: "Armenian Dram", symbol: "֏", flag: "🇦🇲", decimals: 2 },
    { code: "AOA", name: "Angolan Kwanza", symbol: "Kz", flag: "🇦🇴", decimals: 2 },
    { code: "ARS", name: "Argentine Peso", symbol: "ARS", flag: "🇦🇷", decimals: 2 },
    { code: "AWG", name: "Aruban Florin", symbol: "ƒ", flag: "🇦🇼", decimals: 2 },
    { code: "AZN", name: "Azerbaijani Manat", symbol: "₼", flag: "🇦🇿", decimals: 2 },
    { code: "BAM", name: "Bosnia-Herzegovina Convertible Mark", symbol: "KM", flag: "🇧🇦", decimals: 2 },
    { code: "BBD", name: "Barbadian Dollar", symbol: "Bds$", flag: "🇧🇧", decimals: 2 },
    { code: "BDT", name: "Bangladeshi Taka", symbol: "৳", flag: "🇧🇩", decimals: 2 },
    { code: "BGN", name: "Bulgarian Lev", symbol: "лв", flag: "🇧🇬", decimals: 2 },
    { code: "BHD", name: "Bahraini Dinar", symbol: "BD", flag: "🇧🇭", decimals: 3 },
    { code: "BIF", name: "Burundian Franc", symbol: "FBu", flag: "🇧🇮", decimals: 0 },
    { code: "BMD", name: "Bermudian Dollar", symbol: "BD$", flag: "🇧🇲", decimals: 2 },
    { code: "BND", name: "Brunei Dollar", symbol: "B$", flag: "🇧🇳", decimals: 2 },
    { code: "BOB", name: "Bolivian Boliviano", symbol: "Bs.", flag: "🇧🇴", decimals: 2 },
    { code: "BRL", name: "Brazilian Real", symbol: "R$", flag: "🇧🇷", decimals: 2 },
    { code: "BSD", name: "Bahamian Dollar", symbol: "B$", flag: "🇧🇸", decimals: 2 },
    { code: "BTN", name: "Bhutanese Ngultrum", symbol: "Nu.", flag: "🇧🇹", decimals: 2 },
    { code: "BWP", name: "Botswanan Pula", symbol: "P", flag: "🇧🇼", decimals: 2 },
    { code: "BYN", name: "Belarusian Ruble", symbol: "Br", flag: "🇧🇾", decimals: 2 },
    { code: "BZD", name: "Belize Dollar", symbol: "BZ$", flag: "🇧🇿", decimals: 2 },
    { code: "CDF", name: "Congolese Franc", symbol: "FC", flag: "🇨🇩", decimals: 2 },
    { code: "CLP", name: "Chilean Peso", symbol: "CLP", flag: "🇨🇱", decimals: 0 },
    { code: "COP", name: "Colombian Peso", symbol: "COP", flag: "🇨🇴", decimals: 2 },
    { code: "CRC", name: "Costa Rican Colón", symbol: "₡", flag: "🇨🇷", decimals: 2 },
    { code: "CUP", name: "Cuban Peso", symbol: "₱", flag: "🇨🇺", decimals: 2 },
    { code: "CVE", name: "Cape Verdean Escudo", symbol: "Esc", flag: "🇨🇻", decimals: 2 },
    { code: "CZK", name: "Czech Koruna", symbol: "Kč", flag: "🇨🇿", decimals: 2 },
    { code: "DJF", name: "Djiboutian Franc", symbol: "Fdj", flag: "🇩🇯", decimals: 0 },
    { code: "DKK", name: "Danish Krone", symbol: "kr", flag: "🇩🇰", decimals: 2 },
    { code: "DOP", name: "Dominican Peso", symbol: "RD$", flag: "🇩🇴", decimals: 2 },
    { code: "DZD", name: "Algerian Dinar", symbol: "DA", flag: "🇩🇿", decimals: 2 },
    { code: "EGP", name: "Egyptian Pound", symbol: "E£", flag: "🇪🇬", decimals: 2 },
    { code: "ERN", name: "Eritrean Nakfa", symbol: "Nfk", flag: "🇪🇷", decimals: 2 },
    { code: "ETB", name: "Ethiopian Birr", symbol: "Br", flag: "🇪🇹", decimals: 2 },
    { code: "FJD", name: "Fijian Dollar", symbol: "FJ$", flag: "🇫🇯", decimals: 2 },
    { code: "FKP", name: "Falkland Islands Pound", symbol: "£", flag: "🇫🇰", decimals: 2 },
    { code: "GEL", name: "Georgian Lari", symbol: "₾", flag: "🇬🇪", decimals: 2 },
    { code: "GHS", name: "Ghanaian Cedi", symbol: "₵", flag: "🇬🇭", decimals: 2 },
    { code: "GIP", name: "Gibraltar Pound", symbol: "£", flag: "🇬🇮", decimals: 2 },
    { code: "GMD", name: "Gambian Dalasi", symbol: "D", flag: "🇬🇲", decimals: 2 },
    { code: "GNF", name: "Guinean Franc", symbol: "FG", flag: "🇬🇳", decimals: 0 },
    { code: "GTQ", name: "Guatemalan Quetzal", symbol: "Q", flag: "🇬🇹", decimals: 2 },
    { code: "GYD", name: "Guyanese Dollar", symbol: "G$", flag: "🇬🇾", decimals: 2 },
    { code: "HNL", name: "Honduran Lempira", symbol: "L", flag: "🇭🇳", decimals: 2 },
    { code: "HTG", name: "Haitian Gourde", symbol: "G", flag: "🇭🇹", decimals: 2 },
    { code: "HUF", name: "Hungarian Forint", symbol: "Ft", flag: "🇭🇺", decimals: 0 },
    { code: "IDR", name: "Indonesian Rupiah", symbol: "Rp", flag: "🇮🇩", decimals: 0 },
    { code: "ILS", name: "Israeli New Shekel", symbol: "₪", flag: "🇮🇱", decimals: 2 },
    { code: "IQD", name: "Iraqi Dinar", symbol: "IQD", flag: "🇮🇶", decimals: 3 },
    { code: "IRR", name: "Iranian Rial", symbol: "IRR", flag: "🇮🇷", decimals: 2 },
    { code: "ISK", name: "Icelandic Króna", symbol: "kr", flag: "🇮🇸", decimals: 0 },
    { code: "JMD", name: "Jamaican Dollar", symbol: "J$", flag: "🇯🇲", decimals: 2 },
    { code: "JOD", name: "Jordanian Dinar", symbol: "JD", flag: "🇯🇴", decimals: 3 },
    { code: "KES", name: "Kenyan Shilling", symbol: "KSh", flag: "🇰🇪", decimals: 2 },
    { code: "KGS", name: "Kyrgystani Som", symbol: "с", flag: "🇰🇬", decimals: 2 },
    { code: "KHR", name: "Cambodian Riel", symbol: "៛", flag: "🇰🇭", decimals: 2 },
    { code: "KMF", name: "Comorian Franc", symbol: "CF", flag: "🇰🇲", decimals: 0 },
    { code: "KRW", name: "South Korean Won", symbol: "₩", flag: "🇰🇷", decimals: 0 },
    { code: "KWD", name: "Kuwaiti Dinar", symbol: "د.ك", flag: "🇰🇼", decimals: 3 },
    { code: "KYD", name: "Cayman Islands Dollar", symbol: "CI$", flag: "🇰🇾", decimals: 2 },
    { code: "KZT", name: "Kazakhstani Tenge", symbol: "₸", flag: "🇰🇿", decimals: 2 },
    { code: "LAK", name: "Laotian Kip", symbol: "₭", flag: "🇱🇦", decimals: 2 },
    { code: "LBP", name: "Lebanese Pound", symbol: "L£", flag: "🇱🇧", decimals: 2 },
    { code: "LKR", name: "Sri Lankan Rupee", symbol: "Rs", flag: "🇱🇰", decimals: 2 },
    { code: "LRD", name: "Liberian Dollar", symbol: "L$", flag: "🇱🇷", decimals: 2 },
    { code: "LSL", name: "Lesotho Loti", symbol: "L", flag: "🇱🇸", decimals: 2 },
    { code: "LYD", name: "Libyan Dinar", symbol: "LD", flag: "🇱🇾", decimals: 3 },
    { code: "MAD", name: "Moroccan Dirham", symbol: "MAD", flag: "🇲🇦", decimals: 2 },
    { code: "MDL", name: "Moldovan Leu", symbol: "L", flag: "🇲🇩", decimals: 2 },
    { code: "MGA", name: "Malagasy Ariary", symbol: "Ar", flag: "🇲🇬", decimals: 2 },
    { code: "MKD", name: "Macedonian Denar", symbol: "ден", flag: "🇲🇰", decimals: 2 },
    { code: "MMK", name: "Myanmar Kyat", symbol: "K", flag: "🇲🇲", decimals: 2 },
    { code: "MNT", name: "Mongolian Tugrik", symbol: "₮", flag: "🇲🇳", decimals: 2 },
    { code: "MOP", name: "Macanese Pataca", symbol: "MOP$", flag: "🇲🇴", decimals: 2 },
    { code: "MRU", name: "Mauritanian Ouguiya", symbol: "UM", flag: "🇲🇷", decimals: 2 },
    { code: "MUR", name: "Mauritian Rupee", symbol: "₨", flag: "🇲🇺", decimals: 2 },
    { code: "MVR", name: "Maldivian Rufiyaa", symbol: "Rf", flag: "🇲🇻", decimals: 2 },
    { code: "MWK", name: "Malawian Kwacha", symbol: "MK", flag: "🇲🇼", decimals: 2 },
    { code: "MXN", name: "Mexican Peso", symbol: "MX$", flag: "🇲🇽", decimals: 2 },
    { code: "MYR", name: "Malaysian Ringgit", symbol: "RM", flag: "🇲🇾", decimals: 2 },
    { code: "MZN", name: "Mozambican Metical", symbol: "MT", flag: "🇲🇿", decimals: 2 },
    { code: "NAD", name: "Namibian Dollar", symbol: "N$", flag: "🇳🇦", decimals: 2 },
    { code: "NGN", name: "Nigerian Naira", symbol: "₦", flag: "🇳🇬", decimals: 2 },
    { code: "NIO", name: "Nicaraguan Córdoba", symbol: "C$", flag: "🇳🇮", decimals: 2 },
    { code: "NOK", name: "Norwegian Krone", symbol: "kr", flag: "🇳🇴", decimals: 2 },
    { code: "NPR", name: "Nepalese Rupee", symbol: "₨", flag: "🇳🇵", decimals: 2 },
    { code: "OMR", name: "Omani Rial", symbol: "OMR", flag: "🇴🇲", decimals: 3 },
    { code: "PAB", name: "Panamanian Balboa", symbol: "B/.", flag: "🇵🇦", decimals: 2 },
    { code: "PEN", name: "Peruvian Sol", symbol: "S/", flag: "🇵🇪", decimals: 2 },
    { code: "PGK", name: "Papua New Guinean Kina", symbol: "K", flag: "🇵🇬", decimals: 2 },
    { code: "PHP", name: "Philippine Peso", symbol: "₱", flag: "🇵🇭", decimals: 2 },
    { code: "PKR", name: "Pakistani Rupee", symbol: "₨", flag: "🇵🇰", decimals: 2 },
    { code: "PLN", name: "Polish Zloty", symbol: "zł", flag: "🇵🇱", decimals: 2 },
    { code: "PYG", name: "Paraguayan Guarani", symbol: "₲", flag: "🇵🇾", decimals: 0 },
    { code: "QAR", name: "Qatari Riyal", symbol: "ر.ق", flag: "🇶🇦", decimals: 2 },
    { code: "RON", name: "Romanian Leu", symbol: "lei", flag: "🇷🇴", decimals: 2 },
    { code: "RSD", name: "Serbian Dinar", symbol: "дин.", flag: "🇷🇸", decimals: 2 },
    { code: "RUB", name: "Russian Ruble", symbol: "₽", flag: "🇷🇺", decimals: 2 },
    { code: "RWF", name: "Rwandan Franc", symbol: "FRw", flag: "🇷🇼", decimals: 0 },
    { code: "SAR", name: "Saudi Riyal", symbol: "﷼", flag: "🇸🇦", decimals: 2 },
    { code: "SBD", name: "Solomon Islands Dollar", symbol: "SI$", flag: "🇸🇧", decimals: 2 },
    { code: "SCR", name: "Seychellois Rupee", symbol: "SR", flag: "🇸🇨", decimals: 2 },
    { code: "SDG", name: "Sudanese Pound", symbol: "SDG", flag: "🇸🇩", decimals: 2 },
    { code: "SEK", name: "Swedish Krona", symbol: "kr", flag: "🇸🇪", decimals: 2 },
    { code: "SHP", name: "Saint Helena Pound", symbol: "£", flag: "🇸🇭", decimals: 2 },
    { code: "SLE", name: "Sierra Leonean Leone", symbol: "Le", flag: "🇸🇱", decimals: 2 },
    { code: "SOS", name: "Somali Shilling", symbol: "Sh.so.", flag: "🇸🇴", decimals: 2 },
    { code: "SRD", name: "Surinamese Dollar", symbol: "SR$", flag: "🇸🇷", decimals: 2 },
    { code: "SSP", name: "South Sudanese Pound", symbol: "SSP", flag: "🇸🇸", decimals: 2 },
    { code: "STN", name: "São Tomé and Príncipe Dobra", symbol: "Db", flag: "🇸🇹", decimals: 2 },
    { code: "SYP", name: "Syrian Pound", symbol: "LS", flag: "🇸🇾", decimals: 2 },
    { code: "SZL", name: "Swazi Lilangeni", symbol: "E", flag: "🇸🇿", decimals: 2 },
    { code: "THB", name: "Thai Baht", symbol: "฿", flag: "🇹🇭", decimals: 2 },
    { code: "TJS", name: "Tajikistani Somoni", symbol: "SM", flag: "🇹🇯", decimals: 2 },
    { code: "TMT", name: "Turkmenistani Manat", symbol: "T", flag: "🇹🇲", decimals: 2 },
    { code: "TND", name: "Tunisian Dinar", symbol: "DT", flag: "🇹🇳", decimals: 3 },
    { code: "TOP", name: "Tongan Paʻanga", symbol: "T$", flag: "🇹🇴", decimals: 2 },
    { code: "TRY", name: "Turkish Lira", symbol: "₺", flag: "🇹🇷", decimals: 2 },
    { code: "TTD", name: "Trinidad and Tobago Dollar", symbol: "TT$", flag: "🇹🇹", decimals: 2 },
    { code: "TWD", name: "New Taiwan Dollar", symbol: "NT$", flag: "🇹🇼", decimals: 2 },
    { code: "TZS", name: "Tanzanian Shilling", symbol: "TSh", flag: "🇹🇿", decimals: 2 },
    { code: "UAH", name: "Ukrainian Hryvnia", symbol: "₴", flag: "🇺🇦", decimals: 2 },
    { code: "UGX", name: "Ugandan Shilling", symbol: "USh", flag: "🇺🇬", decimals: 0 },
    { code: "UYU", name: "Uruguayan Peso", symbol: "$U", flag: "🇺🇾", decimals: 2 },
    { code: "UZS", name: "Uzbekistani Som", symbol: "soʻm", flag: "🇺🇿", decimals: 2 },
    { code: "VES", name: "Venezuelan Bolívar Soberano", symbol: "Bs.S", flag: "🇻🇪", decimals: 2 },
    { code: "VND", name: "Vietnamese Dong", symbol: "₫", flag: "🇻🇳", decimals: 0 },
    { code: "VUV", name: "Vanuatu Vatu", symbol: "VT", flag: "🇻🇺", decimals: 0 },
    { code: "WST", name: "Samoan Tala", symbol: "WS$", flag: "🇼🇸", decimals: 2 },
    { code: "XAF", name: "Central African CFA Franc", symbol: "FCFA", flag: "🇨🇲", decimals: 0 },
    { code: "XCD", name: "East Caribbean Dollar", symbol: "EC$", flag: "🇦🇬", decimals: 2 },
    { code: "XCG", name: "Caribbean Guilder", symbol: "Cg", flag: "🇨🇼", decimals: 2 },
    { code: "XOF", name: "West African CFA Franc", symbol: "CFA", flag: "🇸🇳", decimals: 0 },
    { code: "XPF", name: "CFP Franc", symbol: "₣", flag: "🇵🇫", decimals: 0 },
    { code: "YER", name: "Yemeni Rial", symbol: "﷼", flag: "🇾🇪", decimals: 2 },
    { code: "ZAR", name: "South African Rand", symbol: "R", flag: "🇿🇦", decimals: 2 },
    { code: "ZMW", name: "Zambian Kwacha", symbol: "ZK", flag: "🇿🇲", decimals: 2 },
    { code: "ZWG", name: "Zimbabwe Gold", symbol: "ZiG", flag: "🇿🇼", decimals: 2 },
  ]);

  const CURRENCY_MAP = new Map(FIAT_CURRENCIES.map((currency) => [currency.code, currency]));
  const FIAT_ALLOWLIST = new Set(CURRENCY_MAP.keys());

  /**
   * Normalize a currency code to uppercase trimmed string.
   * @param {unknown} code
   */
  function normalizeCode(code) {
    return typeof code === "string" ? code.trim().toUpperCase() : "";
  }

  /**
   * Strict allowlist check: returns true only for ISO 4217 government-issued fiat currencies.
   * Rejects crypto, NFTs, precious metals (XAU/XAG/XPT/XPD), and non-fiat units.
   * @param {unknown} code
   */
  function isFiatCurrency(code) {
    const normalized = normalizeCode(code);
    return /^[A-Z]{3}$/.test(normalized) && FIAT_ALLOWLIST.has(normalized);
  }

  /**
   * Look up metadata for an allowlisted fiat currency code.
   * @param {unknown} code
   */
  function getCurrency(code) {
    const normalized = normalizeCode(code);
    return isFiatCurrency(normalized) ? CURRENCY_MAP.get(normalized) || null : null;
  }

  /**
   * Filter an arbitrary API rates dictionary strictly through the ISO 4217 fiat allowlist.
   * Drops any non-allowlisted ticker (crypto, metals, synthetic units) or invalid numeric value.
   * @param {unknown} rawRates
   * @param {string} baseCode
   * @returns {Record<string, number>}
   */
  function filterFiatRates(rawRates, baseCode) {
    const normalizedBase = normalizeCode(baseCode);
    if (!isFiatCurrency(normalizedBase)) {
      throw new Error(`Unsupported non-fiat base currency: ${String(baseCode)}`);
    }

    /** @type {Record<string, number>} */
    const filtered = Object.create(null);
    filtered[normalizedBase] = 1;

    if (!rawRates || typeof rawRates !== "object") {
      return filtered;
    }

    for (const [rawKey, rawValue] of Object.entries(rawRates)) {
      const code = normalizeCode(rawKey);
      if (!isFiatCurrency(code)) {
        continue;
      }
      if (typeof rawValue === "number" && Number.isFinite(rawValue) && rawValue > 0) {
        filtered[code] = rawValue;
      }
    }

    filtered[normalizedBase] = 1;
    return filtered;
  }

  /**
   * Format a monetary amount using Intl.NumberFormat with currency-appropriate decimals.
   * @param {number} amount
   * @param {string} code
   */
  function formatAmount(amount, code) {
    const currency = getCurrency(code);
    const decimals = currency ? currency.decimals : 2;
    const safeAmount = Number.isFinite(amount) ? amount : 0;

    try {
      return new Intl.NumberFormat(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(safeAmount);
    } catch {
      return safeAmount.toFixed(decimals);
    }
  }

  /**
   * Format an exchange rate using Intl.NumberFormat with adaptive precision.
   * @param {number} rate
   */
  function formatRate(rate) {
    if (!Number.isFinite(rate) || rate <= 0) {
      return "—";
    }

    let maxDecimals = 4;
    if (rate >= 100) {
      maxDecimals = 2;
    } else if (rate < 0.01) {
      maxDecimals = 6;
    }

    try {
      return new Intl.NumberFormat(undefined, {
        minimumFractionDigits: Math.min(2, maxDecimals),
        maximumFractionDigits: maxDecimals,
      }).format(rate);
    } catch {
      return rate.toFixed(maxDecimals);
    }
  }

  global.CurrencyCatalog = Object.freeze({
    FIAT_CURRENCIES,
    FIAT_ALLOWLIST,
    DEFAULT_BASE: "USD",
    DEFAULT_TARGET: "EUR",
    DEFAULT_WATCHLIST: Object.freeze(["EUR", "GBP", "JPY", "CAD", "CHF", "AUD"]),
    getCurrency,
    isFiatCurrency,
    filterFiatRates,
    formatAmount,
    formatRate,
  });
})(globalThis);
