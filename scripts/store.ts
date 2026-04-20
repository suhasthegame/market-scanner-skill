#!/usr/bin/env node
/**
 * store.ts — local persistence for market scanner
 * Data lives at ~/.market-scanner/
 *
 * Commands:
 *   load              Print all data as JSON
 *   save              Read JSON from stdin and write to disk
 *   add-position      <symbol> <type> <buyPrice> <quantity>
 *   close-position    <id> <sellPrice>
 *   get-positions     Print open positions JSON
 *   save-scan         Read ScanResult JSON from stdin and append to history
 *   get-last-scan     Print the most recent scan result
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as readline from 'readline';
import * as crypto from 'crypto';

const DATA_DIR = path.join(os.homedir(), '.market-scanner');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

const MAX_SCAN_HISTORY = 48; // keep 48 hourly scans (~2 days)

export interface Position {
  id: string;
  symbol: string;
  type: 'stock' | 'crypto';
  buyPrice: number;
  quantity: number;
  boughtAt: string;
  targetPrice: number; // buyPrice * 1.20
  stopLoss: number;    // buyPrice * 0.90
  closed: boolean;
  closePrice?: number;
  closedAt?: string;
  pnlPercent?: number;
}

export interface Signal {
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

export interface ScanResult {
  timestamp: string;
  signals: Signal[];
  stocksScanned: number;
  cryptoScanned: number;
}

export interface MarketData {
  version: string;
  positions: Position[];
  scanHistory: ScanResult[];
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function defaultData(): MarketData {
  return { version: '1.0', positions: [], scanHistory: [] };
}

function load(): MarketData {
  ensureDir();
  if (!fs.existsSync(DATA_FILE)) return defaultData();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return defaultData();
  }
}

function save(data: MarketData) {
  ensureDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

async function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    let buf = '';
    const rl = readline.createInterface({ input: process.stdin });
    rl.on('line', (l) => (buf += l + '\n'));
    rl.on('close', () => resolve(buf.trim()));
  });
}

const cmd = process.argv[2];
const args = process.argv.slice(3);

(async () => {
  switch (cmd) {
    case 'load': {
      console.log(JSON.stringify(load(), null, 2));
      break;
    }

    case 'save': {
      const raw = await readStdin();
      save(JSON.parse(raw) as MarketData);
      console.log(JSON.stringify({ ok: true }));
      break;
    }

    case 'add-position': {
      const [symbol, type, buyPriceStr, quantityStr] = args;
      const buyPrice = parseFloat(buyPriceStr);
      const quantity = parseFloat(quantityStr);
      const data = load();
      const position: Position = {
        id: crypto.randomBytes(4).toString('hex'),
        symbol: symbol.toUpperCase(),
        type: type as 'stock' | 'crypto',
        buyPrice,
        quantity,
        boughtAt: new Date().toISOString(),
        targetPrice: parseFloat((buyPrice * 1.20).toFixed(4)),
        stopLoss: parseFloat((buyPrice * 0.90).toFixed(4)),
        closed: false,
      };
      data.positions.push(position);
      save(data);
      console.log(JSON.stringify({ ok: true, position }));
      break;
    }

    case 'close-position': {
      const [id, sellPriceStr] = args;
      const sellPrice = parseFloat(sellPriceStr);
      const data = load();
      const pos = data.positions.find((p) => p.id === id);
      if (!pos) {
        console.log(JSON.stringify({ ok: false, error: 'Position not found' }));
        break;
      }
      pos.closed = true;
      pos.closePrice = sellPrice;
      pos.closedAt = new Date().toISOString();
      pos.pnlPercent = ((sellPrice - pos.buyPrice) / pos.buyPrice) * 100;
      save(data);
      console.log(JSON.stringify({ ok: true, position: pos }));
      break;
    }

    case 'get-positions': {
      const data = load();
      console.log(JSON.stringify(data.positions.filter((p) => !p.closed), null, 2));
      break;
    }

    case 'save-scan': {
      const raw = await readStdin();
      const result = JSON.parse(raw) as ScanResult;
      const data = load();
      data.scanHistory.push(result);
      if (data.scanHistory.length > MAX_SCAN_HISTORY) {
        data.scanHistory = data.scanHistory.slice(-MAX_SCAN_HISTORY);
      }
      save(data);
      console.log(JSON.stringify({ ok: true }));
      break;
    }

    case 'get-last-scan': {
      const data = load();
      const last = data.scanHistory.at(-1) ?? null;
      console.log(JSON.stringify(last, null, 2));
      break;
    }

    default: {
      console.error(JSON.stringify({ error: `Unknown command: ${cmd}` }));
      process.exit(1);
    }
  }
})();
