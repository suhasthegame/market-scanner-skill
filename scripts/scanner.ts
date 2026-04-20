#!/usr/bin/env node
/**
 * scanner.ts — market data fetching + signal generation
 * Scans S&P 500 stocks (via Yahoo Finance screeners) and top crypto (via Binance).
 * Calculates RSI(14), SMA(20/50), volume ratio, and scores each symbol.
 *
 * Commands:
 *   scan-stocks          Scan top US stocks, print Signal[] JSON
 *   scan-crypto          Scan top crypto, print Signal[] JSON
 *   check <sym> <type>   Check a single symbol (type: stock|crypto)
 */

interface DailyBar {
  close: number;
  volume: number;
}

interface Signal {
  symbol: string;
  type: 'stock' | 'crypto';
  signal: 'strong_buy' | 'buy' | 'watch';
  score: number;
  price: number;
  changePercent: number;
  rsi: number | null;
  sma20: number | null;
  sma50: number | null;
  volumeRatio: number | null;
  trend: 'uptrend' | 'downtrend' | 'sideways';
  targetPrice: number;
  reasons: string[];
}

// ─── Technical Indicators ────────────────────────────────────────────────────

function calcSMA(closes: number[], period: number): number | null {
  if (closes.length < period) return null;
  const slice = closes.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function calcRSI(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  const changes = closes.slice(1).map((c, i) => c - closes[i]);
  // Seed with simple average over first `period` changes
  let avgGain = 0;
  let avgLoss = 0;
  for (const c of changes.slice(0, period)) {
    if (c > 0) avgGain += c;
    else avgLoss += Math.abs(c);
  }
  avgGain /= period;
  avgLoss /= period;
  // Wilder smoothing for remaining changes
  for (const c of changes.slice(period)) {
    avgGain = (avgGain * (period - 1) + Math.max(0, c)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -c)) / period;
  }
  if (avgLoss === 0) return 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

function calcVolumeRatio(volumes: number[], currentVolume: number): number | null {
  if (volumes.length < 10) return null;
  const avg = volumes.slice(-20).reduce((a, b) => a + b, 0) / Math.min(volumes.length, 20);
  return avg > 0 ? currentVolume / avg : null;
}

function calcTrend(closes: number[], sma20: number | null, sma50: number | null): Signal['trend'] {
  const price = closes.at(-1) ?? 0;
  if (sma20 && sma50) {
    if (price > sma20 && sma20 > sma50) return 'uptrend';
    if (price < sma20 && sma20 < sma50) return 'downtrend';
  }
  return 'sideways';
}

// ─── Scoring ─────────────────────────────────────────────────────────────────

function scoreSignal(
  rsi: number | null,
  changePercent: number,
  volumeRatio: number | null,
  trend: Signal['trend'],
  weekHigh52: number,
  weekLow52: number,
  price: number
): { score: number; signal: Signal['signal']; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  // RSI — oversold is bullish
  if (rsi !== null) {
    if (rsi < 30) {
      score += 35;
      reasons.push(`RSI ${rsi.toFixed(0)} — strongly oversold`);
    } else if (rsi < 40) {
      score += 20;
      reasons.push(`RSI ${rsi.toFixed(0)} — oversold`);
    } else if (rsi < 50) {
      score += 8;
      reasons.push(`RSI ${rsi.toFixed(0)} — neutral, room to run`);
    }
  }

  // Volume spike — unusual activity = smart money moving in
  if (volumeRatio !== null) {
    if (volumeRatio > 3) {
      score += 30;
      reasons.push(`Volume ${volumeRatio.toFixed(1)}x avg — major spike`);
    } else if (volumeRatio > 2) {
      score += 20;
      reasons.push(`Volume ${volumeRatio.toFixed(1)}x avg — spike`);
    } else if (volumeRatio > 1.5) {
      score += 10;
      reasons.push(`Volume ${volumeRatio.toFixed(1)}x avg — elevated`);
    }
  }

  // Trend context
  if (trend === 'uptrend') {
    score += 20;
    reasons.push('Above SMA20 & SMA50 — uptrend intact');
  } else if (trend === 'sideways') {
    score += 5;
  } else {
    score -= 5; // downtrend penalty
  }

  // Dip buying: moderate pullback on an otherwise good setup
  if (changePercent <= -2 && changePercent >= -8) {
    score += 12;
    reasons.push(`Down ${Math.abs(changePercent).toFixed(1)}% today — dip opportunity`);
  }

  // Position within 52-week range — near lows = potential value
  if (weekHigh52 > 0 && weekLow52 > 0 && weekHigh52 !== weekLow52) {
    const rangePosition = (price - weekLow52) / (weekHigh52 - weekLow52);
    if (rangePosition < 0.25) {
      score += 15;
      reasons.push(`Near 52-week low — potential value zone`);
    } else if (rangePosition > 0.85) {
      score -= 5; // near highs, more risk
    }
  }

  let signal: Signal['signal'];
  if (score >= 65) signal = 'strong_buy';
  else if (score >= 38) signal = 'buy';
  else signal = 'watch';

  return { score, signal, reasons };
}

// ─── Yahoo Finance ────────────────────────────────────────────────────────────

async function fetchStockData(symbol: string): Promise<Signal | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=3mo`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) return null;
    const json = (await res.json()) as any;
    const result = json?.chart?.result?.[0];
    if (!result) return null;

    const meta = result.meta;
    const closes: number[] = (result.indicators?.quote?.[0]?.close ?? []).filter(
      (c: unknown) => typeof c === 'number' && !isNaN(c)
    );
    const volumes: number[] = (result.indicators?.quote?.[0]?.volume ?? []).filter(
      (v: unknown) => typeof v === 'number' && !isNaN(v)
    );

    if (closes.length < 15) return null;

    const price: number = meta.regularMarketPrice ?? closes.at(-1) ?? 0;
    const prevClose: number = meta.chartPreviousClose ?? meta.previousClose ?? closes.at(-2) ?? price;
    const changePercent = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
    const currentVolume: number = meta.regularMarketVolume ?? volumes.at(-1) ?? 0;

    const sma20 = calcSMA(closes, 20);
    const sma50 = calcSMA(closes, 50);
    const rsi = calcRSI(closes);
    const volumeRatio = calcVolumeRatio(volumes, currentVolume);
    const trend = calcTrend(closes, sma20, sma50);

    const { score, signal, reasons } = scoreSignal(
      rsi, changePercent, volumeRatio, trend,
      meta.fiftyTwoWeekHigh ?? 0, meta.fiftyTwoWeekLow ?? 0, price
    );

    return {
      symbol: symbol.toUpperCase(),
      type: 'stock',
      signal,
      score,
      price,
      changePercent,
      rsi: rsi ? parseFloat(rsi.toFixed(1)) : null,
      sma20: sma20 ? parseFloat(sma20.toFixed(2)) : null,
      sma50: sma50 ? parseFloat(sma50.toFixed(2)) : null,
      volumeRatio: volumeRatio ? parseFloat(volumeRatio.toFixed(2)) : null,
      trend,
      targetPrice: parseFloat((price * 1.20).toFixed(4)),
      reasons,
    };
  } catch {
    return null;
  }
}

async function getStockUniverse(): Promise<string[]> {
  const screeners = ['most_actives', 'day_gainers', 'day_losers', 'undervalued_growth_stocks'];
  const symbols = new Set<string>();

  await Promise.allSettled(
    screeners.map(async (scrId) => {
      try {
        const url = `https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=${scrId}&count=30`;
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        const json = (await res.json()) as any;
        const quotes = json?.finance?.result?.[0]?.quotes ?? [];
        for (const q of quotes) {
          if (q.symbol && !q.symbol.includes('-') && !q.symbol.includes('.')) {
            symbols.add(q.symbol);
          }
        }
      } catch {
        // skip failed screener
      }
    })
  );

  // Core blue-chip anchors always included
  const anchors = [
    'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'BRK-B',
    'JPM', 'V', 'UNH', 'XOM', 'WMT', 'JNJ', 'PG', 'MA', 'HD', 'CVX',
    'MRK', 'ABBV', 'COST', 'BAC', 'PEP', 'KO', 'AVGO', 'TMO', 'MCD',
    'CSCO', 'ACN', 'ABT', 'LIN', 'DHR', 'TXN', 'ADBE', 'CRM', 'NFLX',
    'AMD', 'INTC', 'QCOM', 'SPY', 'QQQ',
  ];
  for (const s of anchors) symbols.add(s);

  return Array.from(symbols);
}

// ─── CoinGecko / Crypto ───────────────────────────────────────────────────────
// Uses CoinGecko public API (no key required, 30 req/min free tier)

interface CoinGeckoMarket {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  price_change_percentage_24h: number;
  total_volume: number;
  high_24h: number;
  low_24h: number;
  market_cap: number;
}

async function fetchCryptoData(coin: CoinGeckoMarket): Promise<Signal | null> {
  try {
    // Fetch 90 days of daily closes for RSI/SMA
    const histRes = await fetch(
      `https://api.coingecko.com/api/v3/coins/${coin.id}/market_chart?vs_currency=usd&days=90&interval=daily`,
      { headers: { 'Accept': 'application/json' } }
    );

    let closes: number[] = [];
    let volumes: number[] = [];

    if (histRes.ok) {
      const hist = (await histRes.json()) as any;
      closes = (hist.prices ?? []).map(([, p]: [number, number]) => p).filter((p: number) => !isNaN(p));
      volumes = (hist.total_volumes ?? []).map(([, v]: [number, number]) => v).filter((v: number) => !isNaN(v));
    }

    const price = coin.current_price;
    const changePercent = coin.price_change_percentage_24h ?? 0;
    const currentVolume = coin.total_volume;

    const sma20 = calcSMA(closes, 20);
    const sma50 = calcSMA(closes, 50);
    const rsi = calcRSI(closes);
    const volumeRatio = calcVolumeRatio(volumes, currentVolume);
    const trend = calcTrend(closes, sma20, sma50);

    const { score, signal, reasons } = scoreSignal(
      rsi, changePercent, volumeRatio, trend, 0, 0, price
    );

    return {
      symbol: coin.symbol.toUpperCase(),
      type: 'crypto',
      signal,
      score,
      price,
      changePercent,
      rsi: rsi !== null ? parseFloat(rsi.toFixed(1)) : null,
      sma20: sma20 !== null ? parseFloat(sma20.toFixed(4)) : null,
      sma50: sma50 !== null ? parseFloat(sma50.toFixed(4)) : null,
      volumeRatio: volumeRatio !== null ? parseFloat(volumeRatio.toFixed(2)) : null,
      trend,
      targetPrice: parseFloat((price * 1.20).toFixed(6)),
      reasons,
    };
  } catch {
    return null;
  }
}

async function getCryptoUniverse(): Promise<CoinGeckoMarket[]> {
  try {
    const url =
      'https://api.coingecko.com/api/v3/coins/markets' +
      '?vs_currency=usd&order=volume_desc&per_page=40&page=1&sparkline=false';
    const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error(`CoinGecko status ${res.status}`);
    return (await res.json()) as CoinGeckoMarket[];
  } catch {
    return [];
  }
}

// ─── CLI Dispatch ─────────────────────────────────────────────────────────────

const cmd = process.argv[2];
const args = process.argv.slice(3);

async function scanStocks(): Promise<void> {
  const universe = await getStockUniverse();
  // Batch fetches with concurrency limit to avoid rate limiting
  const BATCH = 8;
  const results: Signal[] = [];
  for (let i = 0; i < universe.length; i += BATCH) {
    const batch = universe.slice(i, i + BATCH);
    const settled = await Promise.allSettled(batch.map(fetchStockData));
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) results.push(r.value);
    }
    if (i + BATCH < universe.length) await new Promise((r) => setTimeout(r, 300));
  }
  const sorted = results.sort((a, b) => b.score - a.score);
  console.log(JSON.stringify({ stocksScanned: universe.length, signals: sorted }));
}

async function scanCrypto(): Promise<void> {
  const universe = await getCryptoUniverse();
  if (universe.length === 0) {
    console.log(JSON.stringify({ cryptoScanned: 0, signals: [] }));
    return;
  }
  // CoinGecko free tier: 30 req/min. Fetch historical data with delay between batches.
  const BATCH = 5;
  const results: Signal[] = [];
  for (let i = 0; i < universe.length; i += BATCH) {
    const batch = universe.slice(i, i + BATCH);
    const settled = await Promise.allSettled(batch.map(fetchCryptoData));
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) results.push(r.value);
    }
    if (i + BATCH < universe.length) await new Promise((r) => setTimeout(r, 2100)); // ~28 req/min
  }
  const sorted = results.sort((a, b) => b.score - a.score);
  console.log(JSON.stringify({ cryptoScanned: universe.length, signals: sorted }));
}

(async () => {
  switch (cmd) {
    case 'scan-stocks':
      await scanStocks();
      break;
    case 'scan-crypto':
      await scanCrypto();
      break;
    case 'check': {
      const [sym, type] = args;
      if (type === 'crypto') {
        // For single crypto check, look it up by symbol via markets endpoint
        const markets = await getCryptoUniverse();
        const coin = markets.find((c) => c.symbol.toLowerCase() === sym.toLowerCase());
        const sig = coin ? await fetchCryptoData(coin) : null;
        console.log(JSON.stringify(sig));
      } else {
        const sig = await fetchStockData(sym);
        console.log(JSON.stringify(sig));
      }
      break;
    }
    default:
      console.error(JSON.stringify({ error: `Unknown command: ${cmd}` }));
      process.exit(1);
  }
})();
