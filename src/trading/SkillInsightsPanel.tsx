import {useMemo, useState} from 'react';
import {Check, Copy, Eye, Sparkles, X} from 'lucide-react';
import {
  type CoreStats,
  type InsightSourceId,
  type TradeLike,
  computePartialAnalysis,
  computeSlOptimization,
  computeTimeframeAnalysis,
  computeTpOptimization,
  computeTrendAnalysis,
} from './skillInsights';
import {
  SKILL5_AI_OPTIONS,
  type Skill5AiFocus,
  type Skill5Snapshot,
  buildSkill5AiPrompt,
} from './aiPromptBuilder';

interface SkillInsightsPanelProps {
  gameTrades?: TradeLike[];
  candleTrades?: TradeLike[];
  realTrades?: TradeLike[];
  virtualTrades?: TradeLike[];
  defaultLev?: number;
  feeRate?: number;
  compact?: boolean;
  defaultSource?: InsightSourceId;
  onCopied?: (msg: string) => void;
  onOpenAiPrompt?: (cat: 'all' | 'game' | 'candle' | 'real') => void;
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall back to textarea copy
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

const fmtSigned = (v: number | null, digits = 2, suffix = '%') => {
  if (v == null || !Number.isFinite(v)) return '-';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}${suffix}`;
};

const fmtPf = (pf: number | null) => {
  if (pf == null || !Number.isFinite(pf)) return '-';
  if (pf >= 99) return '∞';
  return pf.toFixed(2);
};

const toneText = (v: number | null) => {
  if (v == null || !Number.isFinite(v)) return 'text-zinc-400';
  if (v > 0) return 'text-[#00e68a]';
  if (v < 0) return 'text-[#ff3855]';
  return 'text-zinc-300';
};

function StatRow({
  label,
  value,
  valueClass = 'text-zinc-200',
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 text-[10.5px] leading-tight">
      <span className="text-slate-400">{label}</span>
      <span className={`font-mono-num font-bold ${valueClass}`}>{value}</span>
    </div>
  );
}

function StatsColumn({
  title,
  accent,
  stats,
  highlight,
}: {
  title: string;
  accent: 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';
  stats: CoreStats;
  highlight?: boolean;
}) {
  const accentMap = {
    emerald: {
      title: 'text-[#4fffb0]',
      border: highlight ? 'border-[#00e68a]/75 bg-[#00e68a]/10' : 'border-slate-800/90 bg-[#080c14]',
      tag: 'bg-[#00e68a]/20 text-[#4fffb0] border-[#00e68a]/45',
    },
    sky: {
      title: 'text-[#4fffb0]',
      border: highlight ? 'border-[#38bdf8]/75 bg-[#38bdf8]/10' : 'border-slate-800/90 bg-[#080c14]',
      tag: 'bg-[#38bdf8]/20 text-[#9effd3] border-[#38bdf8]/45',
    },
    amber: {
      title: 'text-[#fcd34d]',
      border: highlight ? 'border-[#f59e0b]/75 bg-[#f59e0b]/10' : 'border-slate-800/90 bg-[#080c14]',
      tag: 'bg-[#f59e0b]/20 text-[#fde68a] border-[#f59e0b]/45',
    },
    rose: {
      title: 'text-[#ff7589]',
      border: highlight ? 'border-[#ff3855]/75 bg-[#ff3855]/10' : 'border-slate-800/90 bg-[#080c14]',
      tag: 'bg-[#ff3855]/20 text-[#ffadb9] border-[#ff3855]/45',
    },
    violet: {
      title: 'text-[#c4b5fd]',
      border: highlight ? 'border-[#a78bfa]/75 bg-[#a78bfa]/10' : 'border-slate-800/90 bg-[#080c14]',
      tag: 'bg-[#a78bfa]/20 text-[#ddd6fe] border-[#a78bfa]/45',
    },
  }[accent];

  return (
    <div className={`rounded-lg border p-2.5 space-y-2 transition-colors ${accentMap.border}`}>
      <div className="flex items-center justify-between gap-1.5">
        <span className={`text-[11px] font-bold ${accentMap.title}`}>{title}</span>
        <div className="flex items-center gap-1">
          {highlight && (
            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${accentMap.tag}`}>
              우세
            </span>
          )}
          <span className="text-[10px] font-mono-num text-slate-400">{stats.count}건</span>
        </div>
      </div>

      <div className="text-center py-0.5">
        <div
          className={`text-[20px] font-extrabold font-mono-num leading-none ${
            stats.count === 0
              ? 'text-slate-600'
              : stats.wr >= 55
                ? 'text-[#00e68a]'
                : stats.wr >= 45
                  ? 'text-zinc-100'
                  : 'text-[#ff3855]'
          }`}
        >
          {stats.count > 0 ? `${stats.wr.toFixed(1)}%` : '-'}
        </div>
        <div className="text-[9.5px] font-mono-num text-slate-400 mt-1">
          {stats.count > 0 ? `${stats.wins}승 ${stats.losses}패` : '데이터 없음'}
        </div>
      </div>

      <div className="h-px bg-slate-800/80" />

      <div className="space-y-1">
        <StatRow
          label="평균 수익률"
          value={stats.count > 0 ? fmtSigned(stats.avgPct, 2) : '-'}
          valueClass={stats.count > 0 ? toneText(stats.avgPct) : 'text-slate-500'}
        />
        <StatRow
          label="복리 누적"
          value={stats.count > 0 ? fmtSigned(stats.cumPct, 1) : '-'}
          valueClass={stats.count > 0 ? toneText(stats.cumPct) : 'text-slate-500'}
        />
        <StatRow
          label="손익비 (PF)"
          value={fmtPf(stats.pf)}
          valueClass={
            stats.pf == null
              ? 'text-slate-500'
              : stats.pf >= 1.3
                ? 'text-[#00e68a]'
                : stats.pf >= 1
                  ? 'text-zinc-200'
                  : 'text-[#ff3855]'
          }
        />
        <StatRow
          label="최대낙폭 MDD"
          value={stats.count > 0 ? `-${stats.mddPct.toFixed(1)}%` : '-'}
          valueClass={stats.count > 0 && stats.mddPct >= 30 ? 'text-[#ff7589]' : 'text-slate-300'}
        />
        <StatRow
          label="청산 / 보유봉"
          value={
            stats.count > 0
              ? `${stats.liqs}회 · ${stats.avgBars != null ? `${stats.avgBars.toFixed(1)}봉` : '-'}`
              : '-'
          }
          valueClass={stats.liqs > 0 ? 'text-[#ff3855]' : 'text-slate-300'}
        />
      </div>
    </div>
  );
}

function VerdictChip({
  label,
  answer,
  sub,
  tone,
}: {
  label: string;
  answer: string;
  sub: string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose' | 'violet' | 'muted';
}) {
  const cls = {
    emerald: 'border-[#00e68a]/45 bg-[#00e68a]/10 text-[#4fffb0]',
    sky: 'border-[#38bdf8]/45 bg-[#38bdf8]/10 text-[#4fffb0]',
    amber: 'border-[#f59e0b]/45 bg-[#f59e0b]/10 text-[#fcd34d]',
    rose: 'border-[#ff3855]/45 bg-[#ff3855]/10 text-[#ff7589]',
    violet: 'border-[#a78bfa]/45 bg-[#a78bfa]/10 text-[#c4b5fd]',
    muted: 'border-slate-700/80 bg-[#0d1320] text-slate-300',
  }[tone];

  return (
    <div className={`rounded-lg border px-2.5 py-2 flex flex-col gap-0.5 min-w-0 ${cls}`}>
      <span className="text-[9.5px] font-semibold opacity-80 truncate">{label}</span>
      <span className="text-[13px] font-extrabold font-mono-num truncate text-zinc-50">
        {answer}
      </span>
      <span className="text-[9.5px] opacity-85 truncate">{sub}</span>
    </div>
  );
}

export function SkillInsightsPanel({
  gameTrades = [],
  candleTrades = [],
  realTrades = [],
  virtualTrades = [],
  defaultLev = 5,
  feeRate = 0.05,
  compact = false,
  defaultSource = 'all',
  onCopied,
  onOpenAiPrompt,
}: SkillInsightsPanelProps) {
  const [source, setSource] = useState<InsightSourceId>(defaultSource);
  const [slLev, setSlLev] = useState<number>(Math.max(1, Number(defaultLev) || 5));
  const [selectedSlIdx, setSelectedSlIdx] = useState<number | null>(null);
  const [selectedTpIdx, setSelectedTpIdx] = useState<number | null>(null);
  const [aiCopied, setAiCopied] = useState<Skill5AiFocus | null>(null);
  const [aiPreviewFocus, setAiPreviewFocus] = useState<Skill5AiFocus | null>(null);

  const sources = useMemo(
    () => [
      {
        id: 'all' as InsightSourceId,
        label: '전체 (게임+봉판단)',
        count: gameTrades.length + candleTrades.length,
      },
      {id: 'game' as InsightSourceId, label: '랜덤 게임', count: gameTrades.length},
      {id: 'candle' as InsightSourceId, label: '봉판단', count: candleTrades.length},
      ...(realTrades.length > 0 || !compact
        ? [{id: 'real' as InsightSourceId, label: '내 매매', count: realTrades.length}]
        : []),
      ...(virtualTrades.length > 0 || !compact
        ? [
            {
              id: 'virtual' as InsightSourceId,
              label: '가상 매매',
              count: virtualTrades.length,
            },
          ]
        : []),
    ],
    [gameTrades.length, candleTrades.length, realTrades.length, virtualTrades.length, compact],
  );

  const activeTrades = useMemo(() => {
    if (source === 'game') return gameTrades;
    if (source === 'candle') return candleTrades;
    if (source === 'real') return realTrades;
    if (source === 'virtual') return virtualTrades;
    return [...gameTrades, ...candleTrades];
  }, [source, gameTrades, candleTrades, realTrades, virtualTrades]);

  const partial = useMemo(() => computePartialAnalysis(activeTrades), [activeTrades]);
  const tf = useMemo(
    () => computeTimeframeAnalysis(activeTrades, source, feeRate),
    [activeTrades, source, feeRate],
  );
  const sl = useMemo(
    () => computeSlOptimization(activeTrades, slLev, feeRate),
    [activeTrades, slLev, feeRate],
  );
  const tp = useMemo(
    () => computeTpOptimization(activeTrades, slLev, feeRate),
    [activeTrades, slLev, feeRate],
  );
  const trend = useMemo(
    () => computeTrendAnalysis(activeTrades, source, feeRate),
    [activeTrades, source, feeRate],
  );

  const activeSlCand = useMemo(() => {
    if (selectedSlIdx != null && sl.candidates[selectedSlIdx]) {
      return sl.candidates[selectedSlIdx];
    }
    return sl.best;
  }, [selectedSlIdx, sl]);

  const activeTpCand = useMemo(() => {
    if (selectedTpIdx != null && tp.candidates[selectedTpIdx]) {
      return tp.candidates[selectedTpIdx];
    }
    return tp.best;
  }, [selectedTpIdx, tp]);

  const slMinCum = useMemo(() => {
    if (!sl.candidates.length) return -100;
    return Math.min(-10, ...sl.candidates.map((c) => c.cumPct));
  }, [sl.candidates]);

  const slMaxCum = useMemo(() => {
    if (!sl.candidates.length) return 10;
    return Math.max(10, ...sl.candidates.map((c) => c.cumPct));
  }, [sl.candidates]);

  const slSpan = Math.max(1, slMaxCum - slMinCum);
  const zeroPctPos = Math.max(0, Math.min(100, ((0 - slMinCum) / slSpan) * 100));

  const tpMinCum = useMemo(() => {
    if (!tp.candidates.length) return -100;
    return Math.min(-10, ...tp.candidates.map((c) => c.cumPct));
  }, [tp.candidates]);

  const tpMaxCum = useMemo(() => {
    if (!tp.candidates.length) return 10;
    return Math.max(10, ...tp.candidates.map((c) => c.cumPct));
  }, [tp.candidates]);

  const tpSpan = Math.max(1, tpMaxCum - tpMinCum);
  const tpZeroPctPos = Math.max(0, Math.min(100, ((0 - tpMinCum) / tpSpan) * 100));

  const reliability =
    activeTrades.length >= 40
      ? {label: '높음', cls: 'text-[#4fffb0] border-[#00e68a]/45 bg-[#00e68a]/10'}
      : activeTrades.length >= 15
        ? {label: '보통', cls: 'text-[#fcd34d] border-[#f59e0b]/45 bg-[#f59e0b]/10'}
        : {label: '표본 수집 중', cls: 'text-slate-300 border-slate-700 bg-slate-800/60'};

  const pVerdictAnswer =
    partial.verdict === 'with'
      ? '반익 O 유리'
      : partial.verdict === 'without'
        ? '반익 X 유리'
        : partial.verdict === 'tie'
          ? '비슷함'
          : '표본 수집 중';
  const tfVerdictAnswer =
    tf.verdict === '1h'
      ? '1시간봉 우세'
      : tf.verdict === '4h'
        ? '4시간봉 우세'
        : tf.verdict === 'tie'
          ? '차이 미미'
          : '표본 수집 중';
  const slVerdictAnswer = sl.best
    ? sl.best.slLevPct != null
      ? `-${sl.best.slLevPct}% (${slLev}x)`
      : '손절 없음'
    : '데이터 없음';
  const tpVerdictAnswer = tp.best
    ? tp.best.tpLevPct != null
      ? `+${tp.best.tpLevPct}% (${slLev}x)`
      : '반익 없음'
    : '표본 수집 중';
  const trVerdictAnswer =
    trend.verdict === 'follow'
      ? '추세추종 우세'
      : trend.verdict === 'counter'
        ? '역추세 우세'
        : trend.verdict === 'tie'
          ? '차이 미미'
          : '표본 수집 중';

  const aiSourceLabel = useMemo(() => {
    const found = sources.find((s) => s.id === source);
    return found ? found.label : '전체 (게임+봉판단)';
  }, [sources, source]);

  const skill5Snapshot = useMemo<Skill5Snapshot>(() => {
    const topTp = [...tp.candidates]
      .sort((a, b) => b.cumPct - a.cumPct)
      .slice(0, 5)
      .map((c) => ({
        label:
          c.tpLevPct == null
            ? '반익 없음(100% 홀딩)'
            : `+${c.tpLevPct}% (${slLev}x${c.tp1xPct != null ? ` / 1x +${c.tp1xPct.toFixed(2)}%` : ''})`,
        cumPct: c.cumPct,
        avgPct: c.avgPct,
        wr: c.wr,
        mddPct: c.mddPct,
        hitRate: c.hitRate,
      }));
    const topSl = [...sl.candidates]
      .sort((a, b) => b.cumPct - a.cumPct)
      .slice(0, 5)
      .map((c) => ({
        label:
          c.slLevPct == null
            ? 'SL 없음'
            : `-${c.slLevPct}% (${slLev}x${c.sl1xPct != null ? ` / 1x -${c.sl1xPct.toFixed(2)}%` : ''})`,
        cumPct: c.cumPct,
        avgPct: c.avgPct,
        wr: c.wr,
        mddPct: c.mddPct,
        stopRate: c.stopRate,
        liqs: c.liqs,
      }));
    return {
      sourceLabel: aiSourceLabel,
      totalCount: activeTrades.length,
      lev: slLev,
      feeRate,
      partial: {
        verdictLabel: pVerdictAnswer,
        summary: partial.summary,
        totalTracked: partial.totalTracked,
        exactCount: partial.exactCount,
        reconCount: partial.reconCount,
        savedByHalf: partial.savedByHalf,
        cappedByHalf: partial.cappedByHalf,
        tieCount: partial.tieCount,
        deltaAvgPct: partial.deltaAvgPct,
        withHalf: partial.withHalf,
        noHalf: partial.noHalf,
      },
      tp: {
        verdictLabel: tpVerdictAnswer,
        summary: tp.summary,
        total: tp.total,
        exactCount: tp.exactCount,
        estimatedCount: tp.estimatedCount,
        bestLabel: tpVerdictAnswer,
        winMfeAvg1x: tp.winMfeAvg1x,
        winMfeP50_1x: tp.winMfeP50_1x,
        winMfeP75_1x: tp.winMfeP75_1x,
        lossMfeAvg1x: tp.lossMfeAvg1x,
        topCandidates: topTp,
      },
      tf: {
        verdictLabel: tfVerdictAnswer,
        summary: tf.summary,
        h1: tf.h1,
        h4: tf.h4,
        d1: tf.d1,
      },
      sl: {
        verdictLabel: slVerdictAnswer,
        summary: sl.summary,
        maeTracked: sl.maeTracked,
        total: sl.total,
        bestLabel: slVerdictAnswer,
        winMaeAvg1x: sl.winMaeAvg1x,
        winMaeP75_1x: sl.winMaeP75_1x,
        winMaeMax1x: sl.winMaeMax1x,
        lossMaeAvg1x: sl.lossMaeAvg1x,
        topCandidates: topSl,
      },
      trend: {
        verdictLabel: trVerdictAnswer,
        summary: trend.summary,
        follow: trend.follow,
        counter: trend.counter,
        cross: [
          {label: '1H 추세추종', count: trend.h1Follow.count, wr: trend.h1Follow.wr, avgPct: trend.h1Follow.avgPct, pf: trend.h1Follow.pf},
          {label: '1H 역추세', count: trend.h1Counter.count, wr: trend.h1Counter.wr, avgPct: trend.h1Counter.avgPct, pf: trend.h1Counter.pf},
          {label: '4H 추세추종', count: trend.h4Follow.count, wr: trend.h4Follow.wr, avgPct: trend.h4Follow.avgPct, pf: trend.h4Follow.pf},
          {label: '4H 역추세', count: trend.h4Counter.count, wr: trend.h4Counter.wr, avgPct: trend.h4Counter.avgPct, pf: trend.h4Counter.pf},
          ...(trend.d1Follow.count > 0 || trend.d1Counter.count > 0
            ? [
                {label: '1D 추세추종', count: trend.d1Follow.count, wr: trend.d1Follow.wr, avgPct: trend.d1Follow.avgPct, pf: trend.d1Follow.pf},
                {label: '1D 역추세', count: trend.d1Counter.count, wr: trend.d1Counter.wr, avgPct: trend.d1Counter.avgPct, pf: trend.d1Counter.pf},
              ]
            : []),
        ],
      },
    };
  }, [
    aiSourceLabel,
    activeTrades.length,
    slLev,
    feeRate,
    pVerdictAnswer,
    tpVerdictAnswer,
    tfVerdictAnswer,
    slVerdictAnswer,
    trVerdictAnswer,
    partial,
    tp,
    tf,
    sl,
    trend,
  ]);

  const previewPromptText = useMemo(() => {
    if (!aiPreviewFocus) return '';
    return buildSkill5AiPrompt(aiPreviewFocus, skill5Snapshot);
  }, [aiPreviewFocus, skill5Snapshot]);

  const handleCopySkill5Ai = async (focus: Skill5AiFocus, label: string) => {
    const text = buildSkill5AiPrompt(focus, skill5Snapshot);
    const ok = await copyTextSafe(text);
    if (ok) {
      setAiCopied(focus);
      onCopied?.(`5대 실력진단 "${label}" AI 질문 복사 완료`);
      window.setTimeout(() => {
        setAiCopied((prev) => (prev === focus ? null : prev));
      }, 1800);
    } else {
      setAiPreviewFocus(focus);
      onCopied?.('클립보드 복사에 실패해 미리보기를 열었습니다.');
    }
  };

  const mappedPromptCat: 'all' | 'game' | 'candle' | 'real' =
    source === 'game' ? 'game' : source === 'candle' ? 'candle' : source === 'real' ? 'real' : 'all';

  return (
    <div className={compact ? 'space-y-3' : 'p-3 space-y-3.5'}>
      {/* Top Bar: Source selector & reliability */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 bg-[#080c14] border border-slate-800 rounded-lg p-1">
          {sources.map((opt) => {
            const active = source === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSource(opt.id);
                  setSelectedSlIdx(null);
                  setSelectedTpIdx(null);
                }}
                className={`px-2.5 h-7 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#38bdf8]/20 text-[#9effd3] border border-[#38bdf8]/55'
                    : 'text-slate-400 border border-transparent hover:text-zinc-100 hover:bg-white/5'
                }`}
              >
                {opt.label}
                <span className="ml-1 font-mono-num text-[10px] opacity-80">{opt.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[10.5px]">
          <span className={`px-2 py-0.5 rounded border font-semibold ${reliability.cls}`}>
            표본 {activeTrades.length}건 · 신뢰도 {reliability.label}
          </span>
        </div>
      </div>

      {/* 5-Question Executive Answer Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        <VerdictChip
          label="1. 반익절 내 실력에 맞을까?"
          answer={pVerdictAnswer}
          sub={
            partial.totalTracked > 0
              ? `비교 ${partial.totalTracked}건 · 반익도달 ${partial.halfHitCount}건`
              : '트레일링 실행 시 자동 수집'
          }
          tone={
            partial.verdict === 'with'
              ? 'emerald'
              : partial.verdict === 'without'
                ? 'amber'
                : 'muted'
          }
        />
        <VerdictChip
          label="2. 추천 반익절 목표 %"
          answer={tpVerdictAnswer}
          sub={
            tp.best?.tp1xPct != null
              ? `1x +${tp.best.tp1xPct.toFixed(2)}% · 승률 ${tp.best.wr.toFixed(1)}%`
              : tp.best
                ? `100% 홀딩 · 승률 ${tp.best.wr.toFixed(1)}%`
                : 'MFE/스윕 수집 중'
          }
          tone={tp.best ? 'emerald' : 'muted'}
        />
        <VerdictChip
          label="3. 1시간봉 vs 4시간봉"
          answer={tfVerdictAnswer}
          sub={`1H ${tf.h1.count}건 · 4H ${tf.h4.count}건`}
          tone={tf.verdict === '1h' ? 'sky' : tf.verdict === '4h' ? 'violet' : 'muted'}
        />
        <VerdictChip
          label="4. 추천 스탑로스 (SL)"
          answer={slVerdictAnswer}
          sub={
            sl.best?.sl1xPct != null
              ? `1x 기준 -${sl.best.sl1xPct.toFixed(2)}% · MDD ${sl.best.mddPct.toFixed(1)}%`
              : sl.best
                ? `MDD ${sl.best.mddPct.toFixed(1)}%`
                : '매매 기록 필요'
          }
          tone={sl.best ? 'sky' : 'muted'}
        />
        <VerdictChip
          label="5. 추세 vs 역추세 (MA200)"
          answer={trVerdictAnswer}
          sub={`추세 ${trend.follow.count}건 · 역추세 ${trend.counter.count}건`}
          tone={
            trend.verdict === 'follow'
              ? 'emerald'
              : trend.verdict === 'counter'
                ? 'rose'
                : 'muted'
          }
        />
      </div>

      {/* 5-Diagnostic AI Question Copy Strip */}
      <div className="rounded-xl border border-violet-500/35 bg-[#0b101d] px-3 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-violet-300 shrink-0" />
            <span className="text-[11px] font-bold text-violet-100 whitespace-nowrap">
              5대 실력진단 AI 질문 복사
            </span>
            <span className="text-[10px] text-slate-400 truncate">
              ({aiSourceLabel} · {slLev}x 기준 수치 포함)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAiPreviewFocus((prev) => (prev ? null : 'summary'))}
              className={`inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                aiPreviewFocus
                  ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                  : 'border-slate-700 bg-[#080c14] text-slate-300 hover:text-white hover:border-slate-500'
              }`}
            >
              {aiPreviewFocus ? <X className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {aiPreviewFocus ? '미리보기 닫기' : '질문 미리보기'}
            </button>
            {onOpenAiPrompt && (
              <button
                type="button"
                onClick={() => onOpenAiPrompt(mappedPromptCat)}
                className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25 text-[10px] font-semibold text-sky-200 cursor-pointer whitespace-nowrap"
              >
                오른쪽 AI 질문창 열기
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {SKILL5_AI_OPTIONS.map((opt) => {
            const isCopied = aiCopied === opt.id;
            const isSum = opt.id === 'summary';
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.desc}
                onClick={() => void handleCopySkill5Ai(opt.id, opt.label)}
                className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isCopied
                    ? 'border-[#00e68a]/65 bg-[#00e68a]/15 text-[#9effd3]'
                    : isSum
                      ? 'border-violet-400/55 bg-violet-500/20 hover:bg-violet-500/30 text-violet-50'
                      : 'border-slate-700/90 bg-[#080c14] hover:border-violet-400/45 hover:bg-violet-500/10 text-slate-200'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-3 h-3 text-[#00e68a]" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 opacity-75" />
                    {opt.label}
                  </>
                )}
              </button>
            );
          })}
        </div>
        {aiPreviewFocus && (
          <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-slate-400 mr-1">항목:</span>
                {SKILL5_AI_OPTIONS.map((opt) => (
                  <button
                    key={`pv_${opt.id}`}
                    type="button"
                    onClick={() => setAiPreviewFocus(opt.id)}
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer ${
                      aiPreviewFocus === opt.id
                        ? 'bg-violet-500/25 text-violet-100 border border-violet-400/50'
                        : 'text-slate-400 border border-transparent hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const found = SKILL5_AI_OPTIONS.find((o) => o.id === aiPreviewFocus);
                  void handleCopySkill5Ai(aiPreviewFocus, found?.label || '5대 종합 질문');
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-violet-400/50 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25 cursor-pointer font-semibold"
              >
                <Copy className="w-3 h-3" />
                전체 복사 ({previewPromptText.length.toLocaleString()}자)
              </button>
            </div>
            <textarea
              readOnly
              value={previewPromptText}
              onFocus={(e) => e.currentTarget.select()}
              rows={8}
              className="w-full resize-y rounded-lg border border-slate-800 bg-[#06090f] p-2.5 font-mono-num text-[10.5px] leading-relaxed text-slate-200 outline-none select-text"
            />
          </div>
        )}
      </div>

      {activeTrades.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-8 text-center space-y-2">
          <div className="text-[13px] font-bold text-zinc-200">
            선택한 분류에 아직 분석할 매매 기록이 없습니다
          </div>
          <p className="text-[11.5px] text-slate-400">
            랜덤 차트게임·봉판단·실제 매매 기록이 쌓이면 4가지 질문의 데이터 비교가 자동으로
            계산됩니다.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {/* Card 1: Partial TP O vs X */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0c111b] p-3.5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="text-[12.5px] font-bold text-zinc-100">
                  1. 반익절 O vs 반익절 X (동일 진입 A/B 비교)
                </h4>
                <p className="text-[10.5px] text-slate-400 mt-0.5">{partial.summary}</p>
              </div>
              <span className="px-2 py-0.5 rounded border border-slate-700 bg-[#080c14] text-[9.5px] font-mono-num text-slate-300 shrink-0">
                정밀시뮬 {partial.exactCount} · 역산 {partial.reconCount}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <StatsColumn
                title="반익절 O (50% 분할)"
                accent="emerald"
                stats={partial.withHalf}
                highlight={partial.verdict === 'with'}
              />
              <StatsColumn
                title="반익절 X (100% 홀딩)"
                accent="amber"
                stats={partial.noHalf}
                highlight={partial.verdict === 'without'}
              />
            </div>

            {partial.totalTracked > 0 && (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-[#00e68a]/30 bg-[#00e68a]/8 py-1.5 px-2">
                  <div className="text-[9.5px] text-[#4fffb0]">반익이 방어/우세</div>
                  <div className="text-[13px] font-extrabold font-mono-num text-[#00e68a]">
                    {partial.savedByHalf}건
                  </div>
                </div>
                <div className="rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/8 py-1.5 px-2">
                  <div className="text-[9.5px] text-[#fcd34d]">수익 제한 (X 우세)</div>
                  <div className="text-[13px] font-extrabold font-mono-num text-[#f59e0b]">
                    {partial.cappedByHalf}건
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                  <div className="text-[9.5px] text-slate-400">결과 동일</div>
                  <div className="text-[13px] font-extrabold font-mono-num text-zinc-300">
                    {partial.tieCount}건
                  </div>
                </div>
              </div>
            )}

            {partial.recentRows.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                  <span>최근 반익 비교 내역</span>
                  <span>
                    O−X 차이{' '}
                    <b className={`font-mono-num ${toneText(partial.deltaAvgPct)}`}>
                      평균 {fmtSigned(partial.deltaAvgPct, 2, '%p')}
                    </b>
                  </span>
                </div>
                <div className="max-h-32 overflow-y-auto scroll-thin rounded-lg border border-slate-800/80 divide-y divide-slate-800/70 bg-[#080c14]">
                  {partial.recentRows.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[10px] font-mono-num"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1 rounded text-[9px] font-bold ${
                            row.side === 'LONG'
                              ? 'bg-[#00e68a]/15 text-[#4fffb0]'
                              : 'bg-[#ff3855]/15 text-[#ff7589]'
                          }`}
                        >
                          {row.side === 'LONG' ? '롱' : '숏'}
                        </span>
                        <span className="text-slate-300 truncate">{row.symbol}</span>
                        <span className="text-slate-500">{row.tf}</span>
                        {row.mode === 'exact' && (
                          <span className="text-[8.5px] text-[#4fffb0]">정밀</span>
                        )}
                        {row.mode === 'reconstructed' && (
                          <span className="text-[8.5px] text-slate-500">역산</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={toneText(row.withPct)}>
                          O {fmtSigned(row.withPct, 1)}
                        </span>
                        <span className={toneText(row.noPct)}>
                          X {fmtSigned(row.noPct, 1)}
                        </span>
                        <span
                          className={`w-14 text-right font-bold ${
                            Math.abs(row.diffPct) < 0.05
                              ? 'text-slate-500'
                              : row.diffPct > 0
                                ? 'text-[#00e68a]'
                                : 'text-[#fcd34d]'
                          }`}
                        >
                          {Math.abs(row.diffPct) < 0.05
                            ? '동일'
                            : `${row.diffPct > 0 ? '+' : ''}${row.diffPct.toFixed(1)}p`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {partial.untrackedCount > 0 && (
              <div className="text-[9.5px] text-slate-500">
                ※ 이전 기록 중 반익 정보가 없는 {partial.untrackedCount}건은 왜곡 방지를 위해 A/B
                비교에서 제외했습니다. 앞으로 실행하는 게임/봉판단 거래는 반익 O·X가 모두 정밀
                시뮬로 자동 저장됩니다.
              </div>
            )}
          </section>

          {/* Card 2: 1H vs 4H */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0c111b] p-3.5 space-y-3">
            <div>
              <h4 className="text-[12.5px] font-bold text-zinc-100">
                2. 1시간봉(1H) vs 4시간봉(4H) 성적 비교
              </h4>
              <p className="text-[10.5px] text-slate-400 mt-0.5">{tf.summary}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <StatsColumn
                title="1시간봉 (1H)"
                accent="sky"
                stats={tf.h1}
                highlight={tf.verdict === '1h'}
              />
              <StatsColumn
                title="4시간봉 (4H)"
                accent="violet"
                stats={tf.h4}
                highlight={tf.verdict === '4h'}
              />
            </div>

            {tf.h1.count + tf.h4.count > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>표본 비중</span>
                  <span className="font-mono-num">
                    1H {((tf.h1.count / (tf.h1.count + tf.h4.count)) * 100).toFixed(0)}% · 4H{' '}
                    {((tf.h4.count / (tf.h1.count + tf.h4.count)) * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-900 overflow-hidden flex gap-0.5">
                  <div
                    className="h-full bg-gradient-to-r from-[#0284c7] to-[#38bdf8]"
                    style={{
                      width: `${(tf.h1.count / Math.max(1, tf.h1.count + tf.h4.count)) * 100}%`,
                    }}
                  />
                  <div
                    className="h-full bg-gradient-to-r from-[#a78bfa] to-[#7c3aed]"
                    style={{
                      width: `${(tf.h4.count / Math.max(1, tf.h1.count + tf.h4.count)) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {tf.d1.count > 0 && (
              <div className="rounded-lg border border-[#f59e0b]/35 bg-[#f59e0b]/8 px-3 py-2 flex items-center justify-between text-[10.5px]">
                <span className="font-bold text-[#fcd34d]">참고 · 일봉(1D) {tf.d1.count}건</span>
                <span className="font-mono-num text-zinc-200">
                  승률 {tf.d1.wr.toFixed(1)}% · 평균{' '}
                  <span className={toneText(tf.d1.avgPct)}>{fmtSigned(tf.d1.avgPct, 2)}</span> ·
                  PF {fmtPf(tf.d1.pf)}
                </span>
              </div>
            )}

            {tf.lowSampleNote && (
              <div className="rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/8 px-2.5 py-1.5 text-[10px] text-[#fde68a]">
                {tf.lowSampleNote}
              </div>
            )}
          </section>

          {/* Card 3: SL Optimization */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0c111b] p-3.5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-[12.5px] font-bold text-zinc-100">
                  3. 내 실력 기준 최적 스탑로스(SL) 시뮬레이션
                </h4>
                <p className="text-[10.5px] text-slate-400 mt-0.5">{sl.summary}</p>
              </div>
              <div className="flex items-center gap-1 bg-[#080c14] border border-slate-800 rounded-md p-0.5 shrink-0">
                {[3, 5, 10, 20].map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => {
                      setSlLev(lv);
                      setSelectedSlIdx(null);
                      setSelectedTpIdx(null);
                    }}
                    className={`px-1.5 h-6 rounded text-[10px] font-mono-num font-bold cursor-pointer ${
                      slLev === lv
                        ? 'bg-[#38bdf8]/25 text-[#9effd3] border border-[#38bdf8]/50'
                        : 'text-slate-400 border border-transparent hover:text-zinc-200'
                    }`}
                  >
                    {lv}x
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive SL Sweep Bar Chart */}
            <div className="rounded-lg border border-slate-800/80 bg-[#080c14] p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>SL 폭별 예상 복리 수익률 (막대 클릭으로 상세 확인)</span>
                <span className="font-mono-num text-[#4fffb0]">
                  MAE 기록 {sl.maeTracked}/{sl.total}건
                </span>
              </div>
              <div className="grid grid-cols-13 gap-1 items-end h-28 pt-2">
                {sl.candidates.map((c, idx) => {
                  const isBest =
                    sl.best && c.slLevPct === sl.best.slLevPct;
                  const isSel = activeSlCand?.slLevPct === c.slLevPct;
                  const valPos = Math.max(
                    0,
                    Math.min(100, ((c.cumPct - slMinCum) / slSpan) * 100),
                  );
                  const top = Math.max(valPos, zeroPctPos);
                  const bot = Math.min(valPos, zeroPctPos);
                  const height = Math.max(4, top - bot);
                  return (
                    <button
                      key={c.slLevPct == null ? 'none' : String(c.slLevPct)}
                      type="button"
                      onClick={() => setSelectedSlIdx(idx)}
                      title={`SL ${c.slLevPct == null ? '없음' : `-${c.slLevPct}%`} · 복리 ${fmtSigned(c.cumPct, 1)} · MDD -${c.mddPct.toFixed(1)}% · 승률 ${c.wr.toFixed(1)}%`}
                      className={`group relative h-full flex flex-col justify-end rounded-sm transition-colors cursor-pointer ${
                        isSel ? 'bg-white/6 ring-1 ring-[#38bdf8]/65' : 'hover:bg-white/4'
                      }`}
                    >
                      <div
                        className="absolute left-0 right-0 h-px bg-slate-700/70"
                        style={{bottom: `${zeroPctPos}%`}}
                      />
                      <div
                        className={`w-full rounded-[2px] ${
                          isBest
                            ? 'bg-gradient-to-t from-[#0284c7] to-[#38bdf8]'
                            : c.cumPct >= 0
                              ? 'bg-[#00e68a]/75 group-hover:bg-[#00e68a]'
                              : 'bg-[#ff3855]/75 group-hover:bg-[#ff3855]'
                        }`}
                        style={{
                          position: 'absolute',
                          bottom: `${bot}%`,
                          height: `${height}%`,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-13 gap-1 text-center text-[8.5px] font-mono-num">
                {sl.candidates.map((c, idx) => {
                  const isBest = sl.best && c.slLevPct === sl.best.slLevPct;
                  const isSel = activeSlCand?.slLevPct === c.slLevPct;
                  return (
                    <button
                      key={c.slLevPct == null ? 'lbl_none' : `lbl_${c.slLevPct}`}
                      type="button"
                      onClick={() => setSelectedSlIdx(idx)}
                      className={`truncate cursor-pointer ${
                        isBest
                          ? 'text-[#4fffb0] font-extrabold'
                          : isSel
                            ? 'text-zinc-100 font-bold'
                            : 'text-slate-500'
                      }`}
                    >
                      {c.slLevPct == null ? '없음' : `${c.slLevPct}%`}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeSlCand && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                  <div className="text-[9.5px] text-slate-400">
                    선택 SL {activeSlCand.slLevPct == null ? '(없음)' : `(${slLev}x)`}
                  </div>
                  <div className="text-[12.5px] font-extrabold font-mono-num text-[#4fffb0]">
                    {activeSlCand.slLevPct == null
                      ? '무제한'
                      : `-${activeSlCand.slLevPct}%`}
                  </div>
                  <div className="text-[9px] font-mono-num text-slate-500">
                    {activeSlCand.sl1xPct != null
                      ? `1x -${activeSlCand.sl1xPct.toFixed(2)}%`
                      : '청산 위험 주의'}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                  <div className="text-[9.5px] text-slate-400">예상 복리 / 평균</div>
                  <div className={`text-[12.5px] font-extrabold font-mono-num ${toneText(activeSlCand.cumPct)}`}>
                    {fmtSigned(activeSlCand.cumPct, 1)}
                  </div>
                  <div className={`text-[9px] font-mono-num ${toneText(activeSlCand.avgPct)}`}>
                    EV {fmtSigned(activeSlCand.avgPct, 2)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                  <div className="text-[9.5px] text-slate-400">승률 / PF</div>
                  <div className="text-[12.5px] font-extrabold font-mono-num text-zinc-100">
                    {activeSlCand.wr.toFixed(1)}%
                  </div>
                  <div className="text-[9px] font-mono-num text-slate-400">
                    PF {fmtPf(activeSlCand.pf)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                  <div className="text-[9.5px] text-slate-400">MDD / 손절발동</div>
                  <div className="text-[12.5px] font-extrabold font-mono-num text-[#ff7589]">
                    -{activeSlCand.mddPct.toFixed(1)}%
                  </div>
                  <div className="text-[9px] font-mono-num text-slate-400">
                    발동 {activeSlCand.stopRate.toFixed(0)}% · 청산 {activeSlCand.liqs}
                  </div>
                </div>
              </div>
            )}

            {/* MAE distribution hint */}
            {(sl.winMaeAvg1x != null || sl.lossMaeAvg1x != null) && (
              <div className="rounded-lg border border-slate-800/80 bg-[#080c14] px-3 py-2 space-y-1">
                <div className="text-[10px] font-semibold text-slate-300">
                  실제 역행(MAE) 분포 요약 ({slLev}배 환산 기준)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono-num">
                  <div>
                    <span className="text-slate-500 block text-[9px]">수익거래 평균 역행</span>
                    <span className="text-[#4fffb0] font-bold">
                      {sl.winMaeAvg1x != null ? `-${(sl.winMaeAvg1x * slLev).toFixed(1)}%` : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">수익거래 75%선</span>
                    <span className="text-[#4fffb0] font-bold">
                      {sl.winMaeP75_1x != null ? `-${(sl.winMaeP75_1x * slLev).toFixed(1)}%` : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">수익거래 최대 버팀</span>
                    <span className="text-[#fcd34d] font-bold">
                      {sl.winMaeMax1x != null ? `-${(sl.winMaeMax1x * slLev).toFixed(1)}%` : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">손실거래 평균 역행</span>
                    <span className="text-[#ff7589] font-bold">
                      {sl.lossMaeAvg1x != null ? `-${(sl.lossMaeAvg1x * slLev).toFixed(1)}%` : '-'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Card 3B: Optimal Partial TP % Optimization */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0c111b] p-3.5 space-y-3 xl:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-[12.5px] font-bold text-zinc-100">
                  최적 반익절(%) 목표 시뮬레이션
                </h4>
                <p className="text-[10.5px] text-slate-400 mt-0.5">{tp.summary}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded border border-slate-700 bg-[#080c14] text-[9.5px] font-mono-num text-slate-300">
                  정밀시뮬 {tp.exactCount} · MFE추정 {tp.estimatedCount}
                </span>
                <div className="flex items-center gap-1 bg-[#080c14] border border-slate-800 rounded-md p-0.5">
                  {[3, 5, 10, 20].map((lv) => (
                    <button
                      key={`tp_${lv}`}
                      type="button"
                      onClick={() => {
                        setSlLev(lv);
                        setSelectedSlIdx(null);
                        setSelectedTpIdx(null);
                      }}
                      className={`px-1.5 h-6 rounded text-[10px] font-mono-num font-bold cursor-pointer ${
                        slLev === lv
                          ? 'bg-[#00e68a]/25 text-[#4fffb0] border border-[#00e68a]/50'
                          : 'text-slate-400 border border-transparent hover:text-zinc-200'
                      }`}
                    >
                      {lv}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {tp.candidates.length === 0 ? (
              <div className="rounded-lg border border-slate-800/80 bg-[#080c14] px-3 py-5 text-center text-[11px] text-slate-400">
                반익절 목표 %별 비교에 필요한 MFE/스윕 기록이 아직 없습니다. 앞으로 실행하는 게임·봉판단 거래는 3%~50%/없음까지 모두 자동 정밀 시뮬레이션되어 저장됩니다.
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-slate-800/80 bg-[#080c14] p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>반익 목표 %별 예상 복리 수익률 (막대 클릭으로 상세 확인)</span>
                    <span className="font-mono-num text-[#4fffb0]">
                      분석 {tp.total}건
                      {sl.best?.slLevPct != null && tp.best?.tpLevPct != null
                        ? ` · 추천 손익비 약 ${(tp.best.tpLevPct / sl.best.slLevPct).toFixed(2)}:1`
                        : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-11 gap-1.5 items-end h-28 pt-2">
                    {tp.candidates.map((c, idx) => {
                      const isBest = tp.best && c.tpLevPct === tp.best.tpLevPct;
                      const isSel = activeTpCand?.tpLevPct === c.tpLevPct;
                      const valPos = Math.max(
                        0,
                        Math.min(100, ((c.cumPct - tpMinCum) / tpSpan) * 100),
                      );
                      const top = Math.max(valPos, tpZeroPctPos);
                      const bot = Math.min(valPos, tpZeroPctPos);
                      const height = Math.max(4, top - bot);
                      return (
                        <button
                          key={c.tpLevPct == null ? 'tp_none' : `tp_${c.tpLevPct}`}
                          type="button"
                          onClick={() => setSelectedTpIdx(idx)}
                          title={`반익 ${c.tpLevPct == null ? '없음' : `+${c.tpLevPct}%`} · 복리 ${fmtSigned(c.cumPct, 1)} · 승률 ${c.wr.toFixed(1)}% · 도달 ${c.hitRate.toFixed(0)}%`}
                          className={`group relative h-full flex flex-col justify-end rounded-sm transition-colors cursor-pointer ${
                            isSel ? 'bg-white/6 ring-1 ring-[#00e68a]/65' : 'hover:bg-white/4'
                          }`}
                        >
                          <div
                            className="absolute left-0 right-0 h-px bg-slate-700/70"
                            style={{bottom: `${tpZeroPctPos}%`}}
                          />
                          <div
                            className={`w-full rounded-[2px] ${
                              isBest
                                ? 'bg-gradient-to-t from-[#00b86b] to-[#38bdf8]'
                                : c.cumPct >= 0
                                  ? 'bg-[#38bdf8]/70 group-hover:bg-[#38bdf8]'
                                  : 'bg-[#ff3855]/70 group-hover:bg-[#ff3855]'
                            }`}
                            style={{
                              position: 'absolute',
                              bottom: `${bot}%`,
                              height: `${height}%`,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-11 gap-1.5 text-center text-[9px] font-mono-num">
                    {tp.candidates.map((c, idx) => {
                      const isBest = tp.best && c.tpLevPct === tp.best.tpLevPct;
                      const isSel = activeTpCand?.tpLevPct === c.tpLevPct;
                      return (
                        <button
                          key={c.tpLevPct == null ? 'tplbl_none' : `tplbl_${c.tpLevPct}`}
                          type="button"
                          onClick={() => setSelectedTpIdx(idx)}
                          className={`truncate cursor-pointer ${
                            isBest
                              ? 'text-[#4fffb0] font-extrabold'
                              : isSel
                                ? 'text-zinc-100 font-bold'
                                : 'text-slate-500'
                          }`}
                        >
                          {c.tpLevPct == null ? '없음' : `+${c.tpLevPct}%`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeTpCand && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                        <div className="text-[9.5px] text-slate-400">
                          선택 반익 {activeTpCand.tpLevPct == null ? '(없음)' : `(${slLev}x)`}
                        </div>
                        <div className="text-[12.5px] font-extrabold font-mono-num text-[#4fffb0]">
                          {activeTpCand.tpLevPct == null
                            ? '100% 홀딩'
                            : `+${activeTpCand.tpLevPct}%`}
                        </div>
                        <div className="text-[9px] font-mono-num text-slate-500">
                          {activeTpCand.tp1xPct != null
                            ? `1x +${activeTpCand.tp1xPct.toFixed(2)}%`
                            : '반익 분할 미사용'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                        <div className="text-[9.5px] text-slate-400">예상 복리 / EV</div>
                        <div className={`text-[12.5px] font-extrabold font-mono-num ${toneText(activeTpCand.cumPct)}`}>
                          {fmtSigned(activeTpCand.cumPct, 1)}
                        </div>
                        <div className={`text-[9px] font-mono-num ${toneText(activeTpCand.avgPct)}`}>
                          EV {fmtSigned(activeTpCand.avgPct, 2)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                        <div className="text-[9.5px] text-slate-400">승률 / PF</div>
                        <div className="text-[12.5px] font-extrabold font-mono-num text-zinc-100">
                          {activeTpCand.wr.toFixed(1)}%
                        </div>
                        <div className="text-[9px] font-mono-num text-slate-400">
                          PF {fmtPf(activeTpCand.pf)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#080c14] py-1.5 px-2">
                        <div className="text-[9.5px] text-slate-400">도달률 / MDD</div>
                        <div className="text-[12.5px] font-extrabold font-mono-num text-[#4fffb0]">
                          {activeTpCand.tpLevPct == null
                            ? '-'
                            : `${activeTpCand.hitRate.toFixed(0)}%`}
                        </div>
                        <div className="text-[9px] font-mono-num text-[#ff7589]">
                          MDD -{activeTpCand.mddPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  )}

                  {(tp.winMfeAvg1x != null || tp.lossMfeAvg1x != null) && (
                    <div className="rounded-lg border border-slate-800/80 bg-[#080c14] px-3 py-2 flex flex-col justify-center space-y-1">
                      <div className="text-[10px] font-semibold text-slate-300">
                        실제 최대 수익 도달(MFE) 분포 ({slLev}배 환산 기준)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono-num">
                        <div>
                          <span className="text-slate-500 block text-[9px]">수익 평균 고점</span>
                          <span className="text-[#4fffb0] font-bold">
                            {tp.winMfeAvg1x != null ? `+${(tp.winMfeAvg1x * slLev).toFixed(1)}%` : '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[9px]">수익 중앙(50%)</span>
                          <span className="text-[#4fffb0] font-bold">
                            {tp.winMfeP50_1x != null ? `+${(tp.winMfeP50_1x * slLev).toFixed(1)}%` : '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[9px]">수익 상위(75%)</span>
                          <span className="text-[#fcd34d] font-bold">
                            {tp.winMfeP75_1x != null ? `+${(tp.winMfeP75_1x * slLev).toFixed(1)}%` : '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[9px]">손실 중 최고점</span>
                          <span className="text-[#ff7589] font-bold">
                            {tp.lossMfeAvg1x != null ? `+${(tp.lossMfeAvg1x * slLev).toFixed(1)}%` : '-'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {tp.untrackedCount > 0 && (
              <div className="text-[9.5px] text-slate-500">
                ※ MFE·스윕 정보가 없는 이전 기록 {tp.untrackedCount}건은 왜곡 방지를 위해 제외했습니다.
              </div>
            )}
          </section>

          {/* Card 4: Trend vs Counter-Trend */}
          <section className="rounded-xl border border-slate-800/90 bg-[#0c111b] p-3.5 space-y-3 xl:col-span-2">
            <div>
              <h4 className="text-[12.5px] font-bold text-zinc-100">
                4. 추세매매 vs 역추세매매 (MA200 기준)
              </h4>
              <p className="text-[10.5px] text-slate-400 mt-0.5">{trend.summary}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <StatsColumn
                title="추세추종 (MA200 순방향)"
                accent="emerald"
                stats={trend.follow}
                highlight={trend.verdict === 'follow'}
              />
              <StatsColumn
                title="역추세 (MA200 역방향)"
                accent="rose"
                stats={trend.counter}
                highlight={trend.verdict === 'counter'}
              />
            </div>

            {/* 1H / 4H / 1D × Trend Cross Matrix */}
            {(trend.h1Follow.count > 0 ||
              trend.h1Counter.count > 0 ||
              trend.h4Follow.count > 0 ||
              trend.h4Counter.count > 0 ||
              trend.d1Follow.count > 0 ||
              trend.d1Counter.count > 0) && (
              <div className="rounded-lg border border-slate-800/80 bg-[#080c14] overflow-hidden">
                <div className="px-2.5 py-1.5 border-b border-slate-800/80 text-[10px] font-semibold text-slate-300">
                  타임프레임 × 추세 교차 매트릭스
                </div>
                <table className="w-full text-[10px] font-mono-num">
                  <thead className="text-slate-500 border-b border-slate-800/60">
                    <tr>
                      <th className="py-1 px-2 text-left font-medium">조합</th>
                      <th className="py-1 px-2 text-right font-medium">건수</th>
                      <th className="py-1 px-2 text-right font-medium">승률</th>
                      <th className="py-1 px-2 text-right font-medium">평균</th>
                      <th className="py-1 px-2 text-right font-medium">PF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {[
                      {label: '1H 추세추종', st: trend.h1Follow, c: 'text-[#4fffb0]'},
                      {label: '1H 역추세', st: trend.h1Counter, c: 'text-[#ff7589]'},
                      {label: '4H 추세추종', st: trend.h4Follow, c: 'text-[#4fffb0]'},
                      {label: '4H 역추세', st: trend.h4Counter, c: 'text-[#fcd34d]'},
                      ...(trend.d1Follow.count > 0 || trend.d1Counter.count > 0
                        ? [
                            {label: '1D 추세추종', st: trend.d1Follow, c: 'text-[#4fffb0]'},
                            {label: '1D 역추세', st: trend.d1Counter, c: 'text-[#fcd34d]'},
                          ]
                        : []),
                    ].map(({label, st, c}) => (
                      <tr key={label}>
                        <td className={`py-1.5 px-2 font-semibold ${c}`}>{label}</td>
                        <td className="py-1.5 px-2 text-right text-slate-300">{st.count}</td>
                        <td className="py-1.5 px-2 text-right text-zinc-200">
                          {st.count > 0 ? `${st.wr.toFixed(1)}%` : '-'}
                        </td>
                        <td className={`py-1.5 px-2 text-right font-bold ${toneText(st.count > 0 ? st.avgPct : null)}`}>
                          {st.count > 0 ? fmtSigned(st.avgPct, 2) : '-'}
                        </td>
                        <td className="py-1.5 px-2 text-right text-slate-300">
                          {fmtPf(st.pf)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {trend.untracked > 0 && (
              <div className="text-[9.5px] text-slate-500">
                ※ MA200 진입 기준 값이 없는 이전 기록 {trend.untracked}건은 제외되었습니다.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
