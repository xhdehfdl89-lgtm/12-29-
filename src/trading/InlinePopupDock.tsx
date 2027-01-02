import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Copy,
  Flame,
  Music,
  PanelRight,
  Play,
  Shield,
  ShieldAlert,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CELEBRATION_EVENT,
  type MatchCelebrationPayload,
} from './addictionEngine';
import {
  RANK_UPDATE_EVENT,
  getEmblemByIndex,
  getLevelFromPromotions,
  useRankProgress,
} from './rankStore';
import {RankCrest} from './RankBadge';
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
import {
  SINGLE_SCOREBOARD_EVENT,
  type SingleTradeScoreboardPayload,
} from './SingleTradeScoreboard';
import {
  BGM_SYNC_EVENT,
  isBgmMuted,
  setBgmGameState,
  toggleBgmMuted,
  unlockBgmOnGesture,
} from './gameBgm';
import {CELEBRATION_VISIBLE_EVENT} from './MatchResultCelebration';
import {
  RPS_SET_SIZE_OPTIONS,
  type RpsMatchSummary,
  type RpsMode,
  computeRpsMatch,
  useRpsSetSize,
} from './RpsMatchModal';
import {
  BANKROLL_SET_SIZE,
  INITIAL_BANKROLL,
  computeFilteredCumBankroll,
  computeSetStakeCurve,
  fmtPctSigned,
  fmtWon,
  fmtWonCompact,
  fmtWonCompactSigned,
} from './bankrollStore';
import {StakeStepLadder, useSetBoardContext} from './BankrollStrip';
import {type ReportContext} from './reportExporter';
import {buildAiPromptText} from './aiPromptBuilder';
import {resolveTradeResult, type TradeLike} from './skillInsights';

export interface InlinePopupDockProps {
  gameTrades: TradeLike[];
  reportCtx: ReportContext;
  onStartNextGame: () => void;
  onCopied?: (msg: string) => void;
  manualRpsTrigger?: {mode: RpsMode; seq: number} | null;
  onOpenLevelTab?: () => void;
  onRpsOpenChange?: (open: boolean) => void;
  onRpsResultOpened?: (info: {mode: RpsMode; matchNum: number}) => void;
  suppressed?: boolean;
  setTradesCount?: number;
  isGameMode?: boolean;
  onToggleMenuPanel?: () => void;
  menuPanelOpen?: boolean;
}

interface LpDeltaAnim {
  seq: number;
  delta: number;
  label: string;
  tone: 'pos' | 'neg' | 'promo' | 'neutral';
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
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

function readCumBalSnapshot(modeScope: 'game' | 'review' = 'game'): number {
  try {
    const key = modeScope === 'review' ? 'trading_cum_bankroll_review_v1' : 'trading_cum_bankroll_v1';
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as {bal?: number};
      if (typeof parsed.bal === 'number' && Number.isFinite(parsed.bal)) {
        return parsed.bal;
      }
    }
  } catch {
    // ignore
  }
  return INITIAL_BANKROLL;
}

export function InlinePopupDock({
  gameTrades,
  reportCtx,
  onStartNextGame,
  onCopied,
  manualRpsTrigger,
  onOpenLevelTab,
  onRpsOpenChange,
  onRpsResultOpened,
  suppressed = false,
  isGameMode = false,
  onToggleMenuPanel,
  menuPanelOpen = false,
}: InlinePopupDockProps) {
  const setBoard = useSetBoardContext();
  const [slotHoverIdx, setSlotHoverIdx] = useState<number | null>(null);
  const rankProgress = useRankProgress();
  const track = rankProgress.game;
  const [rpsSetSize, updateRpsSetSize] = useRpsSetSize();
  const [muted, setMuted] = useState(() => isSfxMuted());
  const [bgmMuted, setBgmMutedState] = useState(() => isBgmMuted());
  const [bgmAmbient, setBgmAmbient] = useState(false);

  const [celPayload, setCelPayload] = useState<MatchCelebrationPayload | null>(null);
  const [celDismissedId, setCelDismissedId] = useState<number | null>(null);
  const [displayLp, setDisplayLp] = useState<number>(() => track.lp);
  const [lpDeltaAnim, setLpDeltaAnim] = useState<LpDeltaAnim | null>(null);
  const [animPulseSeq, setAnimPulseSeq] = useState(0);

  const [sbPayload, setSbPayload] = useState<SingleTradeScoreboardPayload | null>(() =>
    typeof window !== 'undefined' ? (window.__singleTradeScoreboardPayload ?? null) : null,
  );
  const [sbDismissedKey, setSbDismissedKey] = useState<string | null>(null);

  const [rpsSummary, setRpsSummary] = useState<RpsMatchSummary | null>(null);
  const [rpsCopied, setRpsCopied] = useState(false);

  const rafRef = useRef<number | null>(null);
  const prevLpRef = useRef<number>(track.lp);
  const prevTierRef = useRef<number>(track.emblemTierIdx);
  const prevGameLenRef = useRef<number | null>(null);
  const lastTriggerSeqRef = useRef<number>(0);
  const rpsOpenedAtRef = useRef<number>(0);
  const notifiedRpsRef = useRef<RpsMatchSummary | null>(null);
  const animSeqRef = useRef<number>(0);
  const lastCelAtRef = useRef<number>(0);
  const deltaTimerRef = useRef<number | null>(null);

  const nextGameRef = useRef(onStartNextGame);
  const onRpsOpenChangeRef = useRef(onRpsOpenChange);
  const onRpsResultOpenedRef = useRef(onRpsResultOpened);
  nextGameRef.current = onStartNextGame;
  onRpsOpenChangeRef.current = onRpsOpenChange;
  onRpsResultOpenedRef.current = onRpsResultOpened;

  const animateLp = (fromLp: number, toLp: number, playTicks: boolean) => {
    if (rafRef.current != null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const diff = toLp - fromLp;
    if (diff === 0) {
      setDisplayLp(toLp);
      return;
    }
    setDisplayLp(fromLp);
    const start = performance.now();
    const dur = 680;
    let lastTick = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayLp(Math.round(fromLp + diff * eased));
      if (playTicks && now - lastTick > 110 && t < 0.94) {
        lastTick = now;
        playLpTick(diff > 0);
      }
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        setDisplayLp(toLp);
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(step);
  };

  const triggerDeltaPop = (delta: number, label: string, tone: LpDeltaAnim['tone']) => {
    animSeqRef.current += 1;
    const seq = animSeqRef.current;
    setLpDeltaAnim({seq, delta, label, tone});
    setAnimPulseSeq(seq);
    if (deltaTimerRef.current != null) window.clearTimeout(deltaTimerRef.current);
    deltaTimerRef.current = window.setTimeout(() => {
      setLpDeltaAnim((cur) => (cur?.seq === seq ? null : cur));
    }, 3600);
  };

  // Never lock chart keyboard shortcuts permanently; only mark celebration visible when set summary is open
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__matchCelebrationOpen = false;
    try {
      window.dispatchEvent(new CustomEvent(CELEBRATION_VISIBLE_EVENT, {detail: false}));
    } catch {
      // ignore
    }
  }, []);

  // Drive adaptive cinematic BGM (restored here since HeaderRankCluster is no longer mounted)
  useEffect(() => {
    const tension = track.promoSeries ? 2 : track.winStreak >= 3 ? 1 : 0;
    setBgmGameState(isGameMode || bgmAmbient, tension);
  }, [isGameMode, bgmAmbient, track.promoSeries, track.winStreak]);

  useEffect(() => {
    const unlock = () => unlockBgmOnGesture();
    const onBgmSync = () => setBgmMutedState(isBgmMuted());
    window.addEventListener('pointerdown', unlock, {passive: true});
    window.addEventListener('keydown', unlock, {passive: true});
    window.addEventListener('click', unlock, {passive: true});
    window.addEventListener(BGM_SYNC_EVENT, onBgmSync);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener(BGM_SYNC_EVENT, onBgmSync);
      setBgmGameState(false, 0);
    };
  }, []);

  // Listen to single trade live scoreboard updates
  useEffect(() => {
    const onSb = (e: Event) => {
      const next = (e as CustomEvent<SingleTradeScoreboardPayload | null>).detail ?? null;
      setSbPayload(next);
      if (!next) {
        setSbDismissedKey(null);
      }
    };
    const onDismiss = (e: Event) => {
      const k = (e as CustomEvent<string | null>).detail;
      if (k) setSbDismissedKey(k);
    };
    window.addEventListener(SINGLE_SCOREBOARD_EVENT, onSb);
    window.addEventListener('trading-single-scoreboard-dismiss', onDismiss);
    return () => {
      window.removeEventListener(SINGLE_SCOREBOARD_EVENT, onSb);
      window.removeEventListener('trading-single-scoreboard-dismiss', onDismiss);
    };
  }, []);

  // Listen to trade finish celebration events (drives LP roll + pop + SFX inline!)
  useEffect(() => {
    const onCel = (e: Event) => {
      const detail = (e as CustomEvent<MatchCelebrationPayload>).detail;
      if (!detail) return;
      lastCelAtRef.current = Date.now();
      setCelPayload(detail);
      setCelDismissedId(null);

      if (detail.event === 'promoted' || detail.event === 'revenge' || detail.event === 'promo_start') {
        playPromoFanfare();
      } else if (detail.event === 'demoted' || detail.event === 'promo_fail') {
        playDemoteSound();
      } else if (detail.streak >= 2 && detail.pct >= 0 && !detail.liquidated) {
        playStreakSound(detail.streak);
      } else if (!detail.liquidated && detail.pct >= 0) {
        playWinSound(detail.grade);
      } else {
        playLossSound(detail.liquidated);
      }

      if (detail.event !== 'ignored') {
        animateLp(detail.prevLp, detail.newLp, detail.prevLp !== detail.newLp);
        const isPromo =
          detail.event === 'promoted' || detail.event === 'promo_start' || detail.event === 'revenge';
        const isNeg = detail.lpDelta < 0 || detail.event === 'demoted' || detail.event === 'promo_fail';
        const label =
          detail.event === 'promoted'
            ? `승급! ${detail.lpDelta >= 0 ? `+${detail.lpDelta}` : detail.lpDelta} LP`
            : detail.event === 'promo_start'
              ? '승급전 진입!'
              : detail.event === 'shielded'
                ? '강등 방어!'
                : detail.event === 'demoted'
                  ? `강등 ${detail.lpDelta} LP`
                  : detail.event === 'revenge'
                    ? `복수 +${detail.revengeBonusLp || detail.lpDelta} LP`
                    : `${detail.lpDelta >= 0 ? `+${detail.lpDelta}` : detail.lpDelta} LP`;
        triggerDeltaPop(detail.lpDelta, label, isPromo ? 'promo' : isNeg ? 'neg' : 'pos');
        prevLpRef.current = detail.newLp;
        prevTierRef.current = detail.emblemIdx;
      } else {
        triggerDeltaPop(0, `${detail.lev}x 레벨 누적`, 'neutral');
      }
    };

    window.addEventListener(CELEBRATION_EVENT, onCel as EventListener);
    return () => {
      window.removeEventListener(CELEBRATION_EVENT, onCel as EventListener);
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      if (deltaTimerRef.current != null) window.clearTimeout(deltaTimerRef.current);
    };
  }, []);

  // Also animate LP when bonus LP is granted (quests/chests) outside CELEBRATION_EVENT
  useEffect(() => {
    const onRankUpdate = () => {
      // handled via track effect below
    };
    window.addEventListener(RANK_UPDATE_EVENT, onRankUpdate);
    return () => window.removeEventListener(RANK_UPDATE_EVENT, onRankUpdate);
  }, []);

  useEffect(() => {
    const prevLp = prevLpRef.current;
    const prevTier = prevTierRef.current;
    if (track.lp === prevLp && track.emblemTierIdx === prevTier) return;
    // Skip duplicate pop if CELEBRATION_EVENT just handled this exact change
    const justCelebrated = Date.now() - lastCelAtRef.current < 450;
    prevLpRef.current = track.lp;
    prevTierRef.current = track.emblemTierIdx;
    if (!justCelebrated) {
      const diff = track.lp - prevLp;
      animateLp(prevLp, track.lp, diff !== 0);
      if (track.emblemTierIdx > prevTier) {
        triggerDeltaPop(diff, `승급! +${Math.max(0, diff)} LP`, 'promo');
      } else if (diff !== 0) {
        triggerDeltaPop(diff, `${diff >= 0 ? `+${diff}` : diff} LP`, diff >= 0 ? 'pos' : 'neg');
      }
    }
  }, [track.lp, track.emblemTierIdx]);

  // Detect completion of a 3/5/10-round set inline (replaces floating RpsMatchWatcherModal)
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
        setRpsCopied(false);
        setRpsSummary(s);
        rpsOpenedAtRef.current = performance.now();
      }
    }
  }, [gameTrades, reportCtx.feeRate, rpsSetSize]);

  // Manual reopen from wing / dock button
  useEffect(() => {
    if (!manualRpsTrigger || manualRpsTrigger.seq === lastTriggerSeqRef.current) return;
    lastTriggerSeqRef.current = manualRpsTrigger.seq;
    const s = computeRpsMatch(gameTrades, 'game', undefined, reportCtx.feeRate, rpsSetSize);
    if (s) {
      setRpsCopied(false);
      setRpsSummary(s);
      rpsOpenedAtRef.current = performance.now();
    }
  }, [manualRpsTrigger, gameTrades, reportCtx.feeRate, rpsSetSize]);

  useEffect(() => {
    onRpsOpenChangeRef.current?.(!!rpsSummary);
    if (!rpsSummary) {
      notifiedRpsRef.current = null;
      return;
    }
    if (!suppressed && notifiedRpsRef.current !== rpsSummary) {
      notifiedRpsRef.current = rpsSummary;
      onRpsResultOpenedRef.current?.({mode: rpsSummary.mode, matchNum: rpsSummary.matchNum});
    }
  }, [rpsSummary, suppressed]);

  // Keyboard shortcuts while set-complete summary is shown inline
  useEffect(() => {
    if (!rpsSummary || suppressed) return;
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
        setRpsSummary(null);
        return;
      }
      if (isEditable) return;
      const isNextKey =
        e.key === ' ' || e.code === 'Space' || e.key === 'Enter' || e.code === 'NumpadEnter';
      if (isNextKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        if (e.repeat || performance.now() - rpsOpenedAtRef.current < 260) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setRpsSummary(null);
        nextGameRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rpsSummary, suppressed]);

  const setCurve = useMemo(() => {
    if (!rpsSummary) return null;
    return computeSetStakeCurve(
      rpsSummary.items.map((it) => {
        const res = resolveTradeResult(it, rpsSummary.mode, reportCtx.feeRate);
        return {
          pct: res.pct,
          liquidated: res.liquidated,
          side: it.side,
          symbol: it.symbol,
        };
      }),
      INITIAL_BANKROLL,
    );
  }, [rpsSummary, reportCtx.feeRate]);

  const emblem = getEmblemByIndex(track.emblemTierIdx);
  const level = getLevelFromPromotions(track.promotions);

  const activeCel = celPayload && celPayload.id !== celDismissedId ? celPayload : null;
  const activeSb = sbPayload && sbPayload.key !== sbDismissedKey ? sbPayload : null;

  const completedSetsCount = Math.floor(gameTrades.length / rpsSetSize);
  const curRoundInSet = gameTrades.length % rpsSetSize;
  const remRounds = rpsSetSize - curRoundInSet;

  const headline = activeCel
    ? activeCel.event === 'promoted'
      ? `${activeCel.emblemName} 승급!`
      : activeCel.event === 'promo_start'
        ? `${activeCel.promoTargetName || '상위 티어'} 승급전!`
        : activeCel.event === 'promo_win'
          ? '승급전 승리!'
          : activeCel.event === 'promo_loss'
            ? '승급전 패배'
            : activeCel.event === 'promo_fail'
              ? '승급전 실패 (80 LP)'
              : activeCel.event === 'revenge'
                ? `복수 킬! +${activeCel.revengeBonusLp || 12} LP`
                : activeCel.event === 'demoted'
                  ? `${activeCel.emblemName} 강등`
                  : activeCel.event === 'shielded'
                    ? '강등 방어 성공!'
                    : !activeCel.liquidated && activeCel.pct >= 0
                      ? activeCel.streak >= 7
                        ? '전설의 출현!'
                        : activeCel.streak >= 5
                          ? '펜타 킬!'
                          : activeCel.streak === 4
                            ? '쿼드라 킬!'
                            : activeCel.streak === 3
                              ? '트리플 킬!'
                              : activeCel.streak === 2
                                ? '더블 킬!'
                                : '솔로 킬!'
                      : activeCel.liquidated
                        ? '강제 청산!'
                        : '패배'
    : null;

  const isCelWin = activeCel ? !activeCel.liquidated && activeCel.pct >= 0 : false;
  const isCelMajor =
    activeCel &&
    (activeCel.event === 'promoted' ||
      activeCel.event === 'promo_start' ||
      activeCel.event === 'revenge');

  const handleOpenLatestSet = () => {
    const s = computeRpsMatch(gameTrades, 'game', undefined, reportCtx.feeRate, rpsSetSize);
    if (s) {
      setRpsCopied(false);
      setRpsSummary(s);
      rpsOpenedAtRef.current = performance.now();
    }
  };

  const handleCopySetPrompt = async () => {
    const totalForCopy =
      (reportCtx.gameTrades || []).length +
      (reportCtx.liquidatedSets || []).reduce(
        (sum, s) => sum + ((s?.items || []).length || 0),
        0,
      );
    const useRecent100 = totalForCopy >= 100;
    const res = buildAiPromptText('all', 'game', reportCtx, {
      maxTrades: 'all',
      tone: 'action',
      density: 'digest',
      slice: useRecent100 ? {mode: 'recent', recentCount: 100} : {mode: 'all'},
    });
    const ok = await copyTextSafe(res.text);
    if (ok) {
      setRpsCopied(true);
      onCopied?.(
        useRecent100
          ? '랜덤 최근 100건 통합 % AI 진단 복사 완료!'
          : `랜덤 누적 ${res.count}건 통합 % AI 진단 복사 완료`,
      );
      window.setTimeout(() => setRpsCopied(false), 1800);
    }
  };

  const cumBalNow = readCumBalSnapshot('game');
  void computeFilteredCumBankroll;

  return (
    <div
      className="flex flex-col gap-2.5 tabular-nums lg:flex-row lg:items-stretch"
      aria-label="인라인 랭크 · LP · 매매 결과 도크"
    >
      {/* ZONE 1: MASSIVE Hero Rank Crest + Rolling LP Counter + Animated LP Delta Pop */}
      <button
        key={animPulseSeq > 0 ? `rank-${animPulseSeq}` : 'rank-idle'}
        type="button"
        onClick={onOpenLevelTab}
        title={`${emblem.name} ${displayLp} LP · Lv.${level} — 클릭해서 랭크 상세 열기`}
        className={`group relative flex shrink-0 items-center gap-4 sm:gap-6 rounded-[24px] bg-[#0f0f12] px-4 sm:px-6 py-3 text-left transition-all duration-200 cursor-pointer overflow-hidden sm:min-w-[400px] xl:min-w-[468px] min-h-[126px] sm:min-h-[160px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e4e4e7]/70 hover:bg-[#161619] ${
          animPulseSeq > 0 && lpDeltaAnim
            ? lpDeltaAnim.tone === 'neg'
              ? 'lp-pulse-neg'
              : lpDeltaAnim.tone === 'promo'
                ? 'lp-pulse-promo'
                : 'lp-pulse-pos'
            : ''
        }`}
        style={{
          boxShadow:
            animPulseSeq > 0 && lpDeltaAnim
              ? undefined
              : 'inset 0 0 0 1px rgba(255,255,255,0.08)',
        }}
      >
        <div className="relative shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.03]">
          <span className="flex sm:hidden items-center justify-center">
            <RankCrest emblem={emblem} size={100} glow showDivision />
          </span>
          <span className="hidden sm:flex items-center justify-center">
            <RankCrest emblem={emblem} size={142} glow showDivision />
          </span>
        </div>

        <div className="min-w-0 flex-1 flex flex-col justify-center gap-2 sm:gap-3">
          {/* Top line: Bigger Tier Name · Bright Level · Status */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span
                className="text-[24px] sm:text-[28px] xl:text-[30px] font-extrabold leading-none tracking-[-0.025em] truncate"
                style={{color: emblem.accentSoft}}
              >
                {emblem.name}
              </span>
              <span className="font-mono-num text-[16px] sm:text-[18px] font-bold text-[#e4e4e7] shrink-0">
                Lv.{level}
              </span>
            </div>

            {track.promoSeries ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] sm:text-[14px] font-bold text-[#f5c451] whitespace-nowrap">
                승급전
                {[0, 1, 2].map((i) => {
                  const r = track.promoSeries?.results[i];
                  return (
                    <span
                      key={i}
                      className={`inline-block h-3 w-3 rounded-full ${
                        r === 1
                          ? 'bg-[#26d9a2]'
                          : r === 0
                            ? 'bg-[#ff6b81]'
                            : 'bg-white/25'
                      }`}
                    />
                  );
                })}
              </span>
            ) : track.emblemTierIdx > 0 && track.lp === 0 ? (
              <span
                className={`inline-flex items-center gap-1 text-[13px] sm:text-[14px] font-bold whitespace-nowrap ${
                  track.demotionShield ? 'text-[#e4e4e7]' : 'text-[#ff6b81]'
                }`}
              >
                <ShieldAlert className="h-4 w-4" />
                {track.demotionShield ? '강등 방어 1회' : '강등 위기'}
              </span>
            ) : track.winStreak >= 2 ? (
              <span className="inline-flex items-center gap-1 font-mono-num text-[14px] font-bold text-[#f5c451] whitespace-nowrap">
                <Flame className="h-4 w-4" />
                {track.winStreak}연승
              </span>
            ) : null}
          </div>

          {/* Center hero line: HUGE crisp rolling LP number + bold animated delta pill */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 leading-none">
            <span className="font-mono-num text-[54px] sm:text-[70px] xl:text-[78px] font-black leading-[0.95] tracking-[-0.04em] text-white whitespace-nowrap">
              {displayLp}
              <span className="ml-2 text-[22px] sm:text-[26px] xl:text-[28px] font-extrabold text-[#b4b4bc]">
                LP
              </span>
            </span>

            {lpDeltaAnim ? (
              <span
                key={lpDeltaAnim.seq}
                className={`lp-delta-pop inline-flex shrink-0 items-center rounded-full px-3.5 py-1.5 font-mono-num text-[17px] sm:text-[19px] font-extrabold leading-none whitespace-nowrap ${
                  lpDeltaAnim.tone === 'promo'
                    ? 'bg-[#261f0c] text-[#f5c451]'
                    : lpDeltaAnim.tone === 'neg'
                      ? 'bg-[#2a0f14] text-[#ff6b81]'
                      : lpDeltaAnim.tone === 'neutral'
                        ? 'bg-[#242429] text-[#e4e4e7]'
                        : 'bg-[#09231b] text-[#26d9a2]'
                }`}
              >
                {lpDeltaAnim.tone === 'pos' ? '▲ ' : lpDeltaAnim.tone === 'neg' ? '▼ ' : ''}
                {lpDeltaAnim.label}
              </span>
            ) : track.lastLpDelta !== null ? (
              <span
                className={`inline-flex shrink-0 items-center rounded-full px-3 py-1.5 font-mono-num text-[15px] sm:text-[17px] font-extrabold leading-none whitespace-nowrap ${
                  track.lastLpDelta >= 0
                    ? 'bg-[#09231b] text-[#26d9a2]'
                    : 'bg-[#2a0f14] text-[#ff6b81]'
                }`}
              >
                {track.lastLpDelta >= 0 ? `▲ +${track.lastLpDelta}` : `▼ ${track.lastLpDelta}`} LP
              </span>
            ) : null}
          </div>
        </div>
      </button>

      {/* ZONE 2: Unified Set Scoreboard + Live Result Hub + 10-Round Return Ladder */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 rounded-[24px] bg-[#0f0f12] ring-1 ring-white/[0.08] px-4 sm:px-5 py-3 min-h-[126px] sm:min-h-[160px]">
        <div className="flex min-w-0 flex-1 items-center">
          {rpsSummary && setCurve ? (
            <div
              key={`rps-${rpsSummary.matchNum}`}
              className="dock-slide-in flex w-full flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    rpsSummary.verdict === 'sweep' || rpsSummary.verdict === 'win'
                      ? 'bg-[#261f0c] text-[#f5c451]'
                      : 'bg-[#2a0f14] text-[#ff6b81]'
                  }`}
                >
                  <Trophy className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 leading-tight">
                    <span className="text-[12px] font-medium text-[#8a8a93] whitespace-nowrap">
                      {rpsSetSize}판 세트 #{rpsSummary.matchNum}
                    </span>
                    <span
                      className={`font-mono-num text-[22px] font-bold tracking-[-0.02em] whitespace-nowrap ${
                        rpsSummary.verdict === 'sweep' || rpsSummary.verdict === 'win'
                          ? 'text-[#26d9a2]'
                          : 'text-[#ff6b81]'
                      }`}
                    >
                      {rpsSummary.verdict === 'sweep'
                        ? '압승'
                        : rpsSummary.verdict === 'win'
                          ? '승리'
                          : rpsSummary.verdict === 'loss'
                            ? '패배'
                            : '완패'}{' '}
                      {rpsSummary.wins}승 {rpsSummary.losses}패
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[12px] text-[#b4b4bc]">
                    <span
                      className={
                        rpsSummary.cumPct >= 0 ? 'font-semibold text-[#26d9a2]' : 'font-semibold text-[#ff6b81]'
                      }
                    >
                      세트 {rpsSummary.cumPct >= 0 ? '+' : ''}
                      {rpsSummary.cumPct.toFixed(Math.abs(rpsSummary.cumPct) >= 100 ? 0 : 1)}% ({fmtWonCompact(setCurve.currentBal)})
                    </span>
                    <span className="text-white/20">·</span>
                    <span className="text-[#8a8a93]">
                      통산 {rpsSummary.matchWins}승 {rpsSummary.matchLosses}패
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRpsSummary(null);
                    onStartNextGame();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#e4e4e7] px-4 text-[12px] font-semibold text-[#09090b] transition-colors hover:bg-[#f4f4f5] cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  다음 {rpsSetSize}판 (Space)
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopySetPrompt()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1a1a1e] px-3.5 text-[12px] font-medium text-[#e4e4e7] transition-colors hover:bg-[#26262b] cursor-pointer whitespace-nowrap"
                >
                  {rpsCopied ? <Check className="h-3.5 w-3.5 text-[#26d9a2]" /> : <Copy className="h-3.5 w-3.5 text-[#e4e4e7]" />}
                  {rpsCopied ? '복사됨' : 'AI 복사'}
                </button>
                <button
                  type="button"
                  onClick={() => setRpsSummary(null)}
                  aria-label="세트 결과 닫기"
                  title="닫기 (Esc)"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1a1a1e] text-[#8a8a93] transition-colors hover:bg-[#26262b] hover:text-[#e4e4e7] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : activeSb || activeCel ? (
            <div
              key={activeCel ? `cel-${activeCel.id}` : `sb-${activeSb?.key}`}
              className="dock-slide-in flex w-full items-center justify-between gap-3"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
                {activeCel && headline && (
                  <div className="inline-flex items-center gap-2 shrink-0">
                    {isCelMajor && <Trophy className="h-5 w-5 text-[#f5c451]" />}
                    {activeCel.event === 'revenge' && <Swords className="h-5 w-5 text-[#26d9a2]" />}
                    {activeCel.event === 'shielded' && <Shield className="h-5 w-5 text-[#e4e4e7]" />}
                    <span
                      className={`text-[24px] sm:text-[26px] font-bold leading-none tracking-[-0.03em] whitespace-nowrap ${
                        isCelMajor
                          ? 'text-[#f5c451]'
                          : isCelWin
                            ? 'text-[#26d9a2]'
                            : 'text-[#ff6b81]'
                      }`}
                    >
                      {headline}
                    </span>
                  </div>
                )}

                {activeSb && (
                  <div className="flex flex-wrap min-w-0 items-baseline gap-x-2.5 gap-y-1">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono-num text-[11.5px] font-semibold shrink-0 whitespace-nowrap ${
                        activeSb.side === 'LONG'
                          ? 'bg-[#242429] text-[#e4e4e7]'
                          : 'bg-[#38291d] text-[#fcb888]'
                      }`}
                    >
                      {activeSb.isDirOnly
                        ? activeSb.side === 'LONG'
                          ? '▲ 롱 1x'
                          : '▼ 숏 1x'
                        : `${activeSb.side === 'LONG' ? '▲ 롱' : '▼ 숏'} ${activeSb.lev}x`}
                    </span>
                    <span
                      className="font-mono-num text-[26px] sm:text-[30px] font-black leading-none tracking-[-0.03em] whitespace-nowrap"
                      style={{color: activeSb.accent || '#26d9a2'}}
                    >
                      {activeSb.heroMain}
                    </span>
                    {activeSb.heroPctTxt && (
                      <span className="font-mono-num text-[14px] font-bold text-[#f5c451] whitespace-nowrap">
                        {activeSb.heroPctTxt}
                      </span>
                    )}
                    {activeSb.heroWonTxt && (
                      <span
                        className={`font-mono-num text-[13px] font-semibold whitespace-nowrap ${
                          activeSb.heroWonTxt.startsWith('+')
                            ? 'text-[#26d9a2]'
                            : activeSb.heroWonTxt.startsWith('-') ||
                                activeSb.heroWonTxt.startsWith('청산')
                              ? 'text-[#ff6b81]'
                              : 'text-[#b4b4bc]'
                        }`}
                      >
                        {activeSb.heroWonTxt}
                      </span>
                    )}
                  </div>
                )}

                {activeCel && !activeSb && (
                  <span className="font-mono-num text-[13.5px] font-semibold text-[#b4b4bc] whitespace-nowrap">
                    이번 {activeCel.liquidated ? '-100.0%' : `${activeCel.pct >= 0 ? '+' : ''}${activeCel.pct.toFixed(1)}%`}
                    {activeCel.mode !== 'failReview'
                      ? ` · ${remRounds === rpsSetSize ? `${rpsSetSize}회 완료` : `${remRounds}회 남음`}`
                      : ''}
                  </span>
                )}

                {activeSb && activeSb.progress != null && (
                  <div className="h-[5px] w-24 shrink-0 overflow-hidden rounded-full bg-white/[0.10]">
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{
                        width: `${Math.max(4, Math.min(100, activeSb.progress * 100))}%`,
                        backgroundColor: activeSb.accent || '#26d9a2',
                      }}
                    />
                  </div>
                )}

                {setBoard && (
                  <span className="hidden xl:inline-flex items-center gap-1.5 ml-auto font-mono-num text-[12px] text-[#8a8a93] whitespace-nowrap">
                    <span className="text-[#e4e4e7] font-semibold">
                      {setBoard.setLabel ? `${setBoard.setLabel} 판돈` : '세트 판돈'}
                    </span>
                    <span className="text-[#e4e4e7] font-bold">
                      {fmtWon(setBoard.curve.currentBal)}
                    </span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (activeCel) setCelDismissedId(activeCel.id);
                  if (activeSb) setSbDismissedKey(activeSb.key);
                }}
                aria-label="알림 닫기"
                title="닫기"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1a1a1e] text-[#8a8a93] transition-colors hover:bg-[#26262b] hover:text-[#e4e4e7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : setBoard ? (
            (() => {
              const hovStep =
                slotHoverIdx != null
                  ? setBoard.curve.steps.find((s) => s.idx === slotHoverIdx) ?? null
                  : null;
              return (
                <div className="flex w-full flex-col justify-center gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                      <span className="text-[13px] font-semibold text-[#e4e4e7] whitespace-nowrap">
                        {setBoard.setLabel ? `${setBoard.setLabel} 판돈` : '세트 판돈'}
                      </span>
                      <span className="font-mono-num text-[28px] sm:text-[32px] xl:text-[36px] font-black leading-none tracking-[-0.03em] text-[#f4f4f5] whitespace-nowrap">
                        {fmtWon(setBoard.curve.currentBal)}
                      </span>
                      <span
                        className={`font-mono-num text-[14px] font-bold whitespace-nowrap ${
                          setBoard.setTrades === 0
                            ? 'text-[#8a8a93]'
                            : setBoard.curve.deltaWon > 0
                              ? 'text-[#26d9a2]'
                              : setBoard.curve.deltaWon < 0
                                ? 'text-[#ff6b81]'
                                : 'text-[#b4b4bc]'
                        }`}
                      >
                        {setBoard.setTrades === 0
                          ? '100만 출발'
                          : `${fmtWonCompactSigned(setBoard.curve.deltaWon)} (${fmtPctSigned(setBoard.curve.deltaPct, 1)})`}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono-num text-[11.5px] font-semibold text-[#b4b4bc] whitespace-nowrap">
                        {setBoard.curve.steps.length >= BANKROLL_SET_SIZE ? (
                          <span className="text-[#f5c451]">10판 완주</span>
                        ) : (
                          `${setBoard.curve.steps.length}/${BANKROLL_SET_SIZE}판`
                        )}
                      </span>
                      {setBoard.actionSlot}
                    </div>
                  </div>

                  {/* Secondary clean unboxed line: hovered round detail OR set stats + period */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-[#8a8a93]">
                    {hovStep ? (
                      <>
                        <span className="font-mono-num font-bold text-[#f4f4f5]">
                          {hovStep.idx}판 상세
                        </span>
                        <span className="text-white/20">·</span>
                        <span
                          className={`font-mono-num font-bold ${
                            !hovStep.liquidated && hovStep.pct >= 0
                              ? 'text-[#26d9a2]'
                              : 'text-[#ff6b81]'
                          }`}
                        >
                          {hovStep.liquidated
                            ? `청산 ${fmtPctSigned(hovStep.pct, 1)}`
                            : fmtPctSigned(hovStep.pct, 1)}
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="font-mono-num text-[#b4b4bc]">
                          {fmtWon(hovStep.balBefore)} → {fmtWon(hovStep.balAfter)}
                        </span>
                        <span
                          className={`font-mono-num font-semibold ${
                            hovStep.deltaWon >= 0 ? 'text-[#26d9a2]' : 'text-[#ff6b81]'
                          }`}
                        >
                          ({fmtWonCompactSigned(hovStep.deltaWon)})
                        </span>
                      </>
                    ) : (
                      <>
                        <span>
                          승률{' '}
                          <span
                            className={`font-mono-num font-semibold ${
                              setBoard.setWr == null
                                ? 'text-[#787882]'
                                : setBoard.setWr >= 50
                                  ? 'text-[#26d9a2]'
                                  : 'text-[#ff6b81]'
                            }`}
                          >
                            {setBoard.setWr == null ? '-' : `${setBoard.setWr.toFixed(1)}%`}
                          </span>
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="font-mono-num font-semibold text-[#e4e4e7]">
                          {setBoard.setWins}승 {setBoard.setLosses}패
                        </span>
                        <span className="text-white/20">·</span>
                        <span>
                          기간{' '}
                          <span className="font-mono-num font-semibold text-[#b4b4bc]">
                            {setBoard.displaySetPeriod}
                          </span>
                        </span>
                        <span className="hidden sm:inline text-white/20">·</span>
                        <span className="hidden sm:inline font-mono-num font-semibold text-[#e4e4e7]">
                          {curRoundInSet === 0
                            ? `${rpsSetSize}판 세트 대기 (${rpsSetSize}회 남음)`
                            : `${curRoundInSet}/${rpsSetSize}판 진행 · ${remRounds}회 남음`}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="flex w-full flex-col justify-center gap-1 py-0.5">
              <div className="text-[12px] font-medium text-[#8a8a93]">
                실시간 랭크 · 결과 전광판
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 leading-[1.08] tracking-[-0.03em]">
                <span className="font-mono-num text-[28px] sm:text-[34px] font-bold text-[#e4e4e7]">
                  {curRoundInSet === 0
                    ? `${rpsSetSize}판 세트 대기`
                    : `${curRoundInSet} / ${rpsSetSize}판 진행`}
                </span>
                <span className="text-white/20">·</span>
                <span className="font-mono-num text-[22px] sm:text-[26px] font-semibold text-[#e4e4e7]">
                  {curRoundInSet === 0 ? `${rpsSetSize}회 남음` : `${remRounds}회 남음`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Always-visible 10-round unified progress bar + micro % labels merged inside ZONE 2 */}
        {setBoard && (
          <div className="w-full pt-2.5 border-t border-white/[0.06]">
            <StakeStepLadder
              curve={setBoard.curve}
              hoverIdx={slotHoverIdx}
              onHoverIdxChange={setSlotHoverIdx}
              compact
            />
          </div>
        )}
      </div>

      {/* ZONE 3: Sleek Right Utility Rail (includes relocated 메뉴 · AI button) */}
      <div className="flex shrink-0 flex-row items-center justify-between gap-2 rounded-[24px] bg-[#0f0f12] ring-1 ring-white/[0.08] p-2.5 lg:w-[144px] lg:flex-col lg:items-stretch lg:justify-between">
        <div
          className="inline-flex items-center justify-between gap-1 rounded-full bg-[#09090b] p-1 lg:w-full"
          role="group"
          aria-label="1세트 길이 선택"
        >
          {RPS_SET_SIZE_OPTIONS.map((sz) => {
            const active = rpsSetSize === sz;
            return (
              <button
                key={sz}
                type="button"
                onClick={() => updateRpsSetSize(sz)}
                className={`flex-1 h-8 rounded-full px-2 font-mono-num text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#242429] text-[#e4e4e7]'
                    : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                }`}
              >
                {sz}판
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 lg:flex-col lg:items-stretch lg:gap-1.5">
          {onToggleMenuPanel && (
            <button
              type="button"
              onClick={onToggleMenuPanel}
              aria-pressed={menuPanelOpen}
              aria-label={menuPanelOpen ? '오른쪽 메뉴 패널 접기' : '오른쪽 목록·레벨·메뉴·AI 패널 열기'}
              title={menuPanelOpen ? '오른쪽 통합 패널 접기' : '목록 · 레벨 · 메뉴 · AI 질문 패널 열기'}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                menuPanelOpen
                  ? 'bg-[#242429] text-[#e4e4e7]'
                  : 'bg-[#1a1a1e] text-[#e4e4e7] hover:bg-[#26262b] hover:text-[#f4f4f5]'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5 shrink-0" />
              메뉴 · AI
            </button>
          )}

          {completedSetsCount > 0 && !rpsSummary && (
            <button
              type="button"
              onClick={handleOpenLatestSet}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#1a1a1e] px-3 text-[11.5px] font-semibold text-[#e4e4e7] transition-colors hover:bg-[#26262b] cursor-pointer whitespace-nowrap"
            >
              <Trophy className="h-3.5 w-3.5 text-[#f5c451]" />
              최근 결과
            </button>
          )}

          <div className="flex items-center justify-center gap-1.5 lg:w-full">
            <button
              type="button"
              onClick={() => {
                if (!bgmMuted && (isGameMode || bgmAmbient)) {
                  const next = toggleBgmMuted();
                  setBgmMutedState(next);
                  if (next) setBgmAmbient(false);
                } else {
                  if (bgmMuted) {
                    toggleBgmMuted();
                    setBgmMutedState(false);
                  }
                  if (!isGameMode) {
                    setBgmAmbient(true);
                  }
                  const tension = track.promoSeries ? 2 : track.winStreak >= 3 ? 1 : 0;
                  setBgmGameState(true, tension);
                  unlockBgmOnGesture();
                }
              }}
              aria-label={bgmMuted || (!isGameMode && !bgmAmbient) ? '배경음악 켜기' : '배경음악 끄기'}
              title={bgmMuted ? '배경음악 켜기' : isGameMode || bgmAmbient ? '배경음악 끄기' : '배경음악 재생 (일반 모드 미리듣기)'}
              className={`inline-flex h-9 flex-1 min-w-[40px] items-center justify-center gap-1 rounded-full cursor-pointer transition-colors ${
                !bgmMuted && (isGameMode || bgmAmbient)
                  ? 'bg-[#261f0c] text-[#f5c451] hover:bg-[#342a10]'
                  : 'bg-[#1a1a1e] text-[#8a8a93] hover:bg-[#26262b] hover:text-[#e4e4e7]'
              }`}
            >
              <Music className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setMuted(toggleSfxMuted())}
              aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
              title={muted ? '효과음 켜기' : '효과음 끄기'}
              className={`inline-flex h-9 flex-1 min-w-[40px] items-center justify-center gap-1 rounded-full cursor-pointer transition-colors ${
                muted
                  ? 'bg-[#1a1a1e] text-[#8a8a93] hover:bg-[#26262b] hover:text-[#e4e4e7]'
                  : 'bg-[#09231b] text-[#26d9a2] hover:bg-[#0f3327]'
              }`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
