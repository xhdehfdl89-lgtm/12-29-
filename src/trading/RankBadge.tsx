import {useEffect, useState} from 'react';
import {
  Flame,
  Gift,
  RotateCcw,
  Shield,
  ShieldAlert,
  Swords,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  COUNT_ONLY_LEVERAGES,
  EMBLEM_LEVERAGES,
  type EmblemRankDef,
  HOT_STREAK_WIN_RATE,
  RANK_TIER_BASES,
  ROLLING_WINDOW,
  type RankGameMode,
  computeWindowStats,
  getApexTargetInfo,
  getEmblemByIndex,
  getLevelFromPromotions,
  grantBonusLp,
  resetRankProgress,
  useRankProgress,
} from './rankStore';
import {
  claimDailyChest,
  claimDailyQuest,
  getMasteryLevel,
  getStreakTitle,
  useAddictionState,
} from './addictionEngine';
import {
  isSfxMuted,
  playLossSound,
  playPromoFanfare,
  playQuestClaimSound,
  playStreakSound,
  playWaterDropSound,
  playWinSound,
  setSfxMuted,
} from './gameSounds';
import {
  setBgmGameState,
  unlockBgmOnGesture,
} from './gameBgm';
import {RPS_SET_SIZE_OPTIONS, useRpsSetSize} from './RpsMatchModal';

interface RankCrestProps {
  emblem: EmblemRankDef;
  size?: number;
  className?: string;
  glow?: boolean;
  dimmed?: boolean;
  showDivision?: boolean;
}

/** Authentic LoL-style metallic winged crest with obsidian blend, division badge & SVG fallback. */
export function RankCrest({
  emblem,
  size = 24,
  className = '',
  glow = false,
  dimmed = false,
  showDivision = false,
}: RankCrestProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [emblem.image]);

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{width: size, height: size}}
    >
      {glow && !dimmed && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[-10%] rounded-full blur-lg opacity-65"
          style={{
            background: `radial-gradient(circle, ${emblem.glow} 0%, transparent 72%)`,
          }}
        />
      )}
      {!dimmed && !imgFailed && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[4%] z-0 rounded-full bg-[#000000]"
          style={{
            boxShadow: `inset 0 0 0 1px ${emblem.border}`,
          }}
        />
      )}
      {imgFailed ? (
        <svg
          viewBox="0 0 64 64"
          className={`relative z-10 h-full w-full ${dimmed ? 'opacity-35 grayscale' : ''}`}
          aria-hidden="true"
        >
          <path
            d="M32 4 L54 14 V32 C54 46 43 56 32 60 C21 56 10 46 10 32 V14 Z"
            fill="#0b0b0d"
            stroke={emblem.accent}
            strokeWidth="3.5"
          />
          <path
            d="M32 13 L45 19 V31 C45 40 39 47 32 50 C25 47 19 40 19 31 V19 Z"
            fill={emblem.accent}
            fillOpacity="0.22"
            stroke={emblem.accentSoft}
            strokeWidth="1.5"
          />
          <path d="M32 21 L36.5 31 L32 41 L27.5 31 Z" fill={emblem.accentSoft} />
        </svg>
      ) : (
        <img
          src={emblem.image}
          alt={`${emblem.name} 휘장`}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className={`relative z-10 h-full w-full rounded-full object-contain select-none ${
            dimmed
              ? 'opacity-35 grayscale contrast-90'
              : 'brightness-[1.08] contrast-[1.18] saturate-[1.22]'
          }`}
          style={{
            WebkitMaskImage:
              'radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
            maskImage:
              'radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 76%, rgba(0,0,0,0) 99%)',
          }}
        />
      )}
      {showDivision && (
        <span
          className="absolute -bottom-0.5 left-1/2 z-20 -translate-x-1/2 rounded border bg-[#060607]/95 px-1.5 py-[1px] font-mono-num text-[8.5px] leading-none font-black tracking-[0.06em]"
          style={{
            borderColor: dimmed ? 'rgba(255,255,255,0.12)' : emblem.border,
            color: dimmed ? '#64748b' : emblem.accentSoft,
          }}
        >
          {emblem.division}
        </span>
      )}
    </span>
  );
}

function RecentResultStrip({recent}: {recent: number[]}) {
  return (
    <div className="flex items-center gap-1" aria-label="최근 전적">
      {Array.from({length: ROLLING_WINDOW}, (_, i) => {
        const res = recent[i];
        return (
          <span
            key={i}
            title={
              res === undefined
                ? `${i + 1}번째 대기`
                : res > 0
                  ? `${i + 1}번째 승리`
                  : `${i + 1}번째 패배`
            }
            className={`inline-block h-2 w-2 rounded-full ${
              res === undefined
                ? 'bg-white/[0.10]'
                : res > 0
                  ? 'bg-[#00c087]'
                  : 'bg-[#f6465d]'
            }`}
          />
        );
      })}
    </div>
  );
}

interface HeaderRankClusterProps {
  activeMode: 'game' | 'other';
  gameLev: number;
  onOpenLevel: (mode: RankGameMode) => void;
}

/** High-visibility LoL Crest + LP + separate Level badge at the far left of the chart header. */
export function HeaderRankCluster({
  activeMode,
  gameLev,
  onOpenLevel,
}: HeaderRankClusterProps) {
  const progress = useRankProgress();

  // Drive adaptive cinematic BGM whenever 랜덤게임 is active
  useEffect(() => {
    const isInGame = activeMode === 'game';
    const track = progress.game;
    const tension = track.promoSeries ? 2 : track.winStreak >= 3 ? 1 : 0;
    setBgmGameState(isInGame, tension);
  }, [activeMode, progress.game.promoSeries, progress.game.winStreak]);

  useEffect(() => {
    const unlock = () => unlockBgmOnGesture();
    window.addEventListener('pointerdown', unlock, {passive: true});
    window.addEventListener('keydown', unlock, {passive: true});
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      setBgmGameState(false, 0);
    };
  }, []);

  const items: Array<{
    mode: RankGameMode;
    label: string;
    lp: number;
    lv: number;
    emblem: EmblemRankDef;
    isActive: boolean;
  }> = [
    {
      mode: 'game',
      label: '랜덤',
      lp: progress.game.lp,
      lv: getLevelFromPromotions(progress.game.promotions),
      emblem: getEmblemByIndex(progress.game.emblemTierIdx),
      isActive: activeMode === 'game',
    },
  ];

  void gameLev;

  return (
    <div
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-white/[0.12] bg-[#0b0b0d] p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
      aria-label="게임 티어 · LP 및 레벨 현황"
    >
      {items.map((item) => {
        const info = getApexTargetInfo(progress[item.mode].emblemTierIdx, item.lp);
        const pct = info.targetLp
          ? Math.max(item.lp > 0 ? 5 : 0, Math.min(100, Math.round((item.lp / info.targetLp) * 100)))
          : 100;
        return (
          <button
            key={item.mode}
            type="button"
            onClick={() => onOpenLevel(item.mode)}
            title={`${item.label} 게임 · ${item.emblem.name} (${item.lp}${info.targetLp ? ` / ${info.targetLp}` : ''} LP) / 누적 레벨 Lv.${item.lv} — 클릭해서 상세 보기`}
            className={`group relative inline-flex h-[31px] shrink-0 flex-col justify-center overflow-hidden rounded-[6px] border px-2 pb-[3px] whitespace-nowrap cursor-pointer transition-colors ${
              item.isActive
                ? 'bg-[#121c2c] text-white'
                : 'border-transparent bg-transparent text-slate-300 hover:bg-white/[0.05] hover:text-white'
            }`}
            style={{
              borderColor: item.isActive ? item.emblem.border : undefined,
              boxShadow: item.isActive ? `0 0 12px -4px ${item.emblem.glow}` : undefined,
            }}
          >
            <div className="inline-flex items-center gap-1.5">
              <RankCrest emblem={item.emblem} size={20} />
              <span className="text-[10px] font-semibold tracking-[-0.01em] text-slate-300 group-hover:text-white">
                {item.label}
              </span>
              <span
                className="text-[10px] font-extrabold tracking-[-0.01em]"
                style={{color: item.emblem.accentSoft}}
              >
                {item.emblem.shortName}
              </span>
              <span className="font-mono-num text-[10.5px] font-black text-white">
                {item.lp}
                {info.targetLp ? (
                  <span className="text-[9px] font-semibold text-slate-400">/{info.targetLp}</span>
                ) : null}
                <span className="ml-[1px] text-[8.5px] font-bold text-slate-300">LP</span>
              </span>
              {progress[item.mode].promoSeries && (
                <span className="rounded bg-amber-500/25 px-1 py-[1px] font-mono-num text-[8.5px] font-black text-amber-200">
                  승급전 {Math.max(0, 3 - (progress[item.mode].promoSeries?.results.length || 0))}기회
                </span>
              )}
              {!progress[item.mode].promoSeries &&
                progress[item.mode].emblemTierIdx > 0 &&
                progress[item.mode].lp === 0 && (
                  <span
                    className={`rounded px-1 py-[1px] font-mono-num text-[8.5px] font-black ${
                      progress[item.mode].demotionShield
                        ? 'bg-sky-500/20 text-sky-200'
                        : 'bg-rose-500/25 text-rose-200'
                    }`}
                  >
                    {progress[item.mode].demotionShield ? '보호1' : '위기'}
                  </span>
                )}
              {!progress[item.mode].promoSeries && progress[item.mode].winStreak >= 3 && (
                <span className="inline-flex items-center gap-0.5 font-mono-num text-[9px] font-black text-amber-300">
                  <Flame className="w-2.5 h-2.5" />
                  {progress[item.mode].winStreak}
                </span>
              )}
              <span className="font-mono-num text-[9.5px] font-semibold text-slate-400">
                Lv.{item.lv}
              </span>
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-1 bottom-[2px] h-[2px] overflow-hidden rounded-full bg-white/[0.10]"
            >
              <span
                className="block h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  background: `linear-gradient(90deg, ${item.emblem.accent}, ${item.emblem.accentSoft})`,
                }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface RankShowcaseTabProps {
  focusMode: RankGameMode;
  onFocusModeChange: (mode: RankGameMode) => void;
  gameLev: number;
  onStartGame?: () => void;
  onNotify?: (msg: string) => void;
}

/** Right wing Level/Rank tab redesigned in Google Material 3 dark tonal aesthetic. */
export function RankShowcaseTab({
  focusMode,
  onFocusModeChange,
  gameLev,
  onNotify,
}: RankShowcaseTabProps) {
  const progress = useRankProgress();
  const addiction = useAddictionState();
  const [rpsSetSize, updateRpsSetSize] = useRpsSetSize();
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setConfirmReset(false);
  }, [focusMode]);

  void onFocusModeChange;
  const activeMode: RankGameMode = 'game';
  const track = progress.game;
  const level = getLevelFromPromotions(track.promotions);
  const currentLev = gameLev || 5;
  const emblem = getEmblemByIndex(track.emblemTierIdx);
  const peakEmblem = getEmblemByIndex(track.peakTierIdx);
  const winStats = computeWindowStats(track.recentResults);
  const lpInfo = getApexTargetInfo(track.emblemTierIdx, track.lp);
  const isCurrentLevEmblem = currentLev === 5 || currentLev === 10;
  const streakTitle = getStreakTitle(track.winStreak);

  const allQuestsDone = addiction.quests.every((q) => q.progress >= q.target);
  const masteryTop = Object.values(addiction.mastery)
    .sort((a, b) => b.xp - a.xp)
    .slice(0, 4);

  const playPreview = (fn: () => void) => {
    if (isSfxMuted()) setSfxMuted(false);
    fn();
  };

  const handleClaimQuest = (id: 'discipline' | 'revenge' | 'quality') => {
    const res = claimDailyQuest(id);
    if (!res) return;
    const lpRes = grantBonusLp(activeMode, res.rewardLp);
    playQuestClaimSound();
    onNotify?.(
      `일일 미션 보상 +${res.rewardLp} LP! (랜덤 ${lpRes.emblem.name} ${lpRes.lp}LP)`,
    );
  };

  const handleClaimChest = () => {
    const res = claimDailyChest();
    if (!res) return;
    const lpRes = grantBonusLp(activeMode, res.rewardLp);
    playQuestClaimSound();
    onNotify?.(
      `일일 상자 개봉! +${res.rewardLp} LP 획득 (랜덤 ${lpRes.emblem.name} ${lpRes.lp}LP)`,
    );
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetRankProgress(activeMode);
    setConfirmReset(false);
    onNotify?.('랜덤게임 티어·LP·레벨 기록이 초기화되었습니다.');
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-y-auto overflow-x-hidden bg-[#09090b] px-4 py-4 space-y-5">
      {/* Top Season Meta & Match Pace Segmented Control */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-[#8a8a93]">
          <span className="font-mono-num">
            {addiction.seasonKey} · 최고 {addiction.bestWinStreak}연승
          </span>
          <span className="font-mono-num text-[#e4e4e7] font-medium">
            {isCurrentLevEmblem ? `${currentLev}x LP 반영` : `${currentLev}x 횟수만`}
          </span>
        </div>

        <div
          role="group"
          aria-label="1세트 길이 선택"
          className="grid grid-cols-3 gap-1 rounded-full bg-[#0f0f12] p-1"
        >
          {RPS_SET_SIZE_OPTIONS.map((sz) => {
            const active = rpsSetSize === sz;
            const lbl = sz === 3 ? '3판 스피드' : sz === 5 ? '5판 세트' : '10판 세트';
            return (
              <button
                key={sz}
                type="button"
                onClick={() => updateRpsSetSize(sz)}
                className={`h-8 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                  active
                    ? 'bg-[#2a384e] text-[#c2e7ff]'
                    : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                }`}
              >
                {lbl}
              </button>
            );
          })}
        </div>
      </div>

      {/* HERO: Clean Material 3 Tonal Rank Card */}
      <section
        className="relative flex flex-col items-center rounded-3xl bg-[#0f0f12] px-4 pt-5 pb-4 text-center overflow-hidden"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 24%, ${emblem.glow} 0%, rgba(24,27,34,0.92) 60%, #0f0f12 100%)`,
        }}
      >
        <div className="flex w-full items-center justify-center gap-1.5 text-[11px] font-medium text-[#b4b4bc]">
          <Shield className="w-3.5 h-3.5" style={{color: emblem.accentSoft}} />
          <span>현재 랭크 티어</span>
        </div>

        <div className="my-2.5 flex items-center justify-center">
          <RankCrest emblem={emblem} size={116} glow showDivision />
        </div>

        <div
          className="text-[22px] font-bold tracking-[-0.02em]"
          style={{color: emblem.accentSoft}}
        >
          {emblem.name}
        </div>

        <div className="mt-1 flex items-baseline justify-center gap-2">
          <span className="font-mono-num text-[28px] leading-none font-bold tracking-[-0.03em] text-[#f4f4f5]">
            {track.lp}
            <span className="ml-1 text-[13px] font-medium text-[#8a8a93]">LP</span>
          </span>
          {track.lastLpDelta !== null && (
            <span
              className={`font-mono-num text-[12px] font-semibold ${
                track.lastLpDelta >= 0 ? 'text-[#26d9a2]' : 'text-[#ff6b81]'
              }`}
            >
              {track.lastLpDelta >= 0 ? `+${track.lastLpDelta}` : track.lastLpDelta}
            </span>
          )}
        </div>

        <div className="mt-1.5 font-mono-num text-[11px] text-[#8a8a93]">
          최고 {peakEmblem.name} ({track.peakLp}LP) · 승급{' '}
          <span className="text-[#26d9a2] font-semibold">{track.crestPromotions}</span> · 강등{' '}
          <span className="text-[#ff6b81] font-semibold">{track.demotions}</span>
        </div>

        {/* Active Promotion Series */}
        {track.promoSeries && (
          <div className="mt-3 w-full rounded-2xl bg-[#2a2415] px-3 py-2.5 text-center">
            <div className="text-[11.5px] font-semibold text-[#f5c451]">
              {track.promoSeries.targetName} 승급전 (3판 2선승)
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-2.5">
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
                          : 'bg-white/[0.18]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Quiet unboxed status line instead of pill sandwiches */}
        {(streakTitle ||
          winStats.isHotStreak ||
          (track.emblemTierIdx > 0 && !track.demotionShield && track.lp === 0) ||
          track.lastEmblemEvent) && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10.5px] font-medium">
            {streakTitle && (
              <span className="inline-flex items-center gap-1 text-[#f5c451]">
                <Flame className="w-3 h-3" />
                {track.winStreak}연승 · {streakTitle}
              </span>
            )}
            {winStats.isHotStreak && (
              <span className="text-[#26d9a2]">승률 {HOT_STREAK_WIN_RATE}%↑ (+8 LP)</span>
            )}
            {track.emblemTierIdx > 0 && !track.demotionShield && track.lp === 0 && (
              <span className="inline-flex items-center gap-1 text-[#ff6b81]">
                <ShieldAlert className="w-3 h-3" />
                강등 위험
              </span>
            )}
            {track.lastEmblemEvent === 'promoted' && (
              <span className="inline-flex items-center gap-1 text-[#26d9a2]">
                <TrendingUp className="w-3 h-3" />
                최근 승급
              </span>
            )}
            {track.lastEmblemEvent === 'demoted' && (
              <span className="inline-flex items-center gap-1 text-[#ff6b81]">
                <TrendingDown className="w-3 h-3" />
                최근 강등
              </span>
            )}
          </div>
        )}

        {/* LP Progress Bar */}
        <div className="mt-4 w-full space-y-2 text-left">
          <div className="flex items-center justify-between text-[11px]">
            {lpInfo.nextLabel ? (
              <>
                <span className="text-[#b4b4bc]">
                  다음 목표 <strong className="font-semibold text-[#f4f4f5]">{lpInfo.nextLabel}</strong>
                </span>
                <span className="font-mono-num font-semibold" style={{color: emblem.accentSoft}}>
                  {lpInfo.targetLp
                    ? `${track.lp} / ${lpInfo.targetLp} LP`
                    : `${track.lp} LP`}
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-[#f5c451]">최상위 챌린저</span>
                <span className="font-mono-num font-semibold text-[#f5c451]">
                  {track.lp} LP
                </span>
              </>
            )}
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[#26262b]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(track.lp > 0 ? 5 : 0, Math.round(lpInfo.ratio * 100))}%`,
                background: `linear-gradient(90deg, ${emblem.accent}, ${emblem.accentSoft})`,
              }}
            />
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <RecentResultStrip recent={track.recentResults} />
            <span className="font-mono-num text-[10.5px] text-[#8a8a93]">
              {winStats.winRate !== null ? `승률 ${winStats.winRate.toFixed(0)}%` : '전적 대기'}
              {track.winStreak >= 2 ? ` · ${track.winStreak}연승` : ''}
              {track.lossStreak >= 2 ? ` · ${track.lossStreak}연패` : ''}
            </span>
          </div>

          <p className="pt-1 text-[10px] leading-relaxed text-[#666670]">
            승 +28LP (10x +4 · 연승 +4~8 · 승률70%↑ +8) · 패 -18LP (청산 -28)
            <br />
            100LP 승급 · 0LP 보호 1회 소진 후 패배 시 75LP 강등
          </p>
        </div>
      </section>

      {/* Daily Quests Sheet */}
      <section>
        <div className="flex items-center justify-between px-1 pb-2">
          <h3 className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#e4e4e7]">
            <Gift className="w-3.5 h-3.5" />
            오늘의 미션
          </h3>
          <span className="font-mono-num text-[10.5px] text-[#8a8a93]">
            {addiction.todayWins}승 / {addiction.todayGames}판
          </span>
        </div>

        <div className="rounded-2xl bg-[#0f0f12] divide-y divide-white/[0.06]">
          {addiction.quests.map((q) => {
            const done = q.progress >= q.target;
            const ratio = Math.min(100, Math.round((q.progress / q.target) * 100));
            return (
              <div key={q.id} className="px-3.5 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#e4e4e7] truncate">
                      {q.title}
                    </div>
                    <div className="text-[10.5px] text-[#8a8a93] truncate">{q.desc}</div>
                  </div>
                  {q.claimed ? (
                    <span className="shrink-0 text-[10.5px] font-medium text-[#666670]">
                      완료
                    </span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() => handleClaimQuest(q.id)}
                      className="shrink-0 rounded-full bg-[#e4e4e7] px-3 py-1 font-mono-num text-[10.5px] font-semibold text-[#09090b] hover:bg-[#ffffff] cursor-pointer whitespace-nowrap"
                    >
                      +{q.rewardLp} LP
                    </button>
                  ) : (
                    <span className="shrink-0 font-mono-num text-[11px] font-medium text-[#b4b4bc]">
                      {q.progress}/{q.target}
                    </span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#26262b]">
                  <div
                    className={`h-full rounded-full ${
                      done ? 'bg-[#26d9a2]' : 'bg-[#e4e4e7]'
                    }`}
                    style={{width: `${ratio}%`}}
                  />
                </div>
              </div>
            );
          })}

          {allQuestsDone && !addiction.chestClaimed && (
            <div className="p-3">
              <button
                type="button"
                onClick={handleClaimChest}
                className="w-full h-9 rounded-full bg-[#f5c451] hover:bg-[#fde293] text-[12px] font-semibold text-[#3c2d00] cursor-pointer transition-colors"
              >
                오늘의 상자 열기 (+30 LP)
              </button>
            </div>
          )}

          {addiction.totalRevengeWins > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2.5 text-[11px] text-[#26d9a2]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Swords className="w-3.5 h-3.5" />
                오답 복습(R) 설욕 성공
              </span>
              <span className="font-mono-num font-semibold">
                {addiction.totalRevengeWins}회 · +{addiction.revengeRecoveredLp}LP
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Champion Mastery (Symbol M1~M7) */}
      {masteryTop.length > 0 && (
        <section>
          <div className="flex items-center justify-between px-1 pb-2">
            <h3 className="text-[11.5px] font-semibold text-[#e4e4e7]">종목 숙련도</h3>
            <span className="text-[10px] text-[#8a8a93]">M1–M7</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {masteryTop.map((m) => {
              const info = getMasteryLevel(m.xp);
              const wr = m.games > 0 ? Math.round((m.wins / m.games) * 100) : 0;
              return (
                <div
                  key={m.key}
                  className="rounded-2xl bg-[#0f0f12] px-3.5 py-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold text-[#f4f4f5]">{m.label}</span>
                    <span className="font-mono-num text-[11px] font-semibold text-[#e4e4e7]">
                      M{info.level}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#26262b]">
                    <div
                      className="h-full rounded-full bg-[#e4e4e7]"
                      style={{width: `${Math.max(8, Math.round(info.ratio * 100))}%`}}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono-num text-[10px] text-[#8a8a93]">
                    <span>{wr}% ({m.games}판)</span>
                    <span className="font-semibold text-[#f5c451]">{m.bestGrade}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5x / 10x Per-Leverage Win Rate */}
      <section>
        <h3 className="px-1 pb-2 text-[11.5px] font-semibold text-[#e4e4e7]">
          LP 반영 레버리지 전적
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {EMBLEM_LEVERAGES.map((tierLev) => {
            const st = track.levStats[tierLev] || {wins: 0, losses: 0, recent: []};
            const ws = computeWindowStats(st.recent);
            const active = currentLev === tierLev;
            return (
              <div
                key={tierLev}
                className={`rounded-2xl px-3.5 py-3 ${
                  active ? 'bg-[#242429]' : 'bg-[#0f0f12]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono-num text-[12.5px] font-semibold ${
                      active ? 'text-[#c2e7ff]' : 'text-[#e4e4e7]'
                    }`}
                  >
                    {tierLev}배
                  </span>
                  <span
                    className={`font-mono-num text-[13px] font-semibold ${
                      ws.winRate === null
                        ? 'text-[#666670]'
                        : ws.winRate >= HOT_STREAK_WIN_RATE
                          ? 'text-[#26d9a2]'
                          : ws.winRate < 50
                            ? 'text-[#ff6b81]'
                            : 'text-[#f5c451]'
                    }`}
                  >
                    {ws.winRate === null ? '-' : `${ws.winRate.toFixed(0)}%`}
                  </span>
                </div>
                <div className="mt-1 font-mono-num text-[10px] text-[#8a8a93]">
                  {ws.wins}승 {ws.losses}패 · 누적 {st.wins + st.losses}판
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 10 Tier Crests Gallery */}
      <section>
        <div className="flex items-center justify-between px-1 pb-2">
          <h3 className="text-[11.5px] font-semibold text-[#e4e4e7]">10대 티어 휘장</h3>
          <span className="font-mono-num text-[10px] text-[#8a8a93]">IV–I · Apex</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 rounded-2xl bg-[#0f0f12] p-2.5">
          {RANK_TIER_BASES.map((tier) => {
            const tierEmblem = getEmblemByIndex(tier.startIdx);
            const activeTier = emblem.base === tier.id;
            const reached = track.peakTierIdx >= tier.startIdx;
            return (
              <div
                key={tier.id}
                title={tier.label}
                className={`flex flex-col items-center rounded-xl px-1 py-2 text-center transition-colors ${
                  activeTier
                    ? 'bg-[#2a3140]'
                    : reached
                      ? 'bg-transparent'
                      : 'opacity-50'
                }`}
              >
                <RankCrest emblem={tierEmblem} size={32} dimmed={!reached && !activeTier} />
                <span
                  className={`mt-1 text-[9.5px] font-medium whitespace-nowrap ${
                    activeTier ? 'text-[#f4f4f5] font-semibold' : reached ? 'text-[#b4b4bc]' : 'text-[#666670]'
                  }`}
                >
                  {tier.shortLabel}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Infinite Cumulative Level Sheet */}
      <section>
        <h3 className="px-1 pb-2 text-[11.5px] font-semibold text-[#e4e4e7]">
          누적 레벨 (강등 없음)
        </h3>
        <div className="rounded-2xl bg-[#0f0f12] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[12.5px] font-medium text-[#e4e4e7]">돌파 기록 영구 합산</div>
              <div className="text-[10.5px] text-[#8a8a93]">5–50배 달성 횟수 누적</div>
            </div>
            <div className="text-right">
              <div className="font-mono-num text-[26px] leading-none font-bold tracking-[-0.03em] text-[#f4f4f5]">
                Lv.{level}
              </div>
              <div className="mt-1 font-mono-num text-[10px] text-[#8a8a93]">
                총 {track.promotions}회
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-white/[0.06] text-center font-mono-num">
            {([5, 10] as const).map((tierLev) => {
              const count = track.byTier[tierLev] || 0;
              return (
                <div key={tierLev} className="rounded-xl bg-[#193026]/70 py-2">
                  <div className="text-[10px] font-semibold text-[#26d9a2]">{tierLev}x</div>
                  <div
                    className={`mt-0.5 text-[14px] font-bold ${
                      count > 0 ? 'text-[#f4f4f5]' : 'text-[#666670]'
                    }`}
                  >
                    {count}
                  </div>
                </div>
              );
            })}
            {COUNT_ONLY_LEVERAGES.map((tierLev) => {
              const count = track.byTier[tierLev] || 0;
              return (
                <div key={tierLev} className="rounded-xl bg-[#1a1a1e] py-2">
                  <div className="text-[10px] font-medium text-[#b4b4bc]">{tierLev}x</div>
                  <div
                    className={`mt-0.5 text-[14px] font-bold ${
                      count > 0 ? 'text-[#f4f4f5]' : 'text-[#666670]'
                    }`}
                  >
                    {count}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Compact SFX Audition Row (BGM/SFX volume sliders live in 메뉴 tab) */}
      <section>
        <h3 className="px-1 pb-2 text-[11.5px] font-semibold text-[#e4e4e7]">
          효과음 미리듣기
        </h3>
        <div className="grid grid-cols-5 gap-1.5">
          {(
            [
              {label: '물방울', fn: () => playWaterDropSound(true)},
              {label: '보물', fn: () => playWinSound('S+')},
              {label: '펜타', fn: () => playStreakSound(5)},
              {label: '승급', fn: () => playPromoFanfare()},
              {label: '청산', fn: () => playLossSound(true)},
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => playPreview(item.fn)}
              className="h-8 rounded-full bg-[#0f0f12] text-[10.5px] font-medium text-[#e4e4e7] hover:bg-[#222732] cursor-pointer transition-colors truncate"
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Quiet Reset Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3 pb-1">
        <span className="text-[10px] text-[#666670] leading-snug">
          음량 조절은 메뉴 탭에서 변경할 수 있습니다.
        </span>
        <button
          type="button"
          onClick={handleReset}
          onBlur={() => setConfirmReset(false)}
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[10.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
            confirmReset
              ? 'bg-[#ff6b81] text-[#3e0b09]'
              : 'bg-[#0f0f12] text-[#b4b4bc] hover:bg-[#222732] hover:text-white'
          }`}
        >
          <RotateCcw className="w-3 h-3" />
          {confirmReset ? '다시 눌러 초기화' : '초기화'}
        </button>
      </div>
    </div>
  );
}

interface RankHudBannerProps {
  mode: RankGameMode | 'both';
  gameLev?: number;
}

function SingleRankHudCard({
  mode,
  lev,
  compact = false,
}: {
  mode: RankGameMode;
  lev: number;
  compact?: boolean;
}) {
  const progress = useRankProgress();
  const track = progress[mode];
  const level = getLevelFromPromotions(track.promotions);
  const safeLev = lev || 5;
  const emblem = getEmblemByIndex(track.emblemTierIdx);
  const ws = computeWindowStats(track.recentResults);
  const lpInfo = getApexTargetInfo(track.emblemTierIdx, track.lp);
  const modeLabel = '랜덤게임';

  return (
    <div
      className={`relative flex items-center gap-3.5 rounded-xl border bg-[#070b12] overflow-hidden ${
        compact ? 'px-3.5 py-3' : 'px-4 py-3.5'
      }`}
      style={{
        borderColor: emblem.border,
        backgroundImage: `radial-gradient(circle at ${compact ? '18%' : '14%'} 50%, ${emblem.glow} 0%, rgba(9,13,20,0.95) 56%, #070b12 100%)`,
      }}
    >
      <div className="shrink-0 flex items-center justify-center">
        <RankCrest emblem={emblem} size={compact ? 84 : 102} glow showDivision />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-300">
              <Shield className="w-3.5 h-3.5 shrink-0" style={{color: emblem.accentSoft}} />
              <span className="truncate">{modeLabel}</span>
              <span className="text-slate-500">·</span>
              <span className="font-mono-num text-[10px] text-slate-400">
                {safeLev === 5 || safeLev === 10 ? `${safeLev}x LP 반영` : `${safeLev}x 횟수만`}
              </span>
            </div>
            <div
              className="flex flex-wrap items-baseline gap-2 text-[19px] leading-tight font-black tracking-[-0.02em]"
              style={{color: emblem.accentSoft}}
            >
              <span>{emblem.name}</span>
              <span className="font-mono-num text-[15px] text-white">
                {track.lp} LP
              </span>
              {track.lastLpDelta !== null && (
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    track.lastLpDelta >= 0 ? 'text-[#00c087]' : 'text-[#f6465d]'
                  }`}
                >
                  ({track.lastLpDelta >= 0 ? `+${track.lastLpDelta}` : track.lastLpDelta})
                </span>
              )}
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="font-mono-num text-[24px] leading-none font-black tracking-[-0.03em] text-white">
              Lv.{level}
            </div>
            <div className="font-mono-num text-[9.5px] text-slate-400 mt-0.5">
              돌파 {track.promotions}회
            </div>
          </div>
        </div>

        {/* LP Progress Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-300 font-semibold">
              {lpInfo.nextLabel ? `승급 목표: ${lpInfo.nextLabel}` : '최상위 챌린저 무한 LP'}
            </span>
            <span className="font-mono-num font-bold" style={{color: emblem.accentSoft}}>
              {lpInfo.targetLp ? `${track.lp} / ${lpInfo.targetLp} LP` : `${track.lp} LP`}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(track.lp > 0 ? 5 : 0, Math.round(lpInfo.ratio * 100))}%`,
                background: `linear-gradient(90deg, ${emblem.accent}, ${emblem.accentSoft})`,
              }}
            />
          </div>
        </div>

        {/* Dots + Win Rate + 20x~50x count-only */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-2">
            <RecentResultStrip recent={track.recentResults} />
            <span className="font-mono-num text-[9.5px] text-slate-400">
              {ws.winRate !== null ? `승률 ${ws.winRate.toFixed(0)}%` : '-'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono-num text-[9.5px] text-slate-400">
            <span>20x:{track.byTier[20] || 0}</span>
            <span>30x:{track.byTier[30] || 0}</span>
            <span>50x:{track.byTier[50] || 0}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Prominent LoL LP & Crest banner displayed inside Tab / Backquote status HUDs. */
export function RankHudBanner({mode, gameLev = 5}: RankHudBannerProps) {
  void mode;
  return <SingleRankHudCard mode="game" lev={gameLev} />;
}
