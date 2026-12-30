import {useEffect, useMemo, useRef, useState} from 'react';
import {Check, Copy, Play, Sparkles, Trophy, X} from 'lucide-react';
import {type TradeLike} from './skillInsights';
import {type ReportContext} from './reportExporter';
import {buildAiPromptText} from './aiPromptBuilder';
import {FloatingResultFrame} from './FloatingResultFrame';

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

export function computeRpsMatch(
  trades: TradeLike[],
  mode: RpsMode,
  matchIndexFromZero?: number,
): RpsMatchSummary | null {
  const n = Array.isArray(trades) ? trades.length : 0;
  const totalMatches = Math.floor(n / 3);
  if (totalMatches <= 0) return null;

  let matchWins = 0;
  let matchLosses = 0;
  for (let m = 0; m < totalMatches; m++) {
    const chunk = trades.slice(m * 3, m * 3 + 3);
    const w = chunk.reduce((acc, it) => {
      const p = mode === 'candle' ? Number(it.rawPct ?? it.pct) || 0 : Number(it.pct) || 0;
      return acc + (p >= 0 && !it.liquidated ? 1 : 0);
    }, 0);
    if (w >= 2) matchWins += 1;
    else matchLosses += 1;
  }

  const idx =
    matchIndexFromZero != null
      ? Math.max(0, Math.min(totalMatches - 1, matchIndexFromZero))
      : totalMatches - 1;
  const items = trades.slice(idx * 3, idx * 3 + 3);
  let wins = 0;
  let losses = 0;
  let eq = 1;
  let sum = 0;
  for (const it of items) {
    const p = mode === 'candle' ? Number(it.rawPct ?? it.pct) || 0 : Number(it.pct) || 0;
    sum += p;
    eq = Math.max(0, eq * (1 + p / 100));
    if (p >= 0 && !it.liquidated) wins += 1;
    else losses += 1;
  }

  const verdict: RpsMatchSummary['verdict'] =
    wins === 3 ? 'sweep' : wins === 2 ? 'win' : wins === 1 ? 'loss' : 'bust';

  return {
    mode,
    matchNum: idx + 1,
    items,
    wins,
    losses,
    cumPct: (eq - 1) * 100,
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

  const [openSummary, setOpenSummary] = useState<RpsMatchSummary | null>(null);
  const [copied, setCopied] = useState(false);
  const openedAtRef = useRef<number>(0);
  const nextGameRef = useRef(onStartNextGame);
  const nextCandleRef = useRef(onStartNextCandle);
  nextGameRef.current = onStartNextGame;
  nextCandleRef.current = onStartNextCandle;

  // Detect NEW completion of a 3-round match (never fires on initial mount or delete)
  useEffect(() => {
    const curLen = gameTrades.length;
    if (prevGameLenRef.current === null) {
      prevGameLenRef.current = curLen;
      return;
    }
    const prevLen = prevGameLenRef.current;
    prevGameLenRef.current = curLen;
    if (curLen > prevLen && curLen >= 3 && curLen % 3 === 0) {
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
    if (curLen > prevLen && curLen >= 3 && curLen % 3 === 0) {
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

  if (!openSummary) return null;

  const isWin = openSummary.verdict === 'sweep' || openSummary.verdict === 'win';
  const verdictTitle =
    openSummary.verdict === 'sweep'
      ? '완승! (3 : 0)'
      : openSummary.verdict === 'win'
        ? '승리! (2 : 1)'
        : openSummary.verdict === 'loss'
          ? '패배 (1 : 2)'
          : '완패 (0 : 3)';
  const verdictSub =
    openSummary.verdict === 'sweep'
      ? '퍼펙트 3연승! 이 감각 그대로 기록이 쌓였습니다.'
      : openSummary.verdict === 'win'
        ? '3판 승부에서 이겼습니다! 한 판씩 누적하면 큰 데이터가 됩니다.'
        : openSummary.verdict === 'loss'
          ? '아쉽지만 좋은 복기 데이터 3건이 저장됐습니다.'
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
      ariaLabel="3판 승부 결과 패널"
      zIndexClass="z-50"
      accentGradient={
        isWin
          ? 'radial-gradient(320px 140px at 50% 0%, rgba(22, 199, 154, 0.14), transparent 72%)'
          : 'radial-gradient(320px 140px at 50% 0%, rgba(244, 91, 105, 0.14), transparent 72%)'
      }
      headerLeft={
        <>
          <Trophy className={`w-3.5 h-3.5 shrink-0 ${isWin ? 'text-[#f0b44c]' : 'text-[#f45b69]'}`} />
          <span className="text-[11px] font-bold tracking-[-0.015em] text-[#eef2f7] truncate">
            {openSummary.mode === 'candle' ? '봉판단' : '랜덤'} · 3판 #{openSummary.matchNum}
          </span>
        </>
      }
      onClose={() => setOpenSummary(null)}
      closeTitle="결과 패널 닫기 (Esc)"
      closeIcon={<X className="w-3.5 h-3.5" />}
      body={
        <div className="space-y-3.5">
          {/* Verdict */}
          <div className="text-center space-y-1">
            <div
              className={`text-[26px] font-extrabold leading-none tracking-[-0.03em] font-mono-num ${
                isWin ? 'text-[#16c79a]' : 'text-[#f45b69]'
              }`}
            >
              {verdictTitle}
            </div>
            <p className="text-[11px] leading-snug text-slate-400">{verdictSub}</p>
          </div>

          {/* 3-Round RPS Cards */}
          <div className="grid grid-cols-3 gap-1.5">
            {openSummary.items.map((it, i) => {
              const p =
                openSummary.mode === 'candle'
                  ? Number(it.rawPct ?? it.pct) || 0
                  : Number(it.pct) || 0;
              const won = p >= 0 && !it.liquidated;
              const sideTxt = String(it.side || '').toUpperCase() === 'SHORT' ? '↓ 숏' : '↑ 롱';
              return (
                <div
                  key={it.id || i}
                  className={`rounded-xl border px-1.5 py-2.5 text-center space-y-0.5 ${
                    won
                      ? 'border-[#16c79a]/35 bg-[#16c79a]/[0.07]'
                      : 'border-[#f45b69]/32 bg-[#f45b69]/[0.07]'
                  }`}
                >
                  <div className="text-[9.5px] font-medium text-slate-400">{i + 1}판</div>
                  <div
                    className={`text-base font-extrabold leading-none ${
                      won ? 'text-[#16c79a]' : 'text-[#f45b69]'
                    }`}
                  >
                    {won ? '승' : '패'}
                  </div>
                  <div className="font-mono-num text-[10.5px] font-bold text-[#eef2f7]">
                    {p >= 0 ? '+' : ''}
                    {p.toFixed(2)}%
                  </div>
                  <div className="text-[9px] text-slate-400 truncate">
                    {sideTxt} · {String(it.tf || '').toUpperCase()}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Stats Row — clean hairline dividers */}
          <div className="grid grid-cols-3 divide-x divide-white/[0.08] py-2 border-y border-white/[0.08] text-center font-mono-num">
            <div>
              <div className="text-[9px] font-sans text-slate-500">3판 복리</div>
              <div
                className={`text-[12px] font-bold mt-0.5 ${
                  openSummary.cumPct >= 0 ? 'text-[#16c79a]' : 'text-[#f45b69]'
                }`}
              >
                {openSummary.cumPct >= 0 ? '+' : ''}
                {openSummary.cumPct.toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] font-sans text-slate-500">통산 전적</div>
              <div className="text-[12px] font-bold text-[#eef2f7] mt-0.5">
                {openSummary.matchWins}승 {openSummary.matchLosses}패
              </div>
            </div>
            <div>
              <div className="text-[9px] font-sans text-slate-500">누적 기록</div>
              <div className="text-[12px] font-bold text-[#38bdf8] mt-0.5">{totalAll}회</div>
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
                  aiReady ? 'bg-[#16c79a]' : 'bg-[#38bdf8]'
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
            다음 3판 시작 (Space)
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#16c79a]/40 bg-[#16c79a]/12 hover:bg-[#16c79a]/20 text-[10.5px] font-semibold text-[#d1fae5] cursor-pointer whitespace-nowrap"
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
