import {
  type CoreStats,
  type DirectionPlan,
  type InsightSourceId,
  type PartialAnalysis,
  type SlOptimization,
  type TimeframeAnalysis,
  type TpOptimization,
  type TradeLike,
  type TrendAnalysis,
  computeCoreStats,
  computeDirectionPlan,
  computePartialAnalysis,
  computeSlOptimization,
  computeTimeframeAnalysis,
  computeTpOptimization,
  computeTrendAnalysis,
  isLiquidatedReason,
  resolveTradeResult,
} from './skillInsights';

export type ExportCategory = 'candle' | 'real' | 'game' | 'all';
export type ExportFormat = 'html' | 'csv' | 'md' | 'json';

export interface ReportSliceOptions {
  mode?: 'all' | 'recent' | 'set';
  recentCount?: number;
  /** 'latest' | 'active:<1-based setNumber>' | 'liq:<0-based liquidatedSet index>' */
  setId?: string;
  /** 1-based active set number (fallback when setId is omitted) */
  setNumber?: number;
}

export interface CategorySetOption {
  id: string;
  label: string;
  shortLabel: string;
  count: number;
  isComplete: boolean;
  isLiquidated: boolean;
}

export interface LiquidatedSetLike {
  id?: string;
  setNum?: number;
  label?: string;
  ts?: number;
  items?: TradeLike[];
}

export interface ReportContext {
  realTrades: TradeLike[];
  virtualTrades: TradeLike[];
  reviewTrades: TradeLike[];
  gameTrades: TradeLike[];
  liquidatedSets: LiquidatedSetLike[];
  candleTrades: TradeLike[];
  feeRate: number;
  gameLev: number;
  candleLev: number;
  gameSetSize: number;
  timezone: string;
}

export type ExitTypeLabel =
  | '청산'
  | '반익+익절'
  | '반익반본'
  | '반익+손절'
  | '반익+기타'
  | '익절'
  | '손절'
  | '보합/수동';

export interface NormalizedRow {
  idx: number;
  categoryLabel: string;
  dateStr: string;
  ts: number;
  symbol: string;
  tf: string;
  side: string;
  usedLev: number;
  entry: number | null;
  exit: number | null;
  pct: number;
  rawPct: number;
  effectivePct: number;
  won: boolean;
  isCandleTrailing: boolean;
  isDirectionOnlyRow: boolean;
  reason: string;
  exitType: ExitTypeLabel;
  status: string;
  liquidated: boolean;
  barsHeld: number | null;
  maePct: number | null;
  mfePct: number | null;
  halfDone: boolean | null;
  firstHalfPct: number | null;
  firstHalfExit: number | null;
  secondHalfPct: number | null;
  halfRatio: number | null;
  halfReason: string | null;
  noHalf: boolean | null;
  noHalfPct: number | null;
  noHalfReason: string | null;
  noHalfLiq: boolean | null;
  noHalfBars: number | null;
  initSl: number | null;
  sl: number | null;
  tp: number | null;
  trailPresetName: string | null;
  trendAlign: 'follow' | 'counter' | null;
  entryMa200: number | null;
  outcome: string | null;
  entryMethod: string | null;
  tpSweep: Record<string, number> | null;
  memo: string;
  raw: TradeLike;
}

export interface ExitBreakdownItem {
  label: ExitTypeLabel;
  count: number;
  sharePct: number;
  avgPct: number;
  sumPct: number;
}

export interface ExitBreakdown {
  total: number;
  halfTotal: number;
  halfWin: number;
  halfBe: number;
  halfLoss: number;
  halfOther: number;
  fullTp: number;
  fullSl: number;
  liq: number;
  flatOrManual: number;
  pairedNoHalfCount: number;
  pairedHalfAvgPct: number | null;
  pairedNoHalfAvgPct: number | null;
  pairedNoHalfLiqCount: number;
  items: ExitBreakdownItem[];
}

export interface SetSummaryRow {
  label: string;
  count: number;
  wins: number;
  losses: number;
  wr: number;
  avgPct: number;
  cumPct: number;
  mddPct: number;
  liqs: number;
  note: string;
}

export interface CategoryOverviewRow {
  key: string;
  label: string;
  count: number;
  wr: number;
  avgPct: number;
  cumPct: number;
  liqs: number;
}

export interface ReportPayload {
  category: ExportCategory;
  scopeLabel?: string;
  title: string;
  fileStem: string;
  exportedAtIso: string;
  exportedAtDisplay: string;
  timezone: string;
  feeRate: number;
  refLev: number;
  isDirectionOnly: boolean;
  rows: NormalizedRow[];
  core: CoreStats;
  longStats: CoreStats;
  shortStats: CoreStats;
  partial: PartialAnalysis;
  timeframe: TimeframeAnalysis;
  slOpt: SlOptimization;
  tpOpt: TpOptimization;
  trend: TrendAnalysis;
  directionPlan: DirectionPlan | null;
  sets: SetSummaryRow[];
  categoryOverview: CategoryOverviewRow[];
  symbolBreakdown: SetSummaryRow[];
  exitBreakdown: ExitBreakdown;
}

const CATEGORY_META: Record<ExportCategory, {title: string; fileStem: string}> = {
  candle: {title: '봉판단 방향 연습 보고서', fileStem: '봉판단_보고서'},
  real: {title: '실제 매매 분석 보고서', fileStem: '실제매매_보고서'},
  game: {title: '랜덤게임 연습 보고서', fileStem: '랜덤게임_보고서'},
  all: {title: '전체 통합 매매 보고서', fileStem: '전체통합_보고서'},
};

export function getCategoryLabel(cat: ExportCategory): string {
  if (cat === 'candle') return '봉판단';
  if (cat === 'real') return '실제 매매';
  if (cat === 'game') return '랜덤게임';
  return '전체 통합';
}

function fmtDate(val: unknown, tz: string): {ts: number; str: string} {
  let ms = 0;
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    ms = val < 1e12 ? val * 1000 : val;
  } else if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed) && parsed > 0) ms = parsed;
    else return {ts: 0, str: val.trim()};
  }
  if (!ms) return {ts: 0, str: '-'};
  try {
    const d = new Date(ms);
    const fmt = new Intl.DateTimeFormat('ko-KR', {
      timeZone: tz || 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return {ts: ms, str: fmt.format(d)};
  } catch {
    const d = new Date(ms);
    return {ts: ms, str: d.toISOString().slice(0, 16).replace('T', ' ')};
  }
}

function fmtNum(v: number | null | undefined, digits = 2): string {
  if (v == null || !Number.isFinite(v)) return '-';
  return v.toFixed(digits);
}

function fmtSigned(v: number | null | undefined, digits = 2, suffix = '%'): string {
  if (v == null || !Number.isFinite(v)) return '-';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}${suffix}`;
}

function fmtPrice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return '-';
  if (v >= 1000) return v.toLocaleString('en-US', {maximumFractionDigits: 2});
  if (v >= 1) return v.toFixed(4).replace(/\.?0+$/, '');
  return v.toFixed(6).replace(/\.?0+$/, '');
}

function fmtPf(pf: number | null | undefined): string {
  if (pf == null || !Number.isFinite(pf)) return '-';
  if (pf >= 99) return '∞';
  return pf.toFixed(2);
}

function resolveRawPct(t: TradeLike, usedLev: number): number {
  if (t.rawPct != null && Number.isFinite(Number(t.rawPct))) {
    return Number(t.rawPct);
  }
  const ep = Number(t.entry) || 0;
  const xp = Number(t.exit) || 0;
  if (ep > 0 && xp > 0) {
    const s = String(t.side || '').toUpperCase();
    if (s === 'LONG') return ((xp - ep) / ep) * 100;
    if (s === 'SHORT') return ((ep - xp) / ep) * 100;
  }
  const pct = Number(t.pct) || 0;
  return pct / Math.max(1, usedLev);
}

function toFinNum(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toPosNum(v: unknown): number | null {
  const n = toFinNum(v);
  return n != null && n > 0 ? n : null;
}

function classifyExitType(
  reason: string,
  halfDone: boolean | null,
  liquidated: boolean,
  pct: number,
): ExitTypeLabel {
  if (liquidated || isLiquidatedReason(reason)) {
    return '청산';
  }
  if (halfDone || reason.includes('반익')) {
    if (reason.includes('반본') || reason.includes('본절')) return '반익반본';
    if (reason.includes('익절') || reason.includes('TP')) return '반익+익절';
    if (reason.includes('손절') || reason.includes('SL')) {
      return pct >= 0.05 ? '반익+익절' : '반익+손절';
    }
    if (pct > 0.25) return '반익+익절';
    if (pct < -0.25) return '반익+손절';
    return '반익+기타';
  }
  if (reason.includes('손절') || reason.includes('SL')) return '손절';
  if (reason.includes('익절') || reason.includes('TP')) return '익절';
  if (pct > 0.0001) return '익절';
  if (pct < -0.0001) return '손절';
  return '보합/수동';
}

function buildExitBreakdown(rows: NormalizedRow[]): ExitBreakdown {
  const order: ExitTypeLabel[] = [
    '반익+익절',
    '반익반본',
    '반익+손절',
    '반익+기타',
    '익절',
    '손절',
    '청산',
    '보합/수동',
  ];
  const buckets = new Map<ExitTypeLabel, {count: number; sum: number}>();
  for (const label of order) buckets.set(label, {count: 0, sum: 0});

  let halfWin = 0;
  let halfBe = 0;
  let halfLoss = 0;
  let halfOther = 0;
  let fullTp = 0;
  let fullSl = 0;
  let liq = 0;
  let flatOrManual = 0;
  let pairedNoHalfCount = 0;
  let pairedHalfSum = 0;
  let pairedNoHalfSum = 0;
  let pairedNoHalfLiqCount = 0;

  for (const r of rows) {
    const val = r.effectivePct;
    const b = buckets.get(r.exitType)!;
    b.count += 1;
    b.sum += val;

    switch (r.exitType) {
      case '반익+익절':
        halfWin += 1;
        break;
      case '반익반본':
        halfBe += 1;
        break;
      case '반익+손절':
        halfLoss += 1;
        break;
      case '반익+기타':
        halfOther += 1;
        break;
      case '익절':
        fullTp += 1;
        break;
      case '손절':
        fullSl += 1;
        break;
      case '청산':
        liq += 1;
        break;
      default:
        flatOrManual += 1;
        break;
    }

    if (!r.isDirectionOnlyRow && r.noHalfPct != null) {
      const noLiq =
        !!r.noHalfLiq ||
        r.noHalfPct <= -99.9 ||
        isLiquidatedReason(r.noHalfReason);
      const effNoHalf = noLiq ? -100 : Math.max(-100, r.noHalfPct);
      pairedNoHalfCount += 1;
      pairedHalfSum += r.effectivePct;
      pairedNoHalfSum += effNoHalf;
      if (noLiq) pairedNoHalfLiqCount += 1;
    }
  }

  const total = rows.length;
  const items: ExitBreakdownItem[] = order
    .map((label) => {
      const b = buckets.get(label)!;
      return {
        label,
        count: b.count,
        sharePct: total > 0 ? (b.count / total) * 100 : 0,
        avgPct: b.count > 0 ? b.sum / b.count : 0,
        sumPct: b.sum,
      };
    })
    .filter((it) => it.count > 0);

  return {
    total,
    halfTotal: halfWin + halfBe + halfLoss + halfOther,
    halfWin,
    halfBe,
    halfLoss,
    halfOther,
    fullTp,
    fullSl,
    liq,
    flatOrManual,
    pairedNoHalfCount,
    pairedHalfAvgPct:
      pairedNoHalfCount > 0 ? pairedHalfSum / pairedNoHalfCount : null,
    pairedNoHalfAvgPct:
      pairedNoHalfCount > 0 ? pairedNoHalfSum / pairedNoHalfCount : null,
    pairedNoHalfLiqCount,
    items,
  };
}

function normalizeTrade(
  t: TradeLike,
  idx: number,
  categoryLabel: string,
  tz: string,
  fallbackLev: number,
  opts?: string | {statusOverride?: string; isCandle?: boolean; feeRate?: number},
): NormalizedRow {
  const statusOverride =
    typeof opts === 'string' ? opts : opts?.statusOverride;
  const isCandle = typeof opts === 'object' && opts !== null ? !!opts.isCandle : false;
  const feeRateOpt = typeof opts === 'object' && opts !== null ? opts.feeRate : undefined;
  const anyT = t as TradeLike & {
    openTime?: number | string;
    date?: string;
    lastPrice?: number;
    verdict?: string;
    memo?: string;
    decidedAt?: number;
    exitReason?: string;
    trailReason?: string;
    halfRatio?: number | null;
    halfReason?: string | null;
    firstHalfExit?: number | null;
    noHalf?: boolean | null;
    initSl?: number | null;
    sl?: number | null;
    tp?: number | null;
    tpPrice?: number | null;
    trailPresetName?: string | null;
    outcome?: string | null;
    entryMethod?: string | null;
  };
  const usedLev = Math.max(1, Number(t.usedLev) || fallbackLev || 1);
  const rawLevPct = Number.isFinite(Number(t.pct))
    ? Math.max(-100, Number(t.pct))
    : 0;
  const rawPct = resolveRawPct(t, usedLev);
  const resolvedReason = String(
    t.reason || anyT.exitReason || anyT.trailReason || '',
  ).trim();
  const res = resolveTradeResult(
    {...t, pct: rawLevPct, rawPct, reason: resolvedReason},
    isCandle ? 'candle' : 'game',
    feeRateOpt,
  );
  const liq = res.liquidated;
  const pct = liq ? -100 : rawLevPct;
  const isCandleTrailing = isCandle ? res.isCandleTrailing : false;
  const isDirectionOnlyRow = isCandle ? res.isDirectionOnly : false;
  const effectivePct = res.pct;
  const won = res.won;
  const reason = resolvedReason || (liq ? '강제청산' : '-');
  const {ts, str} = fmtDate(
    anyT.openTime ?? anyT.date ?? t.createdAt ?? t.ts ?? anyT.decidedAt ?? t.closeTime,
    tz,
  );
  const ep = Number(t.entry);
  const xp = Number(t.exit ?? anyT.lastPrice);
  const bars = Number(t.barsHeld ?? t.bars);
  const mae = toFinNum(t.maePct);
  const mfe = toFinNum(t.mfePct);
  const halfDone =
    t.halfDone != null
      ? Boolean(t.halfDone)
      : reason.includes('반익')
        ? true
        : null;
  const firstHalfPct = toFinNum(t.firstHalfPct);
  const firstHalfExit = toPosNum(anyT.firstHalfExit);
  const secondHalfPct = toFinNum(t.secondHalfPct);
  const halfRatio = toFinNum(anyT.halfRatio);
  const halfReason =
    typeof anyT.halfReason === 'string' && anyT.halfReason.trim()
      ? anyT.halfReason.trim()
      : null;
  const noHalf = anyT.noHalf != null ? Boolean(anyT.noHalf) : null;
  const noHalfPct = toFinNum(t.noHalfPct);
  const noHalfReason =
    typeof t.noHalfReason === 'string' && t.noHalfReason.trim()
      ? t.noHalfReason.trim()
      : null;
  const noHalfLiq = t.noHalfLiq != null ? Boolean(t.noHalfLiq) : null;
  const noHalfBars = toPosNum(t.noHalfBars);
  const initSl = toPosNum(anyT.initSl);
  const sl = toPosNum(anyT.sl);
  const tp = toPosNum(anyT.tp ?? anyT.tpPrice);
  const trailPresetName =
    typeof anyT.trailPresetName === 'string' && anyT.trailPresetName.trim()
      ? anyT.trailPresetName.trim()
      : null;
  const trendAlign =
    t.trendAlign === 'follow' || t.trendAlign === 'counter'
      ? t.trendAlign
      : null;
  const entryMa200 = toPosNum(t.entryMa200);
  const outcome =
    typeof anyT.outcome === 'string' && anyT.outcome.trim()
      ? anyT.outcome.trim()
      : null;
  const entryMethod =
    typeof anyT.entryMethod === 'string' && anyT.entryMethod.trim()
      ? anyT.entryMethod.trim()
      : null;
  const tpSweep =
    t.tpSweep && typeof t.tpSweep === 'object' ? t.tpSweep : null;

  const sideRaw = String(t.side || '').toUpperCase();
  const side =
    sideRaw === 'LONG' ? 'LONG' : sideRaw === 'SHORT' ? 'SHORT' : sideRaw || '-';
  const exitType = classifyExitType(
    reason,
    halfDone,
    liq,
    isDirectionOnlyRow ? effectivePct : pct,
  );
  const defaultStatus = liq
    ? '청산'
    : isCandle && isDirectionOnlyRow
      ? effectivePct > 0
        ? '적중'
        : effectivePct < 0
          ? '빗나감'
          : '보합'
      : t.status === 'pending'
        ? '대기'
        : t.status === 'open'
          ? '진행중'
          : anyT.verdict || '완료';

  return {
    idx: idx + 1,
    categoryLabel,
    dateStr: str,
    ts,
    symbol: String(t.symbol || '-'),
    tf: String(t.tf || '-').toUpperCase(),
    side,
    usedLev,
    entry: Number.isFinite(ep) && ep > 0 ? ep : null,
    exit: Number.isFinite(xp) && xp > 0 ? xp : null,
    pct,
    rawPct,
    effectivePct,
    won,
    isCandleTrailing,
    isDirectionOnlyRow,
    reason,
    exitType,
    status: statusOverride || defaultStatus,
    liquidated: liq,
    barsHeld: Number.isFinite(bars) && bars > 0 ? bars : null,
    maePct: mae,
    mfePct: mfe,
    halfDone,
    firstHalfPct,
    firstHalfExit,
    secondHalfPct,
    halfRatio,
    halfReason,
    noHalf,
    noHalfPct,
    noHalfReason,
    noHalfLiq,
    noHalfBars,
    initSl,
    sl,
    tp,
    trailPresetName,
    trendAlign,
    entryMa200,
    outcome,
    entryMethod,
    tpSweep,
    memo: String(anyT.memo || ''),
    raw: {
      ...t,
      source: isCandle ? 'candle' : t.source,
      pct,
      rawPct,
      usedLev,
      reason,
      liquidated: liq,
      halfDone,
      firstHalfPct,
      secondHalfPct,
      noHalfPct,
      noHalfReason,
      noHalfLiq,
      noHalfBars,
      trailPresetName,
      trendAlign,
      entryMa200,
    },
  };
}

function buildSetRows(
  rows: NormalizedRow[],
  mode: 'candle' | 'game' | 'real' | 'all',
  setSize: number,
  liquidatedSets: LiquidatedSetLike[],
  gameActiveRows: NormalizedRow[],
): SetSummaryRow[] {
  const out: SetSummaryRow[] = [];

  if (mode === 'candle') {
    const sz = 10;
    for (let i = 0; i < rows.length; i += sz) {
      const chunk = rows.slice(i, i + sz);
      const st = computeCoreStats(
        chunk.map((r) => ({
          pct: r.effectivePct,
          liquidated: r.liquidated,
          bars: r.barsHeld,
        })),
      );
      const setNum = Math.floor(i / sz) + 1;
      let wins = 0;
      let losses = 0;
      let flats = 0;
      for (const r of chunk) {
        const isDirFlat =
          r.isDirectionOnlyRow && !r.liquidated && Math.abs(r.effectivePct) <= 1e-9;
        if (isDirFlat) flats += 1;
        else if (r.won) wins += 1;
        else losses += 1;
      }
      const decidedCount = wins + losses;
      const wr = decidedCount > 0 ? (wins / decidedCount) * 100 : 0;
      const scoreTxt = flats > 0 ? `${wins}:${losses}:${flats}` : `${wins}:${losses}`;
      const verdict =
        chunk.length === sz
          ? wins >= 6 || (wins === 5 && st.cumPct >= 0)
            ? `승 (${scoreTxt})`
            : `패 (${scoreTxt})`
          : `진행중 ${chunk.length}/${sz}`;
      out.push({
        label: `봉판단 10판 세트 #${setNum}`,
        count: st.count,
        wins,
        losses,
        wr,
        avgPct: st.avgPct,
        cumPct: st.cumPct,
        mddPct: st.mddPct,
        liqs: st.liqs,
        note: verdict,
      });
    }
    return out;
  }

  if (mode === 'game') {
    // 청산된 세트 먼저 정리
    liquidatedSets.forEach((s, idx) => {
      const items = Array.isArray(s.items) ? s.items : [];
      if (!items.length) return;
      const st = computeCoreStats(
        items.map((it) => {
          const res = resolveTradeResult(it, 'game');
          return {
            pct: res.pct,
            liquidated: res.liquidated,
            bars: Number(it.barsHeld ?? it.bars) || null,
          };
        }),
      );
      out.push({
        label: s.label || `청산 세트 #${s.setNum || idx + 1}`,
        count: st.count,
        wins: st.wins,
        losses: st.losses,
        wr: st.wr,
        avgPct: st.avgPct,
        cumPct: st.cumPct,
        mddPct: st.mddPct,
        liqs: st.liqs,
        note: '청산 종료',
      });
    });

    const sz = Math.max(1, setSize || 10);
    for (let i = 0; i < gameActiveRows.length; i += sz) {
      const chunk = gameActiveRows.slice(i, i + sz);
      const st = computeCoreStats(
        chunk.map((r) => ({
          pct: r.effectivePct,
          liquidated: r.liquidated,
          bars: r.barsHeld,
        })),
      );
      const rNum = Math.floor(i / sz) + 1;
      const verdict =
        chunk.length === sz
          ? st.wins >= Math.ceil(sz / 2) && (st.wins > sz / 2 || st.cumPct >= 0)
            ? `승 (${st.wins}:${st.losses})`
            : `패 (${st.wins}:${st.losses})`
          : `진행중 ${chunk.length}/${sz}`;
      out.push({
        label: sz === 10 ? `랜덤 10판 세트 #${rNum}` : `랜덤 세트 #${rNum}`,
        count: st.count,
        wins: st.wins,
        losses: st.losses,
        wr: st.wr,
        avgPct: st.avgPct,
        cumPct: st.cumPct,
        mddPct: st.mddPct,
        liqs: st.liqs,
        note: verdict,
      });
    }
    return out;
  }

  // 실제 매매 / 전체: 타임프레임 & 방향별 요약
  const tfGroups: Record<string, NormalizedRow[]> = {};
  for (const r of rows) {
    const k = r.tf && r.tf !== '-' ? r.tf : '기타';
    if (!tfGroups[k]) tfGroups[k] = [];
    tfGroups[k].push(r);
  }
  for (const [tf, list] of Object.entries(tfGroups)) {
    const st = computeCoreStats(
      list.map((r) => ({
        pct: r.effectivePct,
        liquidated: r.liquidated,
        bars: r.barsHeld,
      })),
    );
    out.push({
      label: `타임프레임 ${tf}`,
      count: st.count,
      wins: st.wins,
      losses: st.losses,
      wr: st.wr,
      avgPct: st.avgPct,
      cumPct: st.cumPct,
      mddPct: st.mddPct,
      liqs: st.liqs,
      note: `PF ${fmtPf(st.pf)}`,
    });
  }
  return out;
}

function buildSymbolRows(rows: NormalizedRow[]): SetSummaryRow[] {
  const map: Record<string, NormalizedRow[]> = {};
  for (const r of rows) {
    const k = r.symbol || '-';
    if (!map[k]) map[k] = [];
    map[k].push(r);
  }
  return Object.entries(map)
    .map(([sym, list]) => {
      const st = computeCoreStats(
        list.map((r) => ({
          pct: r.effectivePct,
          liquidated: r.liquidated,
          bars: r.barsHeld,
        })),
      );
      return {
        label: sym,
        count: st.count,
        wins: st.wins,
        losses: st.losses,
        wr: st.wr,
        avgPct: st.avgPct,
        cumPct: st.cumPct,
        mddPct: st.mddPct,
        liqs: st.liqs,
        note: `PF ${fmtPf(st.pf)}`,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);
}

export function getCategorySetOptions(
  category: ExportCategory,
  ctx: ReportContext,
): CategorySetOption[] {
  const out: CategorySetOption[] = [];
  if (category === 'candle') {
    const list = ctx.candleTrades || [];
    const sz = 10;
    const total = Math.ceil(list.length / sz);
    for (let i = total - 1; i >= 0; i--) {
      const num = i + 1;
      const chunk = list.slice(i * sz, i * sz + sz);
      const isComplete = chunk.length === sz;
      out.push({
        id: `active:${num}`,
        label: isComplete
          ? `봉판단 세트 #${num} (${chunk.length}건)`
          : `봉판단 진행중 #${num} (${chunk.length}/${sz}건)`,
        shortLabel: isComplete ? `세트 #${num} (${chunk.length}건)` : `진행중 #${num} (${chunk.length}건)`,
        count: chunk.length,
        isComplete,
        isLiquidated: false,
      });
    }
    return out;
  }

  if (category === 'game') {
    const list = ctx.gameTrades || [];
    const sz = Math.max(1, ctx.gameSetSize || 10);
    const total = Math.ceil(list.length / sz);
    for (let i = total - 1; i >= 0; i--) {
      const num = i + 1;
      const chunk = list.slice(i * sz, i * sz + sz);
      const isComplete = chunk.length === sz;
      out.push({
        id: `active:${num}`,
        label: isComplete
          ? `랜덤 세트 #${num} (${chunk.length}건)`
          : `랜덤 진행중 #${num} (${chunk.length}/${sz}건)`,
        shortLabel: isComplete ? `세트 #${num} (${chunk.length}건)` : `진행중 #${num} (${chunk.length}건)`,
        count: chunk.length,
        isComplete,
        isLiquidated: false,
      });
    }
    const liqSets = ctx.liquidatedSets || [];
    for (let i = liqSets.length - 1; i >= 0; i--) {
      const s = liqSets[i];
      const cnt = Array.isArray(s?.items) ? s.items.length : 0;
      if (!cnt) continue;
      const lbl = s.label || `청산 세트 #${s.setNum || i + 1}`;
      out.push({
        id: `liq:${i}`,
        label: `${lbl} (${cnt}건)`,
        shortLabel: `${lbl} (${cnt}건)`,
        count: cnt,
        isComplete: true,
        isLiquidated: true,
      });
    }
    return out;
  }

  return out;
}

export function buildReportPayload(
  category: ExportCategory,
  ctx: ReportContext,
  sliceOpts?: ReportSliceOptions,
): ReportPayload {
  const tz = ctx.timezone || 'Asia/Seoul';
  const rawFee = Number(ctx.feeRate);
  const feeRate = Number.isFinite(rawFee) ? Math.max(0, rawFee) : 0.05;
  const now = new Date();
  const exportedAtIso = now.toISOString();
  const exportedAtDisplay = fmtDate(now.getTime(), tz).str;

  const realNorm = (ctx.realTrades || []).map((t, i) =>
    normalizeTrade(t, i, '실제매매', tz, 1),
  );
  const virtNorm = (ctx.virtualTrades || []).map((t, i) =>
    normalizeTrade(t, i, '가상매매', tz, 1),
  );
  const revNorm = (ctx.reviewTrades || []).map((t, i) =>
    normalizeTrade(t, i, '복기연습', tz, 1),
  );
  const gameActiveNorm = (ctx.gameTrades || []).map((t, i) =>
    normalizeTrade(t, i, '랜덤게임', tz, ctx.gameLev || 5),
  );
  const liqNormBySet: NormalizedRow[][] = [];
  const liqNorm: NormalizedRow[] = [];
  (ctx.liquidatedSets || []).forEach((s) => {
    const bucket: NormalizedRow[] = [];
    (s?.items || []).forEach((t) => {
      const row = normalizeTrade(
        t,
        liqNorm.length,
        '랜덤게임(청산)',
        tz,
        ctx.gameLev || 5,
        '청산세트',
      );
      liqNorm.push(row);
      bucket.push(row);
    });
    liqNormBySet.push(bucket);
  });
  const gameAllNorm = [...liqNorm, ...gameActiveNorm].map((r, i) => ({...r, idx: i + 1}));
  const candleNorm = (ctx.candleTrades || []).map((t, i) =>
    normalizeTrade(t, i, '봉판단', tz, ctx.candleLev || 5, {isCandle: true, feeRate}),
  );

  const baseRows =
    category === 'candle'
      ? candleNorm
      : category === 'real'
        ? realNorm
        : category === 'game'
          ? gameAllNorm
          : [
              ...realNorm,
              ...virtNorm,
              ...revNorm,
              ...gameAllNorm,
              ...candleNorm,
            ]
              .map((r, order) => ({r, order}))
              .sort((a, b) => a.r.ts - b.r.ts || a.order - b.order)
              .map((x, i) => ({...x.r, idx: i + 1}));

  let selectedRows = baseRows;
  let scopeLabel = `전체 (${baseRows.length}건)`;

  if (sliceOpts?.mode === 'set' && (category === 'game' || category === 'candle')) {
    const sz = category === 'candle' ? 10 : Math.max(1, ctx.gameSetSize || 10);
    const activePool = category === 'candle' ? candleNorm : gameActiveNorm;
    let chosen: NormalizedRow[] = [];
    let chosenLabel = '1세트 (0건)';

    const reqSetId = sliceOpts.setId;
    if (reqSetId && reqSetId.startsWith('liq:') && category === 'game') {
      const liqIdx = Number(reqSetId.slice(4));
      if (Number.isInteger(liqIdx) && liqIdx >= 0 && liqIdx < liqNormBySet.length) {
        chosen = liqNormBySet[liqIdx];
        const metaSet = (ctx.liquidatedSets || [])[liqIdx];
        const lbl = metaSet?.label || `청산 세트 #${metaSet?.setNum || liqIdx + 1}`;
        chosenLabel = `${lbl} (${chosen.length}건)`;
      }
    } else {
      let targetNum: number | null = null;
      if (reqSetId && reqSetId.startsWith('active:')) {
        const n = Number(reqSetId.slice(7));
        if (Number.isInteger(n) && n >= 1) targetNum = n;
      } else if (sliceOpts.setNumber != null && sliceOpts.setNumber >= 1) {
        targetNum = Math.floor(sliceOpts.setNumber);
      }
      if (targetNum == null && activePool.length > 0) {
        const completedCount = Math.floor(activePool.length / sz);
        targetNum = completedCount >= 1 ? completedCount : 1;
      }
      if (targetNum != null && activePool.length > 0) {
        const maxSets = Math.max(1, Math.ceil(activePool.length / sz));
        const clampedNum = Math.min(targetNum, maxSets);
        const start = (clampedNum - 1) * sz;
        chosen = activePool.slice(start, start + sz);
        chosenLabel =
          chosen.length === sz
            ? `세트 #${clampedNum} (${chosen.length}건)`
            : `진행중 세트 #${clampedNum} (${chosen.length}/${sz}건)`;
      } else if (category === 'game' && liqNormBySet.length > 0) {
        for (let i = liqNormBySet.length - 1; i >= 0; i--) {
          if (liqNormBySet[i].length > 0) {
            chosen = liqNormBySet[i];
            const metaSet = (ctx.liquidatedSets || [])[i];
            const lbl = metaSet?.label || `청산 세트 #${metaSet?.setNum || i + 1}`;
            chosenLabel = `${lbl} (${chosen.length}건)`;
            break;
          }
        }
      }
    }
    selectedRows = chosen.map((r, i) => ({...r, idx: i + 1}));
    scopeLabel = chosenLabel;
  } else if (
    sliceOpts?.mode === 'recent' &&
    sliceOpts.recentCount != null &&
    sliceOpts.recentCount > 0
  ) {
    const limit = Math.floor(sliceOpts.recentCount);
    const sliced = baseRows.length > limit ? baseRows.slice(-limit) : baseRows;
    selectedRows = sliced.map((r, i) => ({...r, idx: i + 1}));
    scopeLabel =
      baseRows.length > sliced.length
        ? `최근 ${sliced.length}건 (전체 ${baseRows.length}건 중)`
        : `최근 ${sliced.length}건`;
  }

  const hasCandle = candleNorm.length > 0;
  const candleSourceRows =
    category === 'candle'
      ? selectedRows
      : category === 'all' && sliceOpts?.mode === 'recent'
        ? selectedRows.filter((r) => r.categoryLabel === '봉판단')
        : candleNorm;
  const hasCandleTrailing = candleSourceRows.some((r) => r.isCandleTrailing);
  const hasCandleDirectionOnly = candleSourceRows.some((r) => r.isDirectionOnlyRow);
  const isDirectionOnly =
    category === 'candle' && (!hasCandle || !hasCandleTrailing);
  const refLev =
    category === 'game'
      ? Math.max(1, Number(ctx.gameLev) || 5)
      : isDirectionOnly
        ? 1
        : Math.max(1, Number(ctx.candleLev) || 5);

  const statInputs = (list: NormalizedRow[]) =>
    list.map((r) => ({
      pct: r.effectivePct,
      liquidated: r.liquidated,
      bars: r.barsHeld,
    }));

  const core = computeCoreStats(statInputs(selectedRows));
  const longStats = computeCoreStats(
    statInputs(selectedRows.filter((r) => r.side === 'LONG')),
  );
  const shortStats = computeCoreStats(
    statInputs(selectedRows.filter((r) => r.side === 'SHORT')),
  );

  const tradeLikes = selectedRows.map((r) => r.raw);
  const insightMode: InsightSourceId =
    category === 'candle' || category === 'game' || category === 'real'
      ? category
      : 'all';
  const partial = computePartialAnalysis(tradeLikes);
  const timeframe = computeTimeframeAnalysis(tradeLikes, insightMode, feeRate);
  const slLev =
    category === 'candle'
      ? Math.max(1, Number(ctx.candleLev) || 5)
      : refLev;
  const slOpt = computeSlOptimization(tradeLikes, slLev, feeRate);
  const tpOpt = computeTpOptimization(tradeLikes, slLev, feeRate);
  const trend = computeTrendAnalysis(tradeLikes, insightMode, feeRate);
  const directionPlan =
    category === 'candle' || (category === 'all' && candleSourceRows.length > 0)
      ? computeDirectionPlan(
          candleSourceRows.map((r) => r.raw),
          feeRate,
        )
      : null;

  const isSliced = sliceOpts?.mode === 'set' || sliceOpts?.mode === 'recent';
  const sets = buildSetRows(
    selectedRows,
    category,
    ctx.gameSetSize || 10,
    isSliced ? [] : ctx.liquidatedSets || [],
    isSliced ? selectedRows : gameActiveNorm,
  );

  const mkOv = (key: string, label: string, list: NormalizedRow[]): CategoryOverviewRow => {
    const st = computeCoreStats(
      list.map((r) => ({
        pct: r.effectivePct,
        liquidated: r.liquidated,
        bars: r.barsHeld,
      })),
    );
    return {
      key,
      label,
      count: st.count,
      wr: st.wr,
      avgPct: st.avgPct,
      cumPct: st.cumPct,
      liqs: st.liqs,
    };
  };

  const candleOvLabel =
    !hasCandle || !hasCandleTrailing
      ? '봉판단 (1x 방향)'
      : !hasCandleDirectionOnly
        ? '봉판단 (트레일링)'
        : '봉판단 (혼합)';

  const categoryOverview: CategoryOverviewRow[] =
    category === 'all'
      ? isSliced
        ? [
            mkOv(
              'real',
              '실제 매매',
              selectedRows.filter((r) => r.categoryLabel === '실제매매'),
            ),
            mkOv(
              'virtual',
              '가상 매매',
              selectedRows.filter((r) => r.categoryLabel === '가상매매'),
            ),
            mkOv(
              'review',
              '복기 연습',
              selectedRows.filter((r) => r.categoryLabel === '복기연습'),
            ),
            mkOv(
              'game',
              '랜덤게임',
              selectedRows.filter(
                (r) => r.categoryLabel === '랜덤게임' || r.categoryLabel === '랜덤게임(청산)',
              ),
            ),
            mkOv(
              'candle',
              candleOvLabel,
              selectedRows.filter((r) => r.categoryLabel === '봉판단'),
            ),
          ]
        : [
            mkOv('real', '실제 매매', realNorm),
            mkOv('virtual', '가상 매매', virtNorm),
            mkOv('review', '복기 연습', revNorm),
            mkOv('game', '랜덤게임 (진행중)', gameActiveNorm),
            mkOv('liq', '랜덤게임 (청산세트)', liqNorm),
            mkOv('candle', candleOvLabel, candleNorm),
          ]
      : [];

  const symbolBreakdown = buildSymbolRows(selectedRows);
  const exitBreakdown = buildExitBreakdown(selectedRows);
  const meta = CATEGORY_META[category];

  return {
    category,
    scopeLabel,
    title: meta.title,
    fileStem: meta.fileStem,
    exportedAtIso,
    exportedAtDisplay,
    timezone: tz,
    feeRate,
    refLev,
    isDirectionOnly,
    rows: selectedRows,
    core,
    longStats,
    shortStats,
    partial,
    timeframe,
    slOpt,
    tpOpt,
    trend,
    directionPlan,
    sets,
    categoryOverview,
    symbolBreakdown,
    exitBreakdown,
  };
}

// ---------------------------------------------------------------------------
// 1. HTML 보고서 생성 (브라우저 열기 & 인쇄/PDF 대응)
// ---------------------------------------------------------------------------
function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderHtmlReport(p: ReportPayload): string {
  const pctClass = (v: number | null | undefined) =>
    v == null || !Number.isFinite(v) || Math.abs(v) < 1e-9
      ? 'neu'
      : v > 0
        ? 'pos'
        : 'neg';

  const unitLabel = p.isDirectionOnly ? '1x 방향(수수료 차감)' : `기준 ${p.refLev}x`;

  const dirSection = p.directionPlan
    ? `
    <section class="card">
      <div class="sec-hd">
        <h2>봉판단 맞춤 추천 세팅 (Tab 현황)</h2>
        <span class="badge sky">${
          p.directionPlan.confidence === 'high'
            ? '신뢰도 높음 (30판+)'
            : p.directionPlan.confidence === 'mid'
              ? '신뢰도 보통 (10~29판)'
              : p.directionPlan.confidence === 'low'
                ? '표본 수집중 (10판 미만)'
                : '대기'
        }</span>
      </div>
      <p class="summary">${escHtml(p.directionPlan.summary)}</p>
      <div class="grid4">
        <div class="kpi amber">
          <div class="k">적정 레버리지</div>
          <div class="v">${p.directionPlan.recLev}x</div>
          <div class="sub">안정 ${p.directionPlan.safeLev}x · 최대 ${p.directionPlan.maxLev}x</div>
        </div>
        <div class="kpi neg-box">
          <div class="k">손절 (SL)</div>
          <div class="v">-${p.directionPlan.sl1xPct.toFixed(2)}%</div>
          <div class="sub">${p.directionPlan.recLev}x 기준 -${p.directionPlan.slLevPct.toFixed(1)}%</div>
        </div>
        <div class="kpi sky-box">
          <div class="k">1차 반익절 (${p.directionPlan.partialRr}R)</div>
          <div class="v">+${p.directionPlan.partial1xPct.toFixed(2)}%</div>
          <div class="sub">${p.directionPlan.recLev}x 기준 +${p.directionPlan.partialLevPct.toFixed(1)}%</div>
        </div>
        <div class="kpi pos-box">
          <div class="k">최종 익절 (${p.directionPlan.tpRr}R)</div>
          <div class="v">+${p.directionPlan.tp1xPct.toFixed(2)}%</div>
          <div class="sub">${p.directionPlan.recLev}x 기준 +${p.directionPlan.tpLevPct.toFixed(1)}%</div>
        </div>
      </div>
      <div class="mini-grid">
        <div><span>손익분기 승률</span><b>${p.directionPlan.breakEvenWr.toFixed(1)}%</b></div>
        <div><span>1x 기대값</span><b class="${pctClass(p.directionPlan.planExp1x)}">${fmtSigned(p.directionPlan.planExp1x)}</b></div>
        <div><span>손익비 PF</span><b>${fmtPf(p.directionPlan.planPf)}</b></div>
        <div><span>추천배율 예상 복리</span><b class="${pctClass(p.directionPlan.planCumAtRecLev)}">${fmtSigned(p.directionPlan.planCumAtRecLev, 1)}</b></div>
        <div><span>예상 MDD</span><b class="neg">-${p.directionPlan.planMddAtRecLev.toFixed(1)}%</b></div>
        <div><span>수익봉 역행 MAE P75</span><b>${p.directionPlan.winMaeP75_1x != null ? `-${p.directionPlan.winMaeP75_1x.toFixed(2)}%` : '-'}</b></div>
        <div><span>수익봉 도달 MFE 중앙</span><b>${p.directionPlan.winMfeP50_1x != null ? `+${p.directionPlan.winMfeP50_1x.toFixed(2)}%` : '-'}</b></div>
        <div><span>수익봉 도달 MFE P75</span><b>${p.directionPlan.winMfeP75_1x != null ? `+${p.directionPlan.winMfeP75_1x.toFixed(2)}%` : '-'}</b></div>
      </div>
    </section>`
    : '';

  const ovSection = p.categoryOverview.length
    ? `
    <section class="card">
      <div class="sec-hd"><h2>종류별 전체 현황</h2></div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>종류</th><th>건수</th><th>승률</th><th>평균 수익률</th><th>복리 누적</th><th>청산</th></tr></thead>
          <tbody>
            ${p.categoryOverview
              .map(
                (o) => `<tr>
                  <td><b>${escHtml(o.label)}</b></td>
                  <td class="num">${o.count}</td>
                  <td class="num">${o.count ? `${o.wr.toFixed(1)}%` : '-'}</td>
                  <td class="num ${pctClass(o.avgPct)}">${o.count ? fmtSigned(o.avgPct) : '-'}</td>
                  <td class="num ${pctClass(o.cumPct)}">${o.count ? fmtSigned(o.cumPct, 1) : '-'}</td>
                  <td class="num ${o.liqs ? 'neg' : ''}">${o.liqs}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
    : '';

  const setSection = p.sets.length
    ? `
    <section class="card">
      <div class="sec-hd"><h2>${p.category === 'candle' || p.category === 'game' ? '세트 / 라운드별 현황' : '타임프레임별 현황'}</h2></div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>구분</th><th>건수</th><th>전적</th><th>승률</th><th>평균</th><th>복리 누적</th><th>MDD</th><th>비고</th></tr></thead>
          <tbody>
            ${p.sets
              .map(
                (s) => `<tr>
                  <td><b>${escHtml(s.label)}</b></td>
                  <td class="num">${s.count}</td>
                  <td class="num">${s.wins}승 ${s.losses}패</td>
                  <td class="num">${s.count ? `${s.wr.toFixed(1)}%` : '-'}</td>
                  <td class="num ${pctClass(s.avgPct)}">${s.count ? fmtSigned(s.avgPct) : '-'}</td>
                  <td class="num ${pctClass(s.cumPct)}">${s.count ? fmtSigned(s.cumPct, 1) : '-'}</td>
                  <td class="num neg">-${s.mddPct.toFixed(1)}%</td>
                  <td>${escHtml(s.note)}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
    : '';

  const symSection = p.symbolBreakdown.length
    ? `
    <section class="card">
      <div class="sec-hd"><h2>종목별 요약 (상위 ${p.symbolBreakdown.length})</h2></div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>종목</th><th>건수</th><th>전적</th><th>승률</th><th>평균</th><th>복리 누적</th><th>MDD</th><th>PF</th></tr></thead>
          <tbody>
            ${p.symbolBreakdown
              .map(
                (s) => `<tr>
                  <td><b>${escHtml(s.label)}</b></td>
                  <td class="num">${s.count}</td>
                  <td class="num">${s.wins}승 ${s.losses}패</td>
                  <td class="num">${s.wr.toFixed(1)}%</td>
                  <td class="num ${pctClass(s.avgPct)}">${fmtSigned(s.avgPct)}</td>
                  <td class="num ${pctClass(s.cumPct)}">${fmtSigned(s.cumPct, 1)}</td>
                  <td class="num neg">-${s.mddPct.toFixed(1)}%</td>
                  <td class="num">${escHtml(s.note.replace('PF ', ''))}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
    : '';

  const insightsSection = `
    <section class="card">
      <div class="sec-hd"><h2>5대 실력 진단 (\` 키 통합 분석 요약)</h2></div>
      <div class="diag-list">
        <div class="diag-item">
          <div class="diag-k">1. 반익절 O vs X</div>
          <div class="diag-v">${escHtml(p.partial.summary)}</div>
        </div>
        <div class="diag-item">
          <div class="diag-k">2. 1시간봉 vs 4시간봉</div>
          <div class="diag-v">${escHtml(p.timeframe.summary)}</div>
        </div>
        <div class="diag-item">
          <div class="diag-k">3. 최적 스탑로스 (SL)</div>
          <div class="diag-v">${escHtml(p.slOpt.summary)}</div>
        </div>
        <div class="diag-item">
          <div class="diag-k">4. 최적 반익절 %</div>
          <div class="diag-v">${escHtml(p.tpOpt.summary)}</div>
        </div>
        <div class="diag-item">
          <div class="diag-k">5. MA200 추세 vs 역추세</div>
          <div class="diag-v">${escHtml(p.trend.summary)}</div>
        </div>
      </div>
    </section>`;

  const exitSection = p.exitBreakdown.items.length
    ? `
    <section class="card">
      <div class="sec-hd">
        <h2>청산 유형 분포 (반익절 · 익절 · 손절 · 청산)</h2>
        <span class="badge">반익절 ${p.exitBreakdown.halfTotal}건 · 전량익절 ${p.exitBreakdown.fullTp}건 · 전량손절 ${p.exitBreakdown.fullSl}건 · 청산 ${p.exitBreakdown.liq}건</span>
      </div>
      ${
        p.exitBreakdown.pairedNoHalfCount > 0 &&
        p.exitBreakdown.pairedHalfAvgPct != null &&
        p.exitBreakdown.pairedNoHalfAvgPct != null
          ? `<p class="summary">동일 거래 반익절 비교 (${p.exitBreakdown.pairedNoHalfCount}건): 반익절 적용 평균 <b class="${pctClass(p.exitBreakdown.pairedHalfAvgPct)}">${fmtSigned(p.exitBreakdown.pairedHalfAvgPct)}</b> vs 미반익절 가상 평균 <b class="${pctClass(p.exitBreakdown.pairedNoHalfAvgPct)}">${fmtSigned(p.exitBreakdown.pairedNoHalfAvgPct)}</b> (미반익 시 청산 ${p.exitBreakdown.pairedNoHalfLiqCount}건)</p>`
          : ''
      }
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>청산 유형</th><th class="num">건수</th><th class="num">비중</th><th class="num">평균 수익률</th><th class="num">합산 수익률</th></tr></thead>
          <tbody>
            ${p.exitBreakdown.items
              .map(
                (it) => `<tr>
                  <td><b>${escHtml(it.label)}</b></td>
                  <td class="num">${it.count}</td>
                  <td class="num">${it.sharePct.toFixed(1)}%</td>
                  <td class="num ${pctClass(it.avgPct)}">${fmtSigned(it.avgPct)}</td>
                  <td class="num ${pctClass(it.sumPct)}">${fmtSigned(it.sumPct, 1)}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>`
    : '';

  const trendLabel = (v: 'follow' | 'counter' | null) =>
    v === 'follow' ? '추세' : v === 'counter' ? '역추세' : '-';

  const tradeRowsHtml = p.rows.length
    ? p.rows
        .map((r) => {
          const dispPct = r.effectivePct;
          return `<tr>
            <td class="num">${r.idx}</td>
            <td>${escHtml(r.categoryLabel)}</td>
            <td class="num">${escHtml(r.dateStr)}</td>
            <td><b>${escHtml(r.symbol)}</b></td>
            <td>${escHtml(r.tf)}</td>
            <td class="${r.side === 'LONG' ? 'sky' : r.side === 'SHORT' ? 'amb' : ''}"><b>${r.side === 'LONG' ? '▲ 롱' : r.side === 'SHORT' ? '▼ 숏' : escHtml(r.side)}</b></td>
            <td class="num">${r.isDirectionOnlyRow ? '1x' : `${r.usedLev}x`}</td>
            <td class="num">${fmtPrice(r.entry)}</td>
            <td class="num">${fmtPrice(r.exit)}</td>
            <td class="num ${pctClass(dispPct)}"><b>${fmtSigned(dispPct)}</b></td>
            <td class="num ${pctClass(r.rawPct)}">${fmtSigned(r.rawPct)}</td>
            <td><b>${escHtml(r.exitType)}</b></td>
            <td>${r.halfDone === true ? 'O' : r.halfDone === false ? 'X' : '-'}</td>
            <td class="num ${pctClass(r.firstHalfPct)}">${r.firstHalfPct != null ? fmtSigned(r.firstHalfPct) : '-'}</td>
            <td class="num ${pctClass(r.secondHalfPct)}">${r.secondHalfPct != null ? fmtSigned(r.secondHalfPct) : '-'}</td>
            <td class="num ${pctClass(r.noHalfPct)}">${r.noHalfPct != null ? fmtSigned(r.noHalfPct) : '-'}</td>
            <td class="num">${r.maePct != null ? `-${r.maePct.toFixed(2)}%` : '-'}</td>
            <td class="num">${r.mfePct != null ? `+${r.mfePct.toFixed(2)}%` : '-'}</td>
            <td class="num">${fmtPrice(r.initSl ?? r.sl)}</td>
            <td class="num">${fmtPrice(r.tp)}</td>
            <td>${escHtml(r.trailPresetName || '-')}</td>
            <td>${trendLabel(r.trendAlign)}</td>
            <td>${escHtml(r.reason)}</td>
            <td>${escHtml(r.status)}</td>
            <td>${escHtml(r.memo)}</td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="25" style="text-align:center;color:#94a3b8;padding:24px;">저장된 거래 내역이 없습니다.</td></tr>`;

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escHtml(p.title)} (${escHtml(p.exportedAtIso.slice(0, 10))})</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif; background: #070a11; color: #e2e8f0; line-height: 1.5; }
  .wrap { max-width: 1220px; margin: 0 auto; padding: 24px 20px 48px; }
  header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; padding-bottom: 16px; border-bottom: 1px solid #1e293b; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 22px; font-weight: 800; color: #f8fafc; letter-spacing: -0.02em; }
  .meta { font-size: 12px; color: #94a3b8; margin-top: 4px; }
  .print-btn { border: 1px solid #38bdf8; background: rgba(56,189,248,0.16); color: #bae6fd; font-weight: 700; font-size: 12px; border-radius: 8px; padding: 7px 14px; cursor: pointer; }
  .print-btn:hover { background: rgba(56,189,248,0.28); }
  .card { background: #0b111d; border: 1px solid #1e293b; border-radius: 12px; padding: 16px; margin-bottom: 14px; break-inside: avoid; }
  .sec-hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
  h2 { margin: 0; font-size: 14px; font-weight: 800; color: #f1f5f9; }
  .badge { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 6px; border: 1px solid #334155; color: #cbd5e1; }
  .badge.sky { border-color: rgba(56,189,248,0.45); background: rgba(56,189,248,0.12); color: #bae6fd; }
  .summary { margin: 0 0 12px; font-size: 12.5px; color: #cbd5e1; }
  .grid4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .grid5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
  .kpi { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; }
  .kpi.amber { border-color: rgba(245,158,11,0.45); background: rgba(120,53,15,0.16); }
  .kpi.neg-box { border-color: rgba(255, 56, 85,0.42); background: rgba(140, 16, 36,0.15); }
  .kpi.sky-box { border-color: rgba(56,189,248,0.42); background: rgba(12,74,110,0.18); }
  .kpi.pos-box { border-color: rgba(0, 230, 138,0.42); background: rgba(5, 46, 30,0.18); }
  .kpi .k { font-size: 11px; color: #94a3b8; font-weight: 600; }
  .kpi .v { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 20px; font-weight: 800; color: #f8fafc; margin-top: 4px; }
  .kpi .sub { font-size: 11px; color: #94a3b8; margin-top: 3px; font-family: 'JetBrains Mono', ui-monospace, monospace; }
  .mini-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
  .mini-grid > div { display: flex; align-items: center; justify-content: space-between; font-size: 11px; background: #080d16; border: 1px solid #1e293b; border-radius: 8px; padding: 6px 10px; }
  .mini-grid span { color: #94a3b8; }
  .mini-grid b { font-family: 'JetBrains Mono', ui-monospace, monospace; }
  .diag-list { display: grid; gap: 8px; }
  .diag-item { background: #080d16; border: 1px solid #1e293b; border-radius: 8px; padding: 9px 12px; }
  .diag-k { font-size: 11px; font-weight: 700; color: #4fffb0; margin-bottom: 2px; }
  .diag-v { font-size: 12px; color: #e2e8f0; }
  .tbl-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  th { text-align: left; padding: 8px 8px; border-bottom: 1px solid #334155; color: #94a3b8; font-weight: 700; white-space: nowrap; background: #080d16; }
  td { padding: 7px 8px; border-bottom: 1px solid #162033; white-space: nowrap; color: #e2e8f0; }
  td.num, th.num { text-align: right; font-family: 'JetBrains Mono', ui-monospace, monospace; }
  .pos { color: #38bdf8; }
  .neg { color: #ff2442; }
  .neu { color: #cbd5e1; }
  .sky { color: #38bdf8; }
  .amb { color: #fbbf24; }
  @media (max-width: 820px) { .grid4, .grid5, .mini-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media print {
    :root { color-scheme: light; }
    body { background: #fff; color: #0f172a; }
    .print-btn { display: none; }
    .card, .kpi, .diag-item, .mini-grid > div { background: #fff !important; border-color: #cbd5e1 !important; color: #0f172a !important; }
    h1, h2, .kpi .v, .diag-v, td { color: #0f172a !important; }
    th { background: #f1f5f9 !important; color: #334155 !important; }
    .pos { color: #047857 !important; }
    .neg { color: #c41630 !important; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${escHtml(p.title)}</h1>
      <div class="meta">생성: ${escHtml(p.exportedAtDisplay)} (${escHtml(p.timezone)}) · 총 ${p.core.count.toLocaleString()}건 · 수수료 ${p.feeRate}% · ${escHtml(unitLabel)}</div>
    </div>
    <button class="print-btn" onclick="window.print()">PDF / 인쇄</button>
  </header>

  <section class="card">
    <div class="sec-hd">
      <h2>핵심 성과 요약</h2>
      <span class="badge">${escHtml(getCategoryLabel(p.category))}</span>
    </div>
    <div class="grid5">
      <div class="kpi"><div class="k">${p.isDirectionOnly ? '방향 적중률(수수료 차감)' : '승률'}</div><div class="v ${p.core.count ? (p.core.wr >= 50 ? 'pos' : 'neg') : ''}">${p.core.count ? `${p.core.wr.toFixed(1)}%` : '-'}</div><div class="sub">${p.core.wins}승 ${p.core.losses}패${p.core.liqs ? ` · 청산 ${p.core.liqs}` : ''}</div></div>
      <div class="kpi"><div class="k">평균 수익률</div><div class="v ${pctClass(p.core.avgPct)}">${p.core.count ? fmtSigned(p.core.avgPct) : '-'}</div><div class="sub">합산 ${p.core.count ? fmtSigned(p.core.sumPct, 1) : '-'}</div></div>
      <div class="kpi"><div class="k">복리 누적 수익률</div><div class="v ${pctClass(p.core.cumPct)}">${p.core.count ? fmtSigned(p.core.cumPct, 1) : '-'}</div><div class="sub">PF ${fmtPf(p.core.pf)}</div></div>
      <div class="kpi"><div class="k">최대 낙폭 (MDD)</div><div class="v neg">${p.core.count ? `-${p.core.mddPct.toFixed(1)}%` : '-'}</div><div class="sub">최대손실 ${p.core.maxLoss != null ? fmtSigned(p.core.maxLoss, 1) : '-'}</div></div>
      <div class="kpi"><div class="k">평균 수익 / 손실</div><div class="v" style="font-size:15px">${p.core.avgWin != null ? fmtSigned(p.core.avgWin, 1) : '-'} / ${p.core.avgLoss != null ? fmtSigned(p.core.avgLoss, 1) : '-'}</div><div class="sub">롱 ${p.longStats.count}건(${p.longStats.count ? `${p.longStats.wr.toFixed(0)}%` : '-'}) · 숏 ${p.shortStats.count}건(${p.shortStats.count ? `${p.shortStats.wr.toFixed(0)}%` : '-'})</div></div>
    </div>
  </section>

  ${dirSection}
  ${ovSection}
  ${exitSection}
  ${insightsSection}
  ${setSection}
  ${symSection}

  <section class="card">
    <div class="sec-hd"><h2>상세 거래 내역 (${p.rows.length.toLocaleString()}건)</h2></div>
    <div class="tbl-wrap">
      <table>
        <thead>
          <tr>
            <th class="num">#</th><th>구분</th><th class="num">일시</th><th>종목</th><th>TF</th><th>방향</th><th class="num">배율</th><th class="num">진입가</th><th class="num">청산/마감가</th><th class="num">${p.isDirectionOnly ? '1x순수익(%)' : '수익률(%)'}</th><th class="num">1x변동(%)</th><th>청산유형</th><th>반익</th><th class="num">1차(%)</th><th class="num">2차(%)</th><th class="num">미반익(%)</th><th class="num">MAE</th><th class="num">MFE</th><th class="num">초기SL</th><th class="num">TP</th><th>트레일링</th><th>추세</th><th>사유</th><th>상태</th><th>메모</th>
          </tr>
        </thead>
        <tbody>${tradeRowsHtml}</tbody>
      </table>
    </div>
  </section>
</div>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// 2. Markdown 보고서 생성
// ---------------------------------------------------------------------------
function escMd(v: unknown): string {
  return String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function renderMarkdownReport(p: ReportPayload): string {
  const lines: string[] = [];
  lines.push(`# ${p.title}`);
  lines.push('');
  lines.push(`- 생성 일시: ${p.exportedAtDisplay} (${p.timezone})`);
  lines.push(`- 구분: ${getCategoryLabel(p.category)} · 총 ${p.core.count}건 · 수수료 ${p.feeRate}%`);
  lines.push('');
  lines.push('## 핵심 성과 요약');
  lines.push('| 항목 | 값 |');
  lines.push('| --- | --- |');
  lines.push(`| ${p.isDirectionOnly ? '방향 적중률(수수료 차감)' : '승률'} | ${p.core.count ? `${p.core.wr.toFixed(1)}%` : '-'} (${p.core.wins}승 ${p.core.losses}패${p.core.liqs ? ` / 청산 ${p.core.liqs}` : ''}) |`);
  lines.push(`| 평균 수익률 | ${p.core.count ? fmtSigned(p.core.avgPct) : '-'} |`);
  lines.push(`| 복리 누적 수익률 | ${p.core.count ? fmtSigned(p.core.cumPct, 1) : '-'} |`);
  lines.push(`| 합산 수익률 | ${p.core.count ? fmtSigned(p.core.sumPct, 1) : '-'} |`);
  lines.push(`| 최대 낙폭 (MDD) | ${p.core.count ? `-${p.core.mddPct.toFixed(1)}%` : '-'} |`);
  lines.push(`| 손익비 (PF) | ${fmtPf(p.core.pf)} |`);
  lines.push(`| 평균 수익 / 손실 | ${p.core.avgWin != null ? fmtSigned(p.core.avgWin, 2) : '-'} / ${p.core.avgLoss != null ? fmtSigned(p.core.avgLoss, 2) : '-'} |`);
  lines.push(`| 롱 / 숏 | 롱 ${p.longStats.count}건 (${p.longStats.count ? `${p.longStats.wr.toFixed(1)}%` : '-'}) · 숏 ${p.shortStats.count}건 (${p.shortStats.count ? `${p.shortStats.wr.toFixed(1)}%` : '-'}) |`);
  lines.push('');

  if (p.directionPlan) {
    const d = p.directionPlan;
    lines.push('## 봉판단 맞춤 추천 세팅 (Tab 현황)');
    lines.push(`> ${d.summary}`);
    lines.push('');
    lines.push('| 지표 | 1배 가격 기준 | 추천 배율 기준 | 비고 |');
    lines.push('| --- | --- | --- | --- |');
    lines.push(`| 적정 레버리지 | - | **${d.recLev}x** | 안정 ${d.safeLev}x · 최대 ${d.maxLev}x |`);
    lines.push(`| 손절 (SL) | -${d.sl1xPct.toFixed(2)}% | -${d.slLevPct.toFixed(1)}% | 1R |`);
    lines.push(`| 1차 반익절 | +${d.partial1xPct.toFixed(2)}% | +${d.partialLevPct.toFixed(1)}% | ${d.partialRr}R |`);
    lines.push(`| 최종 익절 (TP) | +${d.tp1xPct.toFixed(2)}% | +${d.tpLevPct.toFixed(1)}% | ${d.tpRr}R |`);
    lines.push('');
    lines.push(`- 손익분기 승률: ${d.breakEvenWr.toFixed(1)}% · 1x 기대값: ${fmtSigned(d.planExp1x)} · 예상 복리: ${fmtSigned(d.planCumAtRecLev, 1)} · 예상 MDD: -${d.planMddAtRecLev.toFixed(1)}%`);
    lines.push('');
  }

  if (p.categoryOverview.length) {
    lines.push('## 종류별 전체 현황');
    lines.push('| 종류 | 건수 | 승률 | 평균 | 복리 누적 | 청산 |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
    for (const o of p.categoryOverview) {
      lines.push(`| ${o.label} | ${o.count} | ${o.count ? `${o.wr.toFixed(1)}%` : '-'} | ${o.count ? fmtSigned(o.avgPct) : '-'} | ${o.count ? fmtSigned(o.cumPct, 1) : '-'} | ${o.liqs} |`);
    }
    lines.push('');
  }

  if (p.exitBreakdown.items.length) {
    lines.push('## 청산 유형 분포 (반익절 / 익절 / 손절 / 청산)');
    lines.push(`- 요약: 반익절 총 **${p.exitBreakdown.halfTotal}건** (반익+익절 ${p.exitBreakdown.halfWin} / 반익반본 ${p.exitBreakdown.halfBe} / 반익+손절 ${p.exitBreakdown.halfLoss} / 기타 ${p.exitBreakdown.halfOther}) · 전량익절 **${p.exitBreakdown.fullTp}건** · 전량손절 **${p.exitBreakdown.fullSl}건** · 강제청산 **${p.exitBreakdown.liq}건**`);
    if (
      p.exitBreakdown.pairedNoHalfCount > 0 &&
      p.exitBreakdown.pairedHalfAvgPct != null &&
      p.exitBreakdown.pairedNoHalfAvgPct != null
    ) {
      lines.push(`- 동일 거래 반익절 비교 (${p.exitBreakdown.pairedNoHalfCount}건): 반익절 적용 평균 **${fmtSigned(p.exitBreakdown.pairedHalfAvgPct)}** vs 미반익 가상 평균 **${fmtSigned(p.exitBreakdown.pairedNoHalfAvgPct)}** (미반익 청산 ${p.exitBreakdown.pairedNoHalfLiqCount}건)`);
    }
    lines.push('');
    lines.push('| 청산 유형 | 건수 | 비중 | 평균 | 합산 |');
    lines.push('| --- | ---: | ---: | ---: | ---: |');
    for (const it of p.exitBreakdown.items) {
      lines.push(`| ${it.label} | ${it.count} | ${it.sharePct.toFixed(1)}% | ${fmtSigned(it.avgPct)} | ${fmtSigned(it.sumPct, 1)} |`);
    }
    lines.push('');
  }

  lines.push('## 5대 실력 진단 (` 키 분석)');
  lines.push(`1. **반익절 O vs X**: ${p.partial.summary}`);
  lines.push(`2. **1시간봉 vs 4시간봉**: ${p.timeframe.summary}`);
  lines.push(`3. **최적 스탑로스 (SL)**: ${p.slOpt.summary}`);
  lines.push(`4. **최적 반익절 %**: ${p.tpOpt.summary}`);
  lines.push(`5. **MA200 추세 vs 역추세**: ${p.trend.summary}`);
  lines.push('');

  if (p.sets.length) {
    lines.push(`## ${p.category === 'candle' || p.category === 'game' ? '세트 / 라운드별 현황' : '타임프레임별 현황'}`);
    lines.push('| 구분 | 건수 | 전적 | 승률 | 평균 | 복리 누적 | MDD | 비고 |');
    lines.push('| --- | ---: | --- | ---: | ---: | ---: | ---: | --- |');
    for (const s of p.sets) {
      lines.push(`| ${escMd(s.label)} | ${s.count} | ${s.wins}승 ${s.losses}패 | ${s.wr.toFixed(1)}% | ${fmtSigned(s.avgPct)} | ${fmtSigned(s.cumPct, 1)} | -${s.mddPct.toFixed(1)}% | ${escMd(s.note)} |`);
    }
    lines.push('');
  }

  lines.push(`## 상세 거래 내역 (${p.rows.length}건)`);
  lines.push(`| # | 구분 | 일시 | 종목 | TF | 방향 | 배율 | 진입가 | 청산가 | ${p.isDirectionOnly ? '1x순수익(%)' : '수익률(%)'} | 1x변동(%) | 청산유형 | 반익 | 1차(%) | 2차(%) | 미반익(%) | MAE | MFE | 보유봉 | 초기SL | TP | 트레일링 | 추세 | 사유 | 메모 |`);
  lines.push('| ---: | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- | --- |');
  for (const r of p.rows) {
    const dp = r.effectivePct;
    const tr = r.trendAlign === 'follow' ? '추세' : r.trendAlign === 'counter' ? '역추세' : '-';
    lines.push(`| ${r.idx} | ${escMd(r.categoryLabel)} | ${escMd(r.dateStr)} | ${escMd(r.symbol)} | ${escMd(r.tf)} | ${r.side} | ${r.isDirectionOnlyRow ? '1x' : `${r.usedLev}x`} | ${fmtPrice(r.entry)} | ${fmtPrice(r.exit)} | ${fmtSigned(dp)} | ${fmtSigned(r.rawPct)} | ${escMd(r.exitType)} | ${r.halfDone === true ? 'O' : r.halfDone === false ? 'X' : '-'} | ${r.firstHalfPct != null ? fmtSigned(r.firstHalfPct) : '-'} | ${r.secondHalfPct != null ? fmtSigned(r.secondHalfPct) : '-'} | ${r.noHalfPct != null ? fmtSigned(r.noHalfPct) : '-'} | ${r.maePct != null ? `-${r.maePct.toFixed(2)}%` : '-'} | ${r.mfePct != null ? `+${r.mfePct.toFixed(2)}%` : '-'} | ${r.barsHeld ?? '-'} | ${fmtPrice(r.initSl ?? r.sl)} | ${fmtPrice(r.tp)} | ${escMd(r.trailPresetName || '-')} | ${tr} | ${escMd(r.reason)} | ${escMd(r.memo)} |`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// 3. CSV 보고서 생성 (상단 요약 + 하단 전체 내역, Excel UTF-8 BOM)
// ---------------------------------------------------------------------------
function escCsvCell(v: unknown): string {
  const s = String(v ?? '');
  // 수식 인젝션 방어: 숫자/음수 퍼센트 문자열이 아닌 텍스트가 =,+,-,@로 시작하면 앞에 ' 추가
  const isNumeric = /^-?\d+(\.\d+)?%?$/.test(s.trim());
  const safe = !isNumeric && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function renderCsvReport(p: ReportPayload): string {
  const out: string[][] = [];
  out.push(['[보고서 정보]', p.title]);
  out.push(['생성일시', p.exportedAtDisplay, '타임존', p.timezone, '수수료(%)', String(p.feeRate)]);
  out.push([]);
  out.push(['[핵심 성과 요약]']);
  out.push(['총 건수', '승', '패', '청산', p.isDirectionOnly ? '방향적중률(수수료차감,%)' : '승률(%)', '평균수익(%)', '복리누적(%)', '합산(%)', 'MDD(%)', 'PF', '평균수익(%)', '평균손실(%)']);
  out.push([
    String(p.core.count),
    String(p.core.wins),
    String(p.core.losses),
    String(p.core.liqs),
    fmtNum(p.core.wr, 1),
    fmtNum(p.core.avgPct, 2),
    fmtNum(p.core.cumPct, 2),
    fmtNum(p.core.sumPct, 2),
    fmtNum(-p.core.mddPct, 2),
    fmtPf(p.core.pf),
    p.core.avgWin != null ? fmtNum(p.core.avgWin, 2) : '-',
    p.core.avgLoss != null ? fmtNum(p.core.avgLoss, 2) : '-',
  ]);

  if (p.directionPlan) {
    const d = p.directionPlan;
    out.push([]);
    out.push(['[봉판단 맞춤 추천 세팅 (Tab 현황)]']);
    out.push(['추천레버리지', '안정배율', '최대배율', 'SL(1x%)', 'SL(추천배율%)', '반익절(1x%)', '반익절(추천배율%)', '반익R배수', '익절(1x%)', '익절(추천배율%)', '익절R배수', '손익분기승률(%)', '1x기대값(%)']);
    out.push([
      `${d.recLev}x`,
      `${d.safeLev}x`,
      `${d.maxLev}x`,
      fmtNum(-d.sl1xPct, 2),
      fmtNum(-d.slLevPct, 1),
      fmtNum(d.partial1xPct, 2),
      fmtNum(d.partialLevPct, 1),
      `${d.partialRr}R`,
      fmtNum(d.tp1xPct, 2),
      fmtNum(d.tpLevPct, 1),
      `${d.tpRr}R`,
      fmtNum(d.breakEvenWr, 1),
      fmtNum(d.planExp1x, 2),
    ]);
  }

  if (p.exitBreakdown.items.length) {
    out.push([]);
    out.push(['[청산 유형 분포 (반익절/익절/손절/청산)]']);
    out.push(['청산유형', '건수', '비중(%)', '평균수익(%)', '합산수익(%)']);
    for (const it of p.exitBreakdown.items) {
      out.push([
        it.label,
        String(it.count),
        fmtNum(it.sharePct, 1),
        fmtNum(it.avgPct, 2),
        fmtNum(it.sumPct, 2),
      ]);
    }
  }

  out.push([]);
  out.push(['[5대 실력 진단]']);
  out.push(['1. 반익절 O vs X', p.partial.summary]);
  out.push(['2. 1시간봉 vs 4시간봉', p.timeframe.summary]);
  out.push(['3. 최적 스탑로스(SL)', p.slOpt.summary]);
  out.push(['4. 최적 반익절 %', p.tpOpt.summary]);
  out.push(['5. MA200 추세 vs 역추세', p.trend.summary]);

  if (p.sets.length) {
    out.push([]);
    out.push(['[세트 / 구분별 현황]']);
    out.push(['구분', '건수', '승', '패', '승률(%)', '평균(%)', '복리누적(%)', 'MDD(%)', '청산', '비고']);
    for (const s of p.sets) {
      out.push([
        s.label,
        String(s.count),
        String(s.wins),
        String(s.losses),
        fmtNum(s.wr, 1),
        fmtNum(s.avgPct, 2),
        fmtNum(s.cumPct, 2),
        fmtNum(-s.mddPct, 2),
        String(s.liqs),
        s.note,
      ]);
    }
  }

  out.push([]);
  out.push(['[상세 거래 내역]']);
  out.push([
    '#',
    '구분',
    '일시',
    '종목',
    '타임프레임',
    '방향',
    '레버리지',
    '진입가',
    '청산/마감가',
    p.isDirectionOnly ? '1x순수익률(%)' : '수익률(%)',
    '1x변동(%)',
    '청산유형',
    '반익절여부',
    '반익절비중',
    '반익1차수익(%)',
    '반익2차수익(%)',
    '미반익가상수익(%)',
    '미반익사유',
    '미반익청산',
    'MAE(%)',
    'MFE(%)',
    '보유봉',
    '초기SL',
    '최종SL',
    '목표TP',
    '트레일링전략',
    'MA200추세',
    '진입MA200',
    '사유',
    '상태',
    '메모',
  ]);
  for (const r of p.rows) {
    const dp = r.effectivePct;
    out.push([
      String(r.idx),
      r.categoryLabel,
      r.dateStr,
      r.symbol,
      r.tf,
      r.side,
      r.isDirectionOnlyRow ? '1' : String(r.usedLev),
      r.entry != null ? String(r.entry) : '',
      r.exit != null ? String(r.exit) : '',
      fmtNum(dp, 2),
      fmtNum(r.rawPct, 2),
      r.exitType,
      r.halfDone === true ? 'O' : r.halfDone === false ? 'X' : '',
      r.halfRatio != null ? fmtNum(r.halfRatio * 100, 0) + '%' : '',
      r.firstHalfPct != null ? fmtNum(r.firstHalfPct, 2) : '',
      r.secondHalfPct != null ? fmtNum(r.secondHalfPct, 2) : '',
      r.noHalfPct != null ? fmtNum(r.noHalfPct, 2) : '',
      r.noHalfReason || '',
      r.noHalfLiq === true ? 'Y' : r.noHalfLiq === false ? 'N' : '',
      r.maePct != null ? fmtNum(r.maePct, 2) : '',
      r.mfePct != null ? fmtNum(r.mfePct, 2) : '',
      r.barsHeld != null ? String(r.barsHeld) : '',
      r.initSl != null ? String(r.initSl) : '',
      r.sl != null ? String(r.sl) : '',
      r.tp != null ? String(r.tp) : '',
      r.trailPresetName || '',
      r.trendAlign === 'follow' ? '추세' : r.trendAlign === 'counter' ? '역추세' : '',
      r.entryMa200 != null ? String(r.entryMa200) : '',
      r.reason,
      r.status,
      r.memo,
    ]);
  }

  return '\uFEFF' + out.map((row) => row.map(escCsvCell).join(',')).join('\n');
}

// ---------------------------------------------------------------------------
// 4. JSON 보고서 생성 (현황 정리 + 거래 내역)
// ---------------------------------------------------------------------------
export function renderJsonReport(p: ReportPayload): string {
  const obj = {
    version: 2,
    reportType: 'trading_category_report',
    category: p.category,
    title: p.title,
    exportedAt: p.exportedAtIso,
    timezone: p.timezone,
    feeRate: p.feeRate,
    refLev: p.refLev,
    fieldGuide: {
      pct: '레버리지 적용 최종 수익률(%, 왕복 수수료 차감) — 반익절 시 1차/2차 비중 가중합, 1x 봉판단도 수수료 차감',
      rawPct: '1배(무레버리지) 순수 가격 변동 수익률(%, 수수료 제외)',
      exitType: '청산 유형 분류 (반익+익절 / 반익반본 / 반익+손절 / 반익+기타 / 익절 / 손절 / 청산 / 보합/수동)',
      halfDone: '반익절 실행 여부 (true=실행, false=미실행, null=기록없음)',
      firstHalfPct: '반익절 1차 청산 구간의 레버리지 수익률(%)',
      secondHalfPct: '반익절 후 잔여 물량 2차 청산 구간의 레버리지 수익률(%)',
      halfRatio: '반익절 비중 (예: 0.5 = 50%)',
      noHalfPct: '반익절하지 않았을 때의 가상 최종 수익률(%)',
      noHalfReason: '미반익절 가상 청산 사유',
      noHalfLiq: '미반익절 시 강제청산 여부',
      maePct: '포지션 보유 중 최대 역행 폭(1x 기준 %, 양수 표기)',
      mfePct: '포지션 보유 중 최대 순행 폭(1x 기준 %, 양수 표기)',
      initSl: '진입 당시 초기 스탑로스(SL) 가격',
      sl: '최종 스탑로스(SL) 가격 (반익반본/트레일링 이동 반영)',
      tp: '목표 익절가(TP)',
      trailPresetName: '사용한 트레일링 전략 이름',
      trendAlign: '진입 시 MA200 기준 추세 여부 (follow=순추세, counter=역추세)',
      entryMa200: '진입 당시 MA200 가격',
      tpSweep: '동일 진입 조건에서의 익절 목표별 가상 수익률 맵',
    },
    summary: {
      core: p.core,
      longStats: p.longStats,
      shortStats: p.shortStats,
      exitBreakdown: p.exitBreakdown,
      categoryOverview: p.categoryOverview,
      sets: p.sets,
      symbolBreakdown: p.symbolBreakdown,
    },
    directionPlan: p.directionPlan,
    skillInsights: {
      partial: p.partial,
      timeframe: p.timeframe,
      slOptimization: p.slOpt,
      tpOptimization: p.tpOpt,
      trend: p.trend,
    },
    trades: p.rows.map((r) => ({
      idx: r.idx,
      category: r.categoryLabel,
      date: r.dateStr,
      ts: r.ts,
      symbol: r.symbol,
      tf: r.tf,
      side: r.side,
      usedLev: r.isDirectionOnlyRow ? 1 : r.usedLev,
      entry: r.entry,
      exit: r.exit,
      pct: r.effectivePct,
      rawPct: r.rawPct,
      exitType: r.exitType,
      reason: r.reason,
      status: r.status,
      liquidated: r.liquidated,
      halfDone: r.halfDone,
      halfRatio: r.halfRatio,
      halfReason: r.halfReason,
      firstHalfPct: r.firstHalfPct,
      firstHalfExit: r.firstHalfExit,
      secondHalfPct: r.secondHalfPct,
      noHalf: r.noHalf,
      noHalfPct: r.noHalfPct,
      noHalfReason: r.noHalfReason,
      noHalfLiq: r.noHalfLiq,
      noHalfBars: r.noHalfBars,
      maePct: r.maePct,
      mfePct: r.mfePct,
      barsHeld: r.barsHeld,
      initSl: r.initSl,
      sl: r.sl,
      tp: r.tp,
      trailPresetName: r.trailPresetName,
      trendAlign: r.trendAlign,
      entryMa200: r.entryMa200,
      entryMethod: r.entryMethod,
      outcome: r.outcome,
      tpSweep: r.tpSweep,
      memo: r.memo,
    })),
  };
  return JSON.stringify(obj, null, 2);
}

// ---------------------------------------------------------------------------
// 브라우저 다운로드 트리거
// ---------------------------------------------------------------------------
export function downloadCategoryReport(
  category: ExportCategory,
  format: ExportFormat,
  ctx: ReportContext,
): {filename: string; count: number; title: string} {
  const payload = buildReportPayload(category, ctx);
  const dateTag = payload.exportedAtIso.slice(0, 10);
  let content = '';
  let mime = 'text/plain;charset=utf-8;';
  let ext = format;

  if (format === 'html') {
    content = renderHtmlReport(payload);
    mime = 'text/html;charset=utf-8;';
  } else if (format === 'csv') {
    content = renderCsvReport(payload);
    mime = 'text/csv;charset=utf-8;';
  } else if (format === 'md') {
    content = renderMarkdownReport(payload);
    mime = 'text/markdown;charset=utf-8;';
  } else {
    content = renderJsonReport(payload);
    mime = 'application/json;charset=utf-8;';
  }

  const filename = `${payload.fileStem}_${dateTag}.${ext}`;
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {filename, count: payload.rows.length, title: payload.title};
}
