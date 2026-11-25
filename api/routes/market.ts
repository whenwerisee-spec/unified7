import { Router } from 'express';

export const marketRouter = Router();

const COINBASE_EXCHANGE_API = 'https://api.exchange.coinbase.com';
const pairPattern = /^[A-Z0-9]{2,15}-[A-Z0-9]{2,15}$/;

async function providerGet(path: string) {
  const response = await fetch(`${COINBASE_EXCHANGE_API}${path}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'UNIFIED7/production-market-data' },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`Coinbase market-data API returned HTTP ${response.status}`);
  return response.json() as Promise<any>;
}

function validPair(value: string) {
  const pair = String(value || '').toUpperCase();
  if (!pairPattern.test(pair)) throw new Error('INVALID_MARKET_PAIR');
  return pair;
}

// Live spot prices from Coinbase Exchange public market data.
marketRouter.get('/prices', async (req, res) => {
  try {
    const supportedPairs = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'OP-USD', 'ARB-USD', 'POL-USD', 'USDC-USD'];
    const requestedPair = req.query.symbol ? validPair(String(req.query.symbol)) : null;
    const symbols = requestedPair ? [requestedPair] : supportedPairs;
    const settled = await Promise.allSettled(symbols.map(pair => providerGet(`/products/${pair}/ticker`).then(data => {
      const price = Number(data.price);
      if (!Number.isFinite(price) || price <= 0) throw new Error(`Invalid spot price for ${pair}`);
      return { symbol: pair.split('-')[0], pair, price, timestamp: data.time || null };
    })));
    const entries = settled.filter(item => item.status === 'fulfilled').map(item => (item as PromiseFulfilledResult<any>).value);
    if (!entries.length) throw new Error('Coinbase returned no valid spot quotes for the requested market.');
    return res.json({ success: true, source: 'Coinbase Exchange public API', timestamp: new Date().toISOString(), data: entries });
  } catch (error: any) {
    return res.status(503).json({ success: false, error: 'LIVE_MARKET_DATA_UNAVAILABLE', message: error?.message || 'Coinbase market data unavailable', data: [] });
  }
});

// Real Level-2 order book. No locally generated depth.
marketRouter.get('/orderbook/:pair', async (req, res) => {
  try {
    const pair = validPair(req.params.pair);
    const data = await providerGet(`/products/${pair}/book?level=2`);
    const toLevels = (rows: any[][]) => {
      let total = 0;
      return rows.map(row => {
        const price = Number(row[0]), size = Number(row[1]);
        if (!Number.isFinite(price) || !Number.isFinite(size) || price <= 0 || size < 0) throw new Error('Invalid provider order-book row');
        total += size;
        return { price, size, total: Number(total.toFixed(12)) };
      });
    };
    const bids = toLevels(data.bids || []);
    const asks = toLevels(data.asks || []);
    if (!bids.length || !asks.length) throw new Error('Provider returned an empty order book');
    const spread = asks[0].price - bids[0].price;
    return res.json({ success: true, source: 'Coinbase Exchange Level 2', data: { symbol: pair, bids, asks, spread, spreadPercent: spread / asks[0].price * 100, lastUpdated: Date.now(), sequence: data.sequence } });
  } catch (error: any) {
    return res.status(503).json({ success: false, error: 'LIVE_ORDER_BOOK_UNAVAILABLE', message: error?.message || 'Order book unavailable', data: null });
  }
});

// Actual provider trade tape, not random generated prints.
marketRouter.get('/trades/:pair', async (req, res) => {
  try {
    const pair = validPair(req.params.pair);
    const rows = await providerGet(`/products/${pair}/trades?limit=100`);
    const data = (Array.isArray(rows) ? rows : []).map((row: any) => ({
      id: String(row.trade_id), price: Number(row.price), size: Number(row.size),
      side: String(row.side).toUpperCase(), timestamp: new Date(row.time).getTime()
    }));
    if (!data.length || data.some((t: any) => !Number.isFinite(t.price) || !Number.isFinite(t.size) || !Number.isFinite(t.timestamp))) {
      throw new Error('Provider returned no valid trade records');
    }
    return res.json({ success: true, source: 'Coinbase Exchange public trades', data });
  } catch (error: any) {
    return res.status(503).json({ success: false, error: 'LIVE_TRADE_TAPE_UNAVAILABLE', message: error?.message || 'Trade tape unavailable', data: [] });
  }
});

// Historical OHLCV candles from the provider.
marketRouter.get('/candles/:pair', async (req, res) => {
  try {
    const pair = validPair(req.params.pair);
    const intervals: Record<string, number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21600, '1d': 86400 };
    const timeframe = String(req.query.timeframe || '1h');
    const granularity = intervals[timeframe];
    if (!granularity) return res.status(400).json({ success: false, error: 'UNSUPPORTED_CANDLE_TIMEFRAME', data: [] });
    const rows = await providerGet(`/products/${pair}/candles?granularity=${granularity}`);
    const data = (Array.isArray(rows) ? rows : []).map((row: any[]) => ({
      time: Number(row[0]) * 1000, low: Number(row[1]), high: Number(row[2]),
      open: Number(row[3]), close: Number(row[4]), volume: Number(row[5])
    })).reverse();
    if (!data.length || data.some((c: any) => ![c.time,c.low,c.high,c.open,c.close,c.volume].every(Number.isFinite))) {
      throw new Error('Provider returned no valid candle records');
    }
    return res.json({ success: true, source: 'Coinbase Exchange public candles', data });
  } catch (error: any) {
    return res.status(503).json({ success: false, error: 'LIVE_CANDLE_DATA_UNAVAILABLE', message: error?.message || 'Candle data unavailable', data: [] });
  }
});
