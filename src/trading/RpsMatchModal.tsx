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
import {
  getApexTargetInfo,
  getEmblemByIndex,
  useRankProgress,
} from './rankStore';

export type RpsMode = 'game';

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
export const RPS_SET_SIZE_OPTIONS = [3, 5, 10] as const;
export type RpsSetSize = (typeof RPS_SET_SIZE_OPTIONS)[number];
const RPS_SIZE_STORAGE_KEY = 'trading_rps_set_size_v2';
const RPS_SIZE_EVENT = 'trading-rps-set-size-update';

export function getRpsSetSize(): RpsSetSize {
  if (typeof window === 'undefined') return 10;
  try {
    const v = Number(window.localStorage.getItem(RPS_SIZE_STORAGE_KEY));
    if (v === 3 || v === 5 || v === 10) return v;
  } catch {
    // ignore
  }
  return 10;
}

export function setRpsSetSize(next: RpsSetSize): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RPS_SIZE_STORAGE_KEY, String(next));
  } catch {
    // ignore
  }
  try {
    window.dispatchEvent(new CustomEvent(RPS_SIZE_EVENT, {detail: next}));
  } catch {
    // ignore
  }
}

export function useRpsSetSize(): [RpsSetSize, (next: RpsSetSize) => void] {
  const [size, setSize] = useState<RpsSetSize>(() => getRpsSetSize());
  useEffect(() => {
    const onChange = (e: Event) => {
      const next = Number((e as CustomEvent).detail);
      if (next === 3 || next === 5 || next === 10) setSize(next);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === RPS_SIZE_STORAGE_KEY) setSize(getRpsSetSize());
    };
    window.addEventListener(RPS_SIZE_EVENT, onChange as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RPS_SIZE_EVENT, onChange as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return [size, setRpsSetSize];
}

function getWinThresholds(setSize: number): {sweep: number; win: number; half: number; loss: number} {
  if (setSize <= 3) return {sweep: 3, win: 2, half: 1, loss: 1};
  if (setSize <= 5) return {sweep: 5, win: 3, half: 2, loss: 2};
  return {sweep: 8, win: 6, half: 5, loss: 3};
}

export function computeRpsMatch(
  trades: TradeLike[],
  mode: RpsMode,
  matchIndexFromZero?: number,
  feeRate?: number,
  setSize: number = getRpsSetSize(),
): RpsMatchSummary | null {
  const size = setSize === 3 || setSize === 5 || setSize === 10 ? setSize : RPS_SET_SIZE;
  const th = getWinThresholds(size);
  const n = Array.isArray(trades) ? trades.length : 0;
  const totalMatches = Math.floor(n / size);
  if (totalMatches <= 0) return null;

  let matchWins = 0;
  let matchLosses = 0;
  for (let m = 0; m < totalMatches; m++) {
    const chunk = trades.slice(m * size, m * size + size);
    let w = 0;
    let eqChunk = 1;
    for (const it of chunk) {
      const res = resolveTradeResult(it, mode, feeRate);
      const isDirFlat = res.isDirectionOnly && !res.liquidated && Math.abs(res.pct) <= 1e-9;
      if (!isDirFlat && res.won) w += 1;
      eqChunk = Math.max(0, eqChunk * (1 + res.pct / 100));
    }
    if (w >= th.win || (w === th.half && eqChunk >= 1)) matchWins += 1;
    else matchLosses += 1;
  }

  const idx =
    matchIndexFromZero != null
      ? Math.max(0, Math.min(totalMatches - 1, matchIndexFromZero))
      : totalMatches - 1;
  const items = trades.slice(idx * size, idx * size + size);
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
    wins >= th.sweep
      ? 'sweep'
      : wins >= th.win || (wins === th.half && cumPct >= 0)
        ? 'win'
        : wins >= th.loss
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
  candleTrades?: TradeLike[];
  reportCtx: ReportContext;
  onStartNextGame: () => void;
  onStartNextCandle?: () => void;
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
  reportCtx,
  onStartNextGame,
  onCopied,
  manualTrigger,
  onOpenChange,
  onResultOpened,
  suppressed = false,
}: RpsMatchBannerProps) {
  const rankProgress = useRankProgress();
  const [rpsSetSize, updateRpsSetSize] = useRpsSetSize();
  const prevGameLenRef = useRef<number | null>(null);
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
  const onResultOpenedRef = useRef(onResultOpened);
  nextGameRef.current = onStartNextGame;
  onResultOpenedRef.current = onResultOpened;

  // Detect NEW completion of a selected N-round set (3/5/10 trades)
  useEffect(() => {
    const curLen = gameTrades.length;
    if (prevGameLenRef.current === null) {
      prevGameLenRef.current = curLen;
      return;
    }
    const prevLen = prevGameLenRef.current;
    prevGameLenRef.current = curLen;
    if (curLen - prevLen === 1 && curLen >= rpsSetSize && curLen % rpsSetSize === 0) {
      const s = computeRpsMatch(gameTrades, 'game', undefined, reportCtx.feeRate, rpsSetSize);
      if (s) {
        setCopied(false);
        setOpenSummary(s);
      }
    }
  }, [gameTrades, reportCtx.feeRate, rpsSetSize]);

  // Manual reopen from right wing tracker
  useEffect(() => {
    if (!manualTrigger || manualTrigger.seq === lastSeqRef.current) return;
    lastSeqRef.current = manualTrigger.seq;
    const s = computeRpsMatch(gameTrades, 'game', undefined, reportCtx.feeRate, rpsSetSize);
    if (s) {
      setCopied(false);
      setOpenSummary(s);
    }
  }, [manualTrigger, gameTrades, reportCtx.feeRate, rpsSetSize]);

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
        setOpenSummary(null);
        nextGameRef.current();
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
      ? openSummary.wins === openSummary.items.length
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

  const catForCopy = 'game';
  const totalForCopy =
    (reportCtx.gameTrades || []).length +
    (reportCtx.liquidatedSets || []).reduce(
      (sum, s) => sum + ((s?.items || []).length || 0),
      0,
    );
  const useRecent100 = totalForCopy >= 100;

  const handleCopyPrompt = async () => {
    const modeLabel = '랜덤';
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
    setOpenSummary(null);
    onStartNextGame();
  };

  return (
    <FloatingResultFrame
      ariaLabel={`${rpsSetSize}판 세트 결과 패널`}
      zIndexClass="z-40"
      storageKey="trading_rps_set_left_v3"
      syncEvent="trading-rps-set-left"
      defaultWidth={430}
      minWidth={320}
      defaultPos={{top: 56, left: 16}}
      accentGradient={
        isWin
          ? 'radial-gradient(380px 180px at 50% 0%, rgba(0, 230, 138, 0.16), transparent 72%)'
          : 'radial-gradient(380px 180px at 50% 0%, rgba(255, 56, 85, 0.16), transparent 72%)'
      }
      headerLeft={
        <>
          <Trophy className={`w-4 h-4 shrink-0 ${isWin ? 'text-[#f0b44c]' : 'text-[#ff3855]'}`} />
          <span className="text-[12px] font-bold tracking-[-0.015em] text-[#eef2f7] truncate">
            랜덤 · {rpsSetSize}판 세트 #{openSummary.matchNum}
          </span>
        </>
      }
      onClose={() => setOpenSummary(null)}
      closeTitle="결과 패널 닫기 (Esc)"
      closeIcon={<X className="w-3.5 h-3.5" />}
      body={
        <div className="space-y-3.5 py-1">
          {/* Overall Verdict */}
          <div className="text-center">
            <div
              className={`text-[30px] font-extrabold leading-none tracking-[-0.03em] font-mono-num ${
                isWin ? 'text-[#00e68a]' : 'text-[#ff3855]'
              }`}
            >
              {verdictTitle}
            </div>
          </div>

          {/* Concise Overall Summary (3 Key Metrics Only) */}
          <div className="grid grid-cols-3 divide-x divide-white/[0.08] py-2.5 border-y border-white/[0.08] text-center font-mono-num">
            <div className="px-1" title={`100만 → ${fmtWon(setCurve.currentBal)}`}>
              <div className="text-[10px] font-sans text-slate-400">세트 수익</div>
              <div
                className={`text-[16px] font-extrabold mt-0.5 leading-tight ${
                  openSummary.cumPct >= 0 ? 'text-[#00e68a]' : 'text-[#ff3855]'
                }`}
              >
                {openSummary.cumPct >= 0 ? '+' : ''}
                {openSummary.cumPct.toFixed(cumPctDigits)}%
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {fmtWonCompact(setCurve.currentBal)}
              </div>
            </div>

            <div className="px-1" title={fmtWon(displayCumBal)}>
              <div className="text-[10px] font-sans text-slate-400 truncate">{displayCumLabel}</div>
              <div
                className={`text-[16px] font-extrabold mt-0.5 leading-tight ${
                  displayCumBal >= INITIAL_BANKROLL ? 'text-[#f0b44c]' : 'text-[#ff3855]'
                }`}
              >
                {fmtWonCompact(displayCumBal)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {cumBankrollDiff === 0 ? '원금' : fmtWonCompactSigned(cumBankrollDiff)}
              </div>
            </div>

            <div className="px-1">
              <div className="text-[10px] font-sans text-slate-400">통산 전적</div>
              <div className="text-[16px] font-extrabold text-[#eef2f7] mt-0.5 leading-tight">
                {openSummary.matchWins}승 {openSummary.matchLosses}패
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                총 {openSummary.totalMatches}세트
              </div>
            </div>
          </div>

          {/* Remaining Rank Chances */}
          {(() => {
            const track = rankProgress[openSummary.mode];
            const emblem = getEmblemByIndex(track.emblemTierIdx);
            const lpInfo = getApexTargetInfo(track.emblemTierIdx, track.lp);
            const promo = track.promoSeries;
            const promoRem = promo ? 3 - promo.results.length : 0;
            const remLp = lpInfo.targetLp ? Math.max(0, lpInfo.targetLp - track.lp) : 0;
            return (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0b111d] px-3 py-2 text-[10.5px]">
                <span className="font-bold" style={{color: emblem.accentSoft}}>
                  {emblem.name} · {track.lp}LP
                </span>
                <span className="font-mono-num font-bold text-amber-200">
                  {promo
                    ? `승급전 ${promoRem}번 남음`
                    : lpInfo.targetLp
                      ? `승급까지 ${remLp}LP 남음`
                      : '최상위 챌린저'}
                </span>
                <span className="font-mono-num text-slate-300">
                  {track.emblemTierIdx > 0 && track.lp === 0
                    ? track.demotionShield
                      ? '보호막 1회'
                      : '강등 위기'
                    : `${track.winStreak}연승`}
                </span>
              </div>
            );
          })()}
        </div>
      }
      footer={
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1 rounded-lg border border-white/[0.08] bg-[#06090f] p-0.5">
            {RPS_SET_SIZE_OPTIONS.map((sz) => {
              const active = rpsSetSize === sz;
              const lbl = sz === 3 ? '3판 스피드' : sz === 5 ? '5판 클래식' : '10판 정규';
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateRpsSetSize(sz)}
                  className={`flex-1 rounded-md py-1 text-[9.5px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    active ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40' : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleNextMatch}
            className="w-full inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#38bdf8]/50 bg-[#38bdf8]/16 hover:bg-[#38bdf8]/24 text-[12px] font-bold text-[#e0f2fe] cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            같은 차트에서 다음 {rpsSetSize}판 (Space)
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
