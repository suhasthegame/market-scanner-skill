# /report — Signal History & Portfolio Summary

Show a summary of recent scan history and closed position performance.

## Behavior

1. Load all data:
   ```bash
   npx tsx <skill-path>/scripts/store.ts load
   ```
2. Display three sections:

### Section 1 — Last Scan Summary
Show top signals from the most recent scan (or say "No scans yet — run /scan first"):
```
Last scan: {timestamp} ({N} minutes ago)
Top signals: AAPL (strong_buy, 78), BTC (buy, 62), NVDA (buy, 55)
```

### Section 2 — Open Positions Summary
For each open position, show current status without re-fetching prices (use last scan data if available):
```
Open Positions: 3
  AAPL  +8.3%   (target +20% — halfway there)
  BTC   -11.0%  🔴 Near stop loss
  TSLA  +3.1%
```

### Section 3 — Closed Trade Performance
Show all closed positions sorted by close date:
```
Closed Trades
──────────────────────────────────────
NVDA   +22.1%  ✅  Closed 2025-01-10
AMZN   -9.8%   ❌  Closed 2025-01-05
──────────────────────────────────────
Win rate: 1/2 (50%)
Avg gain on winners: +22.1%
Avg loss on losers: -9.8%
```

## Notes

- If there are no closed trades yet, skip Section 3 and say "No closed trades yet"
- Keep this report concise — it's a quick summary, not a full scan
- Suggest running `/scan` if the last scan is more than 2 hours old
