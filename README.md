# Market Scanner — Claude Code Skill

Autonomous market scanner for US stocks and crypto. Finds oversold, high-volume opportunities using RSI, SMA, and volume analysis. Tracks your Robinhood positions and fires a sell alert the moment you hit +20%.

## What It Does

- **Every hour**: scans ~500 US stocks (S&P 500 + most active/trending) + top 40 crypto by volume
- **Scores each symbol** on RSI, volume spike, trend, 52-week position
- **Surfaces buy signals**: Strong Buy / Buy / Watch tiers with plain-English reasons
- **Tracks your positions**: log what you bought in Robinhood, get alerted at +20%

## Commands

| Command | Description |
|---------|-------------|
| `/scan` | Run a full market scan — shows buy signals + sell alerts for open positions |
| `/position add AAPL stock 171.20 10` | Log that you bought 10 shares of AAPL at $171.20 |
| `/position list` | Show open positions with live P&L |
| `/position close AAPL 205` | Mark AAPL as sold at $205 |
| `/report` | Summary of recent signals and closed trade performance |

## Installation

### Option 1 — From GitHub (recommended)

Push this folder to a GitHub repo, then:

```bash
npx @anthropic-ai/claude-code skills add https://github.com/YOUR_USERNAME/market-scanner-skill
```

### Option 2 — Local install

```bash
npx @anthropic-ai/claude-code skills add /path/to/market-scanner-skill
```

### First-time setup

Install script dependencies once:

```bash
cd ~/.claude/skills/market-scanner/scripts
npm install
```

## Setting Up Hourly Scans

To have the scanner run automatically every hour, add a cron job:

```bash
# Open crontab editor
crontab -e

# Add this line (scans every hour during market hours, Mon–Fri)
0 9-16 * * 1-5 claude -p "/scan" >> ~/market-scanner.log 2>&1

# Or scan every hour all day (crypto never sleeps)
0 * * * * claude -p "/scan" >> ~/market-scanner.log 2>&1
```

> **Note**: `claude` must be in your PATH. Test with `which claude` first.

## Signal Logic

### Buy Signals

| RSI | Meaning |
|-----|---------|
| < 30 | Strongly oversold — best opportunities |
| 30–40 | Oversold — good setups |
| 40–50 | Neutral — watch for confirmation |

Signals are strongest when RSI is oversold **AND** volume is spiking (smart money accumulating).

### Sell Signal

Every position has a hard **+20% target**. The scanner alerts you the moment it's hit. You then sell manually in Robinhood.

### Stop Loss

A **-10% stop loss reminder** is shown if a position drops below that level. This is informational — you decide whether to cut or hold.

## Data

All data stored locally at `~/.market-scanner/data.json`. Nothing leaves your machine.

## Disclaimer

This tool generates signals based on technical analysis. It is not financial advice. Always do your own research before trading. Past signals do not guarantee future results.
