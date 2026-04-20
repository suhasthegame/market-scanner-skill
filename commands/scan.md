# /scan — Market Scanner

Scan the US stock market and top crypto for buy signals. Runs fresh data every time.

## Behavior

1. Tell the user the scan is starting (it takes ~60–90 seconds)
2. Run stock scan:
   ```bash
   npx tsx <skill-path>/scripts/scanner.ts scan-stocks
   ```
3. Run crypto scan in parallel:
   ```bash
   npx tsx <skill-path>/scripts/scanner.ts scan-crypto
   ```
4. Merge and sort all signals by score descending
5. Save the scan result:
   ```bash
   echo '<ScanResultJSON>' | npx tsx <skill-path>/scripts/store.ts save-scan
   ```
6. Load open positions to check for sell alerts:
   ```bash
   npx tsx <skill-path>/scripts/store.ts get-positions
   ```
7. Present the full market report (see format below)

## Report Format

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  MARKET SCAN — {timestamp}
  Scanned: {N} stocks + {M} crypto
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🔴 SELL ALERTS (positions at or above +20% target)
  ──────────────────────────────────────────────
  NVDA  |  Bought $480 → Now $590  |  +22.9%  ✅ TAKE PROFIT

⚡ STRONG BUY SIGNALS
  ──────────────────────────────────────────────
  AAPL   | STOCK | $171.20 | -3.1% today | Score: 78
    RSI 27 — strongly oversold
    Volume 3.2x avg — major spike
    Near 52-week low — potential value zone
    Target: $205.44 (+20%)

  BTC    | CRYPTO | $58,400 | -5.2% today | Score: 71
    RSI 29 — strongly oversold
    Above SMA50 — uptrend intact
    Volume 2.1x avg — spike
    Target: $70,080 (+20%)

📈 BUY SIGNALS
  ──────────────────────────────────────────────
  [Top 5 buy signals formatted same as above]

👀 WATCHING
  ──────────────────────────────────────────────
  [Top 3 watch signals — less detail]

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💡 To log a trade: /position add AAPL stock 171.20 10
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

## Sell Alert Logic

For each open position, compare current price (from this scan's signals, or re-fetch if not in scan) to `targetPrice`:
- If `currentPrice >= targetPrice` → 🔴 SELL ALERT
- If `currentPrice <= stopLoss` → 🟡 STOP LOSS WARNING (down 10%)
- Otherwise → show current P&L%

## Notes

- Show at most 3 strong buys, 5 buys, 3 watches to keep the report actionable
- Always sort by score descending within each tier
- If a symbol appears in both stock and crypto scans (unlikely but possible), deduplicate by keeping the higher score
- Remind the user at the end: these are signals, not financial advice — execute trades manually in Robinhood
- If the scan fails entirely (network issues), tell the user and suggest retrying
