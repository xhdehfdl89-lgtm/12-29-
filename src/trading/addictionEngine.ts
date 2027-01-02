import {useEffect, useState} from 'react';
import {type RankGameMode} from './rankStore';

export const ADDICTION_STORAGE_KEY = 'trading_addiction_state_v1';
export const ADDICTION_UPDATE_EVENT = 'trading-addiction-update';
export const CELEBRATION_EVENT = 'trading-match-celebration';

export type TradeGrade = 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';

export interface GradeEvaluation {
  grade: TradeGrade;
  score: number;
  bonusLp: number;
  xpGain: number;
  reasons: string[];
  color: string;
  glow: string;
}

export interface DailyQuestItem {
  id: 'discipline' | 'revenge' | 'quality';
  title: string;
  desc: string;
  progress: number;
  target: number;
  rewardLp: number;
  claimed: boolean;
}

export interface MasteryEntry {
  key: string; // e.g. BTCUSDT, ETHUSDT, 1h, 4h
  label: string;
  kind: 'symbol' | 'tf';
  xp: number;
  games: number;
  wins: number;
  bestGrade: TradeGrade;
}

export interface AddictionState {
  version: 1;
  dayKey: string;
  seasonKey: string;
  quests: DailyQuestItem[];
  chestClaimed: boolean;
  todayGames: number;
  todayWins: number;
  todayRevengeWins: number;
  bestWinStreak: number;
  totalRevengeWins: number;
  revengeRecoveredLp: number;
  lastGrade: TradeGrade | null;
  gradeCounts: Record<TradeGrade, number>;
  mastery: Record<string, MasteryEntry>;
}

export interface MatchCelebrationPayload {
  id: number;
  mode: RankGameMode | 'failReview';
  grade: TradeGrade;
  gradeColor: string;
  gradeGlow: string;
  reasons: string[];
  pct: number;
  liquidated: boolean;
  symbol: string;
  tf: string;
  lev: number;
  prevLp: number;
  newLp: number;
  lpDelta: number;
  gradeBonusLp: number;
  emblemName: string;
  emblemIdx: number;
  event: 'ignored' | 'none' | 'shielded' | 'promoted' | 'demoted' | 'promo_start' | 'promo_win' | 'promo_loss' | 'promo_fail' | 'revenge';
  promoResults?: number[];
  promoTargetName?: string;
  streak: number;
  streakTitle: string | null;
  masteryLabel?: string;
  masteryLevelUp?: number | null;
  revengeBonusLp?: number;
  demotionShield?: boolean;
  setDone?: number;
  setSize?: number;
  setCumPct?: number;
  levDone?: number;
  levStepSize?: number;
}

const GRADE_RANK: Record<TradeGrade, number> = {
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  'S+': 5,
};

export const MASTERY_THRESHOLDS = [0, 60, 150, 300, 520, 820, 1200] as const;

export function getMasteryLevel(xp: number): {level: number; nextXp: number | null; ratio: number} {
  const safe = Math.max(0, Math.floor(xp || 0));
  let level = 1;
  for (let i = MASTERY_THRESHOLDS.length - 1; i >= 0; i--) {
    if (safe >= MASTERY_THRESHOLDS[i]) {
      level = i + 1;
      break;
    }
  }
  if (level >= MASTERY_THRESHOLDS.length) {
    return {level: MASTERY_THRESHOLDS.length, nextXp: null, ratio: 1};
  }
  const curMin = MASTERY_THRESHOLDS[level - 1];
  const nextMin = MASTERY_THRESHOLDS[level];
  return {
    level,
    nextXp: nextMin,
    ratio: Math.max(0, Math.min(1, (safe - curMin) / Math.max(1, nextMin - curMin))),
  };
}

export function getStreakTitle(streak: number): string | null {
  if (streak >= 7) return '무패 행진';
  if (streak >= 5) return '차트 지배자';
  if (streak >= 3) return '불타는 손';
  return null;
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSeasonKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}.${m} 시즌`;
}

function createDailyQuests(): DailyQuestItem[] {
  return [
    {
      id: 'discipline',
      title: '규율의 달인',
      desc: '청산 없이 B등급 이상 5판 완주',
      progress: 0,
      target: 5,
      rewardLp: 15,
      claimed: false,
    },
    {
      id: 'revenge',
      title: '오답 설욕자',
      desc: '오답 복습(R)에서 승리 2회',
      progress: 0,
      target: 2,
      rewardLp: 20,
      claimed: false,
    },
    {
      id: 'quality',
      title: '하이라이트 플레이',
      desc: 'A등급 이상 매매 3회 달성',
      progress: 0,
      target: 3,
      rewardLp: 15,
      claimed: false,
    },
  ];
}

function emptyGradeCounts(): Record<TradeGrade, number> {
  return {'S+': 0, S: 0, A: 0, B: 0, C: 0, D: 0};
}

function createDefaultState(): AddictionState {
  const now = new Date();
  return {
    version: 1,
    dayKey: getTodayKey(now),
    seasonKey: getSeasonKey(now),
    quests: createDailyQuests(),
    chestClaimed: false,
    todayGames: 0,
    todayWins: 0,
    todayRevengeWins: 0,
    bestWinStreak: 0,
    totalRevengeWins: 0,
    revengeRecoveredLp: 0,
    lastGrade: null,
    gradeCounts: emptyGradeCounts(),
    mastery: {},
  };
}

/** Evaluates trade discipline & quality into S+..D grade with LP bonus/penalty. */
export function evaluateTradeGrade(input: {
  pct: number;
  liquidated?: boolean;
  halfClosed?: boolean;
  winStreak?: number;
}): GradeEvaluation {
  const pct = Number.isFinite(input.pct) ? input.pct : 0;
  const isWin = !input.liquidated && pct >= 0;
  const reasons: string[] = [];
  let score = 50;

  if (input.liquidated) {
    score = 10;
    reasons.push('강제청산 -45');
  } else if (isWin) {
    score += 18;
    reasons.push('수익 마감 +18');
    if (pct >= 60) {
      score += 24;
      reasons.push('초고수익 +24');
    } else if (pct >= 30) {
      score += 18;
      reasons.push('고수익 +18');
    } else if (pct >= 15) {
      score += 12;
      reasons.push('우수 손익 +12');
    } else if (pct < 2) {
      score -= 8;
      reasons.push('수수료 근접 -8');
    }
  } else {
    // Loss: reward disciplined tight stop-losses!
    if (pct >= -6) {
      score += 14;
      reasons.push('칼손절 방어 +14');
    } else if (pct >= -15) {
      score += 6;
      reasons.push('손절 관리 +6');
    } else if (pct <= -35) {
      score -= 18;
      reasons.push('과대 손실 -18');
    } else {
      score -= 8;
      reasons.push('손실 확대 -8');
    }
  }

  if (input.halfClosed && !input.liquidated) {
    score += 10;
    reasons.push('반익절 활용 +10');
  }

  if ((input.winStreak || 0) >= 3 && isWin) {
    score += 6;
    reasons.push(`${input.winStreak}연승 집중 +6`);
  }

  let grade: TradeGrade = 'B';
  let bonusLp = 0;
  let xpGain = 10;
  let color = '#94a3b8';
  let glow = 'rgba(148,163,184,0.32)';

  if (input.liquidated || score < 32) {
    grade = 'D';
    bonusLp = -4;
    xpGain = 4;
    color = '#ff3855';
    glow = 'rgba(255,56,85,0.40)';
  } else if (score < 48) {
    grade = 'C';
    bonusLp = -2;
    xpGain = 8;
    color = '#fb923c';
    glow = 'rgba(251,146,60,0.34)';
  } else if (score < 66) {
    grade = 'B';
    bonusLp = 0;
    xpGain = 14;
    color = '#cbd5e1';
    glow = 'rgba(203,213,225,0.30)';
  } else if (score < 80) {
    grade = 'A';
    bonusLp = 3;
    xpGain = 24;
    color = '#38bdf8';
    glow = 'rgba(56,189,248,0.40)';
  } else if (score < 92) {
    grade = 'S';
    bonusLp = 6;
    xpGain = 34;
    color = '#fbbf24';
    glow = 'rgba(251,191,36,0.44)';
  } else {
    grade = 'S+';
    bonusLp = 10;
    xpGain = 46;
    color = '#fef08a';
    glow = 'rgba(250,204,21,0.55)';
  }

  return {grade, score, bonusLp, xpGain, reasons, color, glow};
}

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadAddictionState(): AddictionState {
  const ls = getStorage();
  const base = createDefaultState();
  if (!ls) return base;
  try {
    const raw = ls.getItem(ADDICTION_STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<AddictionState>;
    const today = getTodayKey();
    const isNewDay = p.dayKey !== today;

    const gradeCounts = emptyGradeCounts();
    if (p.gradeCounts && typeof p.gradeCounts === 'object') {
      for (const k of Object.keys(gradeCounts) as TradeGrade[]) {
        const v = Number((p.gradeCounts as Record<string, unknown>)[k]);
        gradeCounts[k] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
      }
    }

    return {
      version: 1,
      dayKey: today,
      seasonKey: getSeasonKey(),
      quests: isNewDay
        ? createDailyQuests()
        : Array.isArray(p.quests) && p.quests.length === 3
          ? p.quests
          : createDailyQuests(),
      chestClaimed: isNewDay ? false : Boolean(p.chestClaimed),
      todayGames: isNewDay ? 0 : Math.max(0, Number(p.todayGames) || 0),
      todayWins: isNewDay ? 0 : Math.max(0, Number(p.todayWins) || 0),
      todayRevengeWins: isNewDay ? 0 : Math.max(0, Number(p.todayRevengeWins) || 0),
      bestWinStreak: Math.max(0, Number(p.bestWinStreak) || 0),
      totalRevengeWins: Math.max(0, Number(p.totalRevengeWins) || 0),
      revengeRecoveredLp: Math.max(0, Number(p.revengeRecoveredLp) || 0),
      lastGrade: p.lastGrade && p.lastGrade in GRADE_RANK ? p.lastGrade : null,
      gradeCounts,
      mastery: p.mastery && typeof p.mastery === 'object' ? p.mastery : {},
    };
  } catch {
    return base;
  }
}

function saveAddictionState(state: AddictionState): void {
  const ls = getStorage();
  if (ls) {
    try {
      ls.setItem(ADDICTION_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(ADDICTION_UPDATE_EVENT, {detail: state}));
    } catch {
      // ignore
    }
  }
}

export function emitMatchCelebration(payload: Omit<MatchCelebrationPayload, 'id'>): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(CELEBRATION_EVENT, {
        detail: {...payload, id: Date.now() + Math.random()},
      }),
    );
  } catch {
    // ignore
  }
}

export function formatShortSymbol(sym: string): string {
  return String(sym || 'BTCUSDT')
    .toUpperCase()
    .replace(/USDT$/, '');
}

export function recordAddictionTrade(input: {
  evalRes: GradeEvaluation;
  isWin: boolean;
  liquidated: boolean;
  isFailReview: boolean;
  symbol: string;
  tf: string;
  winStreak: number;
}): {state: AddictionState; masteryLevelUp: number | null; masteryLabel: string} {
  const prev = loadAddictionState();
  const grade = input.evalRes.grade;
  const gRank = GRADE_RANK[grade];

  const nextQuests = prev.quests.map((q) => {
    if (q.claimed) return q;
    let delta = 0;
    if (q.id === 'discipline' && !input.liquidated && gRank >= GRADE_RANK.B) delta = 1;
    if (q.id === 'revenge' && input.isFailReview && input.isWin) delta = 1;
    if (q.id === 'quality' && gRank >= GRADE_RANK.A) delta = 1;
    if (!delta) return q;
    return {...q, progress: Math.min(q.target, q.progress + delta)};
  });

  // Update symbol mastery
  const symKey = String(input.symbol || 'BTCUSDT').toUpperCase();
  const symLabel = formatShortSymbol(symKey);
  const oldEntry: MasteryEntry = prev.mastery[symKey] || {
    key: symKey,
    label: symLabel,
    kind: 'symbol',
    xp: 0,
    games: 0,
    wins: 0,
    bestGrade: grade,
  };
  const prevLv = getMasteryLevel(oldEntry.xp).level;
  const nextXp = oldEntry.xp + input.evalRes.xpGain;
  const nextLv = getMasteryLevel(nextXp).level;
  const masteryEntry: MasteryEntry = {
    ...oldEntry,
    xp: nextXp,
    games: oldEntry.games + 1,
    wins: oldEntry.wins + (input.isWin ? 1 : 0),
    bestGrade: GRADE_RANK[grade] > GRADE_RANK[oldEntry.bestGrade] ? grade : oldEntry.bestGrade,
  };

  const nextState: AddictionState = {
    ...prev,
    quests: nextQuests,
    todayGames: prev.todayGames + 1,
    todayWins: prev.todayWins + (input.isWin ? 1 : 0),
    todayRevengeWins: prev.todayRevengeWins + (input.isFailReview && input.isWin ? 1 : 0),
    bestWinStreak: Math.max(prev.bestWinStreak, input.winStreak || 0),
    totalRevengeWins: prev.totalRevengeWins + (input.isFailReview && input.isWin ? 1 : 0),
    revengeRecoveredLp: prev.revengeRecoveredLp + (input.isFailReview && input.isWin ? 12 : 0),
    lastGrade: grade,
    gradeCounts: {
      ...prev.gradeCounts,
      [grade]: (prev.gradeCounts[grade] || 0) + 1,
    },
    mastery: {
      ...prev.mastery,
      [symKey]: masteryEntry,
    },
  };

  saveAddictionState(nextState);
  return {
    state: nextState,
    masteryLevelUp: nextLv > prevLv ? nextLv : null,
    masteryLabel: `${symLabel} M${nextLv}`,
  };
}

export function claimDailyQuest(questId: DailyQuestItem['id']): {rewardLp: number; state: AddictionState} | null {
  const prev = loadAddictionState();
  const target = prev.quests.find((q) => q.id === questId);
  if (!target || target.claimed || target.progress < target.target) return null;
  const nextState: AddictionState = {
    ...prev,
    quests: prev.quests.map((q) => (q.id === questId ? {...q, claimed: true} : q)),
  };
  saveAddictionState(nextState);
  return {rewardLp: target.rewardLp, state: nextState};
}

export function claimDailyChest(): {rewardLp: number; state: AddictionState} | null {
  const prev = loadAddictionState();
  if (prev.chestClaimed) return null;
  const allDone = prev.quests.every((q) => q.progress >= q.target);
  if (!allDone) return null;
  const nextState: AddictionState = {
    ...prev,
    chestClaimed: true,
    quests: prev.quests.map((q) => ({...q, claimed: true})),
  };
  saveAddictionState(nextState);
  const unclaimedSum = prev.quests.reduce((s, q) => s + (q.claimed ? 0 : q.rewardLp), 0);
  return {rewardLp: 30 + unclaimedSum, state: nextState};
}

export function useAddictionState(): AddictionState {
  const [state, setState] = useState<AddictionState>(() => loadAddictionState());

  useEffect(() => {
    const sync = () => setState(loadAddictionState());
    const onCustom = (e: Event) => {
      const ce = e as CustomEvent<AddictionState>;
      if (ce?.detail && ce.detail.version === 1) setState(ce.detail);
      else sync();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === ADDICTION_STORAGE_KEY || e.key === null) sync();
    };
    window.addEventListener(ADDICTION_UPDATE_EVENT, onCustom as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ADDICTION_UPDATE_EVENT, onCustom as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return state;
}
