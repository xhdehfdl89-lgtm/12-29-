import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SYMBOL_RE = /^[A-Z0-9]{2,24}$/;
const ALLOWED_INTERVALS = new Set([
  '1m',
  '3m',
  '5m',
  '15m',
  '30m',
  '1h',
  '2h',
  '4h',
  '6h',
  '8h',
  '12h',
  '1d',
  '3d',
  '1w',
  '1M',
]);

const ALLOWED_MARKETS = new Set(['auto', 'fapi', 'spot']);
const MAX_UPSTREAM_BYTES = 5_000_000;

const BINANCE_ENDPOINTS = {
  fapi: 'https://fapi.binance.com/fapi/v1/klines',
  spot: 'https://api.binance.com/api/v3/klines',
} as const;

interface CacheEntry {
  expiresAt: number;
  source: 'fapi' | 'spot';
  body: string;
}

const klineCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 250;

function getCached(key: string): CacheEntry | null {
  const entry = klineCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    klineCache.delete(key);
    return null;
  }
  // Refresh LRU order
  klineCache.delete(key);
  klineCache.set(key, entry);
  return entry;
}

function setCached(key: string, entry: CacheEntry): void {
  if (klineCache.has(key)) klineCache.delete(key);
  klineCache.set(key, entry);
  if (klineCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = klineCache.keys().next().value;
    if (oldestKey !== undefined) {
      klineCache.delete(oldestKey);
    }
  }
}

async function fetchBinanceKlines(
  source: 'fapi' | 'spot',
  params: URLSearchParams,
  timeoutMs = 5500,
): Promise<{ok: true; body: string; isEmpty: boolean} | {ok: false; status: number}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const upstreamUrl = `${BINANCE_ENDPOINTS[source]}?${params.toString()}`;
    const res = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TradingReviewWorkstation/1.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {ok: false, status: res.status};
    }
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_UPSTREAM_BYTES) {
      return {ok: false, status: 502};
    }
    const text = await res.text();
    if (text.length > MAX_UPSTREAM_BYTES) {
      return {ok: false, status: 502};
    }
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) {
      return {ok: false, status: 502};
    }
    return {ok: true, body: text, isEmpty: parsed.length === 0};
  } catch {
    return {ok: false, status: 502};
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.get('/api/klines', async (req: Request, res: Response) => {
    const rawSymbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim().toUpperCase() : '';
    const rawInterval = typeof req.query.interval === 'string' ? req.query.interval.trim() : '';
    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 1000;
    const rawEndTime =
      typeof req.query.endTime === 'string' && req.query.endTime.trim() !== ''
        ? Number(req.query.endTime)
        : null;
    const rawStartTime =
      typeof req.query.startTime === 'string' && req.query.startTime.trim() !== ''
        ? Number(req.query.startTime)
        : null;
    const rawMarket =
      typeof req.query.market === 'string' ? req.query.market.trim().toLowerCase() : 'auto';

    if (!SYMBOL_RE.test(rawSymbol)) {
      res.status(400).json({error: '유효하지 않은 종목 심볼입니다.'});
      return;
    }
    if (!ALLOWED_INTERVALS.has(rawInterval)) {
      res.status(400).json({error: '지원하지 않는 시간봉(interval)입니다.'});
      return;
    }
    if (!Number.isFinite(rawLimit) || rawLimit < 1) {
      res.status(400).json({error: '유효하지 않은 limit 값입니다.'});
      return;
    }
    if (rawEndTime !== null && (!Number.isFinite(rawEndTime) || rawEndTime < 0)) {
      res.status(400).json({error: '유효하지 않은 endTime 값입니다.'});
      return;
    }
    if (rawStartTime !== null && (!Number.isFinite(rawStartTime) || rawStartTime < 0)) {
      res.status(400).json({error: '유효하지 않은 startTime 값입니다.'});
      return;
    }
    if (rawStartTime !== null && rawEndTime !== null && rawStartTime > rawEndTime) {
      res.status(400).json({error: 'startTime은 endTime보다 클 수 없습니다.'});
      return;
    }
    if (!ALLOWED_MARKETS.has(rawMarket)) {
      res.status(400).json({error: '지원하지 않는 market 값입니다.'});
      return;
    }

    const limit = Math.min(1000, Math.max(1, Math.floor(rawLimit)));
    const search = new URLSearchParams({
      symbol: rawSymbol,
      interval: rawInterval,
      limit: String(limit),
    });
    if (rawEndTime !== null) search.set('endTime', String(Math.floor(rawEndTime)));
    if (rawStartTime !== null) search.set('startTime', String(Math.floor(rawStartTime)));

    const marketOrder: ('fapi' | 'spot')[] =
      rawMarket === 'spot'
        ? ['spot']
        : rawMarket === 'fapi'
          ? ['fapi']
          : ['fapi', 'spot'];

    const cacheKey = `${marketOrder.join(',')}:${search.toString()}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Kline-Source', cached.source);
      res.setHeader('X-Kline-Cache', 'HIT');
      res.send(cached.body);
      return;
    }

    let lastStatus = 502;
    let emptyBody: {source: 'fapi' | 'spot'; body: string} | null = null;
    for (const source of marketOrder) {
      const result = await fetchBinanceKlines(source, search);
      if (result.ok) {
        if (result.isEmpty) {
          emptyBody = {source, body: result.body};
          continue;
        }
        const isLiveTail =
          rawEndTime === null &&
          (rawStartTime === null || rawStartTime > Date.now() - 86_400_000);
        const ttlMs = isLiveTail ? 12_000 : 120_000;
        setCached(cacheKey, {
          expiresAt: Date.now() + ttlMs,
          source,
          body: result.body,
        });
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Kline-Source', source);
        res.setHeader('X-Kline-Cache', 'MISS');
        res.send(result.body);
        return;
      }
      lastStatus = result.status;
    }

    if (emptyBody) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Kline-Source', emptyBody.source);
      res.setHeader('X-Kline-Cache', 'MISS');
      res.send(emptyBody.body);
      return;
    }

    if (lastStatus === 429) {
      res.status(429).json({
        error: '시세 서버 요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
      });
      return;
    }

    res.status(502).json({
      error: '실시간 시세 서버에 연결할 수 없습니다.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.get('/trading-review-standalone.html', (_req: Request, res: Response) => {
      const htmlPath = path.resolve(distDir, 'trading-review-standalone.html');
      if (!htmlPath.startsWith(distDir + path.sep) || !fs.existsSync(htmlPath)) {
        res.status(404).send('Not Found');
        return;
      }
      const dateTag = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="trading-review-standalone-${dateTag}.html"`,
      );
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(htmlPath);
    });
    app.get('/trading-review-github.zip', (_req: Request, res: Response) => {
      const zipPath = path.resolve(distDir, 'trading-review-github.zip');
      if (!zipPath.startsWith(distDir + path.sep) || !fs.existsSync(zipPath)) {
        res.status(404).send('Not Found');
        return;
      }
      const dateTag = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="trading-review-github-${dateTag}.zip"`,
      );
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(zipPath);
    });
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
