import {type ReactNode, useEffect, useId, useMemo, useRef, useState} from 'react';
import {Calendar, SlidersHorizontal, TrendingDown, TrendingUp, X} from 'lucide-react';
import {
  BANKROLL_FILTER_EVENT,
  BANKROLL_FILTER_KEY,
  BANKROLL_SET_SIZE,
  BANKROLL_SOURCES_EVENT,
  BANKROLL_STORAGE_KEY,
  BANKROLL_SYNC_EVENT,
  type BankrollModeKey,
  type BankrollState,
  type CumBankrollFilter,
  type CumBankrollFilterMode,
  type CumBankrollScope,
  type CumHistoryTrade,
  INITIAL_BANKROLL,
  type StakeCurveResult,
  type StakeStepComputed,
  type StakeStepInput,
  computeFilteredCumBankroll,
  computeSetStakeCurve,
  fmtPctSigned,
  fmtWon,
  fmtWonCompact,
  fmtWonCompactSigned,
  fmtWonSigned,
  formatChartPeriodLabel,
  getBankrollStorageKey,
  getCumTradeSources,
  loadCumBankroll,
  loadCumBankrollFilter,
  normalizeBankrollMode,
  resetCumBankroll,
  saveCumBankrollFilter,
  shiftLocalDateKey,
  toLocalDateKey,
} from './bankrollStore';
import {type TradeLike, resolveTradeResult} from './skillInsights';

export type BankrollViewMode = 'steps' | 'curve';

const VIEW_MODE_KEY = 'trading_bankroll_view_v1';
const VIEW_MODE_EVENT = 'trading-bankroll-view-change';

function loadViewMode(): BankrollViewMode {
  if (typeof window === 'undefined') return 'steps';
  try {
    const raw = window.localStorage.getItem(VIEW_MODE_KEY);
    return raw === 'curve' ? 'curve' : 'steps';
  } catch {
    return 'steps';
  }
}

export function saveBankrollViewMode(mode: BankrollViewMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  try {
    window.dispatchEvent(new CustomEvent(VIEW_MODE_EVENT, {detail: mode}));
  } catch {
    // ignore
  }
}

export function useBankrollViewMode(): [BankrollViewMode, (m: BankrollViewMode) => void] {
  const [mode, setMode] = useState<BankrollViewMode>(() => loadViewMode());

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<BankrollViewMode>).detail;
      if (detail === 'steps' || detail === 'curve') setMode(detail);
    };
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === VIEW_MODE_KEY) setMode(loadViewMode());
    };
    window.addEventListener(VIEW_MODE_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(VIEW_MODE_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (next: BankrollViewMode) => {
    setMode(next);
    saveBankrollViewMode(next);
  };

  return [mode, update];
}

export function useCumBankroll(mode: BankrollModeKey = 'game'): BankrollState {
  const modeKey = normalizeBankrollMode(mode);
  const [state, setState] = useState<BankrollState>(() => loadCumBankroll(modeKey));

  useEffect(() => {
    setState(loadCumBankroll(modeKey));
    const storageKey = getBankrollStorageKey(modeKey);
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<{mode?: BankrollModeKey; state?: BankrollState}>).detail;
      if (detail && detail.mode === modeKey && detail.state && typeof detail.state.bal === 'number') {
        setState(detail.state);
      } else if (!detail || !detail.mode || detail.mode === modeKey) {
        setState(loadCumBankroll(modeKey));
      }
    };
    const onSources = () => {
      setState(loadCumBankroll(modeKey));
    };
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === storageKey) {
        setState(loadCumBankroll(modeKey));
      }
    };
    window.addEventListener(BANKROLL_SYNC_EVENT, onCustom);
    window.addEventListener(BANKROLL_SOURCES_EVENT, onSources);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BANKROLL_SYNC_EVENT, onCustom);
      window.removeEventListener(BANKROLL_SOURCES_EVENT, onSources);
      window.removeEventListener('storage', onStorage);
    };
  }, [modeKey]);

  return state;
}

export function useCumBankrollFilter(): [
  CumBankrollFilter,
  (patch: Partial<CumBankrollFilter>) => void,
] {
  const [filter, setFilter] = useState<CumBankrollFilter>(() => loadCumBankrollFilter());

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<CumBankrollFilter>).detail;
      if (detail && detail.mode) setFilter(detail);
      else setFilter(loadCumBankrollFilter());
    };
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === BANKROLL_FILTER_KEY) {
        setFilter(loadCumBankrollFilter());
      }
    };
    window.addEventListener(BANKROLL_FILTER_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BANKROLL_FILTER_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (patch: Partial<CumBankrollFilter>) => {
    const saved = saveCumBankrollFilter(patch);
    setFilter(saved);
  };

  return [filter, update];
}

export function useCumHistoryTrades(): CumHistoryTrade[] {
  const [list, setList] = useState<CumHistoryTrade[]>(() => getCumTradeSources());

  useEffect(() => {
    const sync = () => setList(getCumTradeSources());
    window.addEventListener(BANKROLL_SOURCES_EVENT, sync);
    sync();
    return () => window.removeEventListener(BANKROLL_SOURCES_EVENT, sync);
  }, []);

  return list;
}

const SCOPE_LABELS: Record<CumBankrollScope, string> = {
  all: '전체 통합',
  game: '게임만',
  review: '복기만',
};

const SCOPE_SHORT: Record<CumBankrollScope, string> = {
  all: '전체',
  game: '게임',
  review: '복기',
};

const RECENT_PRESETS = [50, 100, 200, 300, 500];

function CumSparkline({points, isPositive}: {points: number[]; isPositive: boolean}) {
  const id = useId().replace(/:/g, '');
  const W = 280;
  const H = 48;
  const padX = 4;
  const padY = 6;
  const safePts = points.length >= 2 ? points : [INITIAL_BANKROLL, INITIAL_BANKROLL];
  let minV = INITIAL_BANKROLL;
  let maxV = INITIAL_BANKROLL;
  for (const p of safePts) {
    if (p < minV) minV = p;
    if (p > maxV) maxV = p;
  }
  const span = Math.max(INITIAL_BANKROLL * 0.05, maxV - minV);
  const lo = minV - span * 0.08;
  const hi = maxV + span * 0.08;
  const denom = Math.max(1, hi - lo);
  const toX = (i: number) => padX + (i / (safePts.length - 1)) * (W - padX * 2);
  const toY = (v: number) => padY + ((hi - v) / denom) * (H - padY * 2);

  const baseY = toY(INITIAL_BANKROLL);
  const lineD = safePts
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`)
    .join(' ');
  const areaD = `${lineD} L${toX(safePts.length - 1).toFixed(1)},${(H - padY).toFixed(1)} L${toX(0).toFixed(1)},${(H - padY).toFixed(1)} Z`;
  const lastX = toX(safePts.length - 1);
  const lastY = toY(safePts[safePts.length - 1]);
  const stroke = isPositive ? '#00e68a' : '#ff3855';

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-[48px] w-full rounded-[6px] border border-white/[0.06] bg-[#06090f]"
      aria-label="선택 기간 누적 판돈 추이"
    >
      <defs>
        <linearGradient id={`spk-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <line
        x1={padX}
        y1={baseY}
        x2={W - padX}
        y2={baseY}
        stroke="rgba(148,163,184,0.32)"
        strokeDasharray="3 3"
        strokeWidth={1}
      />
      <path d={areaD} fill={`url(#spk-${id})`} />
      <path d={lineD} fill="none" stroke={stroke} strokeWidth={1.8} strokeLinejoin="round" />
      <circle cx={lastX} cy={lastY} r={2.6} fill={isPositive ? '#4fffb0' : '#ff7589'} />
    </svg>
  );
}

interface BankrollViewToggleProps {
  mode: BankrollViewMode;
  onChange: (mode: BankrollViewMode) => void;
}

export function BankrollViewToggle({mode, onChange}: BankrollViewToggleProps) {
  return (
    <div
      className="inline-flex shrink-0 items-center rounded-md border border-white/[0.09] bg-[#06090f] p-[2px]"
      role="tablist"
      aria-label="매매 수익률 표시 방식"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'steps'}
        onClick={() => onChange('steps')}
        className={`rounded-[4px] px-2 py-[2px] text-[10px] font-bold leading-tight whitespace-nowrap cursor-pointer ${
          mode === 'steps'
            ? 'bg-[#1a2436] text-[#eef2f7]'
            : 'text-slate-500 hover:text-slate-200'
        }`}
      >
        단계별
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'curve'}
        onClick={() => onChange('curve')}
        className={`rounded-[4px] px-2 py-[2px] text-[10px] font-bold leading-tight whitespace-nowrap cursor-pointer ${
          mode === 'curve'
            ? 'bg-[#1a2436] text-[#eef2f7]'
            : 'text-slate-500 hover:text-slate-200'
        }`}
      >
        그래프
      </button>
    </div>
  );
}

interface StakeStepLadderProps {
  curve: StakeCurveResult;
  hoverIdx?: number | null;
  onHoverIdxChange?: (idx: number | null) => void;
  /** Compact 5x2 grid for narrow modals vs wide 10x1 strip for top scoreboard */
  layout?: 'wide' | 'modal';
}

export function StakeStepLadder({
  curve,
  hoverIdx = null,
  onHoverIdxChange,
  layout = 'wide',
}: StakeStepLadderProps) {
  const isModal = layout === 'modal';
  const played = curve.steps.length;

  // Scale bar heights against the largest absolute trade % in this 10-trade set
  const maxAbsPct = useMemo(() => {
    let m = 10;
    for (const st of curve.steps) {
      const a = Math.abs(Number(st.pct) || 0);
      if (a > m) m = a;
    }
    return m;
  }, [curve.steps]);

  const slotTitle = (st: StakeStepComputed | null, slotNum: number) => {
    if (!st) return `${slotNum}판 대기중`;
    const sideTxt = st.side === 'LONG' ? '롱' : st.side === 'SHORT' ? '숏' : '';
    const symTxt = st.symbol ? ` ${st.symbol}` : '';
    const pctTxt = st.liquidated ? `청산 ${fmtPctSigned(st.pct, 1)}` : fmtPctSigned(st.pct, 2);
    return `${st.idx}판${sideTxt || symTxt ? ` (${sideTxt}${symTxt})` : ''} · ${pctTxt} · ${fmtWon(st.balBefore)} → ${fmtWon(st.balAfter)} (${fmtWonSigned(st.deltaWon)})`;
  };

  return (
    <div
      className={
        isModal
          ? 'grid grid-cols-5 gap-1.5 tabular-nums'
          : 'grid grid-cols-5 gap-1 sm:grid-cols-10 sm:gap-1.5 tabular-nums'
      }
      onMouseLeave={() => onHoverIdxChange?.(null)}
    >
      {Array.from({length: BANKROLL_SET_SIZE}, (_, i) => {
        const slotNum = i + 1;
        const st = curve.steps[i] ?? null;
        const isPlayed = st !== null;
        const isLast = isPlayed && i === played - 1;
        const isHov = isPlayed && hoverIdx === slotNum;
        const isWin = isPlayed && !st.liquidated && st.pct >= 0;
        const isLiq = isPlayed && st.liquidated;

        // Magnitude-proportional soft wash (no center horizontal line cutting across minus signs)
        const washAlpha = isPlayed
          ? Math.max(0.1, Math.min(0.28, (Math.abs(st.pct) / maxAbsPct) * 0.28))
          : 0;

        const cardBg = !isPlayed
          ? undefined
          : isWin
            ? {
                background: `linear-gradient(180deg, rgba(0, 230, 138, ${washAlpha.toFixed(2)}) 0%, rgba(4, 34, 22, 0.94) 100%)`,
              }
            : isLiq
              ? {
                  background: `linear-gradient(180deg, rgba(255, 36, 66, 0.34) 0%, rgba(48, 6, 14, 0.96) 100%)`,
                }
              : {
                  background: `linear-gradient(180deg, rgba(255, 56, 85, ${washAlpha.toFixed(2)}) 0%, rgba(38, 8, 14, 0.94) 100%)`,
                };

        const cardBorder = !isPlayed
          ? 'border-white/[0.08] bg-[#070a10]/85'
          : isHov || isLast
            ? isWin
              ? 'border-[#00e68a]/95'
              : isLiq
                ? 'border-[#ff2442]'
                : 'border-[#ff3855]/95'
            : isWin
              ? 'border-[#00e68a]/50'
              : isLiq
                ? 'border-[#ff2442]/85'
                : 'border-[#ff3855]/50';

        const valColor = !isPlayed
          ? 'text-slate-500'
          : isWin
            ? 'text-[#4fffb0]'
            : isLiq
              ? 'text-[#ff5972]'
              : 'text-[#ff7589]';

        const pctDigits = st ? (Math.abs(st.pct) >= 100 ? 0 : Math.abs(st.pct) >= 10 ? 1 : 2) : 1;

        return (
          <div
            key={`slot-${slotNum}`}
            title={slotTitle(st, slotNum)}
            style={cardBg}
            onMouseEnter={() => onHoverIdxChange?.(isPlayed ? slotNum : null)}
            className={`relative flex items-center justify-center overflow-hidden rounded-[7px] border transition-colors ${
              isModal ? 'h-[48px] px-1' : 'h-[48px] px-1'
            } ${cardBorder} ${isPlayed ? 'cursor-crosshair' : ''}`}
          >
            {/* Quiet corner slot index */}
            <span
              className={`pointer-events-none absolute left-1.5 top-1 z-10 font-mono-num text-[9px] font-bold leading-none ${
                isLast
                  ? isWin
                    ? 'text-[#9effd3]'
                    : 'text-[#ffadb9]'
                  : isPlayed
                    ? 'text-slate-300/80'
                    : 'text-slate-600'
              }`}
            >
              {slotNum}
            </span>

            {/* Single BIG crisp percentage — zero midline overlap */}
            <div
              className={`relative z-10 pt-1.5 font-mono-num font-extrabold leading-none tracking-[-0.03em] truncate ${
                isModal
                  ? 'text-[13.5px]'
                  : 'text-[14px] sm:text-[15.5px] xl:text-[17px]'
              } ${valColor}`}
            >
              {isPlayed
                ? st.liquidated
                  ? '청산'
                  : fmtPctSigned(st.pct, pctDigits)
                : '—'}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface StakeGrowthChartProps {
  curve: StakeCurveResult;
  height?: number;
  compact?: boolean;
  onHoverIdxChange?: (idx: number | null) => void;
  hoverIdx?: number | null;
}

/**
 * Pixel-measured (ResizeObserver) SVG zero-centered bar chart for rounds 1..10 trade % results.
 */
export function StakeGrowthChart({
  curve,
  height = 52,
  compact = false,
  onHoverIdxChange,
  hoverIdx = null,
}: StakeGrowthChartProps) {
  const gradId = useId().replace(/:/g, '');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [sizeW, setSizeW] = useState<number>(compact ? 320 : 680);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w >= 60) setSizeW(w);
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const totalSlots = BANKROLL_SET_SIZE;
  const vbW = Math.max(120, sizeW);
  const vbH = Math.max(48, height);
  const padL = compact ? 38 : 44;
  const padR = compact ? 48 : 56;
  const padT = 13;
  const padB = 15;
  const plotW = Math.max(40, vbW - padL - padR);
  const plotH = Math.max(20, vbH - padT - padB);

  const {maxPos, maxNeg} = useMemo(() => {
    let mp = 0;
    let mn = 0;
    for (const st of curve.steps) {
      const p = Number(st.pct) || 0;
      if (p > mp) mp = p;
      if (p < mn) mn = p;
    }
    const floor = Math.max(5, Math.max(mp, Math.abs(mn)) * 0.2);
    return {
      maxPos: mp > 0 ? mp * 1.15 : floor,
      maxNeg: mn < 0 ? mn * 1.15 : -floor,
    };
  }, [curve.steps]);

  const yRange = Math.max(1, maxPos - maxNeg);
  const toY = (pctVal: number) => padT + ((maxPos - pctVal) / yRange) * plotH;
  const zeroY = toY(0);

  const slotW = plotW / totalSlots;
  const barW = Math.max(6, Math.min(compact ? 18 : 30, slotW * 0.54));
  const centerX = (idx0: number) => padL + (idx0 + 0.5) * slotW;

  const played = curve.steps.length;
  const latestStep = played > 0 ? curve.steps[played - 1] : null;
  const hovStep =
    hoverIdx != null ? curve.steps.find((s) => s.idx === hoverIdx) ?? null : null;
  const activeStep = hovStep ?? latestStep;
  const showDirectLabels = !compact && slotW >= 42;

  return (
    <div
      ref={hostRef}
      className="relative w-full select-none rounded-[7px] border border-white/[0.06] bg-[#070a10]/85"
      style={{height: vbH}}
    >
      <svg
        width={vbW}
        height={vbH}
        viewBox={`0 0 ${vbW} ${vbH}`}
        className="block h-full w-full"
        aria-label="10판 매매 수익률 퍼센트 그래프"
      >
        <defs>
          <linearGradient id={`up-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00e68a" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#00a862" stopOpacity="0.46" />
          </linearGradient>
          <linearGradient id={`dn-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c41630" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#ff3855" stopOpacity="0.98" />
          </linearGradient>
        </defs>

        {/* Subtle vertical slot tracks */}
        {Array.from({length: totalSlots}, (_, idx) => {
          const cx = centerX(idx);
          const active = hoverIdx === idx + 1;
          return (
            <line
              key={`g-${idx}`}
              x1={cx}
              y1={padT - 2}
              x2={cx}
              y2={padT + plotH + 2}
              stroke={active ? 'rgba(0, 230, 138, 0.5)' : 'rgba(148, 163, 184, 0.08)'}
              strokeWidth={active ? 1.2 : 1}
            />
          );
        })}

        {/* 0% baseline */}
        <line
          x1={padL}
          y1={zeroY}
          x2={padL + plotW}
          y2={zeroY}
          stroke="rgba(248, 250, 252, 0.36)"
          strokeDasharray="3 3"
          strokeWidth={1}
        />

        {/* Y-axis 0% label */}
        <text
          x={padL - 7}
          y={zeroY + 3.2}
          textAnchor="end"
          fill="#cbd5e1"
          fontSize="9.5"
          fontFamily="JetBrains Mono, ui-monospace, monospace"
          fontWeight="600"
        >
          0%
        </text>

        {/* Bars for completed trades 1..10 */}
        {curve.steps.map((st, idx) => {
          const cx = centerX(idx);
          const isWin = !st.liquidated && st.pct >= 0;
          const isHov = hoverIdx === st.idx;
          const isLast = idx === played - 1;
          const yVal = toY(st.pct);
          const topY = Math.min(yVal, zeroY);
          const rawH = Math.abs(yVal - zeroY);
          const h = Math.max(2.5, rawH);
          const barTop = isWin ? zeroY - h : zeroY;
          const fillUrl = isWin ? `url(#up-${gradId})` : `url(#dn-${gradId})`;
          const accentStroke = isWin ? '#9effd3' : '#ffadb9';

          return (
            <g key={`b-${st.idx}`}>
              <rect
                x={cx - barW / 2}
                y={barTop}
                width={barW}
                height={h}
                rx={2.5}
                fill={fillUrl}
                stroke={isHov || isLast ? accentStroke : 'none'}
                strokeWidth={isHov || isLast ? 1.2 : 0}
              />
              {showDirectLabels && (
                <text
                  x={cx}
                  y={isWin ? Math.max(9.5, topY - 3.5) : Math.min(vbH - 14.5, barTop + h + 9)}
                  textAnchor="middle"
                  fill={isWin ? '#4fffb0' : '#ff7589'}
                  fontSize="9"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                  fontWeight={isHov || isLast ? '800' : '700'}
                >
                  {st.liquidated
                    ? '청산'
                    : fmtPctSigned(st.pct, Math.abs(st.pct) >= 10 ? 0 : 1)}
                </text>
              )}
            </g>
          );
        })}

        {/* Active / latest right-side % label */}
        {activeStep && (
          <text
            x={padL + plotW + 7}
            y={Math.min(vbH - 15, Math.max(12, toY(activeStep.pct) + 3.5))}
            textAnchor="start"
            fill={!activeStep.liquidated && activeStep.pct >= 0 ? '#4fffb0' : '#ff7589'}
            fontSize="10.5"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
            fontWeight="700"
          >
            {activeStep.liquidated
              ? '청산'
              : fmtPctSigned(activeStep.pct, Math.abs(activeStep.pct) >= 100 ? 0 : 1)}
          </text>
        )}

        {/* Round numbers along bottom */}
        {Array.from({length: totalSlots}, (_, idx) => {
          const cx = centerX(idx);
          const has = idx < played;
          const st = has ? curve.steps[idx] : null;
          const isHov = hoverIdx === idx + 1;
          const won = st ? !st.liquidated && st.pct >= 0 : false;
          return (
            <text
              key={`t-${idx}`}
              x={cx}
              y={vbH - 3.5}
              textAnchor="middle"
              fill={
                isHov
                  ? '#f8fafc'
                  : has
                    ? won
                      ? '#4fffb0'
                      : '#ff7589'
                    : '#64748b'
              }
              fontSize="9"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
              fontWeight={has || isHov ? '700' : '500'}
            >
              {idx + 1}
            </text>
          );
        })}
      </svg>

      {/* Transparent interactive hover columns aligned to slots 1..10 */}
      {onHoverIdxChange && (
        <div
          className="absolute inset-y-0 grid"
          style={{
            left: `${padL}px`,
            right: `${padR}px`,
            gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))`,
          }}
          onMouseLeave={() => onHoverIdxChange(null)}
        >
          {Array.from({length: totalSlots}, (_, idx) => {
            const st = curve.steps[idx] || null;
            const title = st
              ? `${st.idx}판 · ${st.liquidated ? '청산' : fmtPctSigned(st.pct, 2)} · ${fmtWon(st.balBefore)} → ${fmtWon(st.balAfter)} (${fmtWonSigned(st.deltaWon)})`
              : `${idx + 1}판 대기중`;
            return (
              <div
                key={`hz-${idx}`}
                title={title}
                onMouseEnter={() => onHoverIdxChange(st ? st.idx : null)}
                className="h-full cursor-crosshair"
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

interface BankrollStripProps {
  /** Direct per-trade steps (pct / liquidated / side / symbol) for current 10-trade set */
  steps?: StakeStepInput[];
  /** Or raw TradeLike items resolved via resolveTradeResult */
  items?: TradeLike[];
  /** Mode for resolving TradeLike items */
  mode?: 'game' | 'review' | 'failReview';
  /** Current set label shown cleanly as quiet text */
  setLabel?: string;
  /** Optional accent tint matching the scoreboard branch */
  accent?: 'default' | 'sky' | 'amber';
  /** Optional round-trip fee rate (%) per side */
  feeRate?: number;
  /** Optional elapsed chart/set period string shown prominently inside 세트 판돈 card */
  setPeriodLabel?: string;
  /** Large centered leverage badge placed between 세트 판돈 (left) and 누적 판돈 (right) */
  centerBadge?: ReactNode;
  /** Deprecated — kept optional for compatibility */
  infoSlot?: ReactNode;
  /** Optional status/rule line shown above the 10-round cards when not hovering a card */
  ruleSlot?: ReactNode;
  /** Optional right-side progress/action buttons placed above the 10-round cards */
  actionSlot?: ReactNode;
}

export function BankrollStrip({
  steps,
  items,
  mode = 'game',
  setLabel,
  accent = 'default',
  feeRate,
  setPeriodLabel,
  centerBadge,
  ruleSlot,
  actionSlot,
}: BankrollStripProps) {
  const modeKey: BankrollModeKey = normalizeBankrollMode(mode);
  const modeLabel =
    modeKey === 'review'
      ? '복기'
      : modeKey === 'failReview'
        ? '오답복습'
        : '랜덤';
  // Strictly calculate cumulative bankroll for the active mode (random game vs review vs failReview)
  const isFailReviewMode = modeKey === 'failReview';
  const modeScope: CumBankrollScope = modeKey === 'review' ? 'review' : 'game';

  const cum = useCumBankroll(modeKey);
  const [cumFilter, setCumFilter] = useCumBankrollFilter();
  const historyTrades = useCumHistoryTrades();
  const [filterOpen, setFilterOpen] = useState(false);
  const [customCountInput, setCustomCountInput] = useState(() =>
    String(cumFilter.recentCount || 100),
  );
  const cumBoxRef = useRef<HTMLDivElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [setFlash, setSetFlash] = useState(false);
  const [cumFlash, setCumFlash] = useState(false);
  const [resetNotice, setResetNotice] = useState(false);
  const [hintNotice, setHintNotice] = useState(false);

  const prevSetSigRef = useRef<string | null>(null);
  const prevCumRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  const effectiveFilter = useMemo<CumBankrollFilter>(
    () => ({
      ...cumFilter,
      scope: modeScope,
    }),
    [cumFilter, modeScope],
  );

  const scopedHistoryTrades = useMemo(
    () => (isFailReviewMode ? [] : historyTrades),
    [isFailReviewMode, historyTrades],
  );

  const filteredCum = useMemo(
    () => computeFilteredCumBankroll(scopedHistoryTrades, effectiveFilter, INITIAL_BANKROLL),
    [scopedHistoryTrades, effectiveFilter],
  );
  const isFilteredMode = !isFailReviewMode && cumFilter.mode !== 'manual';

  useEffect(() => {
    setCustomCountInput(String(cumFilter.recentCount || 100));
  }, [cumFilter.recentCount]);

  useEffect(() => {
    if (!filterOpen) return;
    const onDown = (ev: MouseEvent) => {
      if (cumBoxRef.current && !cumBoxRef.current.contains(ev.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (document.querySelector('[aria-modal="true"]')) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [filterOpen]);

  const scopeCounts = useMemo(() => {
    let game = 0;
    let review = 0;
    for (const t of historyTrades) {
      if (t.mode === 'game') game++;
      else if (t.mode === 'review') review++;
    }
    return {all: historyTrades.length, game, review};
  }, [historyTrades]);

  const normalizedSteps = useMemo<StakeStepInput[]>(() => {
    if (Array.isArray(steps)) return steps;
    if (Array.isArray(items)) {
      return items.map((it) => {
        const res = resolveTradeResult(it, 'game', feeRate);
        return {
          pct: res.pct,
          liquidated: res.liquidated,
          side: it.side,
          symbol: it.symbol,
        };
      });
    }
    return [];
  }, [steps, items, feeRate]);

  const curve = useMemo(
    () => computeSetStakeCurve(normalizedSteps, INITIAL_BANKROLL),
    [normalizedSteps],
  );

  // Publish the next-trade set starting balance so the chart floating scoreboard matches all modes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextStart =
      curve.steps.length >= BANKROLL_SET_SIZE ? INITIAL_BANKROLL : curve.currentBal;
    (window as unknown as {__liveSetBankroll?: number}).__liveSetBankroll = nextStart;
  }, [curve.steps.length, curve.currentBal]);

  // Brief flash when set stake changes after a trade
  useEffect(() => {
    const sig = `${curve.steps.length}:${curve.currentBal}`;
    if (prevSetSigRef.current === null) {
      prevSetSigRef.current = sig;
      return;
    }
    if (prevSetSigRef.current !== sig) {
      prevSetSigRef.current = sig;
      setSetFlash(true);
      const t = window.setTimeout(() => setSetFlash(false), 520);
      return () => window.clearTimeout(t);
    }
  }, [curve.steps.length, curve.currentBal]);

  const displayCumBal = isFilteredMode ? filteredCum.bal : cum.bal;
  const displayCumPeak = isFilteredMode ? filteredCum.peak : cum.peak;
  const displayCumTrades = isFilteredMode ? filteredCum.trades : cum.trades;
  const displayCumWins = isFilteredMode ? filteredCum.wins : cum.wins;
  const displayCumLosses = isFilteredMode ? filteredCum.losses : cum.losses;

  // Brief flash when cumulative bankroll updates
  useEffect(() => {
    if (prevCumRef.current === null) {
      prevCumRef.current = displayCumBal;
      return;
    }
    if (prevCumRef.current !== displayCumBal) {
      prevCumRef.current = displayCumBal;
      setCumFlash(true);
      const t = window.setTimeout(() => setCumFlash(false), 560);
      return () => window.clearTimeout(t);
    }
  }, [displayCumBal]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current != null) window.clearTimeout(noticeTimerRef.current);
      if (hintTimerRef.current != null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const handleCumDoubleClick = () => {
    if (isFilteredMode) {
      setFilterOpen((o) => !o);
      return;
    }
    if (hintTimerRef.current != null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setHintNotice(false);
    resetCumBankroll(modeKey);
    setResetNotice(true);
    if (noticeTimerRef.current != null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setResetNotice(false), 1800);
  };

  const handleCumSingleClick = () => {
    if (isFilteredMode) {
      setFilterOpen((o) => !o);
      return;
    }
    if (resetNotice) return;
    setHintNotice(true);
    if (hintTimerRef.current != null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setHintNotice(false), 1400);
  };

  const applyCustomCount = () => {
    const parsed = Math.floor(Number(customCountInput));
    if (Number.isFinite(parsed) && parsed >= 1) {
      const clamped = Math.min(10000, parsed);
      setCustomCountInput(String(clamped));
      setCumFilter({mode: 'recent', recentCount: clamped});
    } else {
      setCustomCountInput(String(cumFilter.recentCount || 100));
    }
  };

  const setColor =
    curve.steps.length === 0
      ? 'text-[#eef2f7]'
      : curve.deltaWon > 0
        ? 'text-[#4fffb0]'
        : curve.deltaWon < 0
          ? 'text-[#ff7589]'
          : 'text-[#eef2f7]';

  const cumDeltaWon = displayCumBal - INITIAL_BANKROLL;
  const cumDeltaPct = (displayCumBal / INITIAL_BANKROLL - 1) * 100;
  const cumColor =
    displayCumBal === 0
      ? 'text-[#ff2442]'
      : cumDeltaWon > 0
        ? 'text-[#4fffb0]'
        : cumDeltaWon < 0
          ? 'text-[#ff7589]'
          : 'text-[#f8fafc]';

  const comp = filteredCum.comparison;
  const earliestDateStr = filteredCum.earliestTs
    ? toLocalDateKey(filteredCum.earliestTs)
    : null;

  const hoveredStep =
    hoverIdx != null ? curve.steps.find((s) => s.idx === hoverIdx) ?? null : null;
  const latestStep = curve.steps.length ? curve.steps[curve.steps.length - 1] : null;
  const activeDetail = hoveredStep ?? latestStep;

  const dividerBorder =
    accent === 'sky'
      ? 'border-sky-400/20'
      : accent === 'amber'
        ? 'border-amber-400/22'
        : 'border-white/[0.08]';

  const setTrades = curve.steps.length;
  const setWins = useMemo(
    () => curve.steps.filter((s) => !s.liquidated && s.pct >= 0).length,
    [curve.steps],
  );
  const setLosses = Math.max(0, setTrades - setWins);
  const setWr = setTrades > 0 ? (setWins / setTrades) * 100 : null;
  const displaySetPeriod =
    setPeriodLabel && setPeriodLabel.trim() ? setPeriodLabel.trim() : '-';

  const manualCumChartMs = useMemo(() => {
    if (isFailReviewMode) return 0;
    const resetAt = cum.resetAt;
    let sum = 0;
    for (const t of scopedHistoryTrades) {
      if (t.mode !== modeScope) continue;
      if (resetAt != null && t.ts > 0 && t.ts < resetAt) continue;
      if (Number.isFinite(t.chartMs) && t.chartMs > 0) sum += t.chartMs;
    }
    return sum;
  }, [isFailReviewMode, scopedHistoryTrades, modeScope, cum.resetAt]);

  const cumWr = displayCumTrades > 0 ? (displayCumWins / displayCumTrades) * 100 : null;
  const displayCumPeriod = useMemo(() => {
    if (displayCumTrades === 0) return '-';
    if (isFailReviewMode) {
      return displaySetPeriod !== '-' ? displaySetPeriod : '-';
    }
    const ms = isFilteredMode ? filteredCum.totalChartMs : manualCumChartMs;
    if (ms > 0) return formatChartPeriodLabel(ms);
    if (cumFilter.mode === 'date') return filteredCum.shortLabel;
    if (cumFilter.mode === 'recent') return `최근 ${cumFilter.recentCount}판`;
    return '-';
  }, [
    displayCumTrades,
    isFailReviewMode,
    displaySetPeriod,
    isFilteredMode,
    filteredCum.totalChartMs,
    manualCumChartMs,
    cumFilter.mode,
    cumFilter.recentCount,
    filteredCum.shortLabel,
  ]);

  const setCardEl = (
    <div
      className="flex min-h-[82px] sm:min-h-[86px] flex-col justify-center gap-2 rounded-2xl border-2 border-sky-400/75 bg-gradient-to-br from-sky-500/[0.18] via-cyan-500/[0.10] to-[#06131c] px-3.5 py-2 xl:flex-row xl:items-stretch xl:gap-3"
      title="매 10판 세트(또는 청산 시) 100만원으로 초기화됩니다."
    >
      {/* Left: 세트 판돈 balance */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
        <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
          <span className="font-extrabold text-sky-200 whitespace-nowrap">
            {setLabel ? `${setLabel} 판돈` : '세트 판돈'}
          </span>
          <span className="font-mono-num text-[10px] text-sky-200/70 whitespace-nowrap">
            {setTrades === 0 ? '100만 출발' : fmtWonCompactSigned(curve.deltaWon)}
          </span>
        </div>

        <div className="font-mono-num text-[24px] sm:text-[26px] xl:text-[28px] font-black leading-none tracking-[-0.03em] text-sky-100 whitespace-nowrap">
          {fmtWon(curve.currentBal)}
        </div>

        <div className="flex items-center justify-between gap-1 font-mono-num text-[10px] text-sky-200/70 leading-none">
          <span className="whitespace-nowrap">
            {setTrades === 0
              ? '10판 완료 시 초기화'
              : `${setTrades}/${BANKROLL_SET_SIZE}판 진행`}
          </span>
          {curve.peakBal > INITIAL_BANKROLL && (
            <span className="text-sky-200 whitespace-nowrap">
              최고 {fmtWonCompact(curve.peakBal)}
            </span>
          )}
        </div>
      </div>

      {/* Right: 세트 기간(크게) + 수익률 · 승률 · 전적 */}
      <div className="flex shrink-0 flex-col justify-between gap-1.5 border-t border-sky-400/25 pt-1.5 xl:w-[224px] xl:border-l xl:border-t-0 xl:pl-3 xl:pt-0">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[10px] font-bold text-sky-300/85 whitespace-nowrap">기간</span>
          <span
            className="font-mono-num text-[16px] sm:text-[18px] font-black leading-none tracking-[-0.02em] text-sky-50 whitespace-nowrap"
            title="현재 세트 진행 기간"
          >
            {displaySetPeriod}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1 border-t border-sky-400/20 pt-1.5 font-mono-num leading-tight">
          <div className="flex flex-col items-start">
            <span className="text-[9.5px] font-semibold text-sky-300/70 font-sans">수익률</span>
            <span
              className={`text-[12px] font-extrabold whitespace-nowrap ${
                setTrades === 0
                  ? 'text-sky-200/55'
                  : curve.deltaWon > 0
                    ? 'text-[#4fffb0]'
                    : curve.deltaWon < 0
                      ? 'text-[#ff7589]'
                      : 'text-sky-100'
              }`}
            >
              {setTrades === 0 ? '-' : fmtPctSigned(curve.deltaPct, 1)}
            </span>
          </div>
          <div className="flex flex-col items-start">
            <span className="text-[9.5px] font-semibold text-sky-300/70 font-sans">승률</span>
            <span
              className={`text-[12px] font-extrabold whitespace-nowrap ${
                setWr == null
                  ? 'text-sky-200/55'
                  : setWr >= 50
                    ? 'text-[#4fffb0]'
                    : 'text-[#ff7589]'
              }`}
            >
              {setWr == null ? '-' : `${setWr.toFixed(1)}%`}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[9.5px] font-semibold text-sky-300/70 font-sans">전적</span>
            <span className="text-[11.5px] font-extrabold text-sky-100 whitespace-nowrap">
              {setWins}승 {setLosses}패
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const cumCardEl = (
    <div
      ref={cumBoxRef}
      className={`relative flex min-h-[82px] sm:min-h-[86px] flex-col justify-center gap-2 rounded-2xl border-2 px-3.5 py-2 transition-colors xl:flex-row xl:items-stretch xl:gap-3 ${
        filterOpen
          ? 'border-amber-300 bg-amber-500/[0.18]'
          : 'border-amber-400/75 bg-gradient-to-br from-amber-500/[0.18] via-orange-500/[0.10] to-[#1a1306] hover:border-amber-300'
      }`}
    >
      {/* Left: 누적 판돈 balance */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
        <div className="flex w-full items-center justify-between gap-1.5 text-[11px] leading-none">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-extrabold text-amber-200 whitespace-nowrap">
              {modeLabel} 누적 판돈
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFilterOpen((o) => !o);
              }}
              aria-expanded={filterOpen}
              aria-label="누적 판돈 기간 및 개수 설정"
              title={`${modeLabel} 모드 전용 누적 판돈 · 시작 날짜 / 최근 N판 설정`}
              className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-[1.5px] text-[9.5px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                isFilteredMode || filterOpen
                  ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                  : 'border-amber-400/35 bg-black/25 text-amber-200/90 hover:border-amber-300 hover:text-white'
              }`}
            >
              {cumFilter.mode === 'date' ? (
                <Calendar className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              ) : (
                <SlidersHorizontal className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isFilteredMode ? filteredCum.shortLabel : '기준'}</span>
            </button>
          </div>
          <span
            className={`text-[9.5px] whitespace-nowrap shrink-0 ${
              resetNotice
                ? 'font-bold text-emerald-300'
                : hintNotice
                  ? 'font-bold text-amber-100'
                  : 'text-amber-200/65'
            }`}
          >
            {resetNotice ? '초기화됨' : hintNotice ? '더블클릭!' : '초기화'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCumSingleClick}
          onDoubleClick={handleCumDoubleClick}
          title={
            isFilteredMode
              ? `클릭하여 ${modeLabel} 기간/개수 설정 열기`
              : `${modeLabel} 전용 누적 판돈: 더블클릭 시 ${modeLabel} 누적 판돈만 100만원으로 초기화됩니다.`
          }
          aria-label={`${modeLabel} 누적 판돈 ${fmtWon(displayCumBal)}`}
          className="flex w-full cursor-pointer select-none flex-col items-stretch gap-1 text-left focus:outline-none"
        >
          <span
            className={`font-mono-num text-[24px] sm:text-[26px] xl:text-[28px] font-black leading-none tracking-[-0.03em] whitespace-nowrap ${
              displayCumBal === 0 ? 'text-rose-400' : 'text-amber-100'
            }`}
          >
            {fmtWon(displayCumBal)}
          </span>
          <div className="flex w-full items-center justify-between gap-1 font-mono-num text-[10px] text-amber-100/70 leading-none">
            <span className="whitespace-nowrap">
              {displayCumTrades === 0
                ? `${modeLabel} 기록 대기중`
                : fmtWonCompactSigned(cumDeltaWon)}
            </span>
            {isFilteredMode && comp ? (
              <span
                className={`inline-flex items-center gap-0.5 whitespace-nowrap font-bold ${
                  comp.winRateDiff > 0.05
                    ? 'text-[#4fffb0]'
                    : comp.winRateDiff < -0.05
                      ? 'text-[#ff7589]'
                      : 'text-amber-200/70'
                }`}
              >
                {comp.winRateDiff > 0.05 ? (
                  <TrendingUp className="h-2.5 w-2.5" aria-hidden="true" />
                ) : comp.winRateDiff < -0.05 ? (
                  <TrendingDown className="h-2.5 w-2.5" aria-hidden="true" />
                ) : null}
                {comp.winRateDiff > 0 ? '+' : ''}
                {comp.winRateDiff.toFixed(1)}%p
              </span>
            ) : displayCumPeak > INITIAL_BANKROLL ? (
              <span className="text-amber-200 whitespace-nowrap">
                최고 {fmtWonCompact(displayCumPeak)}
              </span>
            ) : null}
          </div>
        </button>
      </div>

      {/* Right: 누적 기간(크게) + 수익률 · 승률 · 전적 */}
      <div className="flex shrink-0 flex-col justify-between gap-1.5 border-t border-amber-400/25 pt-1.5 xl:w-[224px] xl:border-l xl:border-t-0 xl:pl-3 xl:pt-0">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[10px] font-bold text-amber-300/85 whitespace-nowrap">기간</span>
          <span
            className="font-mono-num text-[16px] sm:text-[18px] font-black leading-none tracking-[-0.02em] text-amber-50 whitespace-nowrap"
            title={`${modeLabel} 누적 차트 기간 (관망 + 보유 합산)${earliestDateStr ? ` · 최초 기록 ${earliestDateStr}~` : ''}`}
          >
            {displayCumPeriod}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1 border-t border-amber-400/20 pt-1.5 font-mono-num leading-tight">
          <div className="flex flex-col items-start">
            <span className="text-[9.5px] font-semibold text-amber-300/70 font-sans">수익률</span>
            <span
              className={`text-[12px] font-extrabold whitespace-nowrap ${
                displayCumTrades === 0
                  ? 'text-amber-200/55'
                  : cumDeltaWon > 0
                    ? 'text-[#4fffb0]'
                    : cumDeltaWon < 0
                      ? 'text-[#ff7589]'
                      : 'text-amber-100'
              }`}
            >
              {displayCumTrades === 0 ? '-' : fmtPctSigned(cumDeltaPct, 1)}
            </span>
          </div>
          <div className="flex flex-col items-start">
            <span className="text-[9.5px] font-semibold text-amber-300/70 font-sans">승률</span>
            <span
              className={`text-[12px] font-extrabold whitespace-nowrap ${
                cumWr == null
                  ? 'text-amber-200/55'
                  : cumWr >= 50
                    ? 'text-[#4fffb0]'
                    : 'text-[#ff7589]'
              }`}
            >
              {cumWr == null ? '-' : `${cumWr.toFixed(1)}%`}
            </span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[9.5px] font-semibold text-amber-300/70 font-sans">전적</span>
            <span className="text-[11.5px] font-extrabold text-amber-100 whitespace-nowrap">
              {displayCumWins}승 {displayCumLosses}패
            </span>
          </div>
        </div>
      </div>

      {/* Period / Recent-N Filter Popover */}
      {filterOpen && (
        <div
          role="dialog"
          aria-label="누적 판돈 기간 및 개수 설정"
          className="absolute right-0 top-[calc(100%+8px)] z-[120] w-[308px] sm:w-[332px] rounded-xl border border-white/15 bg-[#0b1019]/98 p-3.5 text-slate-100 shadow-[0_18px_50px_rgba(0,0,0,0.68)] backdrop-blur-md"
        >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="text-[12px] font-extrabold tracking-tight text-[#facc15]">
                누적 판돈 기준 설정
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label="닫기"
                className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Mode tabs */}
            <div className="mb-2.5 grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-[#06090f] p-1">
              {(
                [
                  ['manual', '전체(수동)'],
                  ['date', '날짜 지정'],
                  ['recent', '최근 N판'],
                ] as Array<[CumBankrollFilterMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCumFilter({mode: m})}
                  className={`rounded-md py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    cumFilter.mode === m
                      ? 'bg-[#facc15]/20 text-[#fde047] border border-[#facc15]/45'
                      : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Active-mode-only indicator (visible in date & recent modes) */}
            {cumFilter.mode !== 'manual' && (
              <div className="mb-3 flex items-center justify-between rounded-lg border border-amber-400/35 bg-amber-500/[0.08] px-2.5 py-1.5 text-[10.5px]">
                <span className="font-bold text-amber-200">{modeLabel} 전용 계산</span>
                <span className="font-mono-num text-amber-100/85">
                  총 {scopeCounts[modeScope]}판 기록
                </span>
              </div>
            )}

            {/* Mode-specific controls */}
            {cumFilter.mode === 'manual' && (
              <div className="rounded-lg border border-white/[0.08] bg-[#070b12] p-2.5 text-[11px] leading-relaxed text-slate-300">
                <div className="mb-1 flex items-center justify-between font-bold text-slate-100">
                  <span>수동 누적 잔액</span>
                  <span className={`font-mono-num ${cumColor}`}>{fmtWon(cum.bal)}</span>
                </div>
                <div className="text-[10.5px] text-slate-400">
                  청산이나 새 세트를 시작해도 유지됩니다.{' '}
                  <span className="font-semibold text-[#fde047]">Z 전체 초기화</span>하거나 누적 판돈을{' '}
                  <span className="font-semibold text-[#fde047]">더블클릭</span>하면 100만원으로
                  초기화됩니다.
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[10px] text-slate-400">
                  <span>
                    기록 {cum.wins}승 {cum.losses}패 ({cum.trades}판)
                  </span>
                  <button
                    type="button"
                    onClick={() => setCumFilter({mode: 'recent', recentCount: 100})}
                    className="font-bold text-[#4fffb0] hover:underline cursor-pointer"
                  >
                    최근 100판 비교하기 →
                  </button>
                </div>
              </div>
            )}

            {cumFilter.mode === 'date' && (
              <div className="mb-3 space-y-2">
                <div>
                  <label className="mb-1 flex items-center justify-between text-[10px] font-semibold text-slate-400">
                    <span>시작 날짜 (이날 0시부터 누적)</span>
                    {earliestDateStr && (
                      <span className="font-mono-num text-slate-500">
                        최초 {earliestDateStr}
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={cumFilter.startDate}
                    style={{colorScheme: 'dark'}}
                    onChange={(e) => {
                      if (e.target.value) {
                        setCumFilter({mode: 'date', startDate: e.target.value});
                      }
                    }}
                    className="w-full rounded-md border border-white/15 bg-[#06090f] px-2.5 py-1.5 font-mono-num text-[12px] font-semibold text-slate-100 focus:border-[#facc15]/60 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    ['오늘', shiftLocalDateKey(0)],
                    ['7일 전', shiftLocalDateKey(-6)],
                    ['30일 전', shiftLocalDateKey(-29)],
                    ['최초', earliestDateStr || shiftLocalDateKey(0)],
                  ].map(([lbl, dKey]) => {
                    const active = cumFilter.startDate === dKey;
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setCumFilter({mode: 'date', startDate: dKey})}
                        className={`rounded-md border py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-[#facc15]/60 bg-[#facc15]/15 text-[#fde047]'
                            : 'border-white/10 bg-[#070b12] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {cumFilter.mode === 'recent' && (
              <div className="mb-3 space-y-2">
                <div className="grid grid-cols-5 gap-1">
                  {RECENT_PRESETS.map((n) => {
                    const active = cumFilter.recentCount === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setCumFilter({mode: 'recent', recentCount: n})}
                        className={`rounded-md border py-1.5 font-mono-num text-[10.5px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-[#facc15]/65 bg-[#facc15]/18 text-[#fde047]'
                            : 'border-white/10 bg-[#070b12] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {n}판
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 text-[10.5px] font-semibold text-slate-400">
                    직접 입력
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    step={10}
                    value={customCountInput}
                    onChange={(e) => setCustomCountInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') applyCustomCount();
                    }}
                    className="min-w-0 flex-1 rounded-md border border-white/15 bg-[#06090f] px-2 py-1 font-mono-num text-[12px] font-bold text-slate-100 focus:border-[#facc15]/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={applyCustomCount}
                    className="shrink-0 rounded-md border border-[#facc15]/50 bg-[#facc15]/15 px-2.5 py-1 text-[10.5px] font-bold text-[#fde047] hover:bg-[#facc15]/25 cursor-pointer"
                  >
                    적용
                  </button>
                </div>
              </div>
            )}

            {/* Live summary, sparkline & improvement comparison */}
            {cumFilter.mode !== 'manual' && (
              <div className="space-y-2 border-t border-white/[0.08] pt-2.5">
                <div className="grid grid-cols-3 gap-1.5 font-mono-num text-center">
                  <div className="rounded-md border border-white/[0.07] bg-[#070b12] px-1.5 py-1.5">
                    <div className="text-[9.5px] font-sans text-slate-400">수익률</div>
                    <div
                      className={`text-[11.5px] font-extrabold ${
                        filteredCum.trades === 0
                          ? 'text-slate-500'
                          : filteredCum.deltaWon >= 0
                            ? 'text-[#4fffb0]'
                            : 'text-[#ff7589]'
                      }`}
                    >
                      {filteredCum.trades === 0
                        ? '-'
                        : fmtPctSigned(filteredCum.deltaPct, 1)}
                    </div>
                  </div>
                  <div className="rounded-md border border-white/[0.07] bg-[#070b12] px-1.5 py-1.5">
                    <div className="text-[9.5px] font-sans text-slate-400">승률</div>
                    <div
                      className={`text-[11.5px] font-extrabold ${
                        filteredCum.trades === 0
                          ? 'text-slate-500'
                          : filteredCum.winRate >= 50
                            ? 'text-[#4fffb0]'
                            : 'text-[#ff7589]'
                      }`}
                    >
                      {filteredCum.trades === 0
                        ? '-'
                        : `${filteredCum.winRate.toFixed(1)}%`}
                    </div>
                  </div>
                  <div className="rounded-md border border-white/[0.07] bg-[#070b12] px-1.5 py-1.5">
                    <div className="text-[9.5px] font-sans text-slate-400">판당 평균</div>
                    <div
                      className={`text-[11.5px] font-extrabold ${
                        filteredCum.trades === 0
                          ? 'text-slate-500'
                          : filteredCum.avgPct >= 0
                            ? 'text-[#4fffb0]'
                            : 'text-[#ff7589]'
                      }`}
                    >
                      {filteredCum.trades === 0
                        ? '-'
                        : fmtPctSigned(filteredCum.avgPct, 2)}
                    </div>
                  </div>
                </div>

                <CumSparkline
                  points={filteredCum.points}
                  isPositive={filteredCum.deltaWon >= 0}
                />

                {comp ? (
                  <div className="rounded-lg border border-white/[0.08] bg-[#070b12] px-2.5 py-2">
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="font-bold text-slate-200">{comp.label}</span>
                      <span
                        className={`font-bold ${
                          comp.winRateDiff > 0.05 && comp.avgPctDiff >= 0
                            ? 'text-[#4fffb0]'
                            : comp.winRateDiff < -0.05 && comp.avgPctDiff <= 0
                              ? 'text-[#ff7589]'
                              : 'text-slate-400'
                        }`}
                      >
                        {comp.winRateDiff > 0.05 && comp.avgPctDiff >= 0
                          ? '개선 중'
                          : comp.winRateDiff < -0.05 && comp.avgPctDiff <= 0
                            ? '하락 주의'
                            : '혼조'}
                      </span>
                    </div>
                    <div className="space-y-1 font-mono-num text-[10.5px]">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-sans">승률</span>
                        <span className="text-slate-200">
                          {comp.prevWinRate.toFixed(1)}% → {comp.curWinRate.toFixed(1)}%{' '}
                          <span
                            className={`font-bold ${
                              comp.winRateDiff > 0
                                ? 'text-[#4fffb0]'
                                : comp.winRateDiff < 0
                                  ? 'text-[#ff7589]'
                                  : 'text-slate-400'
                            }`}
                          >
                            ({comp.winRateDiff > 0 ? '+' : ''}
                            {comp.winRateDiff.toFixed(1)}%p)
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-sans">판당 평균</span>
                        <span className="text-slate-200">
                          {fmtPctSigned(comp.prevAvgPct, 2)} →{' '}
                          {fmtPctSigned(comp.curAvgPct, 2)}{' '}
                          <span
                            className={`font-bold ${
                              comp.avgPctDiff > 0
                                ? 'text-[#4fffb0]'
                                : comp.avgPctDiff < 0
                                  ? 'text-[#ff7589]'
                                  : 'text-slate-400'
                            }`}
                          >
                            ({fmtPctSigned(comp.avgPctDiff, 2)})
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-sans">구간 복리</span>
                        <span className="text-slate-200">
                          <span className={comp.prevCumPct >= 0 ? 'text-[#4fffb0]' : 'text-[#ff7589]'}>
                            {fmtPctSigned(comp.prevCumPct, 1)}
                          </span>{' '}
                          →{' '}
                          <span
                            className={`font-bold ${
                              comp.curCumPct >= 0 ? 'text-[#4fffb0]' : 'text-[#ff7589]'
                            }`}
                          >
                            {fmtPctSigned(comp.curCumPct, 1)}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-white/[0.06] bg-[#070b12] px-2.5 py-1.5 text-center text-[10px] text-slate-500">
                    매매가 6판 이상 쌓이면 전반 vs 후반 개선 추이가 표시됩니다.
                  </div>
                )}

                <div className="flex items-center justify-between pt-0.5 text-[10px] text-slate-400">
                  <span>
                    100만 출발 · {filteredCum.wins}승 {filteredCum.losses}패 (
                    {filteredCum.trades}판)
                  </span>
                  {filteredCum.peak > INITIAL_BANKROLL && (
                    <span className="font-mono-num text-yellow-300/90">
                      최고 {fmtWonCompact(filteredCum.peak)}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
    </div>
  );

  return (
    <div className="flex flex-col gap-2 tabular-nums" aria-label="전광판 판돈 및 10판 수익률">
      {/* Row 1: Symmetrical Hero Trio — BIG 세트 판돈+기간·전적 | BIG Center Leverage | BIG 누적 판돈+기간·전적 */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-stretch">
        {setCardEl}
        {centerBadge && (
          <div className="flex items-center justify-center">
            {centerBadge}
          </div>
        )}
        {cumCardEl}
      </div>

      {/* Row 2: Full-width 10-Trade Return Cards & Action Strip */}
      <div className={`flex flex-col gap-1.5 border-t pt-2 ${dividerBorder}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] leading-none">
          <div className="min-w-0 flex-1 truncate text-slate-300">
            {activeDetail ? (
              <>
                <span className="font-mono-num font-bold text-slate-100">
                  {activeDetail.idx}판
                </span>
                <span aria-hidden="true" className="mx-1.5 text-slate-600">
                  ·
                </span>
                <span
                  className={
                    !activeDetail.liquidated && activeDetail.pct >= 0
                      ? 'font-mono-num font-bold text-[#4fffb0]'
                      : activeDetail.liquidated
                        ? 'font-mono-num font-bold text-[#ff2442]'
                        : 'font-mono-num font-bold text-[#ff7589]'
                  }
                >
                  {activeDetail.liquidated
                    ? `청산 ${fmtPctSigned(activeDetail.pct, 1)}`
                    : fmtPctSigned(activeDetail.pct, 1)}
                </span>
                <span aria-hidden="true" className="mx-1.5 text-slate-600">
                  ·
                </span>
                <span className="font-mono-num text-slate-300">
                  {fmtWon(activeDetail.balBefore)} → {fmtWon(activeDetail.balAfter)}
                </span>{' '}
                <span
                  className={`font-mono-num font-bold ${
                    activeDetail.deltaWon >= 0 ? 'text-[#00e68a]' : 'text-[#ff3855]'
                  }`}
                >
                  ({fmtWonCompactSigned(activeDetail.deltaWon)})
                </span>
              </>
            ) : (
              ruleSlot ?? <span className="text-slate-400">매 판 수익률(%) 결과가 1~10번 전광판에 바로 표시됩니다</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono-num text-[10.5px] font-bold text-slate-300">
              {curve.steps.length >= BANKROLL_SET_SIZE ? (
                <span className="text-[#facc15]">10판 완주</span>
              ) : (
                `${curve.steps.length}/${BANKROLL_SET_SIZE}판`
              )}
            </span>
            {actionSlot}
          </div>
        </div>

        <StakeStepLadder
          curve={curve}
          hoverIdx={hoverIdx}
          onHoverIdxChange={setHoverIdx}
        />
      </div>
    </div>
  );
}
