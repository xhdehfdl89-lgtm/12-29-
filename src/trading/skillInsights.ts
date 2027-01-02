export type InsightSourceId = 'all' | 'game' | 'real' | 'virtual' | 'candle';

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

export interface ResolvedTradeResult {
  pct: number;
  liquidated: boolean;
  won: boolean;
  isDirectionOnly: boolean;
  isCandleTrailing: boolean;
}

export function resolveTradeResult(
  tr: TradeLike,
  mode?: InsightSourceId,
  feeRate = 0.05,
): ResolvedTradeResult {
  const lev = Math.max(1, Number(tr.usedLev) || 5);
  const rawPct =
    tr.rawPct != null && Number.isFinite(Number(tr.rawPct))
      ? Number(tr.rawPct)
      : Number.isFinite(Number(tr.pct))
        ? Number(tr.pct) / lev
        : 0;
  const reasonStr = typeof tr.reason === 'string' ? tr.reason.trim() : '';
  const isCandleTrailing =
    mode === 'candle' &&
    (tr.trailUsedLev != null ||
      tr.halfDone != null ||
      (reasonStr !== '' &&
        reasonStr !== '적중' &&
        reasonStr !== '빗나감' &&
        reasonStr !== '보합' &&
        reasonStr !== '강제청산'));

  const fee1x = Math.max(0, Number(feeRate) || 0) * 2;
  const levPct = Number.isFinite(Number(tr.pct))
    ? Math.max(-100, Number(tr.pct))
    : Math.max(-100, (rawPct - fee1x) * lev);
  const liquidated = isLiquidatedTrade(tr, levPct);

  if (liquidated) {
    return {
      pct: -100,
      liquidated: true,
      won: false,
      isDirectionOnly: false,
      isCandleTrailing,
    };
  }

  const won = mode === 'candle' && !isCandleTrailing ? levPct > 1e-9 : levPct >= 0;

  return {
    pct: levPct,
    liquidated: false,
    won,
    isDirectionOnly: false,
    isCandleTrailing,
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
      (typeof tr.reason === 'string' &&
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
        '반익절 % 최적화를 계산할 MFE·스윕 데이터가 아직 없습니다. 앞으로 게임을 실행하면 각 목표%(3%~50%/없음)의 정밀 시뮬 결과가 자동 저장됩니다.',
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
// 6. 1봉 방향 연습 (Candle Direction) 맞춤 전략 추천
// ---------------------------------------------------------------------------
export interface DirectionPlan {
  total: number;
  wins: number;
  losses: number;
  wr: number;
  avg1x: number;
  avgWin1x: number | null;
  avgLoss1x: number | null;
  winMaeP50_1x: number | null;
  winMaeP75_1x: number | null;
  winMfeP50_1x: number | null;
  winMfeP75_1x: number | null;
  streak: {type: 'win' | 'loss' | 'none'; count: number};
  confidence: 'high' | 'mid' | 'low' | 'none';
  positiveEdge: boolean;
  recLev: number;
  safeLev: number;
  maxLev: number;
  sl1xPct: number;
  slLevPct: number;
  partialRr: number;
  partial1xPct: number;
  partialLevPct: number;
  tpRr: number;
  tp1xPct: number;
  tpLevPct: number;
  breakEvenWr: number;
  planExp1x: number;
  planPf: number | null;
  planCumAtRecLev: number;
  planMddAtRecLev: number;
  summary: string;
}

export function computeDirectionPlan(
  trades: TradeLike[],
  feeRate = 0.05,
): DirectionPlan {
  const valid = trades.filter(Boolean);
  const fee1x = Math.max(0, Number(feeRate) || 0) * 2;
  const total = valid.length;

  let wins = 0;
  let losses = 0;
  let sum1x = 0;
  let sumWin1x = 0;
  let sumLoss1x = 0;
  const winMaes: number[] = [];
  const winMfes: number[] = [];
  const allMaes: number[] = [];
  const allMfes: number[] = [];

  interface ParsedItem {
    net1x: number;
    won: boolean;
    liq: boolean;
    mae1x: number | null;
    mfe1x: number | null;
  }
  const parsed: ParsedItem[] = [];

  for (const tr of valid) {
    const lev = Math.max(1, Number(tr.usedLev) || 5);
    const raw1x =
      tr.rawPct != null && Number.isFinite(Number(tr.rawPct))
        ? Number(tr.rawPct)
        : Number.isFinite(Number(tr.pct))
          ? Number(tr.pct) / lev
          : 0;
    const net1x = raw1x - fee1x;
    const liq = isLiquidatedTrade(tr);
    const won = !liq && net1x > 1e-9;
    const mae1x = getTradeMae1x(tr);
    const mfe1x = getTradeMfe1x(tr);

    if (mae1x != null) allMaes.push(mae1x);
    if (mfe1x != null) allMfes.push(mfe1x);

    if (won) {
      wins++;
      sumWin1x += net1x;
      if (mae1x != null) winMaes.push(mae1x);
      if (mfe1x != null) winMfes.push(mfe1x);
    } else if (liq || net1x < -1e-9) {
      losses++;
      sumLoss1x += liq ? -100 / lev : net1x;
    }
    sum1x += liq ? -100 / lev : net1x;
    parsed.push({net1x, won, liq, mae1x, mfe1x});
  }

  let streakType: 'win' | 'loss' | 'none' = 'none';
  let streakCount = 0;
  for (let i = parsed.length - 1; i >= 0; i--) {
    const cur = parsed[i];
    const t: 'win' | 'loss' | 'none' = cur.won
      ? 'win'
      : cur.liq || cur.net1x < -1e-9
        ? 'loss'
        : 'none';
    if (t === 'none') break;
    if (streakType === 'none') {
      streakType = t;
      streakCount = 1;
    } else if (streakType === t) {
      streakCount++;
    } else {
      break;
    }
  }

  winMaes.sort((a, b) => a - b);
  winMfes.sort((a, b) => a - b);
  allMaes.sort((a, b) => a - b);
  allMfes.sort((a, b) => a - b);

  const winMaeP50_1x = percentile(winMaes, 0.5);
  const winMaeP75_1x = percentile(winMaes, 0.75);
  const winMfeP50_1x = percentile(winMfes, 0.5);
  const winMfeP75_1x = percentile(winMfes, 0.75);

  const wr = total > 0 ? (wins / total) * 100 : 0;
  const avg1x = total > 0 ? sum1x / total : 0;
  const avgWin1x = wins > 0 ? sumWin1x / wins : null;
  const avgLoss1x = losses > 0 ? sumLoss1x / losses : null;

  const baseMae = winMaeP75_1x ?? percentile(allMaes, 0.75);
  const baseMfe50 = winMfeP50_1x ?? percentile(allMfes, 0.5);
  const baseMfe75 = winMfeP75_1x ?? percentile(allMfes, 0.75);

  const sl1xPct =
    total >= 3 && baseMae != null && baseMae > 0
      ? Math.round(Math.max(0.5, Math.min(5.0, baseMae * 1.15)) * 100) / 100
      : 1.2;

  const rawPartialRr =
    total >= 3 && baseMfe50 != null && baseMfe50 > 0
      ? baseMfe50 / sl1xPct
      : 1.5;
  const partialRr =
    Math.round(Math.max(1.0, Math.min(3.0, rawPartialRr)) * 10) / 10;

  const rawTpRr =
    total >= 3 && baseMfe75 != null && baseMfe75 > 0
      ? Math.max(partialRr + 0.5, baseMfe75 / sl1xPct)
      : Math.max(partialRr + 1.0, 2.5);
  const tpRr = Math.round(Math.max(1.5, Math.min(5.0, rawTpRr)) * 10) / 10;

  const partial1xPct = Math.round(sl1xPct * partialRr * 100) / 100;
  const tp1xPct = Math.round(sl1xPct * tpRr * 100) / 100;

  const effWin1x = Math.max(0.05, (partial1xPct + tp1xPct) * 0.5 - fee1x);
  const effLoss1x = sl1xPct + fee1x;
  const breakEvenWr = (effLoss1x / (effWin1x + effLoss1x)) * 100;

  const sim1xList: number[] = [];
  let grossWin1x = 0;
  let grossLoss1x = 0;
  for (const it of parsed) {
    let r1 = 0;
    if (it.mae1x != null && it.mae1x >= sl1xPct && !it.won) {
      r1 = -effLoss1x;
    } else if (it.mfe1x != null && it.mfe1x >= tp1xPct && it.won) {
      r1 = (partial1xPct + tp1xPct) * 0.5 - fee1x;
    } else if (it.mfe1x != null && it.mfe1x >= partial1xPct) {
      r1 = partial1xPct * 0.5 - fee1x * 0.5 + Math.max(0, it.net1x) * 0.5;
    } else if (it.won) {
      r1 = Math.min(effWin1x, Math.max(0, it.net1x));
    } else if (it.liq || it.net1x < -1e-9) {
      r1 = -Math.min(effLoss1x, Math.abs(it.net1x));
    }
    sim1xList.push(r1);
    if (r1 >= 0) grossWin1x += r1;
    else grossLoss1x += Math.abs(r1);
  }

  const planExp1x =
    sim1xList.length > 0
      ? sim1xList.reduce((a, b) => a + b, 0) / sim1xList.length
      : 0;
  const planPf =
    grossLoss1x > 0
      ? grossWin1x / grossLoss1x
      : grossWin1x > 0
        ? 99.99
        : null;
  const positiveEdge = total >= 3 && (planExp1x > 0 || avg1x > 0);

  const maxLev = Math.max(1, Math.min(50, Math.floor(80 / Math.max(0.5, sl1xPct))));
  const winProb = total > 0 ? wins / total : 0;
  const rewardRisk = effWin1x / Math.max(0.1, effLoss1x);
  const kelly = Math.max(0, winProb - (1 - winProb) / Math.max(0.2, rewardRisk));
  const rawSafeLev =
    positiveEdge && kelly > 0
      ? Math.max(2, Math.round((kelly * 0.35 * 100) / Math.max(1, sl1xPct)))
      : 2;
  const safeLev = Math.max(1, Math.min(maxLev, Math.min(15, rawSafeLev)));
  const recLev =
    total < 3 || !positiveEdge
      ? Math.min(maxLev, 3)
      : Math.max(
          safeLev,
          Math.min(maxLev, Math.min(25, Math.round(safeLev * 1.5))),
        );

  const slLevPct = Math.round(sl1xPct * recLev * 10) / 10;
  const partialLevPct = Math.round(partial1xPct * recLev * 10) / 10;
  const tpLevPct = Math.round(tp1xPct * recLev * 10) / 10;

  let eq = 1;
  let pk = 1;
  let mdd = 0;
  for (const r1 of sim1xList) {
    const rLev = Math.max(-100, r1 * recLev);
    eq = Math.max(0, eq * (1 + rLev / 100));
    if (eq > pk) pk = eq;
    const dd = pk > 0 ? (pk - eq) / pk : 1;
    if (dd > mdd) mdd = dd;
  }
  const planCumAtRecLev = (eq - 1) * 100;
  const planMddAtRecLev = mdd * 100;

  const confidence: DirectionPlan['confidence'] =
    total >= 30 ? 'high' : total >= 10 ? 'mid' : total >= 1 ? 'low' : 'none';

  let summary =
    '↑/↓ 키로 3판 이상 방향 판정을 기록하면 내 MAE·MFE 기반 맞춤 레버리지·손절·익절 세팅을 자동 계산합니다.';
  if (total >= 3) {
    if (positiveEdge) {
      summary = `현재 방향 적중률 ${wr.toFixed(1)}% (손익분기 ${breakEvenWr.toFixed(1)}%)로 우위가 확인되었습니다. ${recLev}x 기준 SL -${slLevPct.toFixed(1)}% · ${partialRr}R 반익절을 권장합니다.`;
    } else {
      summary = `현재 1x 기대값이 ${planExp1x.toFixed(2)}%로 낮아 보수적 ${recLev}x (SL -${slLevPct.toFixed(1)}%)로 손실을 제한하며 표본을 더 쌓는 것을 권장합니다.`;
    }
  } else if (total > 0) {
    summary = `현재 ${total}판 기록됨. ${3 - total}판만 더 기록하면 맞춤 추천 세팅이 활성화됩니다.`;
  }

  return {
    total,
    wins,
    losses,
    wr,
    avg1x,
    avgWin1x,
    avgLoss1x,
    winMaeP50_1x,
    winMaeP75_1x,
    winMfeP50_1x,
    winMfeP75_1x,
    streak: {type: streakType, count: streakCount},
    confidence,
    positiveEdge,
    recLev,
    safeLev,
    maxLev,
    sl1xPct,
    slLevPct,
    partialRr,
    partial1xPct,
    partialLevPct,
    tpRr,
    tp1xPct,
    tpLevPct,
    breakEvenWr,
    planExp1x,
    planPf,
    planCumAtRecLev,
    planMddAtRecLev,
    summary,
  };
}


