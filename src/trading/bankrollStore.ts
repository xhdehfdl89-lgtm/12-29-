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
