export type InsightSourceId = 'all' | 'game' | 'candle' | 'real' | 'virtual';

export interface TradeLike {
  id?: string;
  symbol?: string;
  tf?: string;
  side?: string;
  entry?: number;
  exit?: number;
  pct?: number;
  rawPct?: number;
  usedLev?: number;
  reason?: string;
  liquidated?: boolean;
  maePrice?: number | null;
  mfePrice?: number | null;
  maePct?: number | null;
  mfePct?: number | null;
  bars?: number;
  barsHeld?: number;
  halfDone?: boolean | null;
  firstHalfPct?: number | null;
  secondHalfPct?: number | null;
  noHalfPct?: number | null;
  noHalfReason?: string | null;
  noHalfLiq?: boolean | null;
  noHalfBars?: number | null;
  tpSweep?: Record<string, number> | null;
  trailUsedLev?: number | null;
  trailPresetName?: string | null;
  halfRatio?: number | null;
  noHalf?: boolean | null;
  sessId?: string;
  source?: string;
  origPct?: number;
  entryMa200?: number | null;
  trendAlign?: 'follow' | 'counter' | null;
  status?: string;
  ts?: number;
  closeTime?: number;
  createdAt?: number;
}

export interface CoreStats {
  count: number;
  wins: number;
  losses: number;
  liqs: number;
  wr: number;
  avgPct: number;
  sumPct: number;
  cumPct: number;
  mddPct: number;
  pf: number | null; // null if no losses or no trades
  avgWin: number | null;
  avgLoss: number | null;
  avgBars: number | null;
  maxLoss: number | null;
  maxWin: number | null;
}

export function isLiquidatedReason(reason?: string | null): boolean {
  if (typeof reason !== 'string') return false;
  const r = reason.trim();
  if (!r) return false;
  return r === '청산' || r.includes('강제청산') || r.includes('청산(');
}

export function isLiquidatedTrade(tr: TradeLike, pct?: number): boolean {
  if (tr.liquidated) return true;
  const p =
    pct != null && Number.isFinite(Number(pct))
      ? Number(pct)
      : Number.isFinite(Number(tr.pct))
        ? Number(tr.pct)
        : 0;
  if (p <= -99.9) return true;
  if (isLiquidatedReason(tr.reason)) return true;
  return false;
}

const SINGLE_CANDLE_REASONS = new Set(['적중', '빗나감', '보합', '강제청산', '청산', '-']);

export function isCandleTrailingTrade(tr: TradeLike): boolean {
  if (
    tr.trailUsedLev != null &&
    Number.isFinite(Number(tr.trailUsedLev)) &&
    Number(tr.trailUsedLev) > 0
  ) {
    return true;
  }
  if (typeof tr.trailPresetName === 'string' && tr.trailPresetName.trim().length > 0) {
    return true;
  }
  if (tr.halfDone != null) return true;
  if (tr.noHalfPct != null && Number.isFinite(Number(tr.noHalfPct))) return true;
  if (tr.tpSweep && typeof tr.tpSweep === 'object' && Object.keys(tr.tpSweep).length > 0) {
    return true;
  }
  const bars = Number(tr.barsHeld ?? tr.bars);
  if (Number.isFinite(bars) && bars > 1) return true;
  if (typeof tr.reason === 'string') {
    const r = tr.reason.trim();
    if (r && !SINGLE_CANDLE_REASONS.has(r)) {
      if (
        r.includes('반익') ||
        r.includes('트레일') ||
        r.includes('손절') ||
        r.includes('익절') ||
        r.includes('홀딩') ||
        r.includes('본절') ||
        r.includes('마감') ||
        r.includes('SL') ||
        r.includes('TP')
      ) {
        return true;
      }
    }
  }
  return false;
}

export function isCandleTradeSource(tr: TradeLike, mode?: InsightSourceId): boolean {
  if (mode === 'candle') return true;
  if (mode === 'game' || mode === 'real' || mode === 'virtual') return false;
  if (tr.source === 'candle') return true;
  if (typeof tr.sessId === 'string' && tr.sessId.length > 0) return true;
  if (typeof tr.reason === 'string') {
    const r = tr.reason.trim();
    if (r === '적중' || r === '빗나감') return true;
  }
  return false;
}

export interface ResolvedTradeResult {
  pct: number;
  liquidated: boolean;
  won: boolean;
  isCandleTrailing: boolean;
  isDirectionOnly: boolean;
}

export function resolveTradeResult(
  tr: TradeLike,
  mode?: InsightSourceId,
  feeRate?: number,
): ResolvedTradeResult {
  const levPct = Number.isFinite(Number(tr.pct))
    ? Math.max(-100, Number(tr.pct))
    : 0;
  const liquidated = isLiquidatedTrade(tr, levPct);
  const isCandle = isCandleTradeSource(tr, mode);
  const isCandleTrailing = isCandle && isCandleTrailingTrade(tr);
  const isDirectionOnly = isCandle && !isCandleTrailing;

  if (liquidated) {
    return {
      pct: -100,
      liquidated: true,
      won: false,
      isCandleTrailing,
      isDirectionOnly,
    };
  }

  if (isDirectionOnly) {
    const raw1x =
      tr.rawPct != null && Number.isFinite(Number(tr.rawPct))
        ? Math.max(-100, Number(tr.rawPct))
        : levPct;
    const rawFee = Number(feeRate);
    const fee =
      feeRate != null && Number.isFinite(rawFee) ? Math.max(0, rawFee) : 0.05;
    const ep = Number(tr.entry) || 0;
    const xp = Number(tr.exit) || 0;
    const fee1x = fee > 0 ? fee * (ep > 0 && xp > 0 ? 1 + xp / ep : 2) : 0;
    const net1x = Math.max(-100, Math.round((raw1x - fee1x) * 100) / 100);
    return {
      pct: net1x,
      liquidated: net1x <= -99.9,
      won: net1x >= 0,
      isCandleTrailing: false,
      isDirectionOnly: true,
    };
  }

  return {
    pct: levPct,
    liquidated: false,
    won: levPct >= 0,
    isCandleTrailing,
    isDirectionOnly: false,
  };
}

export function computeCoreStats(
  items: {pct: number; liquidated?: boolean; bars?: number | null}[],
): CoreStats {
  const count = items.length;
  if (!count) {
    return {
      count: 0,
      wins: 0,
      losses: 0,
      liqs: 0,
      wr: 0,
      avgPct: 0,
      sumPct: 0,
      cumPct: 0,
      mddPct: 0,
      pf: null,
      avgWin: null,
      avgLoss: null,
      avgBars: null,
      maxLoss: null,
      maxWin: null,
    };
  }
  let wins = 0;
  let losses = 0;
  let liqs = 0;
  let sumPct = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let eq = 1;
  let pk = 1;
  let mdd = 0;
  let barSum = 0;
  let barCnt = 0;
  let maxWin = -Infinity;
  let maxLoss = Infinity;

  for (const it of items) {
    const raw = Number(it.pct);
    const p = Number.isFinite(raw) ? Math.max(-100, raw) : 0;
    const isLiq = !!it.liquidated || p <= -99.9;
    const eff = isLiq ? -100 : p;
    if (isLiq) liqs++;
    if (eff >= 0) {
      wins++;
      grossWin += eff;
    } else {
      losses++;
      grossLoss += Math.abs(eff);
    }
    if (eff > maxWin) maxWin = eff;
    if (eff < maxLoss) maxLoss = eff;
    sumPct += eff;
    eq = Math.max(0, eq * (1 + eff / 100));
    if (eq > pk) pk = eq;
    const dd = pk > 0 ? (pk - eq) / pk : 1;
    if (dd > mdd) mdd = dd;
    if (it.bars != null && Number.isFinite(it.bars) && it.bars > 0) {
      barSum += it.bars;
      barCnt++;
    }
  }

  return {
    count,
    wins,
    losses,
    liqs,
    wr: (wins / count) * 100,
    avgPct: sumPct / count,
    sumPct,
    cumPct: (eq - 1) * 100,
    mddPct: mdd * 100,
    pf: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99.99 : null,
    avgWin: wins > 0 ? grossWin / wins : null,
    avgLoss: losses > 0 ? -grossLoss / losses : null,
    avgBars: barCnt > 0 ? barSum / barCnt : null,
    maxWin: Number.isFinite(maxWin) ? maxWin : null,
    maxLoss: Number.isFinite(maxLoss) ? maxLoss : null,
  };
}

function getTradeBars(tr: TradeLike): number | null {
  const b = Number(tr.barsHeld ?? tr.bars);
  return Number.isFinite(b) && b > 0 ? b : null;
}

function getTradeMae1x(tr: TradeLike): number | null {
  if (
    tr.maePct != null &&
    Number.isFinite(Number(tr.maePct)) &&
    Number(tr.maePct) >= 0
  ) {
    return Number(tr.maePct);
  }
  const ep = Number(tr.entry) || 0;
  const mp = Number(tr.maePrice) || 0;
  if (ep > 0 && mp > 0) {
    const isLong = (tr.side || '').toUpperCase() === 'LONG';
    const isShort = (tr.side || '').toUpperCase() === 'SHORT';
    if (isLong) return Math.max(0, ((ep - mp) / ep) * 100);
    if (isShort) return Math.max(0, ((mp - ep) / ep) * 100);
  }
  return null;
}

function getTradeMfe1x(tr: TradeLike): number | null {
  if (
    tr.mfePct != null &&
    Number.isFinite(Number(tr.mfePct)) &&
    Number(tr.mfePct) >= 0
  ) {
    return Number(tr.mfePct);
  }
  const ep = Number(tr.entry) || 0;
  const mp = Number(tr.mfePrice) || 0;
  if (ep > 0 && mp > 0) {
    const isLong = (tr.side || '').toUpperCase() === 'LONG';
    const isShort = (tr.side || '').toUpperCase() === 'SHORT';
    if (isLong) return Math.max(0, ((mp - ep) / ep) * 100);
    if (isShort) return Math.max(0, ((ep - mp) / ep) * 100);
  }
  return null;
}

function getTrendAlign(tr: TradeLike): 'follow' | 'counter' | null {
  if (tr.trendAlign === 'follow' || tr.trendAlign === 'counter') {
    return tr.trendAlign;
  }
  const side = (tr.side || '').toUpperCase();
  const ep = Number(tr.entry) || 0;
  const ma = Number(tr.entryMa200) || 0;
  if ((side !== 'LONG' && side !== 'SHORT') || ep <= 0 || ma <= 0 || ep === ma) {
    return null;
  }
  return (side === 'LONG' && ep > ma) || (side === 'SHORT' && ep < ma)
    ? 'follow'
    : 'counter';
}

function getTfKey(tr: TradeLike): '1h' | '4h' | '1d' | 'other' {
  const t = String(tr.tf || '4h').trim().toLowerCase();
  if (t === '1h') return '1h';
  if (t === '4h') return '4h';
  if (t === '1d') return '1d';
  return 'other';
}

function calcRoundTripFeePct(lev: number, feeRate: number): number {
  const f = Math.max(0, Number(feeRate) || 0);
  return f * 2 * Math.max(1, lev);
}

// ---------------------------------------------------------------------------
// 1. 반익절 O vs X
// ---------------------------------------------------------------------------
export interface PartialComparisonRow {
  id: string;
  symbol: string;
  tf: string;
  side: string;
  withPct: number;
  noPct: number;
  diffPct: number;
  mode: 'exact' | 'reconstructed' | 'untouched';
  halfDone: boolean;
}

export interface PartialAnalysis {
  totalTracked: number;
  exactCount: number;
  reconCount: number;
  untouchedCount: number;
  untrackedCount: number;
  halfHitCount: number;
  withHalf: CoreStats;
  noHalf: CoreStats;
  savedByHalf: number;
  cappedByHalf: number;
  tieCount: number;
  deltaAvgPct: number;
  deltaCumPct: number;
  deltaMddPct: number;
  verdict: 'with' | 'without' | 'tie' | 'insufficient';
  summary: string;
  recentRows: PartialComparisonRow[];
}

export function computePartialAnalysis(trades: TradeLike[]): PartialAnalysis {
  const withItems: {pct: number; liquidated?: boolean; bars?: number | null}[] =
    [];
  const noItems: {pct: number; liquidated?: boolean; bars?: number | null}[] =
    [];
  const rows: PartialComparisonRow[] = [];

  let exactCount = 0;
  let reconCount = 0;
  let untouchedCount = 0;
  let untrackedCount = 0;
  let halfHitCount = 0;
  let savedByHalf = 0;
  let cappedByHalf = 0;
  let tieCount = 0;

  for (let i = 0; i < trades.length; i++) {
    const tr = trades[i];
    if (!tr) continue;
    const withP = Number.isFinite(Number(tr.pct))
      ? Math.max(-100, Number(tr.pct))
      : 0;
    const withLiq = isLiquidatedTrade(tr, withP);
    const effWithP = withLiq ? -100 : withP;
    const bars = getTradeBars(tr);

    let noP: number | null = null;
    let noLiq = false;
    let mode: 'exact' | 'reconstructed' | 'untouched' | null = null;

    if (
      tr.noHalfPct != null &&
      Number.isFinite(Number(tr.noHalfPct))
    ) {
      const rawNoP = Math.max(-100, Number(tr.noHalfPct));
      noLiq =
        !!tr.noHalfLiq ||
        rawNoP <= -99.9 ||
        isLiquidatedReason(tr.noHalfReason);
      noP = noLiq ? -100 : rawNoP;
      mode = 'exact';
      exactCount++;
      if (tr.halfDone) halfHitCount++;
    } else if (
      tr.halfDone === true &&
      tr.firstHalfPct != null &&
      Number.isFinite(Number(tr.firstHalfPct))
    ) {
      const _hr =
        tr.halfRatio != null &&
        Number.isFinite(Number(tr.halfRatio)) &&
        Number(tr.halfRatio) > 0 &&
        Number(tr.halfRatio) < 1
          ? Number(tr.halfRatio)
          : 0.5;
      const recon =
        tr.secondHalfPct != null && Number.isFinite(Number(tr.secondHalfPct))
          ? Number(tr.secondHalfPct)
          : (effWithP - _hr * Number(tr.firstHalfPct)) / (1 - _hr);
      const rawNoP = Math.max(-100, Math.round(recon * 100) / 100);
      noLiq = !!tr.noHalfLiq || rawNoP <= -99.9 || isLiquidatedReason(tr.noHalfReason);
      noP = noLiq ? -100 : rawNoP;
      mode = 'reconstructed';
      reconCount++;
      halfHitCount++;
    } else if (
      tr.halfDone === false ||
      ((!isCandleTradeSource(tr) || isCandleTrailingTrade(tr)) &&
        typeof tr.reason === 'string' &&
        (tr.reason.includes('초기손절') ||
          isLiquidatedReason(tr.reason) ||
          tr.reason.includes('손절(SL)')) &&
        !tr.reason.includes('반익'))
    ) {
      noP = effWithP;
      noLiq = withLiq;
      mode = 'untouched';
      untouchedCount++;
    } else if (
      typeof tr.reason === 'string' &&
      !tr.reason.includes('반익') &&
      tr.halfDone == null &&
      (tr.reason.includes('적중') || tr.reason.includes('빗나감'))
    ) {
      untrackedCount++;
      continue;
    } else {
      untrackedCount++;
      continue;
    }

    if (noP == null || mode == null) continue;
    withItems.push({pct: effWithP, liquidated: withLiq, bars});
    noItems.push({
      pct: noP,
      liquidated: noLiq,
      bars:
        tr.noHalfBars != null && Number.isFinite(Number(tr.noHalfBars))
          ? Number(tr.noHalfBars)
          : bars,
    });

    const diff = effWithP - noP;
    if (diff > 0.05) savedByHalf++;
    else if (diff < -0.05) cappedByHalf++;
    else tieCount++;

    rows.push({
      id: tr.id || `p_${i}`,
      symbol: tr.symbol || '-',
      tf: getTfKey(tr) === 'other' ? tr.tf || '-' : getTfKey(tr).toUpperCase(),
      side: (tr.side || '').toUpperCase(),
      withPct: effWithP,
      noPct: noP,
      diffPct: diff,
      mode,
      halfDone: !!tr.halfDone || mode === 'reconstructed',
    });
  }

  const withHalf = computeCoreStats(withItems);
  const noHalf = computeCoreStats(noItems);
  const totalTracked = withItems.length;
  const deltaAvgPct = totalTracked ? withHalf.avgPct - noHalf.avgPct : 0;
  const deltaCumPct = totalTracked ? withHalf.cumPct - noHalf.cumPct : 0;
  const deltaMddPct = totalTracked ? withHalf.mddPct - noHalf.mddPct : 0;

  let verdict: PartialAnalysis['verdict'] = 'insufficient';
  let summary =
    '반익절 비교 가능한 기록이 아직 부족합니다. 트레일링/반익 모드로 거래하면 동일 캔들 기준 반익 O/X가 자동 비교 저장됩니다.';

  if (totalTracked > 0 && halfHitCount === 0) {
    verdict = 'tie';
    summary = `비교 가능한 ${totalTracked}건 중 반익 구간에 도달한 거래가 아직 없어 현재까지는 반익 O/X 결과가 동일합니다.`;
  } else if (totalTracked >= 1 && halfHitCount > 0) {
    const scoreDiff =
      (withHalf.cumPct - noHalf.cumPct) * 0.6 +
      (withHalf.avgPct - noHalf.avgPct) * 2 +
      (noHalf.mddPct - withHalf.mddPct) * 0.4;
    if (halfHitCount < 3 && Math.abs(deltaAvgPct) < 0.25) {
      verdict = 'insufficient';
      summary = `반익 도달 표본이 ${halfHitCount}건으로 아직 적습니다. 최소 10건 이상 쌓이면 확실한 경향이 보입니다.`;
    } else if (scoreDiff > 0.35 || deltaCumPct > 1.5 || deltaAvgPct > 0.2) {
      verdict = 'with';
      summary = `반익 O가 평균 ${deltaAvgPct >= 0 ? '+' : ''}${deltaAvgPct.toFixed(2)}%p, 누적 ${deltaCumPct >= 0 ? '+' : ''}${deltaCumPct.toFixed(1)}%p 우세합니다 (방어 성공 ${savedByHalf}건 vs 수익 제한 ${cappedByHalf}건).`;
    } else if (scoreDiff < -0.35 || deltaCumPct < -1.5 || deltaAvgPct < -0.2) {
      verdict = 'without';
      summary = `반익 X(100% 홀딩)가 평균 ${Math.abs(deltaAvgPct).toFixed(2)}%p, 누적 ${Math.abs(deltaCumPct).toFixed(1)}%p 더 높습니다 (수익 제한 ${cappedByHalf}건 vs 방어 ${savedByHalf}건).`;
    } else {
      verdict = 'tie';
      summary = `현재까지 반익 O와 반익 X의 수익률 차이가 크지 않습니다 (방어 ${savedByHalf}건 · 제한 ${cappedByHalf}건 · MDD 차이 ${deltaMddPct >= 0 ? '+' : ''}${deltaMddPct.toFixed(1)}%p).`;
    }
  }

  return {
    totalTracked,
    exactCount,
    reconCount,
    untouchedCount,
    untrackedCount,
    halfHitCount,
    withHalf,
    noHalf,
    savedByHalf,
    cappedByHalf,
    tieCount,
    deltaAvgPct,
    deltaCumPct,
    deltaMddPct,
    verdict,
    summary,
    recentRows: rows.slice(-8).reverse(),
  };
}

// ---------------------------------------------------------------------------
// 2. 1시간봉 vs 4시간봉
// ---------------------------------------------------------------------------
export interface TimeframeAnalysis {
  h1: CoreStats;
  h4: CoreStats;
  d1: CoreStats;
  otherCount: number;
  verdict: '1h' | '4h' | 'tie' | 'insufficient';
  summary: string;
  lowSampleNote: string | null;
}

export function computeTimeframeAnalysis(
  trades: TradeLike[],
  mode?: InsightSourceId,
  feeRate?: number,
): TimeframeAnalysis {
  const b1: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const b4: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const bd: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  let otherCount = 0;

  for (const tr of trades) {
    if (!tr) continue;
    const res = resolveTradeResult(tr, mode, feeRate);
    const item = {
      pct: res.pct,
      liquidated: res.liquidated,
      bars: getTradeBars(tr),
    };
    const k = getTfKey(tr);
    if (k === '1h') b1.push(item);
    else if (k === '4h') b4.push(item);
    else if (k === '1d') bd.push(item);
    else otherCount++;
  }

  const h1 = computeCoreStats(b1);
  const h4 = computeCoreStats(b4);
  const d1 = computeCoreStats(bd);

  let verdict: TimeframeAnalysis['verdict'] = 'insufficient';
  let summary =
    '1시간봉과 4시간봉 매매 기록이 모두 쌓이면 어느 타임프레임이 유리한지 바로 판정됩니다.';
  let lowSampleNote: string | null = null;

  if (h1.count > 0 && h4.count > 0) {
    if (h1.count < 10 || h4.count < 10) {
      lowSampleNote = `표본 주의: 1H ${h1.count}건 · 4H ${h4.count}건 (각 15건 이상일 때 신뢰도가 높습니다)`;
    }
    const diffAvg = h1.avgPct - h4.avgPct;
    const diffWr = h1.wr - h4.wr;
    const diffCum = h1.cumPct - h4.cumPct;
    if (Math.abs(diffAvg) < 0.25 && Math.abs(diffWr) < 2) {
      verdict = 'tie';
      summary = `1시간봉(${h1.wr.toFixed(1)}%)과 4시간봉(${h4.wr.toFixed(1)}%)의 현재 성적이 비슷합니다.`;
    } else if (diffAvg + diffWr * 0.08 + diffCum * 0.01 > 0) {
      verdict = '1h';
      summary = `1시간봉이 평균 ${diffAvg >= 0 ? '+' : ''}${diffAvg.toFixed(2)}%p, 승률 ${diffWr >= 0 ? '+' : ''}${diffWr.toFixed(1)}%p 우세합니다.`;
    } else {
      verdict = '4h';
      summary = `4시간봉이 평균 ${Math.abs(diffAvg).toFixed(2)}%p, 승률 ${Math.abs(diffWr).toFixed(1)}%p 우세합니다.`;
    }
  } else if (h1.count > 0) {
    verdict = 'insufficient';
    summary = `1시간봉 ${h1.count}건 기록됨 (승률 ${h1.wr.toFixed(1)}%). 비교를 위해 4시간봉 기록도 쌓아보세요.`;
  } else if (h4.count > 0) {
    verdict = 'insufficient';
    summary = `4시간봉 ${h4.count}건 기록됨 (승률 ${h4.wr.toFixed(1)}%). 비교를 위해 1시간봉 기록도 쌓아보세요.`;
  } else if (d1.count > 0) {
    verdict = 'insufficient';
    summary = `일봉(1D) ${d1.count}건 기록됨 (승률 ${d1.wr.toFixed(1)}%, 평균 ${d1.avgPct >= 0 ? '+' : ''}${d1.avgPct.toFixed(2)}%). 1H·4H와 비교하려면 해당 기록도 쌓아보세요.`;
  }
  if (d1.count > 0 && (h1.count > 0 || h4.count > 0)) {
    summary += ` (참고: 1D ${d1.count}건 · 승률 ${d1.wr.toFixed(1)}%)`;
  }

  return {h1, h4, d1, otherCount, verdict, summary, lowSampleNote};
}

// ---------------------------------------------------------------------------
// 3. 최적 스탑로스 (SL) 분석
// ---------------------------------------------------------------------------
export interface SlCandidate {
  slLevPct: number | null;
  sl1xPct: number | null;
  cumPct: number;
  avgPct: number;
  mddPct: number;
  wr: number;
  pf: number | null;
  wins: number;
  losses: number;
  liqs: number;
  stopped: number;
  stopRate: number;
  score: number;
}

export interface SlOptimization {
  total: number;
  maeTracked: number;
  lev: number;
  best: SlCandidate | null;
  candidates: SlCandidate[];
  winMaeAvg1x: number | null;
  winMaeP75_1x: number | null;
  winMaeMax1x: number | null;
  lossMaeAvg1x: number | null;
  summary: string;
}

function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * p)),
  );
  return sorted[idx];
}

export function computeSlOptimization(
  trades: TradeLike[],
  lev: number,
  feeRate: number,
): SlOptimization {
  const cLev = Math.max(1, Number(lev) || 5);
  const fee = Math.max(0, Number(feeRate) || 0);
  const valid = trades.filter(Boolean);

  const winMaes: number[] = [];
  const lossMaes: number[] = [];
  let maeTracked = 0;

  for (const tr of valid) {
    const mae1 = getTradeMae1x(tr);
    if (mae1 != null) {
      maeTracked++;
      const p = Number.isFinite(Number(tr.pct))
        ? Math.max(-100, Number(tr.pct))
        : 0;
      const liq = isLiquidatedTrade(tr, p);
      if (!liq && p >= 0) winMaes.push(mae1);
      else lossMaes.push(mae1);
    }
  }
  winMaes.sort((a, b) => a - b);
  lossMaes.sort((a, b) => a - b);

  const winMaeAvg1x = winMaes.length
    ? winMaes.reduce((a, b) => a + b, 0) / winMaes.length
    : null;
  const winMaeP75_1x = percentile(winMaes, 0.75);
  const winMaeMax1x = winMaes.length ? winMaes[winMaes.length - 1] : null;
  const lossMaeAvg1x = lossMaes.length
    ? lossMaes.reduce((a, b) => a + b, 0) / lossMaes.length
    : null;

  if (!valid.length) {
    return {
      total: 0,
      maeTracked: 0,
      lev: cLev,
      best: null,
      candidates: [],
      winMaeAvg1x,
      winMaeP75_1x,
      winMaeMax1x,
      lossMaeAvg1x,
      summary: '스탑로스 최적화 계산을 위한 매매 기록이 아직 없습니다.',
    };
  }

  const slList: (number | null)[] = [
    2,
    3,
    4,
    5,
    7,
    10,
    12,
    15,
    20,
    25,
    30,
    50,
    null,
  ];
  const candidates: SlCandidate[] = [];

  for (const slPct of slList) {
    let eq = 1;
    let pk = 1;
    let mdd = 0;
    let wins = 0;
    let losses = 0;
    let liqs = 0;
    let stopped = 0;
    let sum = 0;
    let grossWin = 0;
    let grossLoss = 0;

    for (const tr of valid) {
      const pct = Number.isFinite(Number(tr.pct)) ? Number(tr.pct) : 0;
      const trLev = Math.max(1, Number(tr.usedLev) || cLev);
      const rawP =
        tr.rawPct != null && Number.isFinite(Number(tr.rawPct))
          ? Number(tr.rawPct)
          : pct / trLev;
      const mae1Found = getTradeMae1x(tr);
      const mae1x =
        mae1Found != null ? mae1Found : pct < 0 ? Math.abs(pct) / trLev : 0;
      const feeRound = calcRoundTripFeePct(cLev, fee);

      const hasRawPct =
        tr.rawPct != null && Number.isFinite(Number(tr.rawPct));
      const adverseRoe = mae1x * cLev + feeRound;
      const origLiq = isLiquidatedTrade(tr, pct) && cLev >= trLev;

      let rPct = 0;
      if (adverseRoe >= 99.9) {
        rPct = -100;
      } else if (slPct != null && adverseRoe >= slPct) {
        stopped++;
        rPct = Math.max(-100, -slPct);
      } else {
        const scaled =
          trLev === cLev
            ? pct
            : hasRawPct
              ? Math.max(-100, rawP * cLev - feeRound)
              : Math.max(-100, rawP * cLev);
        rPct = origLiq ? -100 : scaled;
      }

      if (rPct >= 0) {
        wins++;
        grossWin += rPct;
      } else {
        losses++;
        grossLoss += Math.abs(rPct);
      }
      if (rPct <= -99.9) liqs++;
      sum += rPct;
      eq = Math.max(0, eq * (1 + rPct / 100));
      if (eq > pk) pk = eq;
      const dd = pk > 0 ? (pk - eq) / pk : 1;
      if (dd > mdd) mdd = dd;
    }

    const cumPct = (eq - 1) * 100;
    const wr = (wins / valid.length) * 100;
    const pf =
      grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99.99 : null;
    const score =
      eq > 1
        ? Math.log(eq) / (1 + 2.5 * mdd + 4 * mdd * mdd)
        : eq - 1 - mdd;

    candidates.push({
      slLevPct: slPct,
      sl1xPct: slPct != null ? slPct / cLev : null,
      cumPct,
      avgPct: sum / valid.length,
      mddPct: mdd * 100,
      wr,
      pf,
      wins,
      losses,
      liqs,
      stopped,
      stopRate: (stopped / valid.length) * 100,
      score,
    });
  }

  const best =
    [...candidates].sort(
      (a, b) => b.score - a.score || b.cumPct - a.cumPct,
    )[0] || null;

  let summary = '데이터를 바탕으로 위험 대비 수익이 가장 좋은 손절폭을 계산했습니다.';
  if (best) {
    const label =
      best.slLevPct != null
        ? `-${best.slLevPct}% (1x -${best.sl1xPct!.toFixed(2)}%)`
        : '손절 없음';
    const maeHint =
      winMaeP75_1x != null
        ? ` · 수익 거래 75%의 최대 역행폭은 1x -${winMaeP75_1x.toFixed(2)}%(-${(winMaeP75_1x * cLev).toFixed(1)}%) 이내`
        : '';
    summary = `${cLev}배 기준 추천 SL: ${label} · 예상 복리 ${best.cumPct >= 0 ? '+' : ''}${best.cumPct.toFixed(1)}% · MDD ${best.mddPct.toFixed(1)}%${maeHint}`;
  }

  return {
    total: valid.length,
    maeTracked,
    lev: cLev,
    best,
    candidates,
    winMaeAvg1x,
    winMaeP75_1x,
    winMaeMax1x,
    lossMaeAvg1x,
    summary,
  };
}

// ---------------------------------------------------------------------------
// 4. 추세추종 vs 역추세 (MA200) + 1H/4H 교차 분석
// ---------------------------------------------------------------------------
export interface TrendAnalysis {
  follow: CoreStats;
  counter: CoreStats;
  untracked: number;
  h1Follow: CoreStats;
  h1Counter: CoreStats;
  h4Follow: CoreStats;
  h4Counter: CoreStats;
  d1Follow: CoreStats;
  d1Counter: CoreStats;
  verdict: 'follow' | 'counter' | 'tie' | 'insufficient';
  summary: string;
}

export function computeTrendAnalysis(
  trades: TradeLike[],
  mode?: InsightSourceId,
  feeRate?: number,
): TrendAnalysis {
  const fAll: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const cAll: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const h1F: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const h1C: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const h4F: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const h4C: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const d1F: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  const d1C: {pct: number; liquidated?: boolean; bars?: number | null}[] = [];
  let untracked = 0;

  for (const tr of trades) {
    if (!tr) continue;
    const align = getTrendAlign(tr);
    if (!align) {
      untracked++;
      continue;
    }
    const res = resolveTradeResult(tr, mode, feeRate);
    const item = {
      pct: res.pct,
      liquidated: res.liquidated,
      bars: getTradeBars(tr),
    };
    const tf = getTfKey(tr);
    if (align === 'follow') {
      fAll.push(item);
      if (tf === '1h') h1F.push(item);
      else if (tf === '4h') h4F.push(item);
      else if (tf === '1d') d1F.push(item);
    } else {
      cAll.push(item);
      if (tf === '1h') h1C.push(item);
      else if (tf === '4h') h4C.push(item);
      else if (tf === '1d') d1C.push(item);
    }
  }

  const follow = computeCoreStats(fAll);
  const counter = computeCoreStats(cAll);
  const h1Follow = computeCoreStats(h1F);
  const h1Counter = computeCoreStats(h1C);
  const h4Follow = computeCoreStats(h4F);
  const h4Counter = computeCoreStats(h4C);
  const d1Follow = computeCoreStats(d1F);
  const d1Counter = computeCoreStats(d1C);

  let verdict: TrendAnalysis['verdict'] = 'insufficient';
  let summary =
    'MA200 기준이 기록된 매매가 추세/역추세 양쪽에 쌓이면 내 스타일을 자동 판정합니다.';

  if (follow.count > 0 && counter.count > 0) {
    const diffAvg = follow.avgPct - counter.avgPct;
    const diffWr = follow.wr - counter.wr;
    const diffCum = follow.cumPct - counter.cumPct;
    if (Math.abs(diffAvg) < 0.25 && Math.abs(diffWr) < 2) {
      verdict = 'tie';
      summary = `추세추종(${follow.wr.toFixed(1)}%)과 역추세(${counter.wr.toFixed(1)}%)의 성적이 현재 비슷합니다.`;
    } else if (diffAvg + diffWr * 0.08 + diffCum * 0.01 > 0) {
      verdict = 'follow';
      summary = `추세추종이 평균 ${diffAvg >= 0 ? '+' : ''}${diffAvg.toFixed(2)}%p, 승률 ${diffWr >= 0 ? '+' : ''}${diffWr.toFixed(1)}%p 우세합니다.`;
    } else {
      verdict = 'counter';
      summary = `역추세 매매가 평균 ${Math.abs(diffAvg).toFixed(2)}%p, 승률 ${Math.abs(diffWr).toFixed(1)}%p 우세합니다.`;
    }
  } else if (follow.count > 0) {
    summary = `추세추종 ${follow.count}건 기록됨 (승률 ${follow.wr.toFixed(1)}%). 비교를 위해 역추세 표본도 쌓아보세요.`;
  } else if (counter.count > 0) {
    summary = `역추세 ${counter.count}건 기록됨 (승률 ${counter.wr.toFixed(1)}%). 비교를 위해 추세추종 표본도 쌓아보세요.`;
  }

  return {
    follow,
    counter,
    untracked,
    h1Follow,
    h1Counter,
    h4Follow,
    h4Counter,
    d1Follow,
    d1Counter,
    verdict,
    summary,
  };
}

// ---------------------------------------------------------------------------
// 5. 최적 반익절(Partial TP) % 분석
// ---------------------------------------------------------------------------
export const TP_SWEEP_LEVELS: (number | null)[] = [
  3,
  5,
  7,
  10,
  15,
  20,
  25,
  30,
  40,
  50,
  null,
];

export interface TpCandidate {
  tpLevPct: number | null; // null = 반익 없음(100% 홀딩)
  tp1xPct: number | null;
  cumPct: number;
  avgPct: number;
  mddPct: number;
  wr: number;
  pf: number | null;
  wins: number;
  losses: number;
  liqs: number;
  hitCount: number;
  hitRate: number;
  score: number;
}

export interface TpOptimization {
  total: number;
  exactCount: number;
  estimatedCount: number;
  untrackedCount: number;
  lev: number;
  best: TpCandidate | null;
  candidates: TpCandidate[];
  winMfeAvg1x: number | null;
  winMfeP50_1x: number | null;
  winMfeP75_1x: number | null;
  lossMfeAvg1x: number | null;
  summary: string;
}

export function computeTpOptimization(
  trades: TradeLike[],
  lev: number,
  feeRate: number,
): TpOptimization {
  const cLev = Math.max(1, Number(lev) || 5);
  const fee = Math.max(0, Number(feeRate) || 0);
  const feeRound = calcRoundTripFeePct(cLev, fee);

  const tracked: {
    tr: TradeLike;
    exact: boolean;
    trLev: number;
    mfe1x: number | null;
    holdPct: number;
    holdLiq: boolean;
    rawPct: number;
  }[] = [];

  const winMfes: number[] = [];
  const lossMfes: number[] = [];
  let exactCount = 0;
  let estimatedCount = 0;
  let untrackedCount = 0;

  for (const tr of trades) {
    if (!tr) continue;
    const pct = Number.isFinite(Number(tr.pct))
      ? Math.max(-100, Number(tr.pct))
      : 0;
    const trLev = Math.max(1, Number(tr.usedLev) || cLev);
    const rawPct =
      tr.rawPct != null && Number.isFinite(Number(tr.rawPct))
        ? Number(tr.rawPct)
        : pct / trLev;
    const mfe1x = getTradeMfe1x(tr);

    if (mfe1x != null) {
      const liq = isLiquidatedTrade(tr, pct);
      if (!liq && pct >= 0) winMfes.push(mfe1x);
      else lossMfes.push(mfe1x);
    }

    const hasSweep =
      tr.tpSweep &&
      typeof tr.tpSweep === 'object' &&
      Object.keys(tr.tpSweep).length > 0;

    if (hasSweep) {
      const noneRaw = tr.tpSweep!['none'];
      const holdPct = Number.isFinite(Number(noneRaw))
        ? Math.max(-100, Number(noneRaw))
        : pct;
      exactCount++;
      tracked.push({
        tr,
        exact: true,
        trLev,
        mfe1x,
        holdPct,
        holdLiq: holdPct <= -99.9 || isLiquidatedReason(tr.noHalfReason),
        rawPct,
      });
      continue;
    }

    if (mfe1x != null) {
      let holdPct = pct;
      if (tr.noHalfPct != null && Number.isFinite(Number(tr.noHalfPct))) {
        holdPct = Math.max(-100, Number(tr.noHalfPct));
      } else if (
        tr.halfDone === true &&
        tr.firstHalfPct != null &&
        Number.isFinite(Number(tr.firstHalfPct))
      ) {
        const _hr =
          tr.halfRatio != null &&
          Number.isFinite(Number(tr.halfRatio)) &&
          Number(tr.halfRatio) > 0 &&
          Number(tr.halfRatio) < 1
            ? Number(tr.halfRatio)
            : 0.5;
        const recon =
          tr.secondHalfPct != null && Number.isFinite(Number(tr.secondHalfPct))
            ? Number(tr.secondHalfPct)
            : (pct - _hr * Number(tr.firstHalfPct)) / (1 - _hr);
        holdPct = Math.max(-100, recon);
      }
      estimatedCount++;
      tracked.push({
        tr,
        exact: false,
        trLev,
        mfe1x,
        holdPct,
        holdLiq: isLiquidatedTrade(tr, holdPct),
        rawPct,
      });
      continue;
    }

    untrackedCount++;
  }

  winMfes.sort((a, b) => a - b);
  lossMfes.sort((a, b) => a - b);

  const winMfeAvg1x = winMfes.length
    ? winMfes.reduce((a, b) => a + b, 0) / winMfes.length
    : null;
  const winMfeP50_1x = percentile(winMfes, 0.5);
  const winMfeP75_1x = percentile(winMfes, 0.75);
  const lossMfeAvg1x = lossMfes.length
    ? lossMfes.reduce((a, b) => a + b, 0) / lossMfes.length
    : null;

  if (!tracked.length) {
    return {
      total: 0,
      exactCount: 0,
      estimatedCount: 0,
      untrackedCount,
      lev: cLev,
      best: null,
      candidates: [],
      winMfeAvg1x,
      winMfeP50_1x,
      winMfeP75_1x,
      lossMfeAvg1x,
      summary:
        '반익절 % 최적화를 계산할 MFE·스윕 데이터가 아직 없습니다. 앞으로 게임/봉판단을 실행하면 각 목표%(3%~50%/없음)의 정밀 시뮬 결과가 자동 저장됩니다.',
    };
  }

  const candidates: TpCandidate[] = [];

  for (const tpPct of TP_SWEEP_LEVELS) {
    let eq = 1;
    let pk = 1;
    let mdd = 0;
    let wins = 0;
    let losses = 0;
    let liqs = 0;
    let hitCount = 0;
    let sum = 0;
    let grossWin = 0;
    let grossLoss = 0;

    for (const item of tracked) {
      let rPct = 0;
      const key = tpPct == null ? 'none' : String(tpPct);
      const sweepLev = Math.max(1, Number(item.tr.trailUsedLev) || item.trLev);
      const sweepScale = cLev / sweepLev;
      const scale = cLev / item.trLev;

      if (item.exact && item.tr.tpSweep && item.tr.tpSweep[key] != null) {
        const stored = Number(item.tr.tpSweep[key]);
        if (Number.isFinite(stored)) {
          if (sweepLev === cLev) {
            rPct = Math.max(-100, stored);
          } else {
            // Scale smoothly if user previews at a different leverage than recorded
            rPct = stored <= -99.9 ? -100 : Math.max(-100, stored * sweepScale);
          }
          if (tpPct != null) {
            const noneVal = Number(item.tr.tpSweep['none']);
            const reached =
              item.mfe1x != null
                ? item.mfe1x * cLev >= tpPct
                : Number.isFinite(noneVal) && Math.abs(stored - noneVal) > 0.05;
            if (reached) hitCount++;
          }
        }
      } else {
        const scaledHold =
          item.trLev === cLev
            ? item.holdPct
            : item.holdLiq && cLev >= item.trLev
              ? -100
              : Math.max(-100, item.holdPct * scale);
        if (tpPct == null) {
          rPct = scaledHold;
        } else if (item.mfe1x != null && item.mfe1x * cLev >= tpPct) {
          hitCount++;
          const firstHalf = tpPct - feeRound;
          // Conservative breakeven/lock defense assumption on remaining 50%
          const secondHalf = Math.max(0, scaledHold);
          rPct = Math.max(
            -100,
            Math.round((firstHalf * 0.5 + secondHalf * 0.5) * 100) / 100,
          );
        } else {
          rPct = scaledHold;
        }
      }

      if (rPct >= 0) {
        wins++;
        grossWin += rPct;
      } else {
        losses++;
        grossLoss += Math.abs(rPct);
      }
      if (rPct <= -99.9) liqs++;
      sum += rPct;
      eq = Math.max(0, eq * (1 + rPct / 100));
      if (eq > pk) pk = eq;
      const dd = pk > 0 ? (pk - eq) / pk : 1;
      if (dd > mdd) mdd = dd;
    }

    const cumPct = (eq - 1) * 100;
    const wr = (wins / tracked.length) * 100;
    const pf =
      grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99.99 : null;
    const score =
      eq > 1
        ? Math.log(eq) / (1 + 2.5 * mdd + 4 * mdd * mdd)
        : eq - 1 - mdd;

    candidates.push({
      tpLevPct: tpPct,
      tp1xPct: tpPct != null ? tpPct / cLev : null,
      cumPct,
      avgPct: sum / tracked.length,
      mddPct: mdd * 100,
      wr,
      pf,
      wins,
      losses,
      liqs,
      hitCount,
      hitRate: (hitCount / tracked.length) * 100,
      score,
    });
  }

  const best =
    [...candidates].sort(
      (a, b) => b.score - a.score || b.cumPct - a.cumPct,
    )[0] || null;

  let summary = '반익절 목표 %별 위험 대비 수익률을 비교했습니다.';
  if (best) {
    const lbl =
      best.tpLevPct != null
        ? `+${best.tpLevPct}% (1x +${best.tp1xPct!.toFixed(2)}%)`
        : '반익 없음 (100% 홀딩)';
    const mfeHint =
      winMfeP50_1x != null
        ? ` · 수익 거래 중앙 도달폭 1x +${winMfeP50_1x.toFixed(2)}%(+${(winMfeP50_1x * cLev).toFixed(1)}%)`
        : '';
    summary = `${cLev}배 기준 추천 반익절: ${lbl} · 예상 복리 ${best.cumPct >= 0 ? '+' : ''}${best.cumPct.toFixed(1)}% · 승률 ${best.wr.toFixed(1)}%${mfeHint}`;
  }

  return {
    total: tracked.length,
    exactCount,
    estimatedCount,
    untrackedCount,
    lev: cLev,
    best,
    candidates,
    winMfeAvg1x,
    winMfeP50_1x,
    winMfeP75_1x,
    lossMfeAvg1x,
    summary,
  };
}

// ---------------------------------------------------------------------------
// 6. 봉판단 방향 연습 전용: 최적 레버리지 / SL% / 반익절% / 익절% 계산기
// ---------------------------------------------------------------------------
export interface DirectionPlan {
  total: number;
  wins: number;
  losses: number;
  flats: number;
  wr: number; // 순수 방향 적중률 (%)
  avg1x: number; // 1배 방향 평균 수익률 (%)
  cum1x: number; // 1배 복리 누적 수익률 (%)
  avgWin1x: number | null;
  avgLoss1x: number | null;
  pf1x: number | null;
  streak: {type: 'win' | 'loss' | 'none'; count: number};
  maeTracked: number;
  winMaeP50_1x: number | null;
  winMaeP75_1x: number | null;
  winMfeP50_1x: number | null;
  winMfeP75_1x: number | null;
  lossMaeAvg1x: number | null;
  // 추천 4대 핵심 세팅 (실제 데이터 시뮬 기반)
  recLev: number;
  safeLev: number;
  maxLev: number;
  sl1xPct: number;
  slLevPct: number;
  partial1xPct: number;
  partialLevPct: number;
  partialRr: number;
  tp1xPct: number;
  tpLevPct: number;
  tpRr: number;
  // 추천 세팅 기대 성과
  planWr: number;
  planExp1x: number;
  planAvgWin1x: number;
  planAvgLoss1x: number;
  planPf: number | null;
  breakEvenWr: number;
  planCumAtRecLev: number;
  planMddAtRecLev: number;
  confidence: 'none' | 'low' | 'mid' | 'high';
  positiveEdge: boolean;
  summary: string;
}

export function computeDirectionPlan(
  trades: TradeLike[],
  feeRate = 0.05,
): DirectionPlan {
  const fee = Math.max(0, Number(feeRate) || 0);
  const fee1xRound = fee * 2; // e.g. 0.05% taker * 2 = 0.10%
  const rows: {
    raw: number;
    net: number;
    mae: number | null;
    mfe: number | null;
    isWin: boolean;
  }[] = [];

  let wins = 0;
  let losses = 0;
  let flats = 0;
  let sum1x = 0;
  let eq1x = 1;
  let grossWin1x = 0;
  let grossLoss1x = 0;
  let maeTracked = 0;
  const winMaes: number[] = [];
  const winMfes: number[] = [];
  const lossMaes: number[] = [];

  for (const tr of trades) {
    if (!tr) continue;
    const trLev = Math.max(1, Number(tr.usedLev) || 5);
    const liq = isLiquidatedTrade(tr);
    const raw =
      tr.rawPct != null && Number.isFinite(Number(tr.rawPct))
        ? Number(tr.rawPct)
        : Number.isFinite(Number(tr.pct))
          ? Number(tr.pct) / trLev
          : 0;
    const ep = Number(tr.entry) || 0;
    const xp = Number(tr.exit) || 0;
    const fee1x = fee * (ep > 0 && xp > 0 ? 1 + xp / ep : 2);
    const mae = getTradeMae1x(tr);
    const mfe = getTradeMfe1x(tr);
    if (mae != null || mfe != null) maeTracked++;

    const effRaw = liq && raw >= 0 ? -Math.abs(100 / trLev) : raw;
    const net1x = liq ? -100 : Math.max(-100, effRaw - fee1x);
    const isWin = !liq && net1x > 1e-9;
    if (liq) {
      losses++;
      grossLoss1x += Math.abs(raw < 0 ? Math.max(-100, raw - fee1x) : 100 / trLev);
      if (mae != null) lossMaes.push(mae);
    } else if (net1x > 1e-9) {
      wins++;
      grossWin1x += net1x;
      if (mae != null) winMaes.push(mae);
      if (mfe != null) winMfes.push(mfe);
    } else if (net1x < -1e-9) {
      losses++;
      grossLoss1x += Math.abs(net1x);
      if (mae != null) lossMaes.push(mae);
    } else {
      flats++;
    }
    sum1x += net1x;
    eq1x = Math.max(0, eq1x * (1 + net1x / 100));
    rows.push({raw: effRaw, net: net1x, mae, mfe, isWin});
  }

  const total = rows.length;
  winMaes.sort((a, b) => a - b);
  winMfes.sort((a, b) => a - b);
  lossMaes.sort((a, b) => a - b);

  const winMaeP50_1x = percentile(winMaes, 0.5);
  const winMaeP75_1x = percentile(winMaes, 0.75);
  const winMfeP50_1x = percentile(winMfes, 0.5);
  const winMfeP75_1x = percentile(winMfes, 0.75);
  const lossMaeAvg1x = lossMaes.length
    ? lossMaes.reduce((a, b) => a + b, 0) / lossMaes.length
    : null;

  // 현재 연승/연패 계산 (수수료 차감 순수익 기준)
  let streakType: 'win' | 'loss' | 'none' = 'none';
  let streakCount = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i].net;
    if (Math.abs(r) <= 1e-9) {
      if (streakType === 'none') continue;
      break;
    }
    const t: 'win' | 'loss' = r > 0 ? 'win' : 'loss';
    if (streakType === 'none') {
      streakType = t;
      streakCount = 1;
    } else if (streakType === t) {
      streakCount++;
    } else {
      break;
    }
  }

  const wr = total ? (wins / total) * 100 : 0;
  const avg1x = total ? sum1x / total : 0;
  const cum1x = (eq1x - 1) * 100;
  const avgWin1x = wins > 0 ? grossWin1x / wins : null;
  const avgLoss1x = losses > 0 ? -grossLoss1x / losses : null;
  const pf1x =
    grossLoss1x > 0 ? grossWin1x / grossLoss1x : grossWin1x > 0 ? 99.99 : null;

  const confidence: DirectionPlan['confidence'] =
    total === 0 ? 'none' : total < 10 ? 'low' : total < 30 ? 'mid' : 'high';

  // 표본이 너무 적으면 보수적인 기본 가이드 반환
  if (total < 3) {
    const defSl = 1.2;
    const defLev = 3;
    const defPr = 1.5;
    const defTr = 2.5;
    return {
      total,
      wins,
      losses,
      flats,
      wr,
      avg1x,
      cum1x,
      avgWin1x,
      avgLoss1x,
      pf1x,
      streak: {type: streakType, count: streakCount},
      maeTracked,
      winMaeP50_1x,
      winMaeP75_1x,
      winMfeP50_1x,
      winMfeP75_1x,
      lossMaeAvg1x,
      recLev: defLev,
      safeLev: 2,
      maxLev: 5,
      sl1xPct: defSl,
      slLevPct: Number((defSl * defLev).toFixed(1)),
      partial1xPct: Number((defSl * defPr).toFixed(2)),
      partialLevPct: Number((defSl * defPr * defLev).toFixed(1)),
      partialRr: defPr,
      tp1xPct: Number((defSl * defTr).toFixed(2)),
      tpLevPct: Number((defSl * defTr * defLev).toFixed(1)),
      tpRr: defTr,
      planWr: wr,
      planExp1x: avg1x,
      planAvgWin1x: avgWin1x ?? 0,
      planAvgLoss1x: avgLoss1x ?? 0,
      planPf: pf1x,
      breakEvenWr: 40,
      planCumAtRecLev: 0,
      planMddAtRecLev: 0,
      confidence,
      positiveEdge: false,
      summary:
        total === 0
          ? '↑(롱) / ↓(숏)으로 봉 방향을 맞히면 내 적중률·변동폭에 맞춘 레버리지·손절·반익절·익절 %가 자동 계산됩니다.'
          : `표본이 ${total}건이라 보수적 기본 세팅을 표시 중입니다. 10건 이상 쌓이면 내 데이터 기반으로 정밀 최적화됩니다.`,
    };
  }

  // SL 후보(1배 가격 %) + 반익절 배수 + 최종 익절 배수 그리드 탐색
  const slSet = new Set<number>([0.6, 0.8, 1.0, 1.2, 1.5, 2.0, 2.5, 3.0, 4.0]);
  if (winMaeP75_1x != null && winMaeP75_1x > 0.2) {
    const snapped = Math.max(
      0.6,
      Math.min(5.0, Math.round(winMaeP75_1x * 1.15 * 10) / 10),
    );
    slSet.add(snapped);
  }
  const slCandidates = Array.from(slSet).sort((a, b) => a - b);
  const partialRrs = [1.5, 2.0, 2.5];
  const tpRrs = [2.5, 3.0, 4.0, 5.0];

  interface GridEval {
    sl1x: number;
    pRr: number;
    tRr: number;
    pWr: number;
    exp1x: number;
    avgWin: number;
    avgLoss: number;
    pf: number | null;
    mdd1x: number;
    score: number;
    outcomes: number[];
  }

  let bestEval: GridEval | null = null;

  for (const sl1x of slCandidates) {
    for (const pRr of partialRrs) {
      const p1x = sl1x * pRr;
      for (const tRr of tpRrs) {
        if (tRr < pRr + 0.5) continue;
        const t1x = sl1x * tRr;

        let eq = 1;
        let pk = 1;
        let mdd = 0;
        let pWins = 0;
        let gWin = 0;
        let gLoss = 0;
        let sum = 0;
        const outcomes: number[] = [];

        for (const r of rows) {
          const mae = r.mae != null ? r.mae : r.raw < 0 ? Math.abs(r.raw) : 0;
          const mfe = r.mfe != null ? r.mfe : r.raw > 0 ? r.raw : 0;

          let out: number;
          // 보수적 체결 순서: 역행이 SL에 닿았으면 손절 우선 처리
          if (mae >= sl1x) {
            out = -sl1x;
          } else if (mfe >= t1x) {
            // 반익절 50% + 최종익절 50%
            out = 0.5 * p1x + 0.5 * t1x;
          } else if (mfe >= p1x) {
            // 반익절 50% 확보 후 남은 50%는 본절 보호(또는 마감 수익)
            out = 0.5 * p1x + 0.5 * Math.max(0, r.raw);
          } else {
            out = r.raw;
          }

          out -= fee1xRound;
          outcomes.push(out);
          sum += out;
          if (out >= 0) {
            pWins++;
            gWin += out;
          } else {
            gLoss += Math.abs(out);
          }
          eq = Math.max(0, eq * (1 + out / 100));
          if (eq > pk) pk = eq;
          const dd = pk > 0 ? (pk - eq) / pk : 1;
          if (dd > mdd) mdd = dd;
        }

        const exp1x = sum / total;
        const pLosses = total - pWins;
        const avgWin = pWins > 0 ? gWin / pWins : 0;
        const avgLoss = pLosses > 0 ? gLoss / pLosses : sl1x + fee1xRound;
        const pf = gLoss > 0 ? gWin / gLoss : gWin > 0 ? 99.99 : null;
        // 수익·MDD 균형 점수 + 손실만 있을 때 SL 과대 확장 방지
        const score =
          eq > 1
            ? Math.log(eq) / (1 + 2.5 * mdd + 6 * mdd * mdd)
            : exp1x - mdd * 15 - sl1x * 0.08;

        if (!bestEval || score > bestEval.score) {
          bestEval = {
            sl1x,
            pRr,
            tRr,
            pWr: (pWins / total) * 100,
            exp1x,
            avgWin,
            avgLoss,
            pf,
            mdd1x: mdd * 100,
            score,
            outcomes,
          };
        }
      }
    }
  }

  const chosen = bestEval!;
  const sl1xPct = Number(chosen.sl1x.toFixed(2));
  const partial1xPct = Number((chosen.sl1x * chosen.pRr).toFixed(2));
  const tp1xPct = Number((chosen.sl1x * chosen.tRr).toFixed(2));

  // 실현 손익비 기준 손익분기 승률
  const payoff =
    chosen.avgLoss > 0 ? chosen.avgWin / chosen.avgLoss : chosen.pRr;
  const breakEvenWr = payoff > 0 ? (1 / (1 + payoff)) * 100 : 50;

  // 추천 레버리지: 보수적 fractional Kelly + 1회 1R 리스크 한도(5~7%) + 청산 안전 여유(<= 50/SL%)
  const p = chosen.pWr / 100;
  const kellyF = payoff > 0 ? p - (1 - p) / payoff : 0;
  const positiveEdge = chosen.exp1x > 0 && kellyF > 0;
  const liqCap = Math.max(1, Math.min(20, Math.floor(50 / Math.max(0.6, sl1xPct))));

  let recLev = 1;
  let safeLev = 1;
  let maxLev = Math.min(liqCap, 4);

  if (positiveEdge) {
    const slFrac = sl1xPct / 100;
    const kellyLev = kellyF / Math.max(0.004, slFrac);
    const maxRiskPct = confidence === 'high' ? 7 : confidence === 'mid' ? 6 : 5;
    const riskCap = Math.max(1, Math.floor(maxRiskPct / Math.max(0.6, sl1xPct)));
    const confFactor = confidence === 'high' ? 0.30 : confidence === 'mid' ? 0.24 : 0.18;
    const rawRec = Math.round(kellyLev * confFactor);
    recLev = Math.max(2, Math.min(liqCap, riskCap, Math.max(2, rawRec)));
    safeLev = Math.max(1, Math.min(recLev, Math.round(recLev * 0.65)));
    maxLev = Math.max(recLev, Math.min(liqCap, Math.round(Math.min(liqCap, kellyLev * 0.45))));
  } else {
    recLev = 1;
    safeLev = 1;
    maxLev = Math.max(2, Math.min(liqCap, 3));
  }

  // 추천 레버리지 적용 시 예상 복리 / MDD 시뮬
  let eqR = 1;
  let pkR = 1;
  let mddR = 0;
  for (const out1x of chosen.outcomes) {
    const r = Math.max(-100, out1x * recLev);
    eqR = Math.max(0, eqR * (1 + r / 100));
    if (eqR > pkR) pkR = eqR;
    const dd = pkR > 0 ? (pkR - eqR) / pkR : 1;
    if (dd > mddR) mddR = dd;
  }
  const planCumAtRecLev = (eqR - 1) * 100;
  const planMddAtRecLev = mddR * 100;

  const slLevPct = Number((sl1xPct * recLev).toFixed(1));
  const partialLevPct = Number((partial1xPct * recLev).toFixed(1));
  const tpLevPct = Number((tp1xPct * recLev).toFixed(1));

  const summary = positiveEdge
    ? `적중률 ${wr.toFixed(1)}% · ${recLev}x 기준 SL -${sl1xPct.toFixed(2)}%(-${slLevPct}%) → 반익 +${partial1xPct.toFixed(2)}%(+${partialLevPct}% · ${chosen.pRr}R) → 익절 +${tp1xPct.toFixed(2)}%(+${tpLevPct}% · ${chosen.tRr}R)`
    : `현재 1배 기대값이 낮아 1x 저배율로 방향 적중률(손익분기 ${breakEvenWr.toFixed(1)}%)을 먼저 올리는 것을 권장합니다.`;

  return {
    total,
    wins,
    losses,
    flats,
    wr,
    avg1x,
    cum1x,
    avgWin1x,
    avgLoss1x,
    pf1x,
    streak: {type: streakType, count: streakCount},
    maeTracked,
    winMaeP50_1x,
    winMaeP75_1x,
    winMfeP50_1x,
    winMfeP75_1x,
    lossMaeAvg1x,
    recLev,
    safeLev,
    maxLev,
    sl1xPct,
    slLevPct,
    partial1xPct,
    partialLevPct,
    partialRr: chosen.pRr,
    tp1xPct,
    tpLevPct,
    tpRr: chosen.tRr,
    planWr: chosen.pWr,
    planExp1x: chosen.exp1x,
    planAvgWin1x: chosen.avgWin,
    planAvgLoss1x: -chosen.avgLoss,
    planPf: chosen.pf,
    breakEvenWr,
    planCumAtRecLev,
    planMddAtRecLev,
    confidence,
    positiveEdge,
    summary,
  };
}

