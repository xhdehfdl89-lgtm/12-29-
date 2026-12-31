import {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Copy, Play, Sparkles, Trophy, X} from 'lucide-react';
import {resolveTradeResult, type TradeLike} from './skillInsights';
import {type ReportContext} from './reportExporter';
import {buildAiPromptText} from './aiPromptBuilder';
import {FloatingResultFrame} from './FloatingResultFrame';
import {
  INITIAL_BANKROLL,
  computeSetStakeCurve,
  fmtWon,
  fmtWonCompact,
  fmtWonCompactSigned,
} from './bankrollStore';
import {
  BankrollViewToggle,
  StakeGrowthChart,
  StakeStepLadder,
  useBankrollViewMode,
  useCumBankroll,
} from './BankrollStrip';

export type RpsMode = 'game' | 'candle';

export interface RpsMatchSummary {
  mode: RpsMode;
  matchNum: number;
  items: TradeLike[];
  wins: number;
  losses: number;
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
      const res = resolveTradeResult(it, mode);
      if (res.won) w += 1;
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
  let eq = 1;
  let sum = 0;
  for (const it of items) {
    const res = resolveTradeResult(it, mode);
    sum += res.pct;
    eq = Math.max(0, eq * (1 + res.pct / 100));
    if (res.won) wins += 1;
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
  suppressed = false,
}: RpsMatchBannerProps) {
  const prevGameLenRef = useRef<number | null>(null);
  const prevCandleLenRef = useRef<number | null>(null);
  const lastSeqRef = useRef<number>(0);

  const cumBankroll = useCumBankroll();
  const [bankrollViewMode, setBankrollViewMode] = useBankrollViewMode();
  const [openSummary, setOpenSummary] = useState<RpsMatchSummary | null>(null);
  const [hoverStep, setHoverStep] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const openedAtRef = useRef<number>(0);
  const nextGameRef = useRef(onStartNextGame);
  const nextCandleRef = useRef(onStartNextCandle);
  nextGameRef.current = onStartNextGame;
  nextCandleRef.current = onStartNextCandle;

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
      const s = computeRpsMatch(gameTrades, 'game');
      if (s) {
        setCopied(false);
        setOpenSummary(s);
      }
    }
  }, [gameTrades]);

  useEffect(() => {
    const curLen = candleTrades.length;
    if (prevCandleLenRef.current === null) {
      prevCandleLenRef.current = curLen;
      return;
    }
    const prevLen = prevCandleLenRef.current;
    prevCandleLenRef.current = curLen;
    if (curLen - prevLen === 1 && curLen >= RPS_SET_SIZE && curLen % RPS_SET_SIZE === 0) {
      const s = computeRpsMatch(candleTrades, 'candle');
      if (s) {
        setCopied(false);
        setOpenSummary(s);
      }
    }
  }, [candleTrades]);

  // Manual reopen from right wing tracker
  useEffect(() => {
    if (!manualTrigger || manualTrigger.seq === lastSeqRef.current) return;
    lastSeqRef.current = manualTrigger.seq;
    const list = manualTrigger.mode === 'candle' ? candleTrades : gameTrades;
    const s = computeRpsMatch(list, manualTrigger.mode);
    if (s) {
      setCopied(false);
      setOpenSummary(s);
    }
  }, [manualTrigger, gameTrades, candleTrades]);

  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  useEffect(() => {
    onOpenChangeRef.current?.(!!openSummary);
  }, [openSummary]);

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
        // Guard against key-repeat / instant skip when Space ended the 3rd trade reveal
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

  const totalAll = useMemo(() => {
    return (
      (reportCtx.realTrades?.length || 0) +
      (reportCtx.virtualTrades?.length || 0) +
      (reportCtx.reviewTrades?.length || 0) +
      (reportCtx.gameTrades?.length || 0) +
      (reportCtx.liquidatedSets?.reduce((s, x) => s + (x?.items?.length || 0), 0) || 0) +
      (reportCtx.candleTrades?.length || 0)
    );
  }, [reportCtx]);

  const setCurve = useMemo(() => {
    if (!openSummary) return null;
    return computeSetStakeCurve(
      openSummary.items.map((it) => {
        const res = resolveTradeResult(it, openSummary.mode);
        return {
          pct: res.pct,
          liquidated: res.liquidated,
          side: it.side,
          symbol: it.symbol,
        };
      }),
      INITIAL_BANKROLL,
    );
  }, [openSummary]);

  if (!openSummary || !setCurve) return null;

  const isWin = openSummary.verdict === 'sweep' || openSummary.verdict === 'win';
  const verdictTitle =
    openSummary.verdict === 'sweep'
      ? openSummary.wins === RPS_SET_SIZE
        ? `퍼펙트! (${openSummary.wins} : ${openSummary.losses})`
        : `압승! (${openSummary.wins} : ${openSummary.losses})`
      : openSummary.verdict === 'win'
        ? `승리! (${openSummary.wins} : ${openSummary.losses})`
        : openSummary.verdict === 'loss'
          ? `패배 (${openSummary.wins} : ${openSummary.losses})`
          : `완패 (${openSummary.wins} : ${openSummary.losses})`;
  const verdictSub =
    openSummary.verdict === 'sweep'
      ? `${openSummary.wins}승 압도적 세트! 이 감각 그대로 데이터가 쌓였습니다.`
      : openSummary.verdict === 'win'
        ? '10판 세트에서 이겼습니다! 한 세트씩 누적하면 큰 데이터가 됩니다.'
        : openSummary.verdict === 'loss'
          ? '아쉽지만 좋은 복기 데이터 10건이 저장됐습니다.'
          : '잠깐 숨 고르고, 왜 털렸는지 AI 멘토에게 물어보세요.';

  const aiTarget = totalAll < 30 ? 30 : totalAll < 60 ? 60 : 100;
  const aiProgressPct = Math.min(100, Math.round((totalAll / aiTarget) * 100));
  const aiReady = totalAll >= 30;

  const handleCopyPrompt = async () => {
    const cat = openSummary.mode === 'candle' ? 'candle' : 'game';
    const res = buildAiPromptText('all', cat, reportCtx, {
      maxTrades: 'all',
      tone: 'action',
    });
    const ok = await copyTextSafe(res.text);
    if (ok) {
      setCopied(true);
      onCopied?.(`누적 ${res.count}건 AI 멘토 종합 질문 복사 완료!`);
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
      zIndexClass="z-50"
      storageKey="trading_rps_set10_layout_v1"
      syncEvent="trading-rps-set10-layout"
      defaultWidth={356}
      minWidth={268}
      accentGradient={
        isWin
          ? 'radial-gradient(320px 140px at 50% 0%, rgba(0, 230, 138, 0.14), transparent 72%)'
          : 'radial-gradient(320px 140px at 50% 0%, rgba(255, 56, 85, 0.14), transparent 72%)'
      }
      headerLeft={
        <>
          <Trophy className={`w-3.5 h-3.5 shrink-0 ${isWin ? 'text-[#f0b44c]' : 'text-[#ff3855]'}`} />
          <span className="text-[11px] font-bold tracking-[-0.015em] text-[#eef2f7] truncate">
            {openSummary.mode === 'candle' ? '봉판단' : '랜덤'} · 10판 세트 #{openSummary.matchNum}
          </span>
        </>
      }
      onClose={() => setOpenSummary(null)}
      closeTitle="결과 패널 닫기 (Esc)"
      closeIcon={<X className="w-3.5 h-3.5" />}
      body={
        <div className="space-y-3">
          {/* Verdict */}
          <div className="text-center space-y-1">
            <div
              className={`text-[24px] font-extrabold leading-none tracking-[-0.03em] font-mono-num ${
                isWin ? 'text-[#00e68a]' : 'text-[#ff3855]'
              }`}
            >
              {verdictTitle}
            </div>
            <p className="text-[11px] leading-snug text-slate-400">{verdictSub}</p>
          </div>

          {/* 10-Round Set Cards (5x2) */}
          <div className="grid grid-cols-5 gap-1">
            {openSummary.items.map((it, i) => {
              const res = resolveTradeResult(it, openSummary.mode);
              const p = res.pct;
              const won = res.won;
              const sideTxt = String(it.side || '').toUpperCase() === 'SHORT' ? '↓' : '↑';
              return (
                <div
                  key={it.id || i}
                  title={`#${i + 1} ${String(it.side || '')} ${String(it.tf || '').toUpperCase()} ${p >= 0 ? '+' : ''}${p.toFixed(2)}%`}
                  className={`rounded-lg border px-1 py-1.5 text-center space-y-0.5 ${
                    won
                      ? 'border-[#00e68a]/35 bg-[#00e68a]/[0.07]'
                      : 'border-[#ff3855]/32 bg-[#ff3855]/[0.07]'
                  }`}
                >
                  <div className="text-[9px] font-medium text-slate-400">#{i + 1}</div>
                  <div
                    className={`text-xs font-extrabold leading-none ${
                      won ? 'text-[#00e68a]' : 'text-[#ff3855]'
                    }`}
                  >
                    {won ? '승' : '패'}
                  </div>
                  <div className="font-mono-num text-[9.5px] font-bold text-[#eef2f7] truncate">
                    {p >= 0 ? '+' : ''}
                    {p.toFixed(1)}%
                  </div>
                  <div className="text-[8.5px] text-slate-400 truncate">
                    {sideTxt}
                    {String(it.tf || '').toUpperCase()}
                    {res.liquidated ? '·청' : ''}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 10-Trade Percentage Results (Switchable Ladder / Bar Graph) */}
          <div className="space-y-2 border-t border-white/[0.08] pt-2.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] tabular-nums">
              <div className="min-w-0 truncate font-semibold text-slate-300">
                1~10판 수익률(%) · 100만 →{' '}
                <span
                  className={`font-mono-num font-extrabold ${
                    setCurve.deltaWon >= 0 ? 'text-[#00e68a]' : 'text-[#ff3855]'
                  }`}
                >
                  {fmtWon(setCurve.currentBal)}
                </span>{' '}
                <span
                  className={`font-mono-num text-[10px] font-bold ${
                    setCurve.deltaWon >= 0 ? 'text-[#4fffb0]' : 'text-[#ff7589]'
                  }`}
                >
                  ({fmtWonCompactSigned(setCurve.deltaWon)})
                </span>
              </div>
              <BankrollViewToggle mode={bankrollViewMode} onChange={setBankrollViewMode} />
            </div>
            {bankrollViewMode === 'steps' ? (
              <StakeStepLadder
                curve={setCurve}
                layout="modal"
                hoverIdx={hoverStep}
                onHoverIdxChange={setHoverStep}
              />
            ) : (
              <StakeGrowthChart
                curve={setCurve}
                height={88}
                compact
                hoverIdx={hoverStep}
                onHoverIdxChange={setHoverStep}
              />
            )}
          </div>

          {/* Stats Row — clean hairline dividers */}
          <div className="grid grid-cols-3 divide-x divide-white/[0.08] py-2 border-y border-white/[0.08] text-center font-mono-num">
            <div>
              <div className="text-[9px] font-sans text-slate-500">10판 복리</div>
              <div
                className={`text-[12px] font-bold mt-0.5 ${
                  openSummary.cumPct >= 0 ? 'text-[#00e68a]' : 'text-[#ff3855]'
                }`}
              >
                {openSummary.cumPct >= 0 ? '+' : ''}
                {openSummary.cumPct.toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] font-sans text-slate-500">누적 판돈</div>
              <div
                className={`text-[12px] font-bold mt-0.5 ${
                  cumBankroll.bal >= INITIAL_BANKROLL
                    ? 'text-[#f0b44c]'
                    : 'text-[#ff3855]'
                }`}
                title={fmtWon(cumBankroll.bal)}
              >
                {fmtWonCompact(cumBankroll.bal)}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-sans text-slate-500">통산 전적</div>
              <div className="text-[12px] font-bold text-[#eef2f7] mt-0.5">
                {openSummary.matchWins}승 {openSummary.matchLosses}패
              </div>
            </div>
          </div>

          {/* AI Mentor Progress Bar */}
          <div className="space-y-1.5 px-0.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                <Sparkles className="w-3 h-3 text-[#38bdf8] shrink-0" />
                {aiReady ? 'AI 멘토 분석 준비 완료' : `분석까지 ${aiTarget - totalAll}회 남음`}
              </span>
              <span className="font-mono-num text-[9.5px] text-slate-400">
                {totalAll}/{aiTarget}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  aiReady ? 'bg-[#00e68a]' : 'bg-[#38bdf8]'
                }`}
                style={{width: `${aiProgressPct}%`}}
              />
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
                  AI 질문 복사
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
