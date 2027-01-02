export const INITIAL_BANKROLL = 1_000_000;
export const BANKROLL_SET_SIZE = 10;
export const BANKROLL_STORAGE_KEY = 'trading_cum_bankroll_v1';
export const BANKROLL_SYNC_EVENT = 'trading-cum-bankroll-change';

export type BankrollModeKey = 'game' | 'review' | 'failReview';

export function normalizeBankrollMode(mode?: string | null): BankrollModeKey {
  if (mode === 'review') return 'review';
  if (mode === 'failReview') return 'failReview';
  return 'game';
}

export function getBankrollStorageKey(mode?: string | null): string {
  const m = normalizeBankrollMode(mode);
  return `${BANKROLL_STORAGE_KEY}_${m}`;
}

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

const cachedBankrolls: Partial<Record<BankrollModeKey, BankrollState>> = {};

function seedBankrollFromHistory(mode: BankrollModeKey): BankrollState {
  if (mode === 'failReview') return createInitialBankroll();
  const list = cachedTradeSources.filter((t) => t.mode === mode);
  if (!list.length) return createInitialBankroll();
  let bal = INITIAL_BANKROLL;
  let peak = INITIAL_BANKROLL;
  let wins = 0;
  let losses = 0;
  let lastPct: number | null = null;
  let lastDelta: number | null = null;
  for (const t of list) {
    const effPct = Math.max(-100, Number.isFinite(t.pct) ? t.pct : t.liquidated ? -100 : 0);
    const nextBal = Math.max(0, Math.round(bal * (1 + effPct / 100)));
    lastDelta = nextBal - bal;
    lastPct = effPct;
    bal = nextBal;
    if (bal > peak) peak = bal;
    if (!t.liquidated && effPct >= 0) wins++;
    else losses++;
  }
  return {
    bal,
    peak,
    trades: list.length,
    wins,
    losses,
    lastPct,
    lastDelta,
    lastMode: mode,
    updatedAt: Date.now(),
    resetAt: null,
  };
}

export function loadCumBankroll(mode?: string | null): BankrollState {
  const m = normalizeBankrollMode(mode);
  if (typeof window === 'undefined') return createInitialBankroll();
  const key = getBankrollStorageKey(m);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      // Seed once from this mode's own historical trades so game/candle start separated accurately
      const seeded = seedBankrollFromHistory(m);
      cachedBankrolls[m] = seeded;
      return seeded;
    }
    const parsed = normalizeBankroll(JSON.parse(raw));
    cachedBankrolls[m] = parsed;
    return parsed;
  } catch {
    return cachedBankrolls[m] ?? createInitialBankroll();
  }
}

export function saveCumBankroll(
  next: BankrollState,
  mode?: string | null,
): BankrollState {
  const m = normalizeBankrollMode(mode ?? next.lastMode);
  const clean = normalizeBankroll({...next, lastMode: m});
  cachedBankrolls[m] = clean;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getBankrollStorageKey(m), JSON.stringify(clean));
    } catch {
      // ignore storage quota errors
    }
    try {
      window.dispatchEvent(
        new CustomEvent(BANKROLL_SYNC_EVENT, {detail: {mode: m, state: clean}}),
      );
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
  const m = normalizeBankrollMode(opts?.mode);
  const cur = loadCumBankroll(m);
  const rawPct = Number.isFinite(Number(pct))
    ? Number(pct)
    : opts?.liquidated
      ? -100
      : 0;
  const effPct = Math.max(-100, rawPct);
  const nextBal = Math.max(0, Math.round(cur.bal * (1 + effPct / 100)));
  const delta = nextBal - cur.bal;
  const isWin = !opts?.liquidated && effPct >= 0;
  return saveCumBankroll(
    {
      bal: nextBal,
      peak: Math.max(cur.peak, nextBal),
      trades: cur.trades + 1,
      wins: cur.wins + (isWin ? 1 : 0),
      losses: cur.losses + (isWin ? 0 : 1),
      lastPct: effPct,
      lastDelta: delta,
      lastMode: m,
      updatedAt: Date.now(),
      resetAt: cur.resetAt,
    },
    m,
  );
}

export function resetCumBankroll(mode?: string | null): BankrollState {
  const m = normalizeBankrollMode(mode);
  const fresh: BankrollState = {
    bal: INITIAL_BANKROLL,
    peak: INITIAL_BANKROLL,
    trades: 0,
    wins: 0,
    losses: 0,
    lastPct: null,
    lastDelta: null,
    lastMode: m,
    updatedAt: Date.now(),
    resetAt: Date.now(),
  };
  return saveCumBankroll(fresh, m);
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
export type CumBankrollScope = 'all' | 'game' | 'review';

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
  chartMs: number;
  pct: number;
  liquidated: boolean;
  mode: 'game' | 'review';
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
  totalChartMs: number;
  points: number[];
  earliestTs: number | null;
  latestTs: number | null;
  totalAvailable: number;
  shortLabel: string;
  comparison: CumWindowComparison | null;
}

/**
 * Formats chart candle duration (ms) identically to A0 in restoredCore.js:
 * 분 → 시간 분 → 일 시간 → 개월 일 → 년 개월
 */
export function formatChartPeriodLabel(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '-';
  const totalMin = Math.max(1, Math.round(ms / 60_000));
  if (totalMin < 60) return `${totalMin}분`;
  const totalHours = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHours < 24) return `${totalHours}시간${remMin ? ` ${remMin}분` : ''}`;
  const totalDays = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  if (totalDays < 30) return `${totalDays}일${remHours ? ` ${remHours}시간` : ''}`;
  const totalMonths = Math.floor(totalDays / 30);
  const remDays = totalDays % 30;
  if (totalMonths < 12) return `${totalMonths}개월${remDays ? ` ${remDays}일` : ''}`;
  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  return `${years}년${remMonths ? ` ${remMonths}개월` : ''}`;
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
    r.scope === 'all' || r.scope === 'game' || r.scope === 'review'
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

function tfToMs(tfRaw: unknown): number {
  const tf = String(tfRaw || '').trim().toLowerCase();
  if (tf === '1m') return 60_000;
  if (tf === '3m') return 180_000;
  if (tf === '5m') return 300_000;
  if (tf === '15m') return 900_000;
  if (tf === '30m') return 1_800_000;
  if (tf === '1h') return 3_600_000;
  if (tf === '2h') return 7_200_000;
  if (tf === '4h') return 14_400_000;
  if (tf === '6h') return 21_600_000;
  if (tf === '12h') return 43_200_000;
  if (tf === '1d') return 86_400_000;
  if (tf === '1w') return 604_800_000;
  return 0;
}

function pickChartMs(r: Record<string, unknown>, mode: 'game' | 'review'): number {
  const cm = Number(r.chartMs);
  if (Number.isFinite(cm) && cm > 0) return cm;
  const dm = Number(r.durMs);
  if (Number.isFinite(dm) && dm > 0) return dm;
  const ot = Number(r.openTime) || 0;
  const ct = Number(r.closeTime) || 0;
  if (ot > 0 && ct > ot) return ct - ot;
  const bars = Number(r.barsHeld ?? r.bars) || 0;
  if (bars > 0) {
    const unit = tfToMs(r.tf) || 0;
    if (unit > 0) return bars * unit;
  }
  void mode;
  return 0;
}

function normalizeHistoryItem(
  raw: unknown,
  mode: 'game' | 'review',
  fallbackTs = 0,
): CumHistoryTrade | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const pctRaw = Number(r.pct);
  const reasonStr = typeof r.reason === 'string' ? r.reason.trim() : '';
  const isLiqReason =
    reasonStr === '청산' || reasonStr.includes('강제청산') || reasonStr.includes('청산(');
  const liquidated =
    Boolean(r.liquidated) || isLiqReason || (Number.isFinite(pctRaw) && pctRaw <= -99.9);
  const pct = Number.isFinite(pctRaw) ? Math.max(-100, pctRaw) : liquidated ? -100 : 0;
  const ts = pickTs(r, fallbackTs);
  const chartMs = pickChartMs(r, mode);
  const id = typeof r.id === 'string' && r.id ? `${mode}:${r.id}` : undefined;
  return {id, ts, chartMs, pct, liquidated, mode};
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
  let totalChartMs = 0;
  const rawPoints: number[] = [startBal];

  for (const t of selected) {
    const effPct = Math.max(-100, Number.isFinite(t.pct) ? t.pct : t.liquidated ? -100 : 0);
    sumPct += effPct;
    if (Number.isFinite(t.chartMs) && t.chartMs > 0) totalChartMs += t.chartMs;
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
    totalChartMs,
    points: sampleEquityPoints(rawPoints, 64),
    earliestTs,
    latestTs,
    totalAvailable: scopeFiltered.length,
    shortLabel,
    comparison,
  };
}

