import {useEffect, useRef, useState} from 'react';
import {Flame, Shield, ShieldAlert, Swords, Trophy, Volume2, VolumeX, X} from 'lucide-react';
import {
  CELEBRATION_EVENT,
  type MatchCelebrationPayload,
} from './addictionEngine';
import {
  isSfxMuted,
  playDemoteSound,
  playLossSound,
  playLpTick,
  playPromoFanfare,
  playStreakSound,
  playWinSound,
  toggleSfxMuted,
} from './gameSounds';
import {getApexTargetInfo, getEmblemByIndex} from './rankStore';
import {RankCrest} from './RankBadge';
import {
  SINGLE_SCOREBOARD_EVENT,
  type SingleTradeScoreboardPayload,
} from './SingleTradeScoreboard';

export const CELEBRATION_VISIBLE_EVENT = 'trading-celebration-visible';

declare global {
  interface Window {
    __matchCelebrationOpen?: boolean;
  }
}

function broadcastCelebrationVisible(open: boolean): void {
  if (typeof window === 'undefined') return;
  window.__matchCelebrationOpen = open;
  try {
    window.dispatchEvent(new CustomEvent(CELEBRATION_VISIBLE_EVENT, {detail: open}));
  } catch {
    // ignore
  }
}

/**
 * Unified large left-docked post-match HUD:
 * - Clean Rank Crest (no corner grade badge) + Verdict + HUGE rolling LP counter
 * - Prominent concise Remaining Rounds ("몇 판 남았는지") box (no "승급 N LP 남음")
 * - Compact Tier name + Percentage row
 * - Merged Money Scoreboard cleanly docked underneath
 * Stays open until the user presses Space, an Arrow key, Escape, or Close (X).
 */
export function MatchResultCelebration() {
  const [payload, setPayload] = useState<MatchCelebrationPayload | null>(null);
  const [displayLp, setDisplayLp] = useState(0);
  const [sbPayload, setSbPayload] = useState<SingleTradeScoreboardPayload | null>(() =>
    typeof window !== 'undefined' ? (window.__singleTradeScoreboardPayload ?? null) : null,
  );
  const [muted, setMuted] = useState(() => isSfxMuted());
  const rafRef = useRef<number | null>(null);
  const openedAtRef = useRef<number>(0);

  useEffect(() => {
    const onSb = (e: Event) => {
      const next = (e as CustomEvent<SingleTradeScoreboardPayload | null>).detail ?? null;
      setSbPayload(next);
    };
    window.addEventListener(SINGLE_SCOREBOARD_EVENT, onSb);
    return () => window.removeEventListener(SINGLE_SCOREBOARD_EVENT, onSb);
  }, []);

  useEffect(() => {
    broadcastCelebrationVisible(!!payload);
    return () => {
      broadcastCelebrationVisible(false);
    };
  }, [payload]);

  useEffect(() => {
    const cancelAnim = () => {
      if (rafRef.current != null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const onCelebrate = (e: Event) => {
      const detail = (e as CustomEvent<MatchCelebrationPayload>).detail;
      if (!detail) return;
      cancelAnim();
      openedAtRef.current = performance.now();
      setPayload(detail);
      setDisplayLp(detail.prevLp);

      if (detail.event === 'promoted' || detail.event === 'revenge') {
        playPromoFanfare();
      } else if (detail.event === 'demoted' || detail.event === 'promo_fail') {
        playDemoteSound();
      } else if (detail.event === 'promo_start') {
        playPromoFanfare();
      } else if (detail.streak >= 2 && detail.pct >= 0 && !detail.liquidated) {
        playStreakSound(detail.streak);
      } else if (!detail.liquidated && detail.pct >= 0) {
        playWinSound(detail.grade);
      } else {
        playLossSound(detail.liquidated);
      }

      const fromLp = detail.prevLp;
      const toLp = detail.newLp;
      const diff = toLp - fromLp;
      if (detail.event !== 'ignored' && diff !== 0) {
        const start = performance.now();
        const dur = 920;
        let lastTick = 0;
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / dur);
          const eased = 1 - Math.pow(1 - t, 3);
          const cur = Math.round(fromLp + diff * eased);
          setDisplayLp(cur);
          if (now - lastTick > 105 && t < 0.95) {
            lastTick = now;
            playLpTick(diff > 0);
          }
          if (t < 1) {
            rafRef.current = window.requestAnimationFrame(tick);
          } else {
            setDisplayLp(toLp);
            rafRef.current = null;
          }
        };
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        setDisplayLp(toLp);
      }
    };

    window.addEventListener(CELEBRATION_EVENT, onCelebrate as EventListener);
    return () => {
      cancelAnim();
      window.removeEventListener(CELEBRATION_EVENT, onCelebrate as EventListener);
    };
  }, []);

  useEffect(() => {
    if (!payload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.repeat || performance.now() - openedAtRef.current < 160) return;

      const isNavOrSpace =
        e.key === ' ' ||
        e.code === 'Space' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'Escape';

      if (isNavOrSpace) {
        if (sbPayload?.key) {
          window.dispatchEvent(
            new CustomEvent('trading-single-scoreboard-dismiss', {detail: sbPayload.key}),
          );
        }
        setPayload(null);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [payload, sbPayload]);

  if (!payload) return null;

  const emblem = getEmblemByIndex(payload.emblemIdx);
  const isWin = !payload.liquidated && payload.pct >= 0;
  const isMajor =
    payload.event === 'promoted' ||
    payload.event === 'promo_start' ||
    payload.event === 'revenge';
  const isNeg = payload.event === 'demoted' || payload.event === 'promo_fail' || payload.liquidated || !isWin;

  const lpInfo = getApexTargetInfo(payload.emblemIdx, displayLp);

  const winKillLabel =
    payload.streak >= 7
      ? '전설의 출현!'
      : payload.streak >= 5
        ? '펜타 킬!'
        : payload.streak === 4
          ? '쿼드라 킬!'
          : payload.streak === 3
            ? '트리플 킬!'
            : payload.streak === 2
              ? '더블 킬!'
              : '솔로 킬!';

  const headline =
    payload.event === 'promoted'
      ? `${payload.emblemName} 승급!`
      : payload.event === 'promo_start'
        ? `${payload.promoTargetName || '상위 티어'} 승급전!`
        : payload.event === 'promo_win'
          ? '승급전 승리!'
          : payload.event === 'promo_loss'
            ? '승급전 패배'
            : payload.event === 'promo_fail'
              ? '승급전 실패 (80 LP)'
              : payload.event === 'revenge'
                ? `복수 킬! +${payload.revengeBonusLp || 12} LP`
                : payload.event === 'demoted'
                  ? `${payload.emblemName} 강등`
                  : payload.event === 'shielded'
                    ? '강등 방어 성공!'
                    : isWin
                      ? winKillLabel
                      : payload.liquidated
                        ? '강제 청산!'
                        : '패배';

  const inPromo =
    payload.event === 'promo_start' ||
    payload.event === 'promo_win' ||
    payload.event === 'promo_loss';
  const promoArr = payload.promoResults || [];
  const promoRem = Math.max(0, 3 - promoArr.length);

  const setSize = payload.setSize || 10;
  const setDone = payload.setDone ?? 0;
  const setRem = setDone >= setSize ? 0 : Math.max(0, setSize - setDone);
  const dangerZeroLp =
    payload.event !== 'ignored' && payload.emblemIdx > 0 && payload.newLp === 0;

  const pctStr = payload.liquidated
    ? '-100.0%'
    : `${payload.pct >= 0 ? '+' : ''}${payload.pct.toFixed(1)}%`;
  const setCumPct = Number.isFinite(Number(payload.setCumPct))
    ? Number(payload.setCumPct)
    : payload.liquidated
      ? -100
      : payload.pct;
  const cumPctStr = `${setCumPct >= 0 ? '+' : ''}${setCumPct.toFixed(1)}%`;

  const cardBorder = isMajor
    ? '#fde047'
    : isWin
      ? 'rgba(0,230,138,0.68)'
      : 'rgba(255,56,85,0.75)';
  const cardGlow = isMajor
    ? 'rgba(250,204,21,0.52)'
    : isWin
      ? 'rgba(0,230,138,0.34)'
      : 'rgba(255,56,85,0.44)';

  const sbIsLong = sbPayload?.side === 'LONG';
  const sbSideTxt = sbPayload
    ? sbPayload.isDirOnly
      ? sbIsLong
        ? '▲ 롱 1x'
        : '▼ 숏 1x'
      : `${sbIsLong ? '▲ 롱' : '▼ 숏'} ${sbPayload.lev}x`
    : '';
  const sbWonCol = sbPayload?.heroWonTxt.startsWith('+')
    ? 'text-[#9effd3]'
    : sbPayload?.heroWonTxt.startsWith('-') || sbPayload?.heroWonTxt.startsWith('청산')
      ? 'text-[#ffadb9]'
      : 'text-slate-300';

  return (
    <div className="pointer-events-none fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/48 backdrop-blur-[2px]">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto relative w-[640px] max-w-[calc(100vw-2rem)] max-h-[92vh] overflow-y-auto rounded-3xl border-2 bg-[#070b14]/96 backdrop-blur-md"
        style={{
          borderColor: cardBorder,
          boxShadow: `0 0 88px -6px ${cardGlow}, 0 32px 84px rgba(0,0,0,0.92)`,
        }}
      >
        <div className="p-7 pb-5">
          {/* Top utility icons */}
          <div className="absolute top-4 right-4 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted(toggleSfxMuted())}
              title={muted ? '효과음 켜기' : '효과음 끄기'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4.5 h-4.5" /> : <Volume2 className="w-4.5 h-4.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (sbPayload?.key) {
                  window.dispatchEvent(
                    new CustomEvent('trading-single-scoreboard-dismiss', {detail: sbPayload.key}),
                  );
                }
                setPayload(null);
              }}
              aria-label="결과 알림 닫기"
              title="닫기 (Space / 방향키)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Row 1: Clean Crest + Headline + BIG Rolling LP */}
          <div className="flex items-center gap-6 pr-12">
            <div className="shrink-0 flex items-center justify-center">
              <RankCrest emblem={emblem} size={160} glow showDivision />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex items-center gap-2.5">
                {isMajor && <Trophy className="w-7 h-7 text-[#fef08a] shrink-0" />}
                {payload.event === 'revenge' && (
                  <Swords className="w-7 h-7 text-[#00e68a] shrink-0" />
                )}
                {payload.event === 'shielded' && (
                  <Shield className="w-7 h-7 text-sky-300 shrink-0" />
                )}
                <span
                  className={`text-[36px] leading-none font-black tracking-[-0.03em] truncate ${
                    isMajor ? 'text-[#fef08a]' : isNeg ? 'text-rose-200' : 'text-white'
                  }`}
                >
                  {headline}
                </span>
              </div>

              {/* BIG Animated Rolling LP Counter right under Win/Loss */}
              {payload.event !== 'ignored' ? (
                <div className="flex flex-wrap items-baseline gap-3 font-mono-num">
                  <span className="text-[54px] leading-none font-black tracking-[-0.03em] text-white">
                    {displayLp}
                    {lpInfo.targetLp ? (
                      <span className="text-[24px] font-bold text-slate-400">
                        /{lpInfo.targetLp}
                      </span>
                    ) : null}
                    <span className="ml-1.5 text-[20px] font-extrabold text-slate-300">LP</span>
                  </span>
                  <span
                    className={`rounded-xl border px-3 py-1.5 text-[18px] font-black leading-none ${
                      payload.lpDelta >= 0
                        ? 'border-emerald-400/45 bg-emerald-500/18 text-[#00e68a]'
                        : 'border-rose-400/45 bg-rose-500/18 text-[#ff3855]'
                    }`}
                  >
                    {payload.lpDelta >= 0 ? `▲ +${payload.lpDelta}` : `▼ ${payload.lpDelta}`}
                  </span>
                </div>
              ) : (
                <div className="text-[17px] font-bold text-amber-200">
                  {payload.lev}x · 누적 레벨 횟수만 반영
                </div>
              )}

              {payload.streak >= 2 && isWin && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/18 px-3 py-1 text-[14px] font-bold text-amber-200">
                  <Flame className="w-4 h-4" />
                  {payload.streak}연승 중!
                </div>
              )}
            </div>
          </div>

          {/* Row 2 (Prominent): Clean Remaining Rounds ONLY ("몇 회 남았는지") */}
          <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-white/[0.1] bg-[#0a101b] px-5 py-3.5">
            <div className="flex items-center gap-2.5 font-mono-num text-[28px] leading-none font-black tracking-[-0.02em] text-sky-200">
              {inPromo ? (
                <span className="text-amber-200">승급전 {promoRem}회 남음</span>
              ) : payload.mode === 'failReview' ? (
                <span>오답 복습 진행중</span>
              ) : setRem === 0 ? (
                <span className="text-[#00e68a]">{setSize}회 완료!</span>
              ) : (
                <span>{setRem}회 남음</span>
              )}
            </div>

            {inPromo ? (
              <span className="inline-flex items-center gap-2">
                {[0, 1, 2].map((i) => {
                  const r = promoArr[i];
                  return (
                    <span
                      key={i}
                      className={`inline-block h-4 w-4 rounded-full border ${
                        r === 1
                          ? 'border-emerald-300 bg-[#00e68a]'
                          : r === 0
                            ? 'border-rose-300 bg-[#ff3855]'
                            : 'border-white/30 bg-white/10'
                      }`}
                    />
                  );
                })}
              </span>
            ) : dangerZeroLp ? (
              <span
                className={`inline-flex items-center gap-1.5 font-mono-num text-[15px] font-black ${
                  payload.demotionShield ? 'text-sky-200' : 'text-rose-300'
                }`}
              >
                <ShieldAlert className="w-4.5 h-4.5" />
                {payload.demotionShield ? '강등 방어 1회' : '마지막 기회!'}
              </span>
            ) : payload.mode !== 'failReview' ? (
              <span className="font-mono-num text-[17px] font-bold text-slate-400">
                {setDone} / {setSize}
              </span>
            ) : null}
          </div>

          {/* Row 3 (Compact): Small Tier Name + 누적 수익률 + 이번 매매 수익률 */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[13.5px] font-semibold">
            <span style={{color: emblem.accentSoft}}>{emblem.name}</span>
            <div className="flex items-center gap-3 font-mono-num">
              <span className="inline-flex items-center gap-1.5">
                <span className="text-slate-400 font-sans">누적 수익률</span>
                <span
                  className={`font-black ${
                    setCumPct >= 0 ? 'text-[#f0b44c]' : 'text-[#ff7589]'
                  }`}
                >
                  {cumPctStr}
                </span>
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="text-slate-400 font-sans">이번 매매 수익률</span>
                <span
                  className={`font-black ${
                    payload.liquidated || payload.pct < 0 ? 'text-[#ff3855]' : 'text-[#00e68a]'
                  }`}
                >
                  {pctStr}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Attached Bottom Panel: Merged Money Scoreboard */}
        {sbPayload && (
          <div className="border-t border-white/[0.12] bg-[#050810]/95 px-7 py-4.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[14px]">
              <span
                className={`font-mono-num font-bold ${
                  sbIsLong ? 'text-[#38bdf8]' : 'text-[#fb923c]'
                }`}
              >
                {sbSideTxt}
              </span>
              {sbPayload.badgeTxt && (
                <span className="font-semibold text-slate-300 truncate">
                  {sbPayload.badgeTxt}
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <span
                  className="font-mono-num text-[44px] font-black leading-none tracking-[-0.04em] truncate"
                  style={{color: sbPayload.accent || '#4fffb0'}}
                >
                  {sbPayload.heroMain}
                </span>
                {sbPayload.heroPctTxt && (
                  <span className="font-mono-num text-[17px] font-bold text-[#facc15] shrink-0">
                    {sbPayload.heroPctTxt}
                  </span>
                )}
              </div>
              {sbPayload.heroWonTxt && (
                <span className={`font-mono-num text-[18px] font-black shrink-0 ${sbWonCol}`}>
                  {sbPayload.heroWonTxt}
                </span>
              )}
            </div>

            {sbPayload.rows.length > 0 && (
              <div className="border-t border-white/[0.08] pt-2.5 space-y-1.5">
                {sbPayload.rows.map((rw, idx) => (
                  <div
                    key={`${rw.label}-${idx}`}
                    className="flex items-center justify-between gap-2 text-[14.5px] leading-tight"
                  >
                    <span className="font-medium text-slate-300 truncate">{rw.label}</span>
                    <span
                      className="font-mono-num font-bold shrink-0"
                      style={{color: rw.col || '#e2e8f0'}}
                    >
                      {rw.valTxt}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-1 text-center text-[12px] font-medium text-slate-500">
              스페이스바 또는 방향키를 누르면 닫힙니다
            </div>
          </div>
        )}

        {!sbPayload && (
          <div className="border-t border-white/[0.08] bg-[#050810]/85 px-7 py-3 text-center text-[12px] font-medium text-slate-500">
            스페이스바 또는 방향키를 누르면 닫힙니다
          </div>
        )}
      </div>
    </div>
  );
}
