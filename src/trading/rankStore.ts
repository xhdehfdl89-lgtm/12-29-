import {useEffect, useState} from 'react';
import ironCrestImg from '../assets/images/rank_crest_iron_1798865581694.jpg';
import bronzeCrestImg from '../assets/images/rank_crest_bronze_1798864188223.jpg';
import silverCrestImg from '../assets/images/rank_crest_silver_1798864189997.jpg';
import goldCrestImg from '../assets/images/rank_crest_gold_1798864190763.jpg';
import platinumCrestImg from '../assets/images/rank_crest_platinum_1798865582625.jpg';
import emeraldCrestImg from '../assets/images/rank_crest_emerald_1798865583277.jpg';
import diamondCrestImg from '../assets/images/rank_crest_diamond_1798864190032.jpg';
import masterCrestImg from '../assets/images/rank_crest_master_1798865582910.jpg';
import grandmasterCrestImg from '../assets/images/rank_crest_grandmaster_1798865582696.jpg';
import challengerCrestImg from '../assets/images/rank_crest_challenger_1798864192623.jpg';

export type RankGameMode = 'game';

export const RANK_STORAGE_KEY = 'trading_rank_progress_v1';
export const RANK_UPDATE_EVENT = 'trading-rank-progress-update';

/** Only 5x and 10x leverage participate in the LoL LP & Crest system. */
export const EMBLEM_LEVERAGES = [5, 10] as const;
/** 20x, 30x, and 50x only accumulate pass counts and infinite Level (Lv.N). */
export const COUNT_ONLY_LEVERAGES = [20, 30, 50] as const;
export const LEVERAGE_TIERS = [5, 10, 20, 30, 50] as const;

export const LP_PER_DIVISION = 100;
export const DEMOTE_RESET_LP = 75;
export const GM_LP_THRESHOLD = 200;
export const CHALLENGER_LP_THRESHOLD = 500;
export const ROLLING_WINDOW = 10;
export const HOT_STREAK_MIN_GAMES = 5;
export const HOT_STREAK_WIN_RATE = 70;

export type RankTierBaseId =
  | 'iron'
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'emerald'
  | 'diamond'
  | 'master'
  | 'grandmaster'
  | 'challenger';

export interface RankTierBaseDef {
  id: RankTierBaseId;
  label: string;
  shortLabel: string;
  accent: string;
  accentSoft: string;
  glow: string;
  border: string;
  image: string;
  isApex: boolean;
  startIdx: number;
}

export const RANK_TIER_BASES: RankTierBaseDef[] = [
  {
    id: 'iron',
    label: '아이언',
    shortLabel: '아이언',
    accent: '#64748b',
    accentSoft: '#cbd5e1',
    glow: 'rgba(100, 116, 139, 0.30)',
    border: 'rgba(148, 163, 184, 0.38)',
    image: ironCrestImg,
    isApex: false,
    startIdx: 0,
  },
  {
    id: 'bronze',
    label: '브론즈',
    shortLabel: '브론즈',
    accent: '#b45309',
    accentSoft: '#f5b97d',
    glow: 'rgba(180, 83, 9, 0.36)',
    border: 'rgba(217, 119, 6, 0.44)',
    image: bronzeCrestImg,
    isApex: false,
    startIdx: 4,
  },
  {
    id: 'silver',
    label: '실버',
    shortLabel: '실버',
    accent: '#94a3b8',
    accentSoft: '#e2e8f0',
    glow: 'rgba(148, 163, 184, 0.36)',
    border: 'rgba(203, 213, 225, 0.48)',
    image: silverCrestImg,
    isApex: false,
    startIdx: 8,
  },
  {
    id: 'gold',
    label: '골드',
    shortLabel: '골드',
    accent: '#eab308',
    accentSoft: '#fef08a',
    glow: 'rgba(250, 204, 21, 0.38)',
    border: 'rgba(251, 191, 36, 0.52)',
    image: goldCrestImg,
    isApex: false,
    startIdx: 12,
  },
  {
    id: 'platinum',
    label: '플래티넘',
    shortLabel: '플래',
    accent: '#14b8a6',
    accentSoft: '#99f6e4',
    glow: 'rgba(20, 184, 166, 0.40)',
    border: 'rgba(45, 212, 191, 0.52)',
    image: platinumCrestImg,
    isApex: false,
    startIdx: 16,
  },
  {
    id: 'emerald',
    label: '에메랄드',
    shortLabel: '에메',
    accent: '#10b981',
    accentSoft: '#a7f3d0',
    glow: 'rgba(16, 185, 129, 0.42)',
    border: 'rgba(52, 211, 153, 0.55)',
    image: emeraldCrestImg,
    isApex: false,
    startIdx: 20,
  },
  {
    id: 'diamond',
    label: '다이아몬드',
    shortLabel: '다이아',
    accent: '#38bdf8',
    accentSoft: '#bae6fd',
    glow: 'rgba(56, 189, 248, 0.44)',
    border: 'rgba(125, 211, 252, 0.58)',
    image: diamondCrestImg,
    isApex: false,
    startIdx: 24,
  },
  {
    id: 'master',
    label: '마스터',
    shortLabel: '마스터',
    accent: '#a855f7',
    accentSoft: '#e9d5ff',
    glow: 'rgba(168, 85, 247, 0.46)',
    border: 'rgba(192, 132, 252, 0.60)',
    image: masterCrestImg,
    isApex: true,
    startIdx: 28,
  },
  {
    id: 'grandmaster',
    label: '그랜드마스터',
    shortLabel: '그마',
    accent: '#f43f5e',
    accentSoft: '#fecdd3',
    glow: 'rgba(244, 63, 94, 0.48)',
    border: 'rgba(251, 113, 133, 0.62)',
    image: grandmasterCrestImg,
    isApex: true,
    startIdx: 29,
  },
  {
    id: 'challenger',
    label: '챌린저',
    shortLabel: '챌린저',
    accent: '#facc15',
    accentSoft: '#fef9c3',
    glow: 'rgba(250, 204, 21, 0.52)',
    border: 'rgba(253, 224, 71, 0.68)',
    image: challengerCrestImg,
    isApex: true,
    startIdx: 30,
  },
];

export interface EmblemRankDef {
  idx: number;
  base: RankTierBaseId;
  tierLabel: string;
  name: string;
  shortName: string;
  division: string;
  isApex: boolean;
  accent: string;
  accentSoft: string;
  glow: string;
  border: string;
  image: string;
}

const STANDARD_DIVISIONS = ['IV', 'III', 'II', 'I'] as const;

export const EMBLEM_RANKS: EmblemRankDef[] = (() => {
  const out: EmblemRankDef[] = [];
  for (const tier of RANK_TIER_BASES) {
    if (!tier.isApex) {
      for (const div of STANDARD_DIVISIONS) {
        out.push({
          idx: out.length,
          base: tier.id,
          tierLabel: tier.label,
          name: `${tier.label} ${div}`,
          shortName: `${tier.shortLabel} ${div}`,
          division: div,
          isApex: false,
          accent: tier.accent,
          accentSoft: tier.accentSoft,
          glow: tier.glow,
          border: tier.border,
          image: tier.image,
        });
      }
    } else {
      out.push({
        idx: out.length,
        base: tier.id,
        tierLabel: tier.label,
        name: tier.label,
        shortName: tier.shortLabel,
        division: tier.id === 'master' ? 'M' : tier.id === 'grandmaster' ? 'GM' : 'C',
        isApex: true,
        accent: tier.accent,
        accentSoft: tier.accentSoft,
        glow: tier.glow,
        border: tier.border,
        image: tier.image,
      });
    }
  }
  return out;
})();

export const MASTER_IDX = 28;
export const GM_IDX = 29;
export const CHALLENGER_IDX = 30;
export const MAX_EMBLEM_IDX = EMBLEM_RANKS.length - 1;

export interface LeverageWinStats {
  wins: number;
  losses: number;
  recent: number[];
}

export interface PromoSeriesState {
  targetIdx: number;
  targetName: string;
  /** 1 = win, 0 = loss, max 3 games (2 wins = promote, 2 losses = stay at 80 LP). */
  results: number[];
}

export interface RankTrack {
  /** Axis 1: Infinite Level passes across ALL leverages (5x, 10x, 20x, 30x, 50x). Never demotes. */
  promotions: number;
  /** Pass count per leverage tier (5, 10, 20, 30, 50). */
  byTier: Record<number, number>;

  /** Axis 2: Authentic LoL LP Ranked Ladder (0..30), 5x & 10x ONLY. */
  emblemTierIdx: number;
  lp: number;
  demotionShield: boolean;
  promoSeries: PromoSeriesState | null;
  peakTierIdx: number;
  peakLp: number;
  winStreak: number;
  lossStreak: number;
  lastLpDelta: number | null;
  crestPromotions: number;
  demotions: number;
  /** Rolling last 10 results (1 = win, 0 = loss) on 5x/10x. */
  recentResults: number[];
  levStats: Record<number, LeverageWinStats>;
  lastEmblemEvent: 'promoted' | 'demoted' | 'shielded' | null;
  lastEmblemAt: number | null;

  lastPromotedAt: number | null;
  lastFromLev: number | null;
  lastToLev: number | null;
  lastRoiPct: number | null;
}

export interface RankProgressState {
  version: 3;
  game: RankTrack;
}

function emptyLevStats(): LeverageWinStats {
  return {wins: 0, losses: 0, recent: []};
}

function createEmptyTrack(): RankTrack {
  return {
    promotions: 0,
    byTier: {5: 0, 10: 0, 20: 0, 30: 0, 50: 0},
    emblemTierIdx: 0, // Start at 아이언 IV 0 LP
    lp: 0,
    demotionShield: true,
    promoSeries: null,
    peakTierIdx: 0,
    peakLp: 0,
    winStreak: 0,
    lossStreak: 0,
    lastLpDelta: null,
    crestPromotions: 0,
    demotions: 0,
    recentResults: [],
    levStats: {
      5: emptyLevStats(),
      10: emptyLevStats(),
    },
    lastEmblemEvent: null,
    lastEmblemAt: null,
    lastPromotedAt: null,
    lastFromLev: null,
    lastToLev: null,
    lastRoiPct: null,
  };
}

function createDefaultState(): RankProgressState {
  return {
    version: 3,
    game: createEmptyTrack(),
  };
}

function sanitizeRecent(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => (Number(v) > 0 ? 1 : 0)).slice(-ROLLING_WINDOW);
}

function sanitizeLevStats(raw: unknown): LeverageWinStats {
  if (!raw || typeof raw !== 'object') return emptyLevStats();
  const r = raw as Record<string, unknown>;
  return {
    wins: Number.isFinite(Number(r.wins)) && Number(r.wins) > 0 ? Math.floor(Number(r.wins)) : 0,
    losses: Number.isFinite(Number(r.losses)) && Number(r.losses) > 0 ? Math.floor(Number(r.losses)) : 0,
    recent: sanitizeRecent(r.recent),
  };
}

function clampEmblemIdx(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_EMBLEM_IDX, Math.floor(n)));
}

function resolveApexIdx(lp: number): number {
  if (lp >= CHALLENGER_LP_THRESHOLD) return CHALLENGER_IDX;
  if (lp >= GM_LP_THRESHOLD) return GM_IDX;
  return MASTER_IDX;
}

function compareRank(aIdx: number, aLp: number, bIdx: number, bLp: number): number {
  if (aIdx !== bIdx) return aIdx - bIdx;
  return aLp - bLp;
}

function sanitizeTrack(raw: unknown, fileVersion: number): RankTrack {
  const base = createEmptyTrack();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;

  const rawByTier =
    r.byTier && typeof r.byTier === 'object' ? (r.byTier as Record<string, unknown>) : {};
  let sum = 0;
  for (const t of LEVERAGE_TIERS) {
    const v = Number(rawByTier[String(t)]);
    const clean = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
    base.byTier[t] = clean;
    sum += clean;
  }
  const rawPromos = Number(r.promotions);
  base.promotions =
    Number.isFinite(rawPromos) && rawPromos >= 0 ? Math.max(Math.floor(rawPromos), sum) : sum;

  if (fileVersion >= 3) {
    base.emblemTierIdx = clampEmblemIdx(r.emblemTierIdx);
    const rawLp = Number(r.lp);
    base.lp = Number.isFinite(rawLp) && rawLp >= 0 ? Math.floor(rawLp) : 0;
    if (base.emblemTierIdx >= MASTER_IDX) {
      base.emblemTierIdx = resolveApexIdx(base.lp);
    } else if (base.lp >= LP_PER_DIVISION) {
      base.lp = LP_PER_DIVISION - 1;
    }
    base.demotionShield = r.demotionShield !== false;
    const rawPromo = r.promoSeries as Record<string, unknown> | null | undefined;
    if (
      rawPromo &&
      typeof rawPromo === 'object' &&
      Array.isArray(rawPromo.results) &&
      Number.isFinite(Number(rawPromo.targetIdx))
    ) {
      const tIdx = clampEmblemIdx(rawPromo.targetIdx);
      base.promoSeries = {
        targetIdx: tIdx,
        targetName: getEmblemByIndex(tIdx).name,
        results: rawPromo.results.map((v) => (Number(v) > 0 ? 1 : 0)).slice(0, 3),
      };
    } else {
      base.promoSeries = null;
    }
    base.peakTierIdx = Math.max(base.emblemTierIdx, clampEmblemIdx(r.peakTierIdx));
    const rawPeakLp = Number(r.peakLp);
    base.peakLp = Number.isFinite(rawPeakLp) && rawPeakLp >= 0 ? Math.floor(rawPeakLp) : base.lp;
    if (compareRank(base.emblemTierIdx, base.lp, base.peakTierIdx, base.peakLp) > 0) {
      base.peakTierIdx = base.emblemTierIdx;
      base.peakLp = base.lp;
    }
  } else {
    // Graceful migration from v2 (0..9 old ladder -> v3 0..30 LoL LP ladder)
    const oldIdx = Number(r.emblemTierIdx);
    const mapV2 = [4, 7, 8, 11, 12, 15, 24, 27, 28, 30];
    base.emblemTierIdx =
      Number.isFinite(oldIdx) && oldIdx >= 0 && oldIdx < mapV2.length ? mapV2[Math.floor(oldIdx)] : 0;
    base.lp = base.emblemTierIdx >= GM_IDX ? (base.emblemTierIdx === CHALLENGER_IDX ? 500 : 200) : 0;
    base.peakTierIdx = base.emblemTierIdx;
    base.peakLp = base.lp;
  }

  base.winStreak =
    Number.isFinite(Number(r.winStreak)) && Number(r.winStreak) > 0
      ? Math.floor(Number(r.winStreak))
      : 0;
  base.lossStreak =
    Number.isFinite(Number(r.lossStreak)) && Number(r.lossStreak) > 0
      ? Math.floor(Number(r.lossStreak))
      : 0;
  base.lastLpDelta =
    typeof r.lastLpDelta === 'number' && Number.isFinite(r.lastLpDelta) ? r.lastLpDelta : null;
  base.crestPromotions =
    Number.isFinite(Number(r.crestPromotions)) && Number(r.crestPromotions) > 0
      ? Math.floor(Number(r.crestPromotions))
      : 0;
  base.demotions =
    Number.isFinite(Number(r.demotions)) && Number(r.demotions) > 0
      ? Math.floor(Number(r.demotions))
      : 0;
  base.recentResults = sanitizeRecent(r.recentResults);

  const rawLevStats =
    r.levStats && typeof r.levStats === 'object' ? (r.levStats as Record<string, unknown>) : {};
  base.levStats = {
    5: sanitizeLevStats(rawLevStats['5']),
    10: sanitizeLevStats(rawLevStats['10']),
  };

  base.lastEmblemEvent =
    r.lastEmblemEvent === 'promoted' ||
    r.lastEmblemEvent === 'demoted' ||
    r.lastEmblemEvent === 'shielded'
      ? r.lastEmblemEvent
      : null;
  base.lastEmblemAt =
    typeof r.lastEmblemAt === 'number' && Number.isFinite(r.lastEmblemAt)
      ? r.lastEmblemAt
      : null;

  base.lastPromotedAt =
    typeof r.lastPromotedAt === 'number' && Number.isFinite(r.lastPromotedAt)
      ? r.lastPromotedAt
      : null;
  base.lastFromLev =
    typeof r.lastFromLev === 'number' && Number.isFinite(r.lastFromLev) ? r.lastFromLev : null;
  base.lastToLev =
    typeof r.lastToLev === 'number' && Number.isFinite(r.lastToLev) ? r.lastToLev : null;
  base.lastRoiPct =
    typeof r.lastRoiPct === 'number' && Number.isFinite(r.lastRoiPct) ? r.lastRoiPct : null;

  return base;
}

export function isEmblemLeverage(lev: number): boolean {
  return lev === 5 || lev === 10;
}

export function getLevelFromPromotions(promotions: number): number {
  const n = Number.isFinite(promotions) ? Math.max(0, Math.floor(promotions)) : 0;
  return 1 + n;
}

export function getEmblemByIndex(idx: number): EmblemRankDef {
  return EMBLEM_RANKS[clampEmblemIdx(idx)];
}

export function getNextEmblem(idx: number): EmblemRankDef | null {
  const c = clampEmblemIdx(idx);
  return c < MAX_EMBLEM_IDX ? EMBLEM_RANKS[c + 1] : null;
}

export function getApexTargetInfo(idx: number, lp: number): {
  nextLabel: string | null;
  targetLp: number | null;
  floorLp: number;
  ratio: number;
} {
  if (idx < MASTER_IDX) {
    return {
      nextLabel: getNextEmblem(idx)?.name ?? null,
      targetLp: LP_PER_DIVISION,
      floorLp: 0,
      ratio: Math.max(0, Math.min(1, lp / LP_PER_DIVISION)),
    };
  }
  if (lp < GM_LP_THRESHOLD) {
    return {
      nextLabel: '그랜드마스터',
      targetLp: GM_LP_THRESHOLD,
      floorLp: 0,
      ratio: Math.max(0, Math.min(1, lp / GM_LP_THRESHOLD)),
    };
  }
  if (lp < CHALLENGER_LP_THRESHOLD) {
    return {
      nextLabel: '챌린저',
      targetLp: CHALLENGER_LP_THRESHOLD,
      floorLp: GM_LP_THRESHOLD,
      ratio: Math.max(
        0,
        Math.min(1, (lp - GM_LP_THRESHOLD) / (CHALLENGER_LP_THRESHOLD - GM_LP_THRESHOLD)),
      ),
    };
  }
  return {
    nextLabel: null,
    targetLp: null,
    floorLp: CHALLENGER_LP_THRESHOLD,
    ratio: 1,
  };
}

export function computeWindowStats(recent: number[]): {
  total: number;
  wins: number;
  losses: number;
  winRate: number | null;
  lossStreak: number;
  isHotStreak: boolean;
} {
  const arr = Array.isArray(recent) ? recent : [];
  const total = arr.length;
  let wins = 0;
  for (const r of arr) if (r > 0) wins++;
  const losses = total - wins;
  let lossStreak = 0;
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] > 0) break;
    lossStreak++;
  }
  const winRate = total > 0 ? (wins / total) * 100 : null;
  return {
    total,
    wins,
    losses,
    winRate,
    lossStreak,
    isHotStreak: total >= HOT_STREAK_MIN_GAMES && winRate !== null && winRate >= HOT_STREAK_WIN_RATE,
  };
}

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadRankProgress(): RankProgressState {
  const ls = getStorage();
  if (!ls) return createDefaultState();
  try {
    const raw = ls.getItem(RANK_STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const ver = Number(parsed.version) || 1;
    return {
      version: 3,
      game: sanitizeTrack(parsed.game, ver),
    };
  } catch {
    return createDefaultState();
  }
}

function saveRankProgress(state: RankProgressState): void {
  const ls = getStorage();
  if (ls) {
    try {
      ls.setItem(RANK_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota / sandbox restrictions
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(RANK_UPDATE_EVENT, {detail: state}));
    } catch {
      // ignore
    }
  }
}

/**
 * Axis 1: Record a completed leverage-tier pass (5x/10x/20x/30x/50x).
 * Permanently increments infinite Level (Lv.N) and tier pass count.
 */
export function recordRankPromotion(
  mode: RankGameMode,
  fromLev: number,
  toLev: number,
  roiPct?: number,
): {state: RankProgressState; newLevel: number; tierKey: number} {
  const prev = loadRankProgress();
  const track = prev[mode];
  const tierKey = LEVERAGE_TIERS.includes(fromLev as (typeof LEVERAGE_TIERS)[number])
    ? fromLev
    : fromLev >= 50
      ? 50
      : fromLev >= 30
        ? 30
        : fromLev >= 20
          ? 20
          : fromLev >= 10
            ? 10
            : 5;

  const nextTrack: RankTrack = {
    ...track,
    promotions: track.promotions + 1,
    byTier: {
      ...track.byTier,
      [tierKey]: (track.byTier[tierKey] || 0) + 1,
    },
    lastPromotedAt: Date.now(),
    lastFromLev: fromLev,
    lastToLev: toLev,
    lastRoiPct: typeof roiPct === 'number' && Number.isFinite(roiPct) ? roiPct : null,
  };

  const nextState: RankProgressState = {
    ...prev,
    [mode]: nextTrack,
  };
  saveRankProgress(nextState);

  return {
    state: nextState,
    newLevel: getLevelFromPromotions(nextTrack.promotions),
    tierKey,
  };
}

function isMajorTierCrossing(fromIdx: number, toIdx: number): boolean {
  if (fromIdx < 0 || toIdx <= fromIdx || fromIdx >= MASTER_IDX) return false;
  return EMBLEM_RANKS[fromIdx].base !== EMBLEM_RANKS[toIdx].base;
}

/**
 * Axis 2: Authentic LoL LP gain/loss engine (5x & 10x ONLY; 20x/30x/50x count-only for Level).
 * - Intra-tier divisions (IV→III→II→I) promote immediately at 100 LP with overflow carryover.
 * - Major tier crossings (I → next Tier IV / Master) trigger a 3-game Promotion Series (Best of 3)!
 * - Win: +28 LP base (+4 for 10x, +4~+8 win-streak, +8 hot-streak when recent WR >= 70%, +grade bonus).
 * - Loss: -18 LP base (-28 on liquidation, -2~-6 on loss streak, +grade penalty/bonus).
 */
export function recordRankTradeResult(
  mode: RankGameMode,
  lev: number,
  isWin: boolean,
  liquidated = false,
  gradeBonusLp = 0,
): {
  state: RankProgressState;
  event:
    | 'ignored'
    | 'none'
    | 'shielded'
    | 'promoted'
    | 'demoted'
    | 'promo_start'
    | 'promo_win'
    | 'promo_loss'
    | 'promo_fail';
  emblem: EmblemRankDef;
  prevLp: number;
  lp: number;
  lpDelta: number;
  winRate: number | null;
  winStreak: number;
  promoResults?: number[];
  promoTargetName?: string;
} {
  const prev = loadRankProgress();
  const track = prev[mode];

  if (!isEmblemLeverage(lev)) {
    return {
      state: prev,
      event: 'ignored',
      emblem: getEmblemByIndex(track.emblemTierIdx),
      prevLp: track.lp,
      lp: track.lp,
      lpDelta: 0,
      winRate: computeWindowStats(track.recentResults).winRate,
      winStreak: track.winStreak,
    };
  }

  const bit = isWin ? 1 : 0;
  const curLevStats = track.levStats[lev] || emptyLevStats();
  const nextLevStats: LeverageWinStats = {
    wins: curLevStats.wins + (isWin ? 1 : 0),
    losses: curLevStats.losses + (isWin ? 0 : 1),
    recent: [...curLevStats.recent, bit].slice(-ROLLING_WINDOW),
  };
  const nextRecent = [...track.recentResults, bit].slice(-ROLLING_WINDOW);
  const ws = computeWindowStats(nextRecent);

  const nextWinStreak = isWin ? track.winStreak + 1 : 0;
  const nextLossStreak = isWin ? 0 : track.lossStreak + 1;

  const prevLp = track.lp;
  let nextIdx = track.emblemTierIdx;
  let nextLp = track.lp;
  let nextShield = track.demotionShield;
  let nextPromo: PromoSeriesState | null = track.promoSeries;
  let nextCrestPromos = track.crestPromotions;
  let nextDemotions = track.demotions;
  let event:
    | 'none'
    | 'shielded'
    | 'promoted'
    | 'demoted'
    | 'promo_start'
    | 'promo_win'
    | 'promo_loss'
    | 'promo_fail' = 'none';
  let lastEmblemEvent = track.lastEmblemEvent;
  let lastEmblemAt = track.lastEmblemAt;
  let lpDelta = 0;

  if (nextPromo) {
    // Active 3-game Promotion Series (Best of 3)
    const updatedRes = [...nextPromo.results, bit].slice(0, 3);
    const pWins = updatedRes.filter((v) => v > 0).length;
    const pLosses = updatedRes.length - pWins;
    if (pWins >= 2) {
      nextIdx = nextPromo.targetIdx;
      nextLp = 25;
      nextShield = true;
      nextPromo = null;
      nextCrestPromos += 1;
      lpDelta = 25;
      event = 'promoted';
      lastEmblemEvent = 'promoted';
      lastEmblemAt = Date.now();
    } else if (pLosses >= 2) {
      nextLp = 80;
      nextPromo = null;
      lpDelta = -20;
      event = 'promo_fail';
      lastEmblemEvent = null;
      lastEmblemAt = Date.now();
    } else {
      nextPromo = {...nextPromo, results: updatedRes};
      nextLp = LP_PER_DIVISION;
      lpDelta = 0;
      event = isWin ? 'promo_win' : 'promo_loss';
    }
  } else {
    // Normal LP calculation
    const safeBonus = Number.isFinite(gradeBonusLp) ? Math.round(gradeBonusLp) : 0;
    if (isWin) {
      lpDelta = 28;
      if (lev === 10) lpDelta += 4;
      if (nextWinStreak >= 3) lpDelta += 8;
      else if (nextWinStreak === 2) lpDelta += 4;
      if (ws.isHotStreak) lpDelta += 8;
      lpDelta += safeBonus;
      lpDelta = Math.max(8, lpDelta);
    } else {
      lpDelta = liquidated ? -28 : -18;
      if (nextLossStreak >= 4) lpDelta -= 6;
      else if (nextLossStreak >= 2) lpDelta -= 2;
      lpDelta += safeBonus;
      lpDelta = Math.min(-4, lpDelta);
    }

    nextLp = track.lp + lpDelta;

    if (nextIdx < MASTER_IDX) {
      if (nextLp >= LP_PER_DIVISION) {
        if (isMajorTierCrossing(nextIdx, nextIdx + 1)) {
          // Enter thrilling Best-of-3 Promotion Series!
          const targetIdx = nextIdx + 1;
          nextLp = LP_PER_DIVISION;
          nextPromo = {
            targetIdx,
            targetName: getEmblemByIndex(targetIdx).name,
            results: [],
          };
          event = 'promo_start';
        } else {
          nextLp -= LP_PER_DIVISION;
          nextIdx += 1;
          nextShield = true;
          nextCrestPromos += 1;
          event = 'promoted';
          lastEmblemEvent = 'promoted';
          lastEmblemAt = Date.now();
          if (nextLp >= LP_PER_DIVISION) nextLp = LP_PER_DIVISION - 1;
        }
      } else if (nextLp < 0) {
        if (nextIdx === 0) {
          nextLp = 0;
        } else if (nextShield) {
          nextLp = 0;
          nextShield = false;
          event = 'shielded';
          lastEmblemEvent = 'shielded';
          lastEmblemAt = Date.now();
        } else {
          nextIdx -= 1;
          nextLp = DEMOTE_RESET_LP;
          nextShield = true;
          nextDemotions += 1;
          event = 'demoted';
          lastEmblemEvent = 'demoted';
          lastEmblemAt = Date.now();
        }
      } else if (isWin && !nextShield) {
        nextShield = true;
      }
    } else {
      const prevApex = nextIdx;
      if (nextLp < 0) {
        if (nextShield) {
          nextLp = 0;
          nextShield = false;
          event = 'shielded';
          lastEmblemEvent = 'shielded';
          lastEmblemAt = Date.now();
        } else {
          nextIdx = MASTER_IDX - 1;
          nextLp = DEMOTE_RESET_LP;
          nextShield = true;
          nextDemotions += 1;
          event = 'demoted';
          lastEmblemEvent = 'demoted';
          lastEmblemAt = Date.now();
        }
      } else {
        nextIdx = resolveApexIdx(nextLp);
        if (nextIdx > prevApex) {
          nextCrestPromos += 1;
          event = 'promoted';
          lastEmblemEvent = 'promoted';
          lastEmblemAt = Date.now();
        } else if (nextIdx < prevApex) {
          nextDemotions += 1;
          event = 'demoted';
          lastEmblemEvent = 'demoted';
          lastEmblemAt = Date.now();
        }
        if (isWin && !nextShield) nextShield = true;
      }
    }
  }

  let nextPeakIdx = track.peakTierIdx;
  let nextPeakLp = track.peakLp;
  if (compareRank(nextIdx, nextLp, nextPeakIdx, nextPeakLp) > 0) {
    nextPeakIdx = nextIdx;
    nextPeakLp = nextLp;
  }

  const nextTrack: RankTrack = {
    ...track,
    emblemTierIdx: nextIdx,
    lp: nextLp,
    demotionShield: nextShield,
    promoSeries: nextPromo,
    peakTierIdx: nextPeakIdx,
    peakLp: nextPeakLp,
    winStreak: nextWinStreak,
    lossStreak: nextLossStreak,
    lastLpDelta: lpDelta,
    crestPromotions: nextCrestPromos,
    demotions: nextDemotions,
    recentResults: nextRecent,
    levStats: {
      ...track.levStats,
      [lev]: nextLevStats,
    },
    lastEmblemEvent,
    lastEmblemAt,
  };

  const nextState: RankProgressState = {
    ...prev,
    [mode]: nextTrack,
  };
  saveRankProgress(nextState);

  return {
    state: nextState,
    event,
    emblem: getEmblemByIndex(nextIdx),
    prevLp,
    lp: nextLp,
    lpDelta,
    winRate: ws.winRate,
    winStreak: nextWinStreak,
    promoResults: nextPromo?.results,
    promoTargetName: nextPromo?.targetName,
  };
}

/** Directly awards bonus LP (Daily Quest reward, Daily Chest, or Revenge Recovery). */
export function grantBonusLp(
  mode: RankGameMode,
  amount: number,
): {
  state: RankProgressState;
  emblem: EmblemRankDef;
  prevLp: number;
  lp: number;
  promoted: boolean;
} {
  const safe = Math.max(1, Math.round(amount));
  const prev = loadRankProgress();
  const track = prev[mode];
  const prevLp = track.lp;
  let nextIdx = track.emblemTierIdx;
  let nextLp = track.lp + safe;
  let nextPromo = track.promoSeries;
  let nextCrestPromos = track.crestPromotions;
  let promoted = false;

  if (nextPromo) {
    // Already in promo series: keep at 100 LP safely
    nextLp = LP_PER_DIVISION;
  } else if (nextIdx < MASTER_IDX) {
    if (nextLp >= LP_PER_DIVISION) {
      if (isMajorTierCrossing(nextIdx, nextIdx + 1)) {
        nextLp = LP_PER_DIVISION;
        nextPromo = {
          targetIdx: nextIdx + 1,
          targetName: getEmblemByIndex(nextIdx + 1).name,
          results: [],
        };
      } else {
        nextLp = Math.min(LP_PER_DIVISION - 1, nextLp - LP_PER_DIVISION);
        nextIdx += 1;
        nextCrestPromos += 1;
        promoted = true;
      }
    }
  } else {
    const prevApex = nextIdx;
    nextIdx = resolveApexIdx(nextLp);
    if (nextIdx > prevApex) {
      nextCrestPromos += 1;
      promoted = true;
    }
  }

  let nextPeakIdx = track.peakTierIdx;
  let nextPeakLp = track.peakLp;
  if (compareRank(nextIdx, nextLp, nextPeakIdx, nextPeakLp) > 0) {
    nextPeakIdx = nextIdx;
    nextPeakLp = nextLp;
  }

  const nextState: RankProgressState = {
    ...prev,
    [mode]: {
      ...track,
      emblemTierIdx: nextIdx,
      lp: nextLp,
      promoSeries: nextPromo,
      peakTierIdx: nextPeakIdx,
      peakLp: nextPeakLp,
      lastLpDelta: safe,
      crestPromotions: nextCrestPromos,
      lastEmblemEvent: promoted ? 'promoted' : track.lastEmblemEvent,
      lastEmblemAt: promoted ? Date.now() : track.lastEmblemAt,
    },
  };
  saveRankProgress(nextState);
  return {
    state: nextState,
    emblem: getEmblemByIndex(nextIdx),
    prevLp,
    lp: nextLp,
    promoted,
  };
}

export function resetRankProgress(mode?: RankGameMode): RankProgressState {
  const prev = loadRankProgress();
  const next: RankProgressState = mode
    ? {
        ...prev,
        [mode]: createEmptyTrack(),
      }
    : createDefaultState();
  saveRankProgress(next);
  return next;
}

export function useRankProgress(): RankProgressState {
  const [state, setState] = useState<RankProgressState>(() => loadRankProgress());

  useEffect(() => {
    const sync = () => setState(loadRankProgress());
    const onCustom = (e: Event) => {
      const ce = e as CustomEvent<RankProgressState>;
      if (ce?.detail && ce.detail.version === 3) {
        setState(ce.detail);
      } else {
        sync();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === RANK_STORAGE_KEY || e.key === null) sync();
    };
    window.addEventListener(RANK_UPDATE_EVENT, onCustom as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RANK_UPDATE_EVENT, onCustom as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return state;
}
