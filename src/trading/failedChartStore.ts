export interface FailedChartEntry {
  key: string;
  symbol: string;
  tf: string;
  startBarTime: number;
  viewSpan?: number | null;
  viewOffset?: number | null;
  origOpenTime?: number | null;
  origSide?: string | null;
  origPct?: number | null;
  origReason?: string | null;
  origEntry?: number | null;
  origLev?: number | null;
  failCount: number;
  createdAt: number;
  lastFailedAt: number;
  reviewCount?: number;
  reviewWinCount?: number;
  lastReviewPct?: number | null;
  lastReviewedAt?: number | null;
}

export interface LegacyGameTradeLike {
  symbol?: string;
  tf?: string;
  openTime?: number | string;
  createdAt?: number | string;
  side?: string;
  pct?: number;
  reason?: string;
  entry?: number;
  usedLev?: number;
  startBarTime?: number;
  startViewSpan?: number | null;
  startViewOffset?: number | null;
}

export interface LegacyLiquidatedSetLike {
  items?: LegacyGameTradeLike[];
}

export const FAILED_CHARTS_STORAGE_KEY = 'trading_failed_game_charts_v1';
const MAX_FAILED_CHARTS = 600;

export function buildFailedChartKey(symbol: string, tf: string, startBarTime: number): string {
  const sym = String(symbol || 'BTCUSDT').trim().toUpperCase();
  const timeframe = String(tf || '4h').trim().toLowerCase();
  const ts = Math.round(Number(startBarTime) || 0);
  return `${sym}|${timeframe}|${ts}`;
}

function parseTsMs(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const asNum = Number(trimmed);
    if (Number.isFinite(asNum) && asNum > 0) return Math.round(asNum);
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
  }
  return null;
}

function normalizeEntry(raw: unknown): FailedChartEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const symbol = typeof r.symbol === 'string' && r.symbol.trim() ? r.symbol.trim().toUpperCase() : '';
  const tf = typeof r.tf === 'string' && r.tf.trim() ? r.tf.trim().toLowerCase() : '';
  const startBarTime = parseTsMs(r.startBarTime) ?? 0;
  if (!symbol || !tf || !Number.isFinite(startBarTime) || startBarTime <= 0) return null;
  const viewSpan = Number(r.viewSpan);
  const viewOffset = Number(r.viewOffset);
  const origOpenTime = parseTsMs(r.origOpenTime);
  const origPct =
    r.origPct !== null && r.origPct !== undefined && r.origPct !== ''
      ? Number(r.origPct)
      : NaN;
  const origEntry = Number(r.origEntry);
  const origLev = Number(r.origLev);
  const createdAt = parseTsMs(r.createdAt) ?? Date.now();
  const lastFailedAt = parseTsMs(r.lastFailedAt) ?? Date.now();
  const failCount = Math.max(1, Math.round(Number(r.failCount) || 1));
  const reviewCount = Math.max(0, Math.round(Number(r.reviewCount) || 0));
  const reviewWinCount = Math.max(0, Math.min(reviewCount, Math.round(Number(r.reviewWinCount) || 0)));
  const lastReviewPct =
    r.lastReviewPct !== null && r.lastReviewPct !== undefined && r.lastReviewPct !== ''
      ? Number(r.lastReviewPct)
      : NaN;
  const lastReviewedAt = parseTsMs(r.lastReviewedAt);

  return {
    key: buildFailedChartKey(symbol, tf, startBarTime),
    symbol,
    tf,
    startBarTime,
    viewSpan: Number.isFinite(viewSpan) && viewSpan >= 18 && viewSpan <= 400 ? viewSpan : null,
    viewOffset: Number.isFinite(viewOffset) && viewOffset > 0 ? viewOffset : null,
    origOpenTime,
    origSide: typeof r.origSide === 'string' ? r.origSide : null,
    origPct: Number.isFinite(origPct) ? origPct : null,
    origReason: typeof r.origReason === 'string' ? r.origReason : null,
    origEntry: Number.isFinite(origEntry) && origEntry > 0 ? origEntry : null,
    origLev: Number.isFinite(origLev) && origLev > 0 ? origLev : null,
    failCount,
    createdAt,
    lastFailedAt,
    reviewCount,
    reviewWinCount,
    lastReviewPct: Number.isFinite(lastReviewPct) ? lastReviewPct : null,
    lastReviewedAt,
  };
}

export function loadFailedCharts(): FailedChartEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAILED_CHARTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: FailedChartEntry[] = [];
    for (const item of parsed) {
      const norm = normalizeEntry(item);
      if (norm && !seen.has(norm.key)) {
        seen.add(norm.key);
        out.push(norm);
      }
    }
    return out.slice(0, MAX_FAILED_CHARTS);
  } catch {
    return [];
  }
}

export function saveFailedCharts(list: FailedChartEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FAILED_CHARTS_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_FAILED_CHARTS)));
  } catch {
    // ignore storage quota errors
  }
}

export function recordFailedChart(
  prev: FailedChartEntry[],
  input: {
    symbol: string;
    tf: string;
    startBarTime: number;
    viewSpan?: number | null;
    viewOffset?: number | null;
    origOpenTime?: number | null;
    origSide?: string | null;
    origPct?: number | null;
    origReason?: string | null;
    origEntry?: number | null;
    origLev?: number | null;
  },
): FailedChartEntry[] {
  const sym = String(input.symbol || 'BTCUSDT').trim().toUpperCase();
  const tf = String(input.tf || '4h').trim().toLowerCase();
  const startBarTime = Math.round(Number(input.startBarTime) || 0);
  if (!sym || !tf || startBarTime <= 0) return prev;

  const key = buildFailedChartKey(sym, tf, startBarTime);
  const now = Date.now();
  const viewSpan =
    typeof input.viewSpan === 'number' && Number.isFinite(input.viewSpan) && input.viewSpan >= 18
      ? Math.min(400, input.viewSpan)
      : null;
  const viewOffset =
    typeof input.viewOffset === 'number' && Number.isFinite(input.viewOffset) && input.viewOffset > 0
      ? Math.round(input.viewOffset * 1000) / 1000
      : null;
  const origOpenTime =
    typeof input.origOpenTime === 'number' && Number.isFinite(input.origOpenTime) && input.origOpenTime > 0
      ? Math.round(input.origOpenTime)
      : null;

  const idx = prev.findIndex(
    (e) =>
      e.key === key ||
      (origOpenTime != null &&
        e.symbol === sym &&
        e.tf === tf &&
        (e.origOpenTime === origOpenTime || e.startBarTime === origOpenTime)),
  );

  if (idx >= 0) {
    const cur = prev[idx];
    const updated: FailedChartEntry = {
      ...cur,
      key,
      startBarTime,
      viewSpan: viewSpan ?? cur.viewSpan ?? null,
      viewOffset: viewOffset ?? cur.viewOffset ?? null,
      origOpenTime: origOpenTime ?? cur.origOpenTime ?? null,
      failCount: (cur.failCount || 1) + 1,
      lastFailedAt: now,
    };
    const next = [...prev];
    next[idx] = updated;
    return next;
  }

  const created: FailedChartEntry = {
    key,
    symbol: sym,
    tf,
    startBarTime,
    viewSpan,
    viewOffset,
    origOpenTime,
    origSide: input.origSide ?? null,
    origPct: typeof input.origPct === 'number' && Number.isFinite(input.origPct) ? input.origPct : null,
    origReason: input.origReason ?? null,
    origEntry:
      typeof input.origEntry === 'number' && Number.isFinite(input.origEntry) && input.origEntry > 0
        ? input.origEntry
        : null,
    origLev:
      typeof input.origLev === 'number' && Number.isFinite(input.origLev) && input.origLev > 0
        ? input.origLev
        : null,
    failCount: 1,
    createdAt: now,
    lastFailedAt: now,
    reviewCount: 0,
    reviewWinCount: 0,
    lastReviewPct: null,
    lastReviewedAt: null,
  };

  return [created, ...prev].slice(0, MAX_FAILED_CHARTS);
}

export function recordReviewResult(
  prev: FailedChartEntry[],
  key: string,
  won: boolean,
  pct: number,
): FailedChartEntry[] {
  if (!key) return prev;
  const idx = prev.findIndex((e) => e.key === key);
  if (idx < 0) return prev;
  const cur = prev[idx];
  const updated: FailedChartEntry = {
    ...cur,
    reviewCount: (cur.reviewCount || 0) + 1,
    reviewWinCount: (cur.reviewWinCount || 0) + (won ? 1 : 0),
    lastReviewPct: Number.isFinite(pct) ? pct : cur.lastReviewPct ?? null,
    lastReviewedAt: Date.now(),
  };
  const next = [...prev];
  next[idx] = updated;
  return next;
}

export function syncLegacyFailedCharts(
  prev: FailedChartEntry[],
  games: LegacyGameTradeLike[] = [],
  liquidatedSets: LegacyLiquidatedSetLike[] = [],
): {next: FailedChartEntry[]; changed: boolean} {
  const allTrades: LegacyGameTradeLike[] = [];
  if (Array.isArray(games)) allTrades.push(...games);
  if (Array.isArray(liquidatedSets)) {
    for (const s of liquidatedSets) {
      if (s && Array.isArray(s.items)) allTrades.push(...s.items);
    }
  }

  let next = prev;
  let changed = false;

  for (const g of allTrades) {
    if (!g || typeof g !== 'object') continue;
    const pct = Number(g.pct);
    const isLoss = (Number.isFinite(pct) && pct < 0) || g.reason === '강제청산';
    if (!isLoss) continue;

    const sym = String(g.symbol || '').trim().toUpperCase();
    const tf = String(g.tf || '').trim().toLowerCase();
    const startTs = parseTsMs(g.startBarTime) ?? parseTsMs(g.openTime) ?? 0;
    const openTs = parseTsMs(g.openTime) ?? 0;
    if (!sym || !tf || startTs <= 0) continue;

    const key = buildFailedChartKey(sym, tf, startTs);
    const exists = next.some(
      (e) =>
        e.key === key ||
        (openTs > 0 &&
          e.symbol === sym &&
          e.tf === tf &&
          (e.origOpenTime === openTs || e.startBarTime === openTs)),
    );
    if (exists) continue;

    const viewSpan =
      typeof g.startViewSpan === 'number' && Number.isFinite(g.startViewSpan) && g.startViewSpan >= 18
        ? Math.min(400, g.startViewSpan)
        : null;
    const viewOffset =
      typeof g.startViewOffset === 'number' && Number.isFinite(g.startViewOffset) && g.startViewOffset > 0
        ? g.startViewOffset
        : null;
    const ts = parseTsMs(g.createdAt) ?? (openTs || startTs || Date.now());

    if (!changed) next = [...next];
    changed = true;
    next.push({
      key,
      symbol: sym,
      tf,
      startBarTime: startTs,
      viewSpan,
      viewOffset,
      origOpenTime: openTs > 0 ? openTs : null,
      origSide: typeof g.side === 'string' ? g.side : null,
      origPct: Number.isFinite(pct) ? pct : null,
      origReason: typeof g.reason === 'string' ? g.reason : null,
      origEntry: typeof g.entry === 'number' && Number.isFinite(g.entry) && g.entry > 0 ? g.entry : null,
      origLev: typeof g.usedLev === 'number' && Number.isFinite(g.usedLev) && g.usedLev > 0 ? g.usedLev : null,
      failCount: 1,
      createdAt: ts,
      lastFailedAt: ts,
      reviewCount: 0,
      reviewWinCount: 0,
      lastReviewPct: null,
      lastReviewedAt: null,
    });
  }

  if (changed && next.length > MAX_FAILED_CHARTS) {
    next = next.slice(0, MAX_FAILED_CHARTS);
  }
  return {next, changed};
}

export function pickNextRandomFailedChart(
  list: FailedChartEntry[],
  lastKeyRef: {current: string | null},
  queueRef: {current: string[]},
): FailedChartEntry | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const byKey = new Map<string, FailedChartEntry>();
  for (const item of list) {
    if (item && item.key) byKey.set(item.key, item);
  }

  // Keep only queued keys that still exist in list
  queueRef.current = queueRef.current.filter((k) => byKey.has(k));

  if (queueRef.current.length === 0) {
    const keys = Array.from(byKey.keys());
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = keys[i];
      keys[i] = keys[j];
      keys[j] = tmp;
    }
    if (keys.length >= 2 && lastKeyRef.current && keys[0] === lastKeyRef.current) {
      const swapIdx = 1 + Math.floor(Math.random() * (keys.length - 1));
      const tmp = keys[0];
      keys[0] = keys[swapIdx];
      keys[swapIdx] = tmp;
    }
    queueRef.current = keys;
  }

  const nextKey = queueRef.current.shift() || null;
  if (!nextKey) return null;
  lastKeyRef.current = nextKey;
  return byKey.get(nextKey) || null;
}
