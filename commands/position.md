# /position — Track Your Trades

Log trades you've made in Robinhood so the scanner can track your 20% profit target and alert you when to sell.

## Sub-commands

Users can say:
- `/position add AAPL stock 171.20 10` — I bought 10 shares of AAPL at $171.20
- `/position add BTC crypto 58400 0.1` — I bought 0.1 BTC at $58,400
- `/position list` — Show all open positions + live P&L
- `/position close AAPL 205` — Mark AAPL as sold at $205
- `/position delete <id>` — Remove a position (if entered by mistake)

## Behavior

### Adding a Position

1. Parse symbol, type (stock/crypto), buy price, quantity from user message
2. Run:
   ```bash
   npx tsx <skill-path>/scripts/store.ts add-position <SYMBOL> <type> <buyPrice> <quantity>
   ```
3. Confirm back to the user:
   ```
   ✅ Position logged
   AAPL — 10 shares @ $171.20
   Cost basis: $1,712.00
   🎯 Sell target: $205.44 (+20%) → ~$2,054.40
   🛡 Stop loss reminder: $154.08 (-10%)
   ```

### Listing Positions

1. Run:
   ```bash
   npx tsx <skill-path>/scripts/store.ts get-positions
   ```
2. For each open position, fetch the current price:
   ```bash
   npx tsx <skill-path>/scripts/scanner.ts check <SYMBOL> <type>
   ```
3. Display a table:
   ```
   Open Positions
   ──────────────────────────────────────────────────────────────
   ID      Symbol  Type    Qty    Buy Price  Current   P&L
   ──────────────────────────────────────────────────────────────
   a1b2c3  AAPL    STOCK   10     $171.20   $185.40   +8.3% 📈
   d4e5f6  BTC     CRYPTO  0.10   $58,400   $52,000   -11.0% 🔴
   ──────────────────────────────────────────────────────────────

   🔴 STOP LOSS WARNING: BTC is down 11% — consider cutting losses
   ```

### Closing a Position

1. Find position by symbol or ID
2. Ask for sell price if not provided
3. Run:
   ```bash
   npx tsx <skill-path>/scripts/store.ts close-position <id> <sellPrice>
   ```
4. Show P&L summary:
   ```
   ✅ Position closed
   AAPL — sold 10 shares @ $205.44
   Profit: +$343.40 (+20.0%) 🎉
   ```

## Notes

- Type must be exactly `stock` or `crypto` (lowercase)
- Always show the 20% target price and estimated dollar profit when adding
- If the user says "I bought X" without specifying quantity, ask for it
- Stop loss is informational only — remind the user, don't enforce it
- Closed positions are kept in history but not shown in `list` by default
