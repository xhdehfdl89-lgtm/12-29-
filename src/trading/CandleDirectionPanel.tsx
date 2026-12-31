import {useMemo, useState} from 'react';
import {
  type DirectionPlan,
  type TradeLike,
  computeDirectionPlan,
  isLiquidatedTrade,
  resolveTradeResult,
} from './skillInsights';

interface CandleSetInfo {
  setNum?: number;
  count?: number;
  target?: number;
  isComplete?: boolean;
  items?: TradeLike[];
}

interface CandleDirectionPanelProps {
  symbol: string;
  modeTfLabel: string;
  allTrades: TradeLike[];
  curSet: CandleSetInfo | null;
  setSize?: number;
  feeRate?: number;
  onApplyPlan?: (plan: DirectionPlan) => void;
  onDownloadReport?: () => void;
}

const fmtSigned = (v: number | null, digits = 2, suffix = '%') => {
  if (v == null || !Number.isFinite(v)) return '-';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}${suffix}`;
};

const fmt1x = (t: TradeLike): number => {
  const lev = Math.max(1, Number(t.usedLev) || 5);
  if (t.rawPct != null && Number.isFinite(Number(t.rawPct))) {
    return Number(t.rawPct);
  }
  return Number.isFinite(Number(t.pct)) ? Number(t.pct) / lev : 0;
};

export function CandleDirectionPanel({
  symbol,
  modeTfLabel,
  allTrades,
  curSet,
  setSize = 10,
  feeRate = 0.05,
  onApplyPlan,
  onDownloadReport,
}: CandleDirectionPanelProps) {
  const [scope, setScope] = useState<'all' | 'set'>('all');
  const [appliedMsg, setAppliedMsg] = useState<string | null>(null);

  const items = curSet?.items || [];
  const cnt = items.length;
  const setNum = curSet?.setNum || 1;
  const target = curSet?.target || setSize;
  const rem = Math.max(0, target - cnt);
  const pctBar = Math.min(100, target > 0 ? (cnt / target) * 100 : 0);

  const activeTrades = scope === 'set' ? items : allTrades;
  const plan = useMemo(
    () => computeDirectionPlan(activeTrades, feeRate),
    [activeTrades, feeRate],
  );

  const recent = useMemo(() => {
    return [...activeTrades]
      .map((it, idx) => ({it, num: idx + 1}))
      .reverse()
      .slice(0, 8);
  }, [activeTrades]);

  const confBadge =
    plan.confidence === 'high'
      ? {
          text: '신뢰도 높음 (30판+)',
          cls: 'border-[#00e68a]/45 bg-[#00e68a]/15 text-[#4fffb0]',
        }
      : plan.confidence === 'mid'
        ? {
            text: '신뢰도 보통 (10~29판)',
            cls: 'border-[#38bdf8]/45 bg-[#38bdf8]/15 text-[#bae6fd]',
          }
        : plan.confidence === 'low'
          ? {
              text: '표본 수집중 (10판 미만)',
              cls: 'border-[#f59e0b]/45 bg-[#f59e0b]/15 text-[#fde68a]',
            }
          : {
              text: '대기중',
              cls: 'border-slate-700 bg-slate-800/60 text-slate-400',
            };

  const handleApply = () => {
    if (!onApplyPlan) return;
    onApplyPlan(plan);
    setAppliedMsg(
      `랜덤게임에 적용됨: ${plan.recLev}x · SL -${plan.slLevPct}% · ${plan.partialRr}R 반익`,
    );
    window.setTimeout(() => setAppliedMsg(null), 2600);
  };

  return (
    <div className="space-y-3 tabular-nums">
      {/* 세트 진행도 */}
      <div className="rounded-xl border border-sky-500/35 bg-[#0b1322] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-sky-300">
              세트 #{setNum}
            </span>
            <span
              className={`rounded px-2 py-0.5 text-[10.5px] font-bold ${
                curSet?.isComplete
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-sky-500/20 text-sky-200'
              }`}
            >
              {curSet?.isComplete ? `${target}판 완료!` : `방향 연습 · ${rem}판 남음`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[11px] font-bold text-slate-300">
              {symbol} · {modeTfLabel} · 1봉 방향
            </span>
            <div className="inline-flex rounded-md border border-slate-700/80 bg-[#070b13] p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                  scope === 'all'
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'text-slate-400 hover:text-zinc-200'
                }`}
              >
                전체 누적 ({allTrades.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('set')}
                className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                  scope === 'set'
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'text-slate-400 hover:text-zinc-200'
                }`}
              >
                현재 세트 ({cnt})
              </button>
            </div>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full ${
              curSet?.isComplete ? 'bg-emerald-400' : 'bg-sky-400'
            }`}
            style={{width: `${pctBar}%`}}
          />
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
          {Array.from({length: target}, (_, i) => {
            const it = items[i];
            const res = it ? resolveTradeResult(it, 'candle', feeRate) : null;
            const liq = !!(res?.liquidated || (it && isLiquidatedTrade(it)));
            const dispPct = it && res ? res.pct : 0;
            const rawMove = it ? fmt1x(it) : 0;
            const isFlat =
              !!it &&
              !liq &&
              !res?.isCandleTrailing &&
              Math.abs(dispPct) <= 1e-9;
            const isWin =
              !!it &&
              !liq &&
              !isFlat &&
              (res?.isCandleTrailing ? res.won : dispPct > 0);
            return (
              <div
                key={i}
                title={
                  it
                    ? `#${i + 1} ${it.side === 'LONG' ? '롱' : '숏'} ${liq ? '강제청산 -100.00%' : res?.isCandleTrailing ? fmtSigned(dispPct) : `${fmtSigned(dispPct)} (수수료 차감 · 순수 ${fmtSigned(rawMove)})`}`
                    : `#${i + 1} 대기`
                }
                className={`h-6 rounded flex items-center justify-center font-mono-num text-[10px] font-bold border ${
                  !it
                    ? 'border-slate-800 bg-[#070b13] text-slate-600'
                    : liq
                      ? 'border-rose-500/70 bg-rose-500/25 text-rose-200'
                      : isFlat
                        ? 'border-slate-600 bg-slate-700/35 text-slate-200'
                        : isWin
                          ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                          : 'border-rose-500/45 bg-rose-500/18 text-rose-200'
                }`}
              >
                {it ? (liq ? '청' : isFlat ? '=' : isWin ? 'O' : 'X') : i + 1}
              </div>
            );
          })}
        </div>
      </div>

      {/* 핵심: 추천 4대 세팅 카드 */}
      <div className="rounded-xl border border-sky-500/30 bg-[#080d18] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-zinc-100">
              내 방향 실력 맞춤 추천 세팅
            </span>
            <span
              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${confBadge.cls}`}
            >
              {confBadge.text}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onDownloadReport && allTrades.length > 0 && (
              <button
                type="button"
                onClick={onDownloadReport}
                className="inline-flex items-center gap-1 rounded-md border border-sky-400/50 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-bold text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer"
                title="Tab 추천 세팅과 전체 봉판단 내역을 HTML 보고서로 다운로드"
              >
                보고서 다운로드
              </button>
            )}
            {onApplyPlan && plan.total >= 3 && (
              <button
                type="button"
                onClick={handleApply}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-400/55 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer"
              >
                랜덤게임(Q)에 이 세팅 적용
              </button>
            )}
          </div>
        </div>

        <div className="text-[11px] leading-relaxed text-slate-300">
          {plan.summary}
        </div>
        {appliedMsg && (
          <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200">
            {appliedMsg}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {/* 1. 추천 레버리지 */}
          <div
            className={`rounded-xl border p-3 ${
              plan.positiveEdge
                ? 'border-amber-400/45 bg-amber-950/15'
                : 'border-slate-700/80 bg-[#0b101b]'
            }`}
          >
            <div className="text-[10.5px] font-semibold text-amber-300">
              적정 레버리지
            </div>
            <div className="mt-1 font-mono-num text-2xl font-black leading-none text-amber-200">
              {plan.recLev}x
            </div>
            <div className="mt-1.5 font-mono-num text-[10px] text-slate-400">
              안정 {plan.safeLev}x · 최대 {plan.maxLev}x
            </div>
          </div>

          {/* 2. 손절 % */}
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/15 p-3">
            <div className="text-[10.5px] font-semibold text-rose-300">
              손절 (SL)
            </div>
            <div className="mt-1 font-mono-num text-2xl font-black leading-none text-rose-200">
              -{plan.sl1xPct.toFixed(2)}%
            </div>
            <div className="mt-1.5 font-mono-num text-[10px] text-rose-300/80">
              {plan.recLev}x 기준 -{plan.slLevPct.toFixed(1)}%
            </div>
          </div>

          {/* 3. 반익절 % */}
          <div className="rounded-xl border border-sky-500/40 bg-sky-950/15 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] font-semibold text-sky-300">
                1차 반익절
              </span>
              <span className="font-mono-num text-[9.5px] font-bold text-sky-200">
                {plan.partialRr}R
              </span>
            </div>
            <div className="mt-1 font-mono-num text-2xl font-black leading-none text-sky-200">
              +{plan.partial1xPct.toFixed(2)}%
            </div>
            <div className="mt-1.5 font-mono-num text-[10px] text-sky-300/80">
              {plan.recLev}x 기준 +{plan.partialLevPct.toFixed(1)}%
            </div>
          </div>

          {/* 4. 최종 익절 % */}
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/15 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] font-semibold text-emerald-300">
                최종 익절 (TP)
              </span>
              <span className="font-mono-num text-[9.5px] font-bold text-emerald-200">
                {plan.tpRr}R
              </span>
            </div>
            <div className="mt-1 font-mono-num text-2xl font-black leading-none text-emerald-200">
              +{plan.tp1xPct.toFixed(2)}%
            </div>
            <div className="mt-1.5 font-mono-num text-[10px] text-emerald-300/80">
              {plan.recLev}x 기준 +{plan.tpLevPct.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* 기대 성과 스트립 */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1 text-[10px]">
          <div className="rounded-lg border border-slate-800 bg-[#0b101b] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400">손익분기</span>
            <span className="font-mono-num font-bold text-zinc-200">
              {plan.breakEvenWr.toFixed(1)}%
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0b101b] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400">1x 기대값</span>
            <span
              className={`font-mono-num font-bold ${
                plan.planExp1x > 0
                  ? 'text-[#00e68a]'
                  : plan.planExp1x < 0
                    ? 'text-[#ff3855]'
                    : 'text-zinc-300'
              }`}
            >
              {plan.total >= 3 ? fmtSigned(plan.planExp1x, 2) : '-'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0b101b] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400">손익비 PF</span>
            <span className="font-mono-num font-bold text-zinc-200">
              {plan.total >= 3 && plan.planPf != null
                ? plan.planPf >= 99
                  ? '∞'
                  : plan.planPf.toFixed(2)
                : '-'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0b101b] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400">예상 복리</span>
            <span
              className={`font-mono-num font-bold ${
                plan.planCumAtRecLev >= 0
                  ? 'text-[#00e68a]'
                  : 'text-[#ff3855]'
              }`}
            >
              {plan.total >= 3 ? fmtSigned(plan.planCumAtRecLev, 1) : '-'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0b101b] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-slate-400">예상 MDD</span>
            <span className="font-mono-num font-bold text-rose-300">
              {plan.total >= 3 ? `-${plan.planMddAtRecLev.toFixed(1)}%` : '-'}
            </span>
          </div>
        </div>
      </div>

      {/* 순수 방향 성적 요약 */}
      {plan.total === 0 ? (
        <div className="py-6 text-center text-xs leading-relaxed text-slate-400 rounded-xl border border-dashed border-slate-800 bg-[#090d16]">
          아직 기록이 없습니다.
          <br />
          <strong className="text-sky-300">↑ (롱) / ↓ (숏)</strong> 키로 다음
          캔들의 방향만 맞혀보세요.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl border border-slate-800 bg-[#0b101b] p-3">
              <div className="text-[10.5px] font-semibold text-slate-400">
                방향 적중률 (수수료 차감)
              </div>
              <div
                className={`mt-1 font-mono-num text-xl font-black leading-none ${
                  plan.wr >= 55
                    ? 'text-emerald-300'
                    : plan.wr >= 50
                      ? 'text-sky-300'
                      : 'text-rose-300'
                }`}
              >
                {plan.wr.toFixed(1)}%
              </div>
              <div className="mt-1 font-mono-num text-[10.5px] text-slate-400">
                {plan.wins}승 {plan.losses}패
                {plan.streak.count >= 2 && (
                  <span
                    className={`ml-1 font-bold ${
                      plan.streak.type === 'win'
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    · {plan.streak.count}연{plan.streak.type === 'win' ? '승' : '패'}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b101b] p-3">
              <div className="text-[10.5px] font-semibold text-slate-400">
                평균 수익률 (1x · 수수료 차감)
              </div>
              <div
                className={`mt-1 font-mono-num text-xl font-black leading-none ${
                  plan.avg1x >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {fmtSigned(plan.avg1x, 2)}
              </div>
              <div className="mt-1 font-mono-num text-[10.5px] text-slate-400">
                승 {fmtSigned(plan.avgWin1x, 2)} / 패{' '}
                {fmtSigned(plan.avgLoss1x, 2)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b101b] p-3">
              <div className="text-[10.5px] font-semibold text-slate-400">
                수익봉 최대 역행 (MAE)
              </div>
              <div className="mt-1 font-mono-num text-xl font-black leading-none text-rose-200">
                {plan.winMaeP75_1x != null
                  ? `-${plan.winMaeP75_1x.toFixed(2)}%`
                  : '-'}
              </div>
              <div className="mt-1 font-mono-num text-[10.5px] text-slate-400">
                상위 75% (중앙{' '}
                {plan.winMaeP50_1x != null
                  ? `-${plan.winMaeP50_1x.toFixed(2)}%`
                  : '-'}
                )
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b101b] p-3">
              <div className="text-[10.5px] font-semibold text-slate-400">
                수익봉 최대 도달 (MFE)
              </div>
              <div className="mt-1 font-mono-num text-xl font-black leading-none text-emerald-200">
                {plan.winMfeP50_1x != null
                  ? `+${plan.winMfeP50_1x.toFixed(2)}%`
                  : '-'}
              </div>
              <div className="mt-1 font-mono-num text-[10.5px] text-slate-400">
                중앙값 (상위 75%{' '}
                {plan.winMfeP75_1x != null
                  ? `+${plan.winMfeP75_1x.toFixed(2)}%`
                  : '-'}
                )
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#090d16] p-2.5 space-y-1.5">
            <div className="text-[11px] font-bold text-slate-300 px-1">
              최근 방향 판정 ({scope === 'set' ? `세트 #${setNum}` : '전체'})
            </div>
            <div className="space-y-1">
              {recent.map(({it, num}) => {
                const isL = it.side === 'LONG';
                const res = resolveTradeResult(it, 'candle', feeRate);
                const liq = res.liquidated || isLiquidatedTrade(it);
                const dispPct = res.pct;
                const isFlat =
                  !liq && !res.isCandleTrailing && Math.abs(dispPct) <= 1e-9;
                const isWin =
                  !liq &&
                  !isFlat &&
                  (res.isCandleTrailing ? res.won : dispPct > 0);
                const mae =
                  it.maePct != null && Number.isFinite(Number(it.maePct))
                    ? Number(it.maePct)
                    : null;
                const mfe =
                  it.mfePct != null && Number.isFinite(Number(it.mfePct))
                    ? Number(it.mfePct)
                    : null;
                const badgeText = liq
                  ? '강제청산'
                  : res.isCandleTrailing
                    ? it.reason || (isWin ? '트레일 익절' : '손절')
                    : isFlat
                      ? '보합'
                      : isWin
                        ? '적중'
                        : '빗나감';
                return (
                  <div
                    key={it.id || num}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0c1220] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num text-slate-500 w-7">
                        #{num}
                      </span>
                      <span
                        className={`font-bold ${
                          isL ? 'text-sky-400' : 'text-amber-400'
                        }`}
                      >
                        {isL ? '▲ 롱' : '▼ 숏'}
                      </span>
                      <span className="font-semibold text-zinc-200 truncate">
                        {it.symbol || symbol}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded truncate max-w-[120px] ${
                          liq
                            ? 'bg-rose-500/25 text-rose-200'
                            : isFlat
                              ? 'bg-slate-700/40 text-slate-300'
                              : isWin
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {badgeText}
                      </span>
                      {(mae != null || mfe != null) && (
                        <span className="hidden sm:inline font-mono-num text-[10px] text-slate-400 truncate">
                          {mae != null ? `역행 -${mae.toFixed(2)}%` : ''}
                          {mae != null && mfe != null ? ' · ' : ''}
                          {mfe != null ? `고점 +${mfe.toFixed(2)}%` : ''}
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-mono-num font-black shrink-0 ${
                        isFlat
                          ? 'text-slate-300'
                          : isWin
                            ? 'text-[#00e68a]'
                            : 'text-[#ff3855]'
                      }`}
                    >
                      {fmtSigned(liq ? -100 : dispPct, 2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      <div className="text-center text-[10.5px] text-slate-500">
        ↑(롱) / ↓(숏): 다음 봉 방향 판정 · W: 다음 차트 · Space: 즉시 결과 · Tab:
        분석 창 토글
      </div>
    </div>
  );
}
