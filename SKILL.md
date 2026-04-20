---
name: market-scanner
description: >
  Autonomous market scanner that explores US stocks and top crypto every hour.
  Generates buy signals using RSI, SMA, and volume analysis.
  Tracks your Robinhood positions and alerts you when they hit your 20% profit target.
---

# Market Scanner Skill

Scans ~500 US stocks + top 40 crypto every hour. Surfaces oversold, high-volume opportunities.
Tracks open positions and fires sell alerts at +20% profit.

## Architecture

- **Data**: `~/.market-scanner/data.json` (positions, scan history)
- **Scripts**: TypeScript CLI tools in `<skill-path>/scripts/`, run via `npx tsx`

## Scripts

### scanner.ts
- `scan-stocks` — Fetch Yahoo Finance screener universe + anchors, score each stock
- `scan-crypto` — Fetch Binance top-40 USDT pairs by volume, score each
- `check <symbol> <type>` — Score a single symbol (stock|crypto)

### store.ts
- `load` — Read all data JSON
- `save` — Write data JSON (from stdin)
- `add-position <symbol> <type> <buyPrice> <quantity>` — Log a trade
- `close-position <id> <sellPrice>` — Mark a position as sold
- `get-positions` — Get open positions JSON
- `save-scan` — Append scan result (from stdin) to history
- `get-last-scan` — Get most recent scan result

## Signal Scoring (0–100)

| Factor | Points |
|--------|--------|
| RSI < 30 (strongly oversold) | +35 |
| RSI 30–40 (oversold) | +20 |
| Volume > 3x average | +30 |
| Volume > 2x average | +20 |
| Volume > 1.5x average | +10 |
| Price in uptrend (above SMA20 & SMA50) | +20 |
| Down 2–8% today (dip buy) | +12 |
| Near 52-week low | +15 |
| Downtrend | -5 |
| Near 52-week high | -5 |

**Signal tiers:**
- `strong_buy` — score ≥ 65
- `buy` — score 38–64
- `watch` — score < 38

## Sell Logic

- **Take profit**: position current price ≥ `buyPrice × 1.20` → 🔴 SELL ALERT
- **Stop loss reminder**: position current price ≤ `buyPrice × 0.90` → 🟡 WARNING

## Commands

- `/scan` — Run full market scan and display ranked signals
- `/position` — Log trades, view open positions, close trades
- `/report` — View scan history and portfolio performance summary
