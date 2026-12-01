import type { PortfolioAssetType, PortfolioRates } from '../types';
import { toEnglishDigits } from './jalali';
import { isRunningInAndroidApk } from './notifications';

const ALANCHAND_LIVE_QUERY =
  'c.usd,g.18ayar,g.abshodeh,g.sekkeh,g.bahar,g.nim,g.rob,g.sek,c.eur,c.aed,x.usdt';
const ALANCHAND_LIVE_URL = `https://alanchand.com/live?k=${ALANCHAND_LIVE_QUERY}`;
const ALANCHAND_HOME_URL = 'https://alanchand.com/';
const MESGHAL_TO_GRAM_RATIO = 4.3318;

export interface AlanchandLiveItem {
  s?: string;
  n?: number;
  d?: 'up' | 'down' | 'no_change' | string;
  p?: string;
  b?: string;
}

export interface AlanchandRatesResult {
  rates: PortfolioRates;
  mesghalToman: number;
  baharCoinToman?: number;
  eurToman?: number;
  usdtToman?: number;
  whenLabel: string;
  sourceUrl: string;
  changes: Partial<Record<PortfolioAssetType | 'mesghal', { pct: string; dir: string }>>;
}

function parseLocalizedNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.round(raw);
  }
  if (typeof raw === 'string') {
    const clean = toEnglishDigits(raw).replace(/[^0-9.]/g, '');
    const num = Number(clean);
    return Number.isFinite(num) ? Math.round(num) : 0;
  }
  return 0;
}

/**
 * Parses the official JSON payload from https://alanchand.com/live?k=...
 */
export function parseAlanchandLiveJson(rawText: string): AlanchandRatesResult | null {
  try {
    let data = JSON.parse(rawText);
    // Support allorigins /get wrapper { contents: "..." }
    if (data && typeof data.contents === 'string') {
      data = JSON.parse(data.contents);
    }
    if (!data || typeof data !== 'object' || !data.items) {
      return null;
    }

    const items = data.items as Record<string, AlanchandLiveItem>;
    const usd = parseLocalizedNumber(items['c.usd']?.n ?? items['c.usd']?.s);
    const gold18k = parseLocalizedNumber(items['g.18ayar']?.n ?? items['g.18ayar']?.s);
    const rawAbshodeh = parseLocalizedNumber(items['g.abshodeh']?.n ?? items['g.abshodeh']?.s);
    const coinEmami = parseLocalizedNumber(items['g.sekkeh']?.n ?? items['g.sekkeh']?.s);
    const coinBahar = parseLocalizedNumber(items['g.bahar']?.n ?? items['g.bahar']?.s);
    const coinHalf = parseLocalizedNumber(items['g.nim']?.n ?? items['g.nim']?.s);
    const coinQuarter = parseLocalizedNumber(items['g.rob']?.n ?? items['g.rob']?.s);
    const coinGram = parseLocalizedNumber(items['g.sek']?.n ?? items['g.sek']?.s);
    const eur = parseLocalizedNumber(items['c.eur']?.n ?? items['c.eur']?.s);
    const aed = parseLocalizedNumber(items['c.aed']?.n ?? items['c.aed']?.s);
    const usdt = parseLocalizedNumber(items['x.usdt']?.n ?? items['x.usdt']?.s);

    if (usd <= 0 || gold18k <= 0) {
      return null;
    }

    // On alanchand.com, g.abshodeh is 1 Mesghal (4.3318g) of 18K Melted Gold.
    // Convert Mesghal to 1 Gram of Melted Gold so per-gram portfolio math is 100% accurate.
    const mesghalToman =
      rawAbshodeh > gold18k * 2.5 ? rawAbshodeh : Math.round(gold18k * MESGHAL_TO_GRAM_RATIO);
    const goldMeltedGram =
      rawAbshodeh > gold18k * 2.5
        ? Math.round(rawAbshodeh / MESGHAL_TO_GRAM_RATIO)
        : rawAbshodeh > 0
        ? rawAbshodeh
        : gold18k;

    const changes: AlanchandRatesResult['changes'] = {};
    const mapKey: Array<[string, PortfolioAssetType | 'mesghal']> = [
      ['c.usd', 'usd'],
      ['c.eur', 'eur'],
      ['c.aed', 'aed'],
      ['g.18ayar', 'gold18k'],
      ['g.abshodeh', 'gold_melted'],
      ['g.abshodeh', 'mesghal'],
      ['g.sekkeh', 'coin_emami'],
      ['g.nim', 'coin_half'],
      ['g.rob', 'coin_quarter'],
      ['g.sek', 'coin_gram'],
    ];
    for (const [acKey, targetKey] of mapKey) {
      const it = items[acKey];
      if (it?.p) {
        changes[targetKey] = {
          pct: it.p,
          dir: it.d || 'no_change',
        };
      }
    }

    return {
      rates: {
        gold18k,
        gold_melted: goldMeltedGram,
        coin_emami: coinEmami > 0 ? coinEmami : coinBahar,
        coin_half: coinHalf,
        coin_quarter: coinQuarter,
        coin_gram: coinGram,
        usd,
        eur: eur > 0 ? eur : 325000,
        aed: aed > 0 ? aed : 82000,
      },
      mesghalToman,
      baharCoinToman: coinBahar > 0 ? coinBahar : undefined,
      eurToman: eur > 0 ? eur : undefined,
      usdtToman: usdt > 0 ? usdt : undefined,
      whenLabel: typeof data.when === 'string' && data.when ? data.when : 'بروزرسانی زنده از الان‌چند',
      sourceUrl: 'https://alanchand.com',
      changes,
    };
  } catch {
    return null;
  }
}

/**
 * Fallback HTML parser for https://alanchand.com/ page (<script id="v4-data"> or data-live="...")
 */
export function parseAlanchandHtml(htmlText: string): AlanchandRatesResult | null {
  try {
    let html = htmlText;
    if (html.trim().startsWith('{')) {
      try {
        const wrapped = JSON.parse(html);
        if (typeof wrapped.contents === 'string') {
          html = wrapped.contents;
        }
      } catch {
        // Ignore
      }
    }

    const priceMap: Record<string, number> = {};

    // 1. Try parsing <script type="application/json" id="v4-data">
    const v4Match = html.match(/<script[^>]*id=["']v4-data["'][^>]*>([\s\S]*?)<\/script>/i);
    if (v4Match?.[1]) {
      try {
        const v4Json = JSON.parse(v4Match[1]);
        if (Array.isArray(v4Json.cv)) {
          for (const row of v4Json.cv) {
            if (Array.isArray(row) && typeof row[0] === 'string') {
              const val = parseLocalizedNumber(row[2]);
              if (val > 0) priceMap[row[0]] = val;
            }
          }
        }
        if (typeof v4Json.g18 === 'number' && v4Json.g18 > 0) {
          priceMap['g.18ayar'] = Math.round(v4Json.g18);
        }
      } catch {
        // Fall through to regex extraction
      }
    }

    // 2. Also scan data-live="..." elements
    const liveRegex = /data-live=["']([^"']+)["'][^>]*>([^<]+)</gi;
    let match: RegExpExecArray | null;
    while ((match = liveRegex.exec(html)) !== null) {
      const key = match[1];
      const val = parseLocalizedNumber(match[2]);
      if (key && val > 0 && !priceMap[key]) {
        priceMap[key] = val;
      }
    }

    const usd = priceMap['c.usd'] || 0;
    const gold18k = priceMap['g.18ayar'] || 0;
    if (usd <= 0 || gold18k <= 0) {
      return null;
    }

    const rawAbshodeh = priceMap['g.abshodeh'] || 0;
    const mesghalToman =
      rawAbshodeh > gold18k * 2.5 ? rawAbshodeh : Math.round(gold18k * MESGHAL_TO_GRAM_RATIO);
    const goldMeltedGram =
      rawAbshodeh > gold18k * 2.5
        ? Math.round(rawAbshodeh / MESGHAL_TO_GRAM_RATIO)
        : rawAbshodeh > 0
        ? rawAbshodeh
        : gold18k;

    return {
      rates: {
        gold18k,
        gold_melted: goldMeltedGram,
        coin_emami: priceMap['g.sekkeh'] || priceMap['g.bahar'] || 265000000,
        coin_half: priceMap['g.nim'] || 141000000,
        coin_quarter: priceMap['g.rob'] || 75500000,
        coin_gram: priceMap['g.sek'] || 38000000,
        usd,
        eur: priceMap['c.eur'] || 325000,
        aed: priceMap['c.aed'] || 82000,
      },
      mesghalToman,
      baharCoinToman: priceMap['g.bahar'],
      eurToman: priceMap['c.eur'],
      usdtToman: priceMap['x.usdt'],
      whenLabel: 'دریافت مستقیم از alanchand.com',
      sourceUrl: 'https://alanchand.com',
      changes: {},
    };
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return '';
    return await response.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches live gold, coin, and USD rates from https://alanchand.com/
 * Works seamlessly across:
 * 1. Android Native APK (via shouldInterceptRequest & AndroidBridge)
 * 2. Web Dev / AI Studio Server (via /api/alanchand-live proxy)
 * 3. Static Hosted PWA (via CORS-safe relays to alanchand.com)
 */
export async function fetchLiveRatesFromAlanchand(): Promise<AlanchandRatesResult | null> {
  // 1. Try same-origin /api/alanchand-live (intercepted by Vite server in Web OR MainActivity in Android APK)
  const localApiText = await fetchWithTimeout(`./api/alanchand-live?_=${Date.now()}`, 5500);
  if (localApiText) {
    const parsed = parseAlanchandLiveJson(localApiText);
    if (parsed) return parsed;
  }

  // 2. If inside Android APK, also try direct JavascriptInterface bridge
  if (isRunningInAndroidApk() && window.AndroidBridge?.fetchAlanchandLive) {
    try {
      const bridgeText = window.AndroidBridge.fetchAlanchandLive();
      if (bridgeText) {
        const parsed = parseAlanchandLiveJson(bridgeText);
        if (parsed) return parsed;
      }
    } catch {
      // Fall through
    }
  }

  // 3. Try direct fetch to alanchand.com/live + public CORS relays for static PWA hosting
  const liveCandidates = [
    `${ALANCHAND_LIVE_URL}&_=${Date.now()}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(ALANCHAND_LIVE_URL)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(ALANCHAND_LIVE_URL)}`,
    `https://api.allorigins.win/get?url=${encodeURIComponent(ALANCHAND_LIVE_URL)}`,
  ];

  for (const candidateUrl of liveCandidates) {
    const text = await fetchWithTimeout(candidateUrl, 6000);
    if (text) {
      const parsed = parseAlanchandLiveJson(text);
      if (parsed) return parsed;
    }
  }

  // 4. Fallback: fetch alanchand.com homepage HTML and parse <script id="v4-data">
  const htmlCandidates = [
    `./api/alanchand-html?_=${Date.now()}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(ALANCHAND_HOME_URL)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(ALANCHAND_HOME_URL)}`,
  ];

  for (const htmlUrl of htmlCandidates) {
    const html = await fetchWithTimeout(htmlUrl, 6500);
    if (html) {
      const parsed = parseAlanchandHtml(html);
      if (parsed) return parsed;
    }
  }

  return null;
}
