import {useEffect, useId, useMemo, useRef, useState} from 'react';
import {
  BANKROLL_SET_SIZE,
  BANKROLL_STORAGE_KEY,
  BANKROLL_SYNC_EVENT,
  type BankrollState,
  INITIAL_BANKROLL,
  type StakeCurveResult,
  type StakeStepComputed,
  type StakeStepInput,
  computeSetStakeCurve,
  fmtPctSigned,
  fmtWon,
  fmtWonCompact,
  fmtWonCompactSigned,
  fmtWonSigned,
  loadCumBankroll,
  resetCumBankroll,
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

export function useCumBankroll(): BankrollState {
  const [state, setState] = useState<BankrollState>(() => loadCumBankroll());

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<BankrollState>).detail;
      if (detail && typeof detail.bal === 'number') {
        setState(detail);
      } else {
        setState(loadCumBankroll());
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === BANKROLL_STORAGE_KEY) {
        setState(loadCumBankroll());
      }
    };
    window.addEventListener(BANKROLL_SYNC_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BANKROLL_SYNC_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return state;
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
                  : 'text-[13px] xl:text-[15.5px]'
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
  /** Or raw TradeLike items (e.g. candle mode) resolved via resolveTradeResult */
  items?: TradeLike[];
  /** Mode for resolving TradeLike items */
  mode?: 'game' | 'candle' | 'review' | 'failReview';
  /** Current set label shown cleanly as quiet text */
  setLabel?: string;
  /** Optional accent tint matching the scoreboard branch */
  accent?: 'default' | 'sky' | 'amber';
}

export function BankrollStrip({
  steps,
  items,
  mode = 'game',
  setLabel,
  accent = 'default',
}: BankrollStripProps) {
  const cum = useCumBankroll();
  const [viewMode, setViewMode] = useBankrollViewMode();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [setFlash, setSetFlash] = useState(false);
  const [cumFlash, setCumFlash] = useState(false);
  const [resetNotice, setResetNotice] = useState(false);
  const [hintNotice, setHintNotice] = useState(false);

  const prevSetSigRef = useRef<string | null>(null);
  const prevCumRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  const normalizedSteps = useMemo<StakeStepInput[]>(() => {
    if (Array.isArray(steps)) return steps;
    if (Array.isArray(items)) {
      return items.map((it) => {
        const res = resolveTradeResult(it, mode === 'candle' ? 'candle' : 'game');
        return {
          pct: res.pct,
          liquidated: res.liquidated,
          side: it.side,
          symbol: it.symbol,
        };
      });
    }
    return [];
  }, [steps, items, mode]);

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

  // Brief flash when cumulative bankroll updates
  useEffect(() => {
    if (prevCumRef.current === null) {
      prevCumRef.current = cum.bal;
      return;
    }
    if (prevCumRef.current !== cum.bal) {
      prevCumRef.current = cum.bal;
      setCumFlash(true);
      const t = window.setTimeout(() => setCumFlash(false), 560);
      return () => window.clearTimeout(t);
    }
  }, [cum.bal]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current != null) window.clearTimeout(noticeTimerRef.current);
      if (hintTimerRef.current != null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const handleCumDoubleClick = () => {
    if (hintTimerRef.current != null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    setHintNotice(false);
    resetCumBankroll();
    setResetNotice(true);
    if (noticeTimerRef.current != null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setResetNotice(false), 1800);
  };

  const handleCumSingleClick = () => {
    if (resetNotice) return;
    setHintNotice(true);
    if (hintTimerRef.current != null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setHintNotice(false), 1400);
  };

  const setColor =
    curve.steps.length === 0
      ? 'text-[#eef2f7]'
      : curve.deltaWon > 0
        ? 'text-[#4fffb0]'
        : curve.deltaWon < 0
          ? 'text-[#ff7589]'
          : 'text-[#eef2f7]';

  const cumDeltaWon = cum.bal - INITIAL_BANKROLL;
  const cumDeltaPct = (cum.bal / INITIAL_BANKROLL - 1) * 100;
  const cumColor =
    cum.bal === 0
      ? 'text-[#ff2442]'
      : cumDeltaWon > 0
        ? 'text-[#4fffb0]'
        : cumDeltaWon < 0
          ? 'text-[#ff7589]'
          : 'text-[#f8fafc]';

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

  return (
    <div
      className={`mt-1 flex flex-col gap-2 border-t pt-2 lg:flex-row lg:items-stretch lg:gap-0 ${dividerBorder} tabular-nums`}
      aria-label="10판 판돈 변화 및 누적 판돈"
    >
      {/* Left: Current 10-Trade Set Stake */}
      <div
        className={`flex shrink-0 items-center justify-between gap-2 lg:w-[196px] lg:flex-col lg:items-start lg:justify-center lg:gap-1 lg:border-r lg:pr-3.5 ${dividerBorder} ${
          setFlash ? 'banner-flash' : ''
        }`}
        title="매 10판 세트(또는 청산 시) 100만원으로 초기화됩니다."
      >
        <div className="flex items-center gap-1.5 text-[10.5px] leading-none">
          <span className="font-bold text-slate-200">
            {setLabel ? `${setLabel} 판돈` : '세트 판돈'}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-[10px] text-slate-400">100만 출발</span>
        </div>

        <div className="flex items-baseline gap-2 lg:w-full lg:justify-between">
          <span
            className={`font-mono-num text-[16px] font-extrabold leading-tight tracking-[-0.03em] ${setColor}`}
          >
            {fmtWon(curve.currentBal)}
          </span>
          <span
            className={`font-mono-num text-[10.5px] font-bold whitespace-nowrap ${
              curve.steps.length === 0
                ? 'text-slate-500'
                : curve.deltaWon > 0
                  ? 'text-[#4fffb0]'
                  : curve.deltaWon < 0
                    ? 'text-[#ff7589]'
                    : 'text-slate-400'
            }`}
          >
            {curve.steps.length === 0 ? '대기중' : fmtPctSigned(curve.deltaPct, 1)}
          </span>
        </div>

        <div className="hidden w-full items-center justify-between font-mono-num text-[10px] text-slate-400 lg:flex">
          <span>
            {curve.steps.length === 0
              ? '10판 완료 시 초기화'
              : `손익 ${fmtWonCompactSigned(curve.deltaWon)}`}
          </span>
          {curve.peakBal > INITIAL_BANKROLL && (
            <span className="text-[#facc15]">최고 {fmtWonCompact(curve.peakBal)}</span>
          )}
        </div>
      </div>

      {/* Center: Switchable 10-Trade Step Ladder / Crisp Equity Curve */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 lg:px-3.5">
        <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
          <div className="min-w-0 truncate text-slate-400">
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
              <span>매 판 수익률(%) 결과가 1~10번 전광판에 바로 표시됩니다</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden font-mono-num text-[10px] font-semibold text-slate-400 sm:inline">
              {curve.steps.length >= BANKROLL_SET_SIZE ? (
                <span className="text-[#facc15]">10판 완주</span>
              ) : (
                `${curve.steps.length}/${BANKROLL_SET_SIZE}판`
              )}
            </span>
            <BankrollViewToggle mode={viewMode} onChange={setViewMode} />
          </div>
        </div>

        {viewMode === 'steps' ? (
          <StakeStepLadder
            curve={curve}
            hoverIdx={hoverIdx}
            onHoverIdxChange={setHoverIdx}
          />
        ) : (
          <StakeGrowthChart
            curve={curve}
            height={52}
            hoverIdx={hoverIdx}
            onHoverIdxChange={setHoverIdx}
          />
        )}
      </div>

      {/* Right: Persistent Cumulative Bankroll (Double-click ONLY reset) */}
      <button
        type="button"
        onClick={handleCumSingleClick}
        onDoubleClick={handleCumDoubleClick}
        title="누적 판돈: 게임을 새로 시작하거나 청산·초기화해도 유지됩니다. 오직 더블클릭할 때만 100만원으로 초기화됩니다."
        aria-label={`누적 판돈 ${fmtWon(cum.bal)}. 더블클릭하여 100만원으로 초기화`}
        className={`group flex shrink-0 select-none items-center justify-between gap-2 rounded-md border border-transparent px-2 py-1 text-left transition-colors lg:w-[214px] lg:flex-col lg:items-end lg:justify-center lg:gap-1 lg:rounded-l-none lg:border-l lg:pl-3.5 lg:pr-1 ${dividerBorder} hover:border-yellow-400/35 hover:bg-yellow-500/[0.06] cursor-pointer ${
          cumFlash || resetNotice ? 'banner-flash' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 text-[10.5px] leading-none lg:w-full lg:justify-between">
          <span className="font-bold text-[#facc15]">누적 판돈</span>
          <span
            className={`text-[10px] transition-colors ${
              resetNotice
                ? 'font-bold text-[#4fffb0]'
                : hintNotice
                  ? 'font-bold text-[#fef08a]'
                  : 'text-slate-400 group-hover:text-yellow-200/90'
            }`}
          >
            {resetNotice
              ? '초기화 완료'
              : hintNotice
                ? '한 번 더 빠르게!'
                : '더블클릭 초기화'}
          </span>
        </div>

        <div className="flex items-baseline gap-2 lg:w-full lg:justify-between">
          <span
            className={`font-mono-num text-[16.5px] font-extrabold leading-tight tracking-[-0.03em] ${cumColor}`}
          >
            {fmtWon(cum.bal)}
          </span>
          <span
            className={`font-mono-num text-[10.5px] font-bold whitespace-nowrap ${
              cum.trades === 0
                ? 'text-slate-500'
                : cumDeltaWon >= 0
                  ? 'text-[#4fffb0]'
                  : 'text-[#ff7589]'
            }`}
          >
            {cum.trades === 0 ? '유지중' : fmtPctSigned(cumDeltaPct, 1)}
          </span>
        </div>

        <div className="hidden w-full items-center justify-between font-mono-num text-[10px] text-slate-400 lg:flex">
          <span>
            {cum.bal === 0
              ? '더블클릭으로 복구'
              : cum.trades === 0
                ? '자동 초기화 안 됨'
                : `${cum.wins}승 ${cum.losses}패 (${cum.trades}판)`}
          </span>
          {cum.peak > INITIAL_BANKROLL && (
            <span className="text-yellow-300/90">최고 {fmtWonCompact(cum.peak)}</span>
          )}
        </div>
      </button>
    </div>
  );
}
