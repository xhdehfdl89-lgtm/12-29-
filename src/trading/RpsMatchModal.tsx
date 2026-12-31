import {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Copy, Play, Trophy, X} from 'lucide-react';
import {resolveTradeResult, type TradeLike} from './skillInsights';
import {type ReportContext} from './reportExporter';
import {buildAiPromptText} from './aiPromptBuilder';
import {FloatingResultFrame} from './FloatingResultFrame';
import {
  INITIAL_BANKROLL,
  computeFilteredCumBankroll,
  computeSetStakeCurve,
  fmtWon,
  fmtWonCompact,
  fmtWonCompactSigned,
} from './bankrollStore';
import {
  useCumBankroll,
  useCumBankrollFilter,
  useCumHistoryTrades,
} from './BankrollStrip';

export type RpsMode = 'game' | 'candle';

export interface RpsMatchSummary {
  mode: RpsMode;
  matchNum: number;
  items: TradeLike[];
  wins: number;
  losses: number;
  flats: number;
  cumPct: number;
  avgPct: number;
  verdict: 'sweep' | 'win' | 'loss' | 'bust';
  totalMatches: number;
  matchWins: number;
  matchLosses: number;
  totalTrades: number;
}

export const RPS_SET_SIZE = 10;

export function computeRpsMatch(
  trades: TradeLike[],
  mode: RpsMode,
  matchIndexFromZero?: number,
  feeRate?: number,
): RpsMatchSummary | null {
  const n = Array.isArray(trades) ? trades.length : 0;
  const totalMatches = Math.floor(n / RPS_SET_SIZE);
  if (totalMatches <= 0) return null;

  let matchWins = 0;
  let matchLosses = 0;
  for (let m = 0; m < totalMatches; m++) {
    const chunk = trades.slice(m * RPS_SET_SIZE, m * RPS_SET_SIZE + RPS_SET_SIZE);
    let w = 0;
    let eqChunk = 1;
    for (const it of chunk) {
      const res = resolveTradeResult(it, mode, feeRate);
      const isDirFlat = res.isDirectionOnly && !res.liquidated && Math.abs(res.pct) <= 1e-9;
      if (!isDirFlat && res.won) w += 1;
      eqChunk = Math.max(0, eqChunk * (1 + res.pct / 100));
    }
    if (w >= 6 || (w === 5 && eqChunk >= 1)) matchWins += 1;
    else matchLosses += 1;
  }

  const idx =
    matchIndexFromZero != null
      ? Math.max(0, Math.min(totalMatches - 1, matchIndexFromZero))
      : totalMatches - 1;
  const items = trades.slice(idx * RPS_SET_SIZE, idx * RPS_SET_SIZE + RPS_SET_SIZE);
  let wins = 0;
  let losses = 0;
  let flats = 0;
  let eq = 1;
  let sum = 0;
  for (const it of items) {
    const res = resolveTradeResult(it, mode, feeRate);
    const isDirFlat = res.isDirectionOnly && !res.liquidated && Math.abs(res.pct) <= 1e-9;
    sum += res.pct;
    eq = Math.max(0, eq * (1 + res.pct / 100));
    if (isDirFlat) flats += 1;
    else if (res.won) wins += 1;
    else losses += 1;
  }

  const cumPct = (eq - 1) * 100;
  const verdict: RpsMatchSummary['verdict'] =
    wins >= 8
      ? 'sweep'
      : wins >= 6 || (wins === 5 && cumPct >= 0)
        ? 'win'
        : wins >= 3
          ? 'loss'
          : 'bust';

  return {
    mode,
    matchNum: idx + 1,
    items,
    wins,
    losses,
    flats,
    cumPct,
    avgPct: items.length ? sum / items.length : 0,
    verdict,
    totalMatches,
    matchWins,
    matchLosses,
    totalTrades: n,
  };
}

interface RpsMatchBannerProps {
  gameTrades: TradeLike[];
  candleTrades: TradeLike[];
  reportCtx: ReportContext;
  onStartNextGame: () => void;
  onStartNextCandle: () => void;
  onCopied?: (msg: string) => void;
  manualTrigger?: {mode: RpsMode; seq: number} | null;
  onOpenChange?: (open: boolean) => void;
  onResultOpened?: (info: {mode: RpsMode; matchNum: number}) => void;
  suppressed?: boolean;
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function RpsMatchWatcherModal({
  gameTrades,
  candleTrades,
  reportCtx,
  onStartNextGame,
  onStartNextCandle,
  onCopied,
  manualTrigger,
  onOpenChange,
  onResultOpened,
  suppressed = false,
}: RpsMatchBannerProps) {
  const prevGameLenRef = useRef<number | null>(null);
  const prevCandleLenRef = useRef<number | null>(null);
  const lastSeqRef = useRef<number>(0);

  const cumBankroll = useCumBankroll();
  const [cumFilter] = useCumBankrollFilter();
  const historyTrades = useCumHistoryTrades();
  const filteredCum = useMemo(
    () => computeFilteredCumBankroll(historyTrades, cumFilter, INITIAL_BANKROLL),
    [historyTrades, cumFilter],
  );
  const isFilteredCum = cumFilter.mode !== 'manual';
  const displayCumBal = isFilteredCum ? filteredCum.bal : cumBankroll.bal;
  const displayCumLabel = isFilteredCum ? `누적 (${filteredCum.shortLabel})` : '누적 판돈';
  const [openSummary, setOpenSummary] = useState<RpsMatchSummary | null>(null);
  const [copied, setCopied] = useState(false);
  const openedAtRef = useRef<number>(0);
  const notifiedSummaryRef = useRef<RpsMatchSummary | null>(null);
  const nextGameRef = useRef(onStartNextGame);
  const nextCandleRef = useRef(onStartNextCandle);
  const onResultOpenedRef = useRef(onResultOpened);
  nextGameRef.current = onStartNextGame;
  nextCandleRef.current = onStartNextCandle;
  onResultOpenedRef.current = onResultOpened;

  // Detect NEW completion of a 10-round set (never fires on initial mount, delete, or bulk import)
  useEffect(() => {
    const curLen = gameTrades.length;
    if (prevGameLenRef.current === null) {
      prevGameLenRef.current = curLen;
      return;
    }
    const prevLen = prevGameLenRef.current;
    prevGameLenRef.current = curLen;
    if (curLen - prevLen === 1 && curLen >= RPS_SET_SIZE && curLen % RPS_SET_SIZE === 0) {
      const s = computeRpsMatch(gameTrades, 'game', undefined, reportCtx.feeRate);
      if (s) {
        setCopied(false);
        setOpenSummary(s);
      }
    }
  }, [gameTrades, reportCtx.feeRate]);

  useEffect(() => {
    const curLen = candleTrades.length;
    if (prevCandleLenRef.current === null) {
      prevCandleLenRef.current = curLen;
      return;
    }
    const prevLen = prevCandleLenRef.current;
    prevCandleLenRef.current = curLen;
    if (curLen - prevLen === 1 && curLen >= RPS_SET_SIZE && curLen % RPS_SET_SIZE === 0) {
      const s = computeRpsMatch(candleTrades, 'candle', undefined, reportCtx.feeRate);
      if (s) {
        setCopied(false);
        setOpenSummary(s);
      }
    }
  }, [candleTrades, reportCtx.feeRate]);

  // Manual reopen from right wing tracker
  useEffect(() => {
    if (!manualTrigger || manualTrigger.seq === lastSeqRef.current) return;
    lastSeqRef.current = manualTrigger.seq;
    const list = manualTrigger.mode === 'candle' ? candleTrades : gameTrades;
    const s = computeRpsMatch(list, manualTrigger.mode, undefined, reportCtx.feeRate);
    if (s) {
      setCopied(false);
      setOpenSummary(s);
    }
  }, [manualTrigger, gameTrades, candleTrades, reportCtx.feeRate]);

  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  useEffect(() => {
    onOpenChangeRef.current?.(!!openSummary);
    if (!openSummary) {
      notifiedSummaryRef.current = null;
      return;
    }
    if (!suppressed && notifiedSummaryRef.current !== openSummary) {
      notifiedSummaryRef.current = openSummary;
      onResultOpenedRef.current?.({mode: openSummary.mode, matchNum: openSummary.matchNum});
    }
  }, [openSummary, suppressed]);

  // Keyboard shortcuts while result panel is open (capture phase blocks background chart handlers)
  useEffect(() => {
    if (!openSummary || suppressed) return;
    openedAtRef.current = performance.now();
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      const isEditable = !!(
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      );
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpenSummary(null);
        return;
      }
      if (isEditable) return;
      const isNextKey =
        e.key === ' ' ||
        e.code === 'Space' ||
        e.key === 'Enter' ||
        e.code === 'NumpadEnter';
      if (isNextKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        // Guard against key-repeat / instant skip when Space ended the last trade reveal
        if (e.repeat || performance.now() - openedAtRef.current < 220) return;
        const mode = openSummary.mode;
        setOpenSummary(null);
        if (mode === 'candle') nextCandleRef.current();
        else nextGameRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [openSummary, suppressed]);

  const setCurve = useMemo(() => {
    if (!openSummary) return null;
    return computeSetStakeCurve(
      openSummary.items.map((it) => {
        const res = resolveTradeResult(it, openSummary.mode, reportCtx.feeRate);
        return {
          pct: res.pct,
          liquidated: res.liquidated,
          side: it.side,
          symbol: it.symbol,
        };
      }),
      INITIAL_BANKROLL,
    );
  }, [openSummary, reportCtx.feeRate]);

  if (!openSummary || !setCurve) return null;

  const isWin = openSummary.verdict === 'sweep' || openSummary.verdict === 'win';
  const scoreTxt =
    openSummary.flats > 0
      ? `${openSummary.wins}승 ${openSummary.losses}패 ${openSummary.flats}무`
      : `${openSummary.wins}승 ${openSummary.losses}패`;
  const verdictTitle =
    openSummary.verdict === 'sweep'
      ? openSummary.wins === RPS_SET_SIZE
        ? `퍼펙트 · ${scoreTxt}`
        : `압승 · ${scoreTxt}`
      : openSummary.verdict === 'win'
        ? `승리 · ${scoreTxt}`
        : openSummary.verdict === 'loss'
          ? `패배 · ${scoreTxt}`
          : `완패 · ${scoreTxt}`;
  const verdictSub =
    openSummary.verdict === 'sweep'
      ? '압도적인 흐름으로 이번 세트를 마무리했습니다.'
      : openSummary.verdict === 'win'
        ? '플러스 수익 흐름으로 1세트를 마감했습니다.'
        : openSummary.verdict === 'loss'
          ? '아쉽게 밀렸지만 복기용 세트 기록이 저장됐습니다.'
          : '잠깐 호흡을 고르고 진입 기준을 점검해 보세요.';

  const cumPctDigits = Math.abs(openSummary.cumPct) >= 100 ? 0 : 1;
  const cumBankrollDiff = displayCumBal - INITIAL_BANKROLL;

  const catForCopy = openSummary.mode === 'candle' ? 'candle' : 'game';
  const totalForCopy =
    openSummary.mode === 'candle'
      ? (reportCtx.candleTrades || []).length
      : (reportCtx.gameTrades || []).length +
        (reportCtx.liquidatedSets || []).reduce(
          (sum, s) => sum + ((s?.items || []).length || 0),
          0,
        );
  const useRecent100 = totalForCopy >= 100;

  const handleCopyPrompt = async () => {
    const modeLabel = openSummary.mode === 'candle' ? '봉판단' : '랜덤';
    const res = buildAiPromptText('all', catForCopy, reportCtx, {
      maxTrades: 'all',
      tone: 'action',
      density: 'digest',
      slice: useRecent100
        ? {mode: 'recent', recentCount: 100}
        : {mode: 'all'},
    });
    const ok = await copyTextSafe(res.text);
    if (ok) {
      setCopied(true);
      onCopied?.(
        useRecent100
          ? `${modeLabel} 최근 100건 통합 % AI 진단 복사 완료!`
          : `${modeLabel} 누적 ${res.count}건 통합 % AI 진단 복사 완료 (100건 미만 주의)`,
      );
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNextMatch = () => {
    const mode = openSummary.mode;
    setOpenSummary(null);
    if (mode === 'candle') onStartNextCandle();
    else onStartNextGame();
  };

  return (
    <FloatingResultFrame
      ariaLabel="10판 세트 결과 패널"
      zIndexClass="z-40"
      storageKey="trading_rps_set10_layout_v1"
      syncEvent="trading-rps-set10-layout"
      defaultWidth={332}
      minWidth={260}
      accentGradient={
        isWin
          ? 'radial-gradient(320px 140px at 50% 0%, rgba(0, 230, 138, 0.14), transparent 72%)'
          : 'radial-gradient(320px 140px at 50% 0%, rgba(255, 56, 85, 0.14), transparent 72%)'
      }
      headerLeft={
        <>
          <Trophy className={`w-3.5 h-3.5 shrink-0 ${isWin ? 'text-[#f0b44c]' : 'text-[#ff3855]'}`} />
          <span className="text-[11px] font-bold tracking-[-0.015em] text-[#eef2f7] truncate">
            {openSummary.mode === 'candle' ? '봉판단' : '랜덤'} · 세트 #{openSummary.matchNum}
          </span>
        </>
      }
      onClose={() => setOpenSummary(null)}
      closeTitle="결과 패널 닫기 (Esc)"
      closeIcon={<X className="w-3.5 h-3.5" />}
      body={
        <div className="space-y-3 py-0.5">
          {/* Overall Verdict */}
          <div className="text-center space-y-1">
            <div
              className={`text-[23px] font-extrabold leading-none tracking-[-0.03em] font-mono-num ${
                isWin ? 'text-[#00e68a]' : 'text-[#ff3855]'
              }`}
            >
              {verdictTitle}
            </div>
            <p className="text-[11px] leading-snug text-slate-400">{verdictSub}</p>
          </div>

          {/* Concise Overall Summary (3 Key Metrics Only) */}
          <div className="grid grid-cols-3 divide-x divide-white/[0.08] py-2.5 border-y border-white/[0.08] text-center font-mono-num">
            <div className="px-1" title={`100만 → ${fmtWon(setCurve.currentBal)}`}>
              <div className="text-[10px] font-sans text-slate-400">세트 수익</div>
              <div
                className={`text-[15px] font-extrabold mt-0.5 leading-tight ${
                  openSummary.cumPct >= 0 ? 'text-[#00e68a]' : 'text-[#ff3855]'
                }`}
              >
                {openSummary.cumPct >= 0 ? '+' : ''}
                {openSummary.cumPct.toFixed(cumPctDigits)}%
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5 truncate">
                {fmtWonCompact(setCurve.currentBal)}
              </div>
            </div>

            <div className="px-1" title={fmtWon(displayCumBal)}>
              <div className="text-[10px] font-sans text-slate-400 truncate">{displayCumLabel}</div>
              <div
                className={`text-[15px] font-extrabold mt-0.5 leading-tight ${
                  displayCumBal >= INITIAL_BANKROLL ? 'text-[#f0b44c]' : 'text-[#ff3855]'
                }`}
              >
                {fmtWonCompact(displayCumBal)}
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5 truncate">
                {cumBankrollDiff === 0 ? '원금' : fmtWonCompactSigned(cumBankrollDiff)}
              </div>
            </div>

            <div className="px-1">
              <div className="text-[10px] font-sans text-slate-400">통산 전적</div>
              <div className="text-[15px] font-extrabold text-[#eef2f7] mt-0.5 leading-tight">
                {openSummary.matchWins}승 {openSummary.matchLosses}패
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5 truncate">
                총 {openSummary.totalMatches}세트
              </div>
            </div>
          </div>
        </div>
      }
      footer={
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={handleNextMatch}
            className="w-full inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#38bdf8]/50 bg-[#38bdf8]/16 hover:bg-[#38bdf8]/24 text-[12px] font-bold text-[#e0f2fe] cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            같은 차트에서 다음 10판 (Space)
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#00e68a]/40 bg-[#00e68a]/12 hover:bg-[#00e68a]/20 text-[10.5px] font-semibold text-[#e0f2fe] cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3" />
                  복사됨
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  {useRecent100 ? '최근 100건 AI 복사' : '누적 % AI 복사'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setOpenSummary(null)}
              className="h-8 rounded-lg border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] text-[10.5px] font-medium text-slate-300 cursor-pointer whitespace-nowrap"
            >
              닫기 (Esc)
            </button>
          </div>
        </div>
      }
    />
  );
}
