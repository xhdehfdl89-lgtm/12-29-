export const INITIAL_BANKROLL = 1_000_000;
export const BANKROLL_SET_SIZE = 10;
export const BANKROLL_STORAGE_KEY = 'trading_cum_bankroll_v1';
export const BANKROLL_SYNC_EVENT = 'trading-cum-bankroll-change';

export interface BankrollState {
  bal: number;
  peak: number;
  trades: number;
  wins: number;
  losses: number;
  lastPct: number | null;
  lastDelta: number | null;
  lastMode: string | null;
  updatedAt: number;
  resetAt: number | null;
}

export interface StakeStepInput {
  pct: number;
  liquidated?: boolean;
  side?: string;
  symbol?: string;
}

export interface StakeStepComputed {
  idx: number;
  pct: number;
  liquidated: boolean;
  side?: string;
  symbol?: string;
  balBefore: number;
  balAfter: number;
  deltaWon: number;
}

export interface StakeCurveResult {
  startBal: number;
  currentBal: number;
  deltaWon: number;
  deltaPct: number;
  peakBal: number;
  minBal: number;
  points: number[];
  steps: StakeStepComputed[];
}

export function createInitialBankroll(): BankrollState {
  return {
    bal: INITIAL_BANKROLL,
    peak: INITIAL_BANKROLL,
    trades: 0,
    wins: 0,
    losses: 0,
    lastPct: null,
    lastDelta: null,
    lastMode: null,
    updatedAt: Date.now(),
    resetAt: null,
  };
}

function normalizeBankroll(raw: unknown): BankrollState {
  const def = createInitialBankroll();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<BankrollState>;
  const bal =
    typeof r.bal === 'number' && Number.isFinite(r.bal) && r.bal >= 0
      ? Math.round(r.bal)
      : INITIAL_BANKROLL;
  const peak =
    typeof r.peak === 'number' && Number.isFinite(r.peak) && r.peak >= 0
      ? Math.max(bal, Math.round(r.peak))
      : Math.max(INITIAL_BANKROLL, bal);
  return {
    bal,
    peak,
    trades:
      typeof r.trades === 'number' && Number.isFinite(r.trades) && r.trades >= 0
        ? Math.floor(r.trades)
        : 0,
    wins:
      typeof r.wins === 'number' && Number.isFinite(r.wins) && r.wins >= 0
        ? Math.floor(r.wins)
        : 0,
    losses:
      typeof r.losses === 'number' && Number.isFinite(r.losses) && r.losses >= 0
        ? Math.floor(r.losses)
        : 0,
    lastPct:
      typeof r.lastPct === 'number' && Number.isFinite(r.lastPct) ? r.lastPct : null,
    lastDelta:
      typeof r.lastDelta === 'number' && Number.isFinite(r.lastDelta)
        ? Math.round(r.lastDelta)
        : null,
    lastMode: typeof r.lastMode === 'string' ? r.lastMode : null,
    updatedAt:
      typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt)
        ? r.updatedAt
        : Date.now(),
    resetAt:
      typeof r.resetAt === 'number' && Number.isFinite(r.resetAt) ? r.resetAt : null,
  };
}

let cachedBankroll: BankrollState | null = null;

export function loadCumBankroll(): BankrollState {
  if (typeof window === 'undefined') return createInitialBankroll();
  try {
    const raw = window.localStorage.getItem(BANKROLL_STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialBankroll();
      cachedBankroll = fresh;
      return fresh;
    }
    const parsed = normalizeBankroll(JSON.parse(raw));
    cachedBankroll = parsed;
    return parsed;
  } catch {
    return cachedBankroll ?? createInitialBankroll();
  }
}

export function saveCumBankroll(next: BankrollState): BankrollState {
  const clean = normalizeBankroll(next);
  cachedBankroll = clean;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BANKROLL_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage quota errors
    }
    try {
      window.dispatchEvent(new CustomEvent(BANKROLL_SYNC_EVENT, {detail: clean}));
    } catch {
      // ignore
    }
  }
  return clean;
}

export function applyTradeToCumBankroll(
  pct: number,
  opts?: {liquidated?: boolean; mode?: string},
): BankrollState {
  const cur = loadCumBankroll();
  const rawPct = Number.isFinite(Number(pct))
    ? Number(pct)
    : opts?.liquidated
      ? -100
      : 0;
  const effPct = Math.max(-100, rawPct);
  const nextBal = Math.max(0, Math.round(cur.bal * (1 + effPct / 100)));
  const delta = nextBal - cur.bal;
  const isWin = !opts?.liquidated && effPct >= 0;
  return saveCumBankroll({
    bal: nextBal,
    peak: Math.max(cur.peak, nextBal),
    trades: cur.trades + 1,
    wins: cur.wins + (isWin ? 1 : 0),
    losses: cur.losses + (isWin ? 0 : 1),
    lastPct: effPct,
    lastDelta: delta,
    lastMode: opts?.mode ?? cur.lastMode,
    updatedAt: Date.now(),
    resetAt: cur.resetAt,
  });
}

export function resetCumBankroll(): BankrollState {
  const prev = loadCumBankroll();
  const fresh: BankrollState = {
    bal: INITIAL_BANKROLL,
    peak: INITIAL_BANKROLL,
    trades: 0,
    wins: 0,
    losses: 0,
    lastPct: null,
    lastDelta: null,
    lastMode: prev.lastMode,
    updatedAt: Date.now(),
    resetAt: Date.now(),
  };
  return saveCumBankroll(fresh);
}

export function computeSetStakeCurve(
  rawSteps: StakeStepInput[],
  startBal = INITIAL_BANKROLL,
): StakeCurveResult {
  const base = Math.max(1, Number(startBal) || INITIAL_BANKROLL);
  const list = Array.isArray(rawSteps) ? rawSteps.slice(0, BANKROLL_SET_SIZE) : [];
  const points: number[] = [base];
  const steps: StakeStepComputed[] = [];
  let cur = base;
  let peak = base;
  let min = base;

  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const pRaw = Number(it?.pct);
    const effPct = Math.max(-100, Number.isFinite(pRaw) ? pRaw : it?.liquidated ? -100 : 0);
    const balBefore = cur;
    const balAfter = Math.max(0, Math.round(balBefore * (1 + effPct / 100)));
    const deltaWon = balAfter - balBefore;
    cur = balAfter;
    if (cur > peak) peak = cur;
    if (cur < min) min = cur;
    points.push(cur);
    steps.push({
      idx: i + 1,
      pct: effPct,
      liquidated: !!it?.liquidated || effPct <= -99.9,
      side: it?.side,
      symbol: it?.symbol,
      balBefore,
      balAfter,
      deltaWon,
    });
  }

  return {
    startBal: base,
    currentBal: cur,
    deltaWon: cur - base,
    deltaPct: ((cur / base) - 1) * 100,
    peakBal: peak,
    minBal: min,
    points,
    steps,
  };
}

export function fmtWon(val: number): string {
  const n = Math.round(Number.isFinite(val) ? val : 0);
  return `${n.toLocaleString('ko-KR')}원`;
}

export function fmtWonSigned(val: number): string {
  const n = Math.round(Number.isFinite(val) ? val : 0);
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  return `${sign}${Math.abs(n).toLocaleString('ko-KR')}원`;
}

export function fmtWonCompact(val: number): string {
  const n = Number.isFinite(val) ? val : 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e8) {
    const eok = abs / 1e8;
    return `${sign}${eok >= 10 ? eok.toFixed(1) : eok.toFixed(2)}억`;
  }
  if (abs >= 1e4) {
    const man = abs / 1e4;
    if (man >= 1000) return `${sign}${Math.round(man).toLocaleString('ko-KR')}만`;
    if (man >= 100) return `${sign}${man % 1 === 0 ? man.toFixed(0) : man.toFixed(1)}만`;
    return `${sign}${man.toFixed(1)}만`;
  }
  return `${Math.round(n).toLocaleString('ko-KR')}원`;
}

export function fmtWonCompactSigned(val: number): string {
  const n = Number.isFinite(val) ? val : 0;
  if (Math.round(n) === 0) return '0원';
  return `${n > 0 ? '+' : ''}${fmtWonCompact(n)}`;
}

export function fmtPctSigned(val: number, digits = 1): string {
  const n = Number.isFinite(val) ? val : 0;
  return `${n > 0 ? '+' : ''}${n.toFixed(digits)}%`;
}

// ============================================================================
// Cumulative Bankroll Period / Recent-N Filter & Improvement Comparison
// ============================================================================

export type CumBankrollFilterMode = 'manual' | 'date' | 'recent';
export type CumBankrollScope = 'all' | 'game' | 'review' | 'candle';

export const BANKROLL_FILTER_KEY = 'trading_cum_bankroll_filter_v1';
export const BANKROLL_FILTER_EVENT = 'trading-cum-bankroll-filter-change';
export const BANKROLL_SOURCES_EVENT = 'trading-cum-bankroll-sources-change';

export interface CumBankrollFilter {
  mode: CumBankrollFilterMode;
  /** Local start date YYYY-MM-DD when mode === 'date' */
  startDate: string;
  /** Recent N trades when mode === 'recent' */
  recentCount: number;
  /** Which trade categories are included in date/recent calculations */
  scope: CumBankrollScope;
}

export interface CumHistoryTrade {
  id?: string;
  ts: number;
  pct: number;
  liquidated: boolean;
  mode: 'game' | 'review' | 'candle';
}

export interface CumTradeSources {
  games?: unknown[];
  reviews?: unknown[];
  liquidatedSets?: unknown[];
  candleTrades?: unknown[];
}

export interface CumWindowComparison {
  kind: 'prev_window' | 'split_half';
  label: string;
  prevLabel: string;
  curLabel: string;
  prevCount: number;
  curCount: number;
  prevWinRate: number;
  curWinRate: number;
  winRateDiff: number;
  prevAvgPct: number;
  curAvgPct: number;
  avgPctDiff: number;
  prevCumPct: number;
  curCumPct: number;
}

export interface CumBankrollSummary {
  bal: number;
  peak: number;
  min: number;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  deltaWon: number;
  deltaPct: number;
  avgPct: number;
  points: number[];
  earliestTs: number | null;
  latestTs: number | null;
  totalAvailable: number;
  shortLabel: string;
  comparison: CumWindowComparison | null;
}

export function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDateStartMs(dateStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const da = Number(m[3]);
  const d = new Date(y, mo, da, 0, 0, 0, 0);
  if (!Number.isFinite(d.getTime())) return null;
  if (d.getFullYear() !== y || d.getMonth() !== mo || d.getDate() !== da) return null;
  return d.getTime();
}

export function shiftLocalDateKey(daysOffset: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return toLocalDateKey(d.getTime());
}

export function defaultCumBankrollFilter(): CumBankrollFilter {
  return {
    mode: 'manual',
    startDate: toLocalDateKey(Date.now()),
    recentCount: 100,
    scope: 'all',
  };
}

function normalizeFilter(raw: unknown): CumBankrollFilter {
  const def = defaultCumBankrollFilter();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<CumBankrollFilter>;
  const mode: CumBankrollFilterMode =
    r.mode === 'date' || r.mode === 'recent' || r.mode === 'manual' ? r.mode : 'manual';
  const startDate =
    typeof r.startDate === 'string' && parseLocalDateStartMs(r.startDate) !== null
      ? r.startDate
      : def.startDate;
  const recentRaw = Math.floor(Number(r.recentCount));
  const recentCount =
    Number.isFinite(recentRaw) && recentRaw >= 1
      ? Math.min(10000, recentRaw)
      : def.recentCount;
  const scope: CumBankrollScope =
    r.scope === 'all' || r.scope === 'game' || r.scope === 'review' || r.scope === 'candle'
      ? r.scope
      : 'all';
  return {mode, startDate, recentCount, scope};
}

let cachedFilter: CumBankrollFilter | null = null;

export function loadCumBankrollFilter(): CumBankrollFilter {
  if (typeof window === 'undefined') return defaultCumBankrollFilter();
  try {
    const raw = window.localStorage.getItem(BANKROLL_FILTER_KEY);
    if (!raw) {
      const fresh = defaultCumBankrollFilter();
      cachedFilter = fresh;
      return fresh;
    }
    const parsed = normalizeFilter(JSON.parse(raw));
    cachedFilter = parsed;
    return parsed;
  } catch {
    return cachedFilter ?? defaultCumBankrollFilter();
  }
}

export function saveCumBankrollFilter(
  next: CumBankrollFilter | Partial<CumBankrollFilter>,
): CumBankrollFilter {
  const base = loadCumBankrollFilter();
  const clean = normalizeFilter({...base, ...next});
  cachedFilter = clean;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BANKROLL_FILTER_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage quota errors
    }
    try {
      window.dispatchEvent(new CustomEvent(BANKROLL_FILTER_EVENT, {detail: clean}));
    } catch {
      // ignore
    }
  }
  return clean;
}

let cachedTradeSources: CumHistoryTrade[] = [];

function pickTs(rec: Record<string, unknown>, fallbackTs = 0): number {
  const candidates = [rec.createdAt, rec.ts, rec.decidedAt, rec.closeTime, rec.openTime];
  for (const v of candidates) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallbackTs > 0 ? fallbackTs : 0;
}

function normalizeHistoryItem(
  raw: unknown,
  mode: 'game' | 'review' | 'candle',
  fallbackTs = 0,
): CumHistoryTrade | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const pctRaw = Number(r.pct);
  const liquidated = Boolean(r.liquidated) || (Number.isFinite(pctRaw) && pctRaw <= -99.9);
  const pct = Number.isFinite(pctRaw) ? Math.max(-100, pctRaw) : liquidated ? -100 : 0;
  const ts = pickTs(r, fallbackTs);
  const id = typeof r.id === 'string' && r.id ? `${mode}:${r.id}` : undefined;
  return {id, ts, pct, liquidated, mode};
}

export function setCumTradeSources(src: CumTradeSources): void {
  const out: CumHistoryTrade[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: CumHistoryTrade | null) => {
    if (!item) return;
    if (item.id) {
      if (seen.has(item.id)) return;
      seen.add(item.id);
    }
    out.push(item);
  };

  if (Array.isArray(src.games)) {
    for (const g of src.games) pushUnique(normalizeHistoryItem(g, 'game'));
  }
  if (Array.isArray(src.liquidatedSets)) {
    for (const ls of src.liquidatedSets) {
      if (!ls || typeof ls !== 'object') continue;
      const setObj = ls as {liquidatedAt?: unknown; items?: unknown[]};
      const fbTs = Number(setObj.liquidatedAt) || 0;
      if (Array.isArray(setObj.items)) {
        for (const it of setObj.items) pushUnique(normalizeHistoryItem(it, 'game', fbTs));
      }
    }
  }
  if (Array.isArray(src.reviews)) {
    for (const rv of src.reviews) pushUnique(normalizeHistoryItem(rv, 'review'));
  }
  if (Array.isArray(src.candleTrades)) {
    for (const ct of src.candleTrades) pushUnique(normalizeHistoryItem(ct, 'candle'));
  }

  // Chronological ascending order (records with missing ts stay in original relative order at start)
  out.sort((a, b) => a.ts - b.ts);
  cachedTradeSources = out;

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(BANKROLL_SOURCES_EVENT));
    } catch {
      // ignore
    }
  }
}

export function getCumTradeSources(): CumHistoryTrade[] {
  return cachedTradeSources;
}

export function formatShortDateLabel(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!m) return dateStr;
  return `${Number(m[2])}/${Number(m[3])}~`;
}

function summarizeSlice(items: CumHistoryTrade[]): {
  count: number;
  wins: number;
  winRate: number;
  avgPct: number;
  cumPct: number;
} {
  let wins = 0;
  let sum = 0;
  let eq = 1;
  for (const it of items) {
    if (!it.liquidated && it.pct >= 0) wins++;
    sum += it.pct;
    eq = Math.max(0, eq * (1 + it.pct / 100));
  }
  const count = items.length;
  return {
    count,
    wins,
    winRate: count > 0 ? (wins / count) * 100 : 0,
    avgPct: count > 0 ? sum / count : 0,
    cumPct: (eq - 1) * 100,
  };
}

function sampleEquityPoints(points: number[], maxSamples = 64): number[] {
  if (points.length <= maxSamples) return points;
  const out: number[] = [points[0]];
  const step = (points.length - 1) / (maxSamples - 1);
  for (let i = 1; i < maxSamples - 1; i++) {
    out.push(points[Math.round(i * step)]);
  }
  out.push(points[points.length - 1]);
  return out;
}

export function computeFilteredCumBankroll(
  allTrades: CumHistoryTrade[],
  filter: CumBankrollFilter,
  startBal = INITIAL_BANKROLL,
): CumBankrollSummary {
  const scopeFiltered =
    filter.scope === 'all'
      ? allTrades
      : allTrades.filter((t) => t.mode === filter.scope);

  let earliestTs: number | null = null;
  let latestTs: number | null = null;
  for (const t of scopeFiltered) {
    if (t.ts > 0) {
      if (earliestTs === null || t.ts < earliestTs) earliestTs = t.ts;
      if (latestTs === null || t.ts > latestTs) latestTs = t.ts;
    }
  }

  let selected: CumHistoryTrade[] = [];
  let prevSlice: CumHistoryTrade[] = [];
  let shortLabel = '수동';
  let compKind: 'prev_window' | 'split_half' = 'split_half';
  let compLabel = '전반 vs 후반';
  let prevLabel = '전반';
  let curLabel = '후반';

  if (filter.mode === 'date') {
    const startMs = parseLocalDateStartMs(filter.startDate) ?? 0;
    selected = scopeFiltered.filter((t) => t.ts >= startMs);
    shortLabel = formatShortDateLabel(filter.startDate);
    if (selected.length >= 6) {
      const half = Math.floor(selected.length / 2);
      prevSlice = selected.slice(0, half);
      compKind = 'split_half';
      compLabel = '선택 기간 전반 vs 후반';
      prevLabel = `앞 ${half}판`;
      curLabel = `뒤 ${selected.length - half}판`;
    }
  } else if (filter.mode === 'recent') {
    const n = Math.max(1, Math.floor(filter.recentCount || 100));
    selected = scopeFiltered.slice(-n);
    shortLabel = `최근${n}`;
    if (scopeFiltered.length >= n + Math.min(20, Math.floor(n / 2))) {
      const beforeEnd = scopeFiltered.length - n;
      const beforeStart = Math.max(0, beforeEnd - n);
      prevSlice = scopeFiltered.slice(beforeStart, beforeEnd);
      compKind = 'prev_window';
      compLabel = `직전 ${prevSlice.length}판 vs 최근 ${selected.length}판`;
      prevLabel = `직전 ${prevSlice.length}판`;
      curLabel = `최근 ${selected.length}판`;
    } else if (selected.length >= 6) {
      const half = Math.floor(selected.length / 2);
      prevSlice = selected.slice(0, half);
      compKind = 'split_half';
      compLabel = `전반 vs 후반 비교`;
      prevLabel = `앞 ${half}판`;
      curLabel = `뒤 ${selected.length - half}판`;
    }
  } else {
    selected = scopeFiltered;
  }

  let cur = startBal;
  let peak = startBal;
  let min = startBal;
  let wins = 0;
  let losses = 0;
  let sumPct = 0;
  const rawPoints: number[] = [startBal];

  for (const t of selected) {
    const effPct = Math.max(-100, Number.isFinite(t.pct) ? t.pct : t.liquidated ? -100 : 0);
    sumPct += effPct;
    if (!t.liquidated && effPct >= 0) wins++;
    else losses++;
    cur = Math.max(0, Math.round(cur * (1 + effPct / 100)));
    if (cur > peak) peak = cur;
    if (cur < min) min = cur;
    rawPoints.push(cur);
  }

  let comparison: CumWindowComparison | null = null;
  if (prevSlice.length > 0 && selected.length >= 6) {
    const curSliceForComp =
      compKind === 'prev_window' ? selected : selected.slice(prevSlice.length);
    const pSt = summarizeSlice(prevSlice);
    const cSt = summarizeSlice(curSliceForComp);
    comparison = {
      kind: compKind,
      label: compLabel,
      prevLabel,
      curLabel,
      prevCount: pSt.count,
      curCount: cSt.count,
      prevWinRate: pSt.winRate,
      curWinRate: cSt.winRate,
      winRateDiff: cSt.winRate - pSt.winRate,
      prevAvgPct: pSt.avgPct,
      curAvgPct: cSt.avgPct,
      avgPctDiff: cSt.avgPct - pSt.avgPct,
      prevCumPct: pSt.cumPct,
      curCumPct: cSt.cumPct,
    };
  }

  const trades = selected.length;
  return {
    bal: cur,
    peak,
    min,
    trades,
    wins,
    losses,
    winRate: trades > 0 ? (wins / trades) * 100 : 0,
    deltaWon: cur - startBal,
    deltaPct: (cur / startBal - 1) * 100,
    avgPct: trades > 0 ? sumPct / trades : 0,
    points: sampleEquityPoints(rawPoints, 64),
    earliestTs,
    latestTs,
    totalAvailable: scopeFiltered.length,
    shortLabel,
    comparison,
  };
}

