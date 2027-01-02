import {useEffect, useState} from 'react';
import {
  Flame,
  Gift,
  Music,
  RotateCcw,
  Shield,
  ShieldAlert,
  Swords,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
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
  getSfxVolume,
  isSfxMuted,
  playLossSound,
  playPromoFanfare,
  playQuestClaimSound,
  playStreakSound,
  playWaterDropSound,
  playWinSound,
  setSfxMuted,
  setSfxVolume,
  toggleSfxMuted,
} from './gameSounds';
import {
  getBgmVolume,
  isBgmMuted,
  setBgmGameState,
  setBgmMuted,
  setBgmVolume,
  toggleBgmMuted,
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
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{width: size, height: size}}
    >
      {glow && !dimmed && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[-18%] rounded-full blur-xl opacity-85"
          style={{
            background: `radial-gradient(circle, ${emblem.glow} 0%, transparent 72%)`,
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
            fill="#0b1019"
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
          className={`relative z-10 h-full w-full object-contain select-none ${
            dimmed ? 'opacity-35 grayscale contrast-90' : 'mix-blend-lighten'
          }`}
          style={{
            WebkitMaskImage:
              'radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 60%, rgba(0,0,0,0) 99%)',
            maskImage:
              'radial-gradient(circle at 50% 50%, rgba(0,0,0,1) 60%, rgba(0,0,0,0) 99%)',
          }}
        />
      )}
      {showDivision && (
        <span
          className="absolute -bottom-0.5 left-1/2 z-20 -translate-x-1/2 rounded border bg-[#06090f]/95 px-1.5 py-[1px] font-mono-num text-[8.5px] leading-none font-black tracking-[0.06em]"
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
                  ? 'bg-[#00e68a]'
                  : 'bg-[#ff3855]'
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
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-white/[0.12] bg-[#0b111c] p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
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

/** Right wing Level/Rank tab with authentic 10-tier LoL LP showcase & separate infinite Level box. */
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
  const [muted, setMuted] = useState(() => isSfxMuted());
  const [sfxVol, setSfxVol] = useState(() => Math.round(getSfxVolume() * 100));
  const [bgmMuted, setBgmMutedState] = useState(() => isBgmMuted());
  const [bgmVol, setBgmVol] = useState(() => Math.round(getBgmVolume() * 100));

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
    <div className="flex flex-1 min-h-0 flex-col overflow-y-auto overflow-x-hidden px-3 py-3 space-y-3">
      {/* Season & Audio Mixer (BGM + SFX) */}
      <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#06090f] px-2.5 py-2">
        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
          <span className="font-mono-num font-bold text-slate-300">
            {addiction.seasonKey} · 최고 {addiction.bestWinStreak}연승
          </span>
          <button
            type="button"
            onClick={() => {
              const next = toggleBgmMuted();
              setBgmMutedState(next);
              if (!next) unlockBgmOnGesture();
            }}
            className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.03] px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-300 hover:bg-white/[0.07] cursor-pointer whitespace-nowrap"
          >
            <Music className={`w-3 h-3 ${bgmMuted ? 'text-slate-500' : 'text-amber-300'}`} />
            {bgmMuted ? 'BGM 꺼짐' : `BGM ${bgmVol}%`}
          </button>
        </div>

        {/* BGM Volume */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 text-[9px] font-semibold text-slate-400 shrink-0">BGM</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={bgmMuted ? 0 : bgmVol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setBgmVol(v);
              setBgmVolume(v / 100);
              if (v > 0 && bgmMuted) {
                setBgmMuted(false);
                setBgmMutedState(false);
              }
              unlockBgmOnGesture();
            }}
            aria-label="배경음악 볼륨"
            className="h-1 flex-1 min-w-0 accent-amber-400 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setMuted(toggleSfxMuted())}
            className="inline-flex shrink-0 items-center gap-0.5 rounded border border-white/[0.1] bg-white/[0.03] px-1.5 py-[2px] text-[9px] font-semibold text-slate-300 hover:bg-white/[0.07] cursor-pointer whitespace-nowrap"
          >
            {muted ? <VolumeX className="w-2.5 h-2.5 text-slate-500" /> : <Volume2 className="w-2.5 h-2.5 text-emerald-300" />}
            {muted ? 'OFF' : `${sfxVol}%`}
          </button>
        </div>

        {/* SFX Volume */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 text-[9px] font-semibold text-slate-400 shrink-0">SFX</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={muted ? 0 : sfxVol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setSfxVol(v);
              setSfxVolume(v / 100);
              if (v > 0 && muted) {
                setSfxMuted(false);
                setMuted(false);
              }
            }}
            aria-label="효과음 볼륨"
            className="h-1 flex-1 min-w-0 accent-emerald-400 cursor-pointer"
          />
        </div>

        {/* SFX Audition Buttons (Clean 5-col grid so labels never overflow panel width) */}
        <div className="grid grid-cols-5 gap-1">
          <button
            type="button"
            onClick={() => {
              if (muted) { setSfxMuted(false); setMuted(false); }
              playWaterDropSound(true);
            }}
            className="rounded border border-cyan-400/30 bg-cyan-500/12 px-1 py-[3px] text-[9px] font-bold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer truncate"
          >
            물방울
          </button>
          <button
            type="button"
            onClick={() => {
              if (muted) { setSfxMuted(false); setMuted(false); }
              playWinSound('S+');
            }}
            className="rounded border border-emerald-400/30 bg-emerald-500/12 px-1 py-[3px] text-[9px] font-bold text-emerald-200 hover:bg-emerald-500/20 cursor-pointer truncate"
          >
            보물
          </button>
          <button
            type="button"
            onClick={() => {
              if (muted) { setSfxMuted(false); setMuted(false); }
              playStreakSound(5);
            }}
            className="rounded border border-amber-400/30 bg-amber-500/12 px-1 py-[3px] text-[9px] font-bold text-amber-200 hover:bg-amber-500/20 cursor-pointer truncate"
          >
            펜타
          </button>
          <button
            type="button"
            onClick={() => {
              if (muted) { setSfxMuted(false); setMuted(false); }
              playPromoFanfare();
            }}
            className="rounded border border-sky-400/30 bg-sky-500/12 px-1 py-[3px] text-[9px] font-bold text-sky-200 hover:bg-sky-500/20 cursor-pointer truncate"
          >
            승급
          </button>
          <button
            type="button"
            onClick={() => {
              if (muted) { setSfxMuted(false); setMuted(false); }
              playLossSound(true);
            }}
            className="rounded border border-rose-400/30 bg-rose-500/12 px-1 py-[3px] text-[9px] font-bold text-rose-200 hover:bg-rose-500/20 cursor-pointer truncate"
          >
            청산
          </button>
        </div>
      </div>

      {/* Match Pace Selector (Solves slow 10-trade sets!) */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#06090f] px-2 py-1">
        <span className="text-[9.5px] font-semibold text-slate-400 whitespace-nowrap">
          1세트 길이
        </span>
        <div className="flex items-center gap-1">
          {RPS_SET_SIZE_OPTIONS.map((sz) => {
            const active = rpsSetSize === sz;
            const lbl = sz === 3 ? '3판 스피드' : sz === 5 ? '5판' : '10판';
            return (
              <button
                key={sz}
                type="button"
                onClick={() => updateRpsSetSize(sz)}
                className={`rounded-md border px-2 py-0.5 text-[9.5px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                }`}
              >
                {lbl}
              </button>
            );
          })}
        </div>
      </div>

      {/* HERO: Authentic LoL Ranked Crest & LP Display */}
      <section
        className="relative flex flex-col items-center rounded-xl border bg-[#070b12] px-3 pt-3.5 pb-3 text-center overflow-hidden"
        style={{
          borderColor: emblem.border,
          backgroundImage: `radial-gradient(circle at 50% 28%, ${emblem.glow} 0%, rgba(9,13,20,0.92) 60%, #070b12 100%)`,
        }}
      >
        <div className="flex w-full items-center justify-between text-[10px]">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
            <Shield className="w-3 h-3" style={{color: emblem.accentSoft}} />
            랭크 티어 (5배·10배)
          </span>
          <span
            className={`font-mono-num text-[9.5px] font-bold ${
              isCurrentLevEmblem ? 'text-[#00e68a]' : 'text-amber-300'
            }`}
          >
            {isCurrentLevEmblem ? `${currentLev}x LP 반영` : `${currentLev}x 횟수만`}
          </span>
        </div>

        <div className="my-2 flex items-center justify-center">
          <RankCrest emblem={emblem} size={126} glow showDivision />
        </div>

        <div
          className="text-[20px] font-black tracking-[-0.02em]"
          style={{color: emblem.accentSoft}}
        >
          {emblem.name}
        </div>

        <div className="mt-1 flex items-center justify-center gap-2">
          <span className="font-mono-num text-[24px] leading-none font-black text-white">
            {track.lp}
            <span className="ml-0.5 text-[13px] font-bold text-slate-400">LP</span>
          </span>
          {track.lastLpDelta !== null && (
            <span
              className={`rounded-md border px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold ${
                track.lastLpDelta >= 0
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {track.lastLpDelta >= 0 ? `+${track.lastLpDelta}` : track.lastLpDelta} LP
            </span>
          )}
        </div>

        <div className="mt-1 font-mono-num text-[9.5px] text-slate-400">
          최고 {peakEmblem.name} ({track.peakLp}LP) · 승급{' '}
          <span className="text-[#00e68a] font-bold">{track.crestPromotions}</span> · 강등{' '}
          <span className="text-[#ff3855] font-bold">{track.demotions}</span>
        </div>

        {/* Status Chips (Promo Series / Streak Title / Hot Streak / Shield) */}
        {track.promoSeries && (
          <div className="mt-2 w-full rounded-lg border border-amber-400/50 bg-amber-500/12 px-2.5 py-1.5 text-center">
            <div className="text-[10px] font-black text-amber-200">
              {track.promoSeries.targetName} 승급전 (3판 2선승)
            </div>
            <div className="mt-1 flex items-center justify-center gap-2">
              {[0, 1, 2].map((i) => {
                const r = track.promoSeries?.results[i];
                return (
                  <span
                    key={i}
                    className={`inline-block h-3 w-3 rounded-full border ${
                      r === 1
                        ? 'border-emerald-300 bg-[#00e68a]'
                        : r === 0
                          ? 'border-rose-300 bg-[#ff3855]'
                          : 'border-amber-200/40 bg-black/40'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
          {streakTitle && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/18 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
              <Flame className="w-2.5 h-2.5" />
              {track.winStreak}연승 · {streakTitle}
            </span>
          )}
          {winStats.isHotStreak && (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
              승률 {HOT_STREAK_WIN_RATE}%↑ (+8 LP)
            </span>
          )}
          {track.emblemTierIdx > 0 && !track.demotionShield && track.lp === 0 && (
            <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/45 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">
              <ShieldAlert className="w-2.5 h-2.5" />
              강등 위험
            </span>
          )}
          {track.lastEmblemEvent === 'promoted' && (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
              <TrendingUp className="w-2.5 h-2.5" />
              최근 승급
            </span>
          )}
          {track.lastEmblemEvent === 'demoted' && (
            <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/12 px-1.5 py-0.5 text-[9px] font-bold text-rose-200">
              <TrendingDown className="w-2.5 h-2.5" />
              최근 강등
            </span>
          )}
        </div>

        {/* LP Progress Bar */}
        <div className="mt-3 w-full space-y-1.5 text-left">
          <div className="flex items-center justify-between text-[10px]">
            {lpInfo.nextLabel ? (
              <>
                <span className="text-slate-300 font-semibold">
                  다음: <strong className="text-white">{lpInfo.nextLabel}</strong>
                </span>
                <span className="font-mono-num font-bold" style={{color: emblem.accentSoft}}>
                  {lpInfo.targetLp
                    ? `${track.lp} / ${lpInfo.targetLp} LP (${Math.max(0, lpInfo.targetLp - track.lp)}남음)`
                    : `${track.lp} LP`}
                </span>
              </>
            ) : (
              <>
                <span className="text-[#fef08a] font-bold">최상위 챌린저</span>
                <span className="font-mono-num font-bold text-[#fef08a]">
                  무한 LP 경쟁 ({track.lp} LP)
                </span>
              </>
            )}
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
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
            <span className="font-mono-num text-[9.5px] text-slate-400">
              {winStats.winRate !== null ? `승률 ${winStats.winRate.toFixed(0)}%` : '전적 대기'}
              {track.winStreak >= 2 ? ` · ${track.winStreak}연승` : ''}
              {track.lossStreak >= 2 ? ` · ${track.lossStreak}연패` : ''}
            </span>
          </div>

          <div className="text-[9px] leading-snug text-slate-500 pt-0.5">
            승 +28LP (10x +4 · 연승 +4~8 · 승률70%↑ +8) · 패 -18LP (청산 -28)
            <br />
            100LP 승급(초과분 이월) · 0LP 보호 1회 소진 후 패배 시 75LP 강등
          </div>
        </div>
      </section>

      {/* Daily Quests (3 Missions + Daily Chest) */}
      <section className="rounded-xl border border-white/[0.1] bg-[#070b12] p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5 text-amber-300" />
            <span className="text-[10.5px] font-bold text-slate-200">오늘의 미션 3</span>
          </div>
          <span className="font-mono-num text-[9.5px] text-slate-400">
            오늘 {addiction.todayWins}승/{addiction.todayGames}판
          </span>
        </div>

        <div className="space-y-1.5">
          {addiction.quests.map((q) => {
            const done = q.progress >= q.target;
            const ratio = Math.min(100, Math.round((q.progress / q.target) * 100));
            return (
              <div
                key={q.id}
                className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-slate-200 truncate">
                      {q.title}
                    </div>
                    <div className="text-[9px] text-slate-400 truncate">{q.desc}</div>
                  </div>
                  {q.claimed ? (
                    <span className="shrink-0 font-mono-num text-[9px] font-bold text-slate-500">
                      완료
                    </span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() => handleClaimQuest(q.id)}
                      className="shrink-0 rounded-md border border-emerald-400/55 bg-emerald-500/20 px-1.5 py-0.5 font-mono-num text-[9px] font-black text-emerald-200 hover:bg-emerald-500/30 cursor-pointer whitespace-nowrap"
                    >
                      +{q.rewardLp}LP 받기
                    </button>
                  ) : (
                    <span className="shrink-0 font-mono-num text-[9.5px] font-bold text-slate-300">
                      {q.progress}/{q.target}
                    </span>
                  )}
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className={`h-full rounded-full ${
                      done ? 'bg-[#00e68a]' : 'bg-sky-400'
                    }`}
                    style={{width: `${ratio}%`}}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {allQuestsDone && !addiction.chestClaimed && (
          <button
            type="button"
            onClick={handleClaimChest}
            className="w-full h-8 rounded-lg border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 text-[10.5px] font-black text-amber-100 cursor-pointer"
          >
            오늘의 상자 열기 (+30 LP 보너스)
          </button>
        )}

        {addiction.totalRevengeWins > 0 && (
          <div className="flex items-center justify-between pt-0.5 text-[9.5px] text-emerald-300">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Swords className="w-3 h-3" />
              오답 복습(R) 설욕 성공
            </span>
            <span className="font-mono-num font-bold">
              {addiction.totalRevengeWins}회 (+{addiction.revengeRecoveredLp}LP)
            </span>
          </div>
        )}
      </section>

      {/* Champion Mastery (Symbol M1~M7) */}
      {masteryTop.length > 0 && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[10.5px] font-bold text-slate-200">종목 숙련도 (M1~M7)</span>
            <span className="text-[9px] text-slate-500">최고 등급 포함</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {masteryTop.map((m) => {
              const info = getMasteryLevel(m.xp);
              const wr = m.games > 0 ? Math.round((m.wins / m.games) * 100) : 0;
              return (
                <div
                  key={m.key}
                  className="rounded-lg border border-white/[0.08] bg-white/[0.025] px-2 py-1.5 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-extrabold text-white">{m.label}</span>
                    <span className="font-mono-num text-[9.5px] font-black text-sky-300">
                      M{info.level}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-200"
                      style={{width: `${Math.max(8, Math.round(info.ratio * 100))}%`}}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono-num text-[8.5px] text-slate-400">
                    <span>{wr}% ({m.games}판)</span>
                    <span className="font-bold text-amber-200">최고 {m.bestGrade}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5x / 10x Per-Leverage Win Rate Cards */}
      <section className="space-y-1.5">
        <div className="px-0.5 text-[10.5px] font-bold text-slate-200">LP 반영 레버리지 전적</div>
        <div className="grid grid-cols-2 gap-1.5">
          {EMBLEM_LEVERAGES.map((tierLev) => {
            const st = track.levStats[tierLev] || {wins: 0, losses: 0, recent: []};
            const ws = computeWindowStats(st.recent);
            return (
              <div
                key={tierLev}
                className={`rounded-lg border px-2.5 py-2 ${
                  currentLev === tierLev
                    ? 'border-[#38bdf8]/45 bg-[#38bdf8]/[0.08]'
                    : 'border-white/[0.08] bg-white/[0.025]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[11px] font-extrabold text-white">
                    {tierLev}배
                  </span>
                  <span
                    className={`font-mono-num text-[11px] font-extrabold ${
                      ws.winRate === null
                        ? 'text-slate-500'
                        : ws.winRate >= HOT_STREAK_WIN_RATE
                          ? 'text-[#00e68a]'
                          : ws.winRate < 50
                            ? 'text-[#ff3855]'
                            : 'text-amber-300'
                    }`}
                  >
                    {ws.winRate === null ? '-' : `${ws.winRate.toFixed(0)}%`}
                  </span>
                </div>
                <div className="mt-0.5 font-mono-num text-[9.5px] text-slate-400">
                  최근 {ws.wins}승 {ws.losses}패 (누적 {st.wins + st.losses}판)
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 10 Official-Style LoL Tier Crests Gallery */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[10.5px] font-bold text-slate-200">10대 티어 휘장</span>
          <span className="font-mono-num text-[9.5px] text-slate-500">IV → I · Apex</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {RANK_TIER_BASES.map((tier) => {
            const tierEmblem = getEmblemByIndex(tier.startIdx);
            const activeTier = emblem.base === tier.id;
            const reached = track.peakTierIdx >= tier.startIdx;
            return (
              <div
                key={tier.id}
                title={tier.label}
                className={`flex flex-col items-center rounded-lg border px-1 py-1.5 text-center ${
                  activeTier
                    ? 'bg-white/[0.08]'
                    : reached
                      ? 'border-white/[0.12] bg-white/[0.02]'
                      : 'border-white/[0.05] bg-[#06090f]'
                }`}
                style={{
                  borderColor: activeTier ? tier.border : undefined,
                }}
              >
                <RankCrest emblem={tierEmblem} size={34} dimmed={!reached && !activeTier} />
                <span
                  className={`mt-1 text-[8.5px] font-bold whitespace-nowrap ${
                    activeTier ? 'text-white' : reached ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {tier.shortLabel}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Separate Infinite Level & 20x~50x Count-Only Box */}
      <section className="rounded-xl border border-white/[0.1] bg-[#070b12] p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-bold text-slate-200">누적 레벨 (강등 없음)</div>
            <div className="text-[9px] text-slate-500">5~50배 돌파 횟수 영구 합산</div>
          </div>
          <div className="text-right">
            <span className="font-mono-num text-[21px] leading-none font-black text-white">
              Lv.{level}
            </span>
            <div className="font-mono-num text-[9px] text-slate-400 mt-0.5">
              총 {track.promotions}회
            </div>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {([5, 10] as const).map((tierLev) => {
            const count = track.byTier[tierLev] || 0;
            return (
              <div
                key={tierLev}
                className="rounded-lg border border-emerald-400/25 bg-emerald-500/[0.06] px-1 py-1 text-center font-mono-num"
              >
                <div className="text-[9px] font-bold text-emerald-300">{tierLev}x</div>
                <div
                  className={`text-[12px] font-extrabold ${
                    count > 0 ? 'text-white' : 'text-slate-600'
                  }`}
                >
                  {count}
                </div>
                <div className="font-sans text-[7px] text-emerald-200/75">LP+Lv</div>
              </div>
            );
          })}
          {COUNT_ONLY_LEVERAGES.map((tierLev) => {
            const count = track.byTier[tierLev] || 0;
            return (
              <div
                key={tierLev}
                className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-1 py-1 text-center font-mono-num"
              >
                <div className="text-[9px] font-bold text-slate-300">{tierLev}x</div>
                <div
                  className={`text-[12px] font-extrabold ${
                    count > 0 ? 'text-white' : 'text-slate-600'
                  }`}
                >
                  {count}
                </div>
                <div className="font-sans text-[7px] text-slate-500">횟수만</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subtle Reset Control */}
      <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between gap-2">
        <span className="text-[9px] text-slate-500 leading-snug">
          티어·LP는 5·10배로 변동, 레벨(횟수)은 영구 누적됩니다.
        </span>
        <button
          type="button"
          onClick={handleReset}
          onBlur={() => setConfirmReset(false)}
          className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[9.5px] font-semibold whitespace-nowrap cursor-pointer ${
            confirmReset
              ? 'border-[#ff3855]/60 bg-[#ff3855]/18 text-rose-100'
              : 'border-white/[0.09] bg-transparent text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
          }`}
        >
          <RotateCcw className="w-2.5 h-2.5" />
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
                    track.lastLpDelta >= 0 ? 'text-[#00e68a]' : 'text-[#ff3855]'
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
