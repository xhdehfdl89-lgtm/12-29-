import {
  type ExportCategory,
  type NormalizedRow,
  type ReportContext,
  type ReportPayload,
  type ReportSliceOptions,
  buildReportPayload,
  getCategoryLabel,
} from './reportExporter';

export type AiPromptTabId = 'core' | 'entry' | 'exit' | 'risk';

export type AiPromptTone = 'action' | 'strict' | 'simple';

export type AiPromptDensity = 'digest' | 'compact' | 'full';

export interface AiPromptChunk {
  index: number;
  total: number;
  text: string;
  charCount: number;
}

export type CoreAiPromptTopicId =
  | 'all'
  | 'entry'
  | 'kill'
  | 'sl'
  | 'exit'
  | 'rrLev'
  | 'tiltDrill';

export type AiPromptTopicId =
  | CoreAiPromptTopicId
  // Legacy aliases kept for backward-compatibility with existing callers
  | 'skill5'
  | 'edge'
  | 'overfit'
  | 'trend'
  | 'entryTiming'
  | 'biasTf'
  | 'setupFilter'
  | 'halfTp'
  | 'fullTp'
  | 'rr'
  | 'lev'
  | 'tilt'
  | 'habit'
  | 'drill';

export interface AiPromptTabDef {
  id: AiPromptTabId;
  label: string;
  desc: string;
}

export const AI_PROMPT_TABS: AiPromptTabDef[] = [
  {id: 'core', label: '핵심 7선', desc: '실력 향상에 꼭 필요한 7가지 핵심 질문'},
];

export interface AiPromptTopicDef {
  id: CoreAiPromptTopicId;
  tab: AiPromptTabId;
  title: string;
  shortDesc: string;
  badge: string;
  accent: string;
  btnCls: string;
  activeCls: string;
}

const BASE_BTN = 'border-[#243248] bg-[#0d1422] text-zinc-100';
const ACTIVE_CLS = 'border-emerald-400/75 bg-emerald-500/20 text-emerald-100';

export const AI_PROMPT_TOPICS: AiPromptTopicDef[] = [
  {
    id: 'all',
    tab: 'core',
    title: '1. 종합 실력 진단 & 1순위 처방',
    shortDesc: '전반기vs최근 추이·종목별·승률/손절률·진입vs청산·1순위 처방',
    badge: '종합',
    accent: 'text-sky-300',
    btnCls: 'border-sky-400/45 bg-sky-500/12 hover:bg-sky-500/20 text-sky-50',
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'entry',
    tab: 'core',
    title: '2. 진입 타점 · 추세 · 지정가 vs 시장가',
    shortDesc: '예약vs시장가%·순추세vs역추세%·MAE 깊이·변동성/종목·TF',
    badge: '진입',
    accent: 'text-emerald-300',
    btnCls: 'border-emerald-500/35 bg-emerald-950/20 hover:border-emerald-400/60 hover:bg-emerald-500/14 text-emerald-50',
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'kill',
    tab: 'core',
    title: '3. 최악 조건 제거 & 손실 습관 교정',
    shortDesc: '손실 기여 TOP 5 제거 시 % 개선폭 + 고칠 습관 If-Then',
    badge: '제거',
    accent: 'text-rose-300',
    btnCls: `${BASE_BTN} hover:border-rose-400/55 hover:bg-rose-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'sl',
    tab: 'core',
    title: '4. 스탑로스(SL) 폭 & 본절 이동 기준',
    shortDesc: 'SL 폭별 생존률% vs 컷%·초기SL 이탈률·+0.8% 반납률',
    badge: 'SL',
    accent: 'text-rose-300',
    btnCls: `${BASE_BTN} hover:border-rose-400/55 hover:bg-rose-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'exit',
    tab: 'core',
    title: '5. 반익절 · 트레일링 · 최종 익절(TP)',
    shortDesc: '반익 O/X% · MFE 도달/회수율% · 변동폭별·트레일링 효율',
    badge: '청산',
    accent: 'text-sky-300',
    btnCls: `${BASE_BTN} hover:border-sky-400/55 hover:bg-sky-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'rrLev',
    tab: 'core',
    title: '6. 손익비(RR) · 안전 배율 · 운빨 검증',
    shortDesc: '계획vs실현R·손익분기%p·배율 연패 낙폭%·Top3 제외 검증',
    badge: '배율',
    accent: 'text-amber-300',
    btnCls: `${BASE_BTN} hover:border-amber-400/55 hover:bg-amber-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'tiltDrill',
    tab: 'core',
    title: '7. 연패·틸트 차단 & 100판 훈련 미션',
    shortDesc: '전반기vs최근 성장추이·손실직후 붕괴% + 고정 룰/미션',
    badge: '훈련',
    accent: 'text-violet-300',
    btnCls: 'border-sky-400/40 bg-sky-950/25 hover:border-sky-400/65 hover:bg-sky-500/16 text-sky-50',
    activeCls: ACTIVE_CLS,
  },
];

export function normalizeAiTopicId(topic: AiPromptTopicId): CoreAiPromptTopicId {
  switch (topic) {
    case 'entry':
    case 'trend':
    case 'entryTiming':
    case 'biasTf':
      return 'entry';
    case 'kill':
    case 'habit':
    case 'setupFilter':
      return 'kill';
    case 'sl':
      return 'sl';
    case 'exit':
    case 'halfTp':
    case 'fullTp':
      return 'exit';
    case 'rrLev':
    case 'rr':
    case 'lev':
    case 'overfit':
      return 'rrLev';
    case 'tiltDrill':
    case 'tilt':
    case 'drill':
      return 'tiltDrill';
    case 'all':
    case 'skill5':
    case 'edge':
    default:
      return 'all';
  }
}

function fmtSigned(v: number | null | undefined, digits = 2, suffix = '%'): string {
  if (v == null || !Number.isFinite(v)) return '-';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}${suffix}`;
}

function fmtPf(pf: number | null | undefined): string {
  if (pf == null || !Number.isFinite(pf)) return '-';
  if (pf >= 99) return '∞';
  return pf.toFixed(2);
}

function fmtDateCompact(dateStr: string): string {
  const s = (dateStr || '').trim();
  if (!s) return '-';
  // '2026-12-30 14:20' -> '12-30 14:20'
  return s.replace(/^\d{4}-/, '');
}

function quantile(arr: number[], q: number): number | null {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function avg(arr: number[]): number | null {
  if (!arr.length) return null;
  return arr.reduce((s, x) => s + x, 0) / arr.length;
}

interface ChartistStats {
  maxWinStreak: number;
  maxLossStreak: number;
  afterLossCount: number;
  afterLossWr: number | null;
  afterLossAvg: number | null;
  afterLossAvgLev: number | null;
  afterLossCounterRate: number | null;
  normalAvg: number | null;
  normalAvgLev: number | null;
  normalCounterRate: number | null;
  exTop2Sum: number | null;
  exTop2Avg: number | null;
  exTop3Sum: number | null;
  exTop3Avg: number | null;
  top3Sum: number | null;
  totalSum: number;
  feeEstSumPct: number;
  mfePositiveButLostCount: number;
  winBarsAvg: number | null;
  lossBarsAvg: number | null;
  winMaeP50: number | null;
  winMaeP75: number | null;
  winMfeP50: number | null;
  winMfeP75: number | null;
  lossMaeP50: number | null;
  lossMfeP50: number | null;
  followCount: number;
  followWr: number | null;
  followAvg: number | null;
  counterCount: number;
  counterWr: number | null;
  counterAvg: number | null;
  comboSummaries: string[];
  trailSummaries: string[];
}

function computeChartistStats(p: ReportPayload): ChartistStats {
  const rows = p.rows;
  const vals = rows.map((r) => r.effectivePct);

  let curW = 0;
  let curL = 0;
  let maxWinStreak = 0;
  let maxLossStreak = 0;

  let afterLossCount = 0;
  let afterLossWins = 0;
  let afterLossSum = 0;
  let afterLossLevSum = 0;
  let afterLossCounter = 0;
  let afterLossTrendKnown = 0;

  let normalCount = 0;
  let normalSum = 0;
  let normalLevSum = 0;
  let normalCounter = 0;
  let normalTrendKnown = 0;

  let feeEstSumPct = 0;
  let mfePositiveButLostCount = 0;

  const winBars: number[] = [];
  const lossBars: number[] = [];
  const winMae: number[] = [];
  const winMfe: number[] = [];
  const lossMae: number[] = [];
  const lossMfe: number[] = [];

  const followItems: {v: number; won: boolean}[] = [];
  const counterItems: {v: number; won: boolean}[] = [];
  const comboMap = new Map<string, {v: number; won: boolean}[]>();
  const trailMap = new Map<string, {v: number; won: boolean}[]>();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const v = vals[i];
    const w = r.won;
    const lev = r.isDirectionOnlyRow ? 1 : r.usedLev;
    const feeMult =
      r.isDirectionOnlyRow && r.entry && r.entry > 0 && r.exit && r.exit > 0
        ? 1 + r.exit / r.entry
        : 2;
    feeEstSumPct += p.feeRate * feeMult * lev;

    if (w) {
      curW += 1;
      curL = 0;
      if (curW > maxWinStreak) maxWinStreak = curW;
      if (r.barsHeld != null) winBars.push(r.barsHeld);
      if (r.maePct != null) winMae.push(Math.abs(r.maePct));
      if (r.mfePct != null) winMfe.push(Math.abs(r.mfePct));
    } else {
      curL += 1;
      curW = 0;
      if (curL > maxLossStreak) maxLossStreak = curL;
      if (r.barsHeld != null) lossBars.push(r.barsHeld);
      if (r.maePct != null) lossMae.push(Math.abs(r.maePct));
      if (r.mfePct != null) lossMfe.push(Math.abs(r.mfePct));
      if (r.mfePct != null && r.mfePct >= 0.8) mfePositiveButLostCount += 1;
    }

    if (r.trendAlign === 'follow') followItems.push({v, won: w});
    if (r.trendAlign === 'counter') counterItems.push({v, won: w});

    const comboKey = `${r.symbol}·${r.tf}·${r.side}`;
    if (!comboMap.has(comboKey)) comboMap.set(comboKey, []);
    comboMap.get(comboKey)!.push({v, won: w});

    if (r.trailPresetName) {
      if (!trailMap.has(r.trailPresetName)) trailMap.set(r.trailPresetName, []);
      trailMap.get(r.trailPresetName)!.push({v, won: w});
    }

    if (i > 0) {
      if (!rows[i - 1].won) {
        afterLossCount += 1;
        if (w) afterLossWins += 1;
        afterLossSum += v;
        afterLossLevSum += lev;
        if (r.trendAlign) {
          afterLossTrendKnown += 1;
          if (r.trendAlign === 'counter') afterLossCounter += 1;
        }
      } else {
        normalCount += 1;
        normalSum += v;
        normalLevSum += lev;
        if (r.trendAlign) {
          normalTrendKnown += 1;
          if (r.trendAlign === 'counter') normalCounter += 1;
        }
      }
    }
  }

  const totalSum = vals.reduce((s, x) => s + x, 0);
  const sortedDesc = [...vals].sort((a, b) => b - a);
  let exTop2Sum: number | null = null;
  let exTop2Avg: number | null = null;
  let exTop3Sum: number | null = null;
  let exTop3Avg: number | null = null;
  let top3Sum: number | null = null;

  if (vals.length >= 4) {
    const t2 = sortedDesc.slice(0, 2).reduce((s, x) => s + x, 0);
    exTop2Sum = totalSum - t2;
    exTop2Avg = exTop2Sum / (vals.length - 2);
  }
  if (vals.length >= 5) {
    top3Sum = sortedDesc.slice(0, 3).reduce((s, x) => s + x, 0);
    exTop3Sum = totalSum - top3Sum;
    exTop3Avg = exTop3Sum / (vals.length - 3);
  }

  const comboEntries = [...comboMap.entries()]
    .map(([k, list]) => {
      const w = list.filter((x) => x.won).length;
      const sum = list.reduce((s, x) => s + x.v, 0);
      return {k, n: list.length, wr: (w / list.length) * 100, avg: sum / list.length, sum};
    })
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.sum - a.sum);

  const pickedCombos =
    comboEntries.length <= 6
      ? comboEntries
      : [...comboEntries.slice(0, 3), ...comboEntries.slice(-3)];
  const comboSummaries = pickedCombos.map(
    (c) => `${c.k}: ${c.n}건, 승률 ${c.wr.toFixed(0)}%, 평균 ${fmtSigned(c.avg)}, 합산 ${fmtSigned(c.sum, 1)}`,
  );

  const trailSummaries = [...trailMap.entries()]
    .map(([name, list]) => {
      const w = list.filter((x) => x.won).length;
      const sum = list.reduce((s, x) => s + x.v, 0);
      return `${name}: ${list.length}건, 승률 ${((w / list.length) * 100).toFixed(0)}%, 평균 ${fmtSigned(sum / list.length)}, 합산 ${fmtSigned(sum, 1)}`;
    })
    .slice(0, 6);

  return {
    maxWinStreak,
    maxLossStreak,
    afterLossCount,
    afterLossWr: afterLossCount > 0 ? (afterLossWins / afterLossCount) * 100 : null,
    afterLossAvg: afterLossCount > 0 ? afterLossSum / afterLossCount : null,
    afterLossAvgLev: afterLossCount > 0 ? afterLossLevSum / afterLossCount : null,
    afterLossCounterRate: afterLossTrendKnown > 0 ? (afterLossCounter / afterLossTrendKnown) * 100 : null,
    normalAvg: normalCount > 0 ? normalSum / normalCount : null,
    normalAvgLev: normalCount > 0 ? normalLevSum / normalCount : null,
    normalCounterRate: normalTrendKnown > 0 ? (normalCounter / normalTrendKnown) * 100 : null,
    exTop2Sum,
    exTop2Avg,
    exTop3Sum,
    exTop3Avg,
    top3Sum,
    totalSum,
    feeEstSumPct,
    mfePositiveButLostCount,
    winBarsAvg: avg(winBars),
    lossBarsAvg: avg(lossBars),
    winMaeP50: quantile(winMae, 0.5),
    winMaeP75: quantile(winMae, 0.75),
    winMfeP50: quantile(winMfe, 0.5),
    winMfeP75: quantile(winMfe, 0.75),
    lossMaeP50: quantile(lossMae, 0.5),
    lossMfeP50: quantile(lossMfe, 0.5),
    followCount: followItems.length,
    followWr: followItems.length
      ? (followItems.filter((x) => x.won).length / followItems.length) * 100
      : null,
    followAvg: avg(followItems.map((x) => x.v)),
    counterCount: counterItems.length,
    counterWr: counterItems.length
      ? (counterItems.filter((x) => x.won).length / counterItems.length) * 100
      : null,
    counterAvg: avg(counterItems.map((x) => x.v)),
    comboSummaries,
    trailSummaries,
  };
}

function buildQuestionSection(
  topic: AiPromptTopicId,
  density: AiPromptDensity = 'digest',
): string {
  const citeHint =
    density === 'digest' ? '구간·조건 퍼센티지 수치 근거' : '퍼센티지·거래 #번호 근거';
  const core = normalizeAiTopicId(topic);

  switch (core) {
    case 'entry':
      return [
        '[역할] 너는 **추세·가격행동(Price Action)·멀티타임프레임(MTF) 전문 기술적 차티스트**야.',
        '[질문] 아래 **지정가/예약 vs 시장가/즉시 성적 · 1x 방향 적중률 · MA200 순추세/역추세 · MAE 진입 깊이 · 변동폭 장세 · 종목/TF 조합** 통합 퍼센티지 통계를 분석해 진입 실력을 끌어올려줘.',
        '1. **진입 방식 & 추세 필터**: 예약(지정가) vs 즉시(시장가) 격차와 순추세/역추세 승률·손절률·PF 차이를 보고, 추격 진입 금지 및 역추세 허용 여부를 정해줘.',
        '2. **진입 타점 & 장세 대응**: MAE 깊이별 승률·손절률, 3봉 내 조기 손절(%), 횡보 vs 고변동 장세 성적을 보고 어느 장세·타이밍에서 진입을 걸러야 할지 판정해줘.',
        '3. **주력 vs 회피 조합**: 종목·TF·롱/숏 조합을 **주력 집중 / 소액 관망 / 금지** 3등급으로 나누고 진입 전 3단계 차트 루틴을 작성해줘.',
      ].join('\n');

    case 'kill':
      return [
        '[역할] 너는 계좌 손실 누수를 최단시간에 막는 **트레이딩 리스크·습관 코치**야.',
        `[질문] 아래 **손실 기여 조건 TOP 5 (제거 시 Before→After % 변화) · 누수 패턴 비율 · 수익군 vs 손실군 대비**(${citeHint})를 보고, **지금 당장 버려야 할 최악 조건과 습관**을 정해줘.`,
        '1. **최악 조건 1순위 제거**: 승률·손절률·제거 후 기대 개선폭(%p)을 비교해 당장 금지할 조건 1개를 확정하고 주문 전 **1초 금지 체크** 1문장을 써줘.',
        '2. **손실 습관 TOP 3 교정**: 역추세·수익반납·3봉내 손절·연패 틸트·강제청산 중 기여도 높은 순으로 **"만약 [상황]이면 즉시 [행동]한다"** If-Then 교정 룰을 만들어줘.',
        '3. **유지할 A급 기준**: 수익 거래군과 손실 거래군의 차이에서 반드시 지킬 강점 조건 2가지를 짚어줘.',
      ].join('\n');

    case 'sl':
      return [
        '[역할] 너는 차트 무효화(Invalidation) 기반 손절을 가르치는 **기술적 차티스트**야.',
        '[질문] 아래 **MAE 역행 분포 · 1x SL 폭별 수익 생존율 vs 손실 조기컷% · 초기 SL 준수/이탈률 · 보유봉별 성적**을 보고, 차트 구조와 연결된 **안전 스탑로스(SL) & 본절 이동 규칙**을 만들어줘.',
        '1. **최적 SL 범위(1x% 및 배율%)**: 수익 거래 보존율(%)과 손실·청산 차단율(%)의 균형이 가장 좋은 SL 폭을 안전 범위로 제시해줘.',
        '2. **기술적 SL + 배율 역산**: 고정 % SL과 스윙 고/저점·박스 이탈 무효화 라인을 결합해 **SL 폭이 넓으면 배율을 낮춰 1회 리스크(1~2%)를 고정하는 공식**과 초기 SL 미준수 방지 룰을 제시해줘.',
        '3. **본절(BE) 이동 기준**: +0.8% 이상 순행 후 손실 전환 비율(%)을 근거로, 언제 수수료 포함 본절로 SL을 옮겨야 하는지 명확한 트리거를 정해줘.',
      ].join('\n');

    case 'exit':
      return [
        '[역할] 너는 분할청산과 추세 추종 익절을 설계하는 **트레이딩 청산 전략가**야.',
        '[질문] 아래 **반익절 O/X A/B 비교 · MFE 도달 확률% & 회수율% · 변동폭 장세별 · 트레일링 전략별 승률/익절률/손절률**을 분석해 **반익절 · 트레일링 · 최종 익절(TP)** 기준을 최적화해줘.',
        '1. **반익절 O vs X 판정**: 반익절이 계좌를 지켰는지 수익을 갉아먹었는지 결론 내리고, MFE 도달률(%)을 근거로 **1차 반익절 목표 범위(1x% 및 R배수)와 비중(30/50/70%)**을 추천해줘.',
        '2. **조기청산 vs 수익반납 & 장세별 청산**: MFE 회수율(%), +0.8% 순행 후 반납률, 저변동 횡보 vs 고변동 장세 성적을 보고 장세별 익절 전략 차이를 정해줘.',
        '3. **잔여 물량 운용**: 반익 후 본절 이동 및 트레일링 스탑을 끌어올리는 **차트 구조 기준 3단계**를 작성해줘.',
      ].join('\n');

    case 'rrLev':
      return [
        '[역할] 너는 기대값·파산확률·표본 신뢰도를 검증하는 **퀀트 리스크 매니저**야.',
        '[질문] 아래 **계획 RR vs 실제 실현R · 손익분기 승률 여유%p · 배율별 연패 낙폭% · 대박 Top1~3 제외 검증 · 스트레스 테스트** 수치를 보고 내 시스템의 **수학적 생존력**을 판정해줘.',
        '1. **계획 vs 실현 손익비 & 개선 1순위 레버**: 계획했던 RR 대비 실제 실현 R이 깎이는 원인과 R배수별 필요 승률(%)을 보고 승률/손실컷/목표홀딩/수수료 중 1순위 개선점을 정해줘.',
        '2. **안전 배율 3단계**: 1x 역행폭(P75)과 최대 연패 낙폭(%), 청산 위험률을 근거로 **보수 / 권장 / 상한 배율**을 숫자로 지정해줘.',
        '3. **진짜 실력 vs 운빨 검증**: 중앙값 vs 평균 괴리, Top1~3 대박 제외 후 승률/PF/복리 유지 여부, 슬리피지 스트레스 테스트 통과 여부를 냉정하게 판정해줘.',
      ].join('\n');

    case 'tiltDrill':
      return [
        '[역할] 너는 트레이딩 심리 교정과 실전 루틴을 설계하는 **퍼포먼스 헤드코치**야.',
        `[질문] 아래 **전반기 vs 최근 성장 추이 · 승리 직후 vs 1패/2연패+ 직후 퍼센티지 변화 · 5대 진단 · 누수 TOP**(${citeHint})를 보고 **틸트 차단 규칙과 100판 단위 훈련 미션**을 짜줘.`,
        '1. **성장 추세 & 틸트 붕괴 지점**: 전반기 대비 최근 승률·손절률 변화(%p)와 손실 직후 배율·역추세 급증 지점을 짚고, **1패/2연패/일일 손실 한도 강제 중단 프로토콜**을 만들어줘.',
        '2. **고정 훈련 세팅**: 지금 당장 100판 동안 바꾸지 않고 고정할 **주력 종목·TF · 배율 · SL · 반익절% · 추세 필터** 표를 제시해줘.',
        '3. **딱 1가지 핵심 미션**: 다음 훈련에서 지킬 1순위 규칙과 합격/보완/중단 수치 기준(%)을 써줘.',
      ].join('\n');

    case 'all':
    default:
      return [
        '[역할] 너는 실전 암호화폐 선물 트레이더를 전담 코칭하는 **기술적 차티스트 겸 통계 리스크 매니저**야.',
        '[질문] 아래 **100건+ 기준 통합 퍼센티지 지표(전반기vs최근 추이·종목별·승률·익절률·손절률·손익비·5대 진단·Top3 제외 검증)**를 종합해 **가장 빠르게 실력을 올릴 1순위 처방**을 내려줘.',
        '1. **진입 실력 vs 청산 실력 & 최근 변화**: 1x 적중률·MAE/MFE·순/역추세·전반기 대비 최근 승률/손절률 변화(%p)를 근거로 지금 가장 급한 병목을 판정해줘.',
        '2. **당장 버릴 최악 조건 1개 & 집중할 주력 종목/조건 1개**: 손실 기여 TOP과 종목/TF/추세 조합 근거.',
        '3. **안전 세팅 범위**: 권장 배율 · SL 범위 · 반익절% · 손익비 목표 (계획vs실현R 및 연패 낙폭 근거).',
        '4. **실전 룰북 & 훈련 미션**: 연패 쿨다운 규칙과 다음 100판 훈련에서 고정할 딱 1가지 핵심 규칙.',
      ].join('\n');
  }
}

function buildToneAndActionRules(
  tone: AiPromptTone,
  userNote: string,
  density: AiPromptDensity = 'digest',
): string {
  const toneLine =
    tone === 'strict'
      ? '- 말투: 냉정·직설 독설 코치 톤. 위로 없이 치명적 약점을 직격해줘.'
      : tone === 'simple'
        ? '- 말투: 통계 용어를 줄이고 초보자도 1분 만에 보는 짧은 표·불릿으로 요약해줘.'
        : '- 말투: 차트 앞에서 즉시 실행할 구체적 체크리스트·If-Then 룰북 중심으로 써줘.';

  const citeRule =
    density === 'digest'
      ? '- 추상적 원론 금지. 반드시 아래 통합 퍼센티지 수치(승률%·손절률%·익절률%·분포·시뮬레이션)를 직접 인용해줘.'
      : '- 추상적 원론 금지. 반드시 아래 퍼센티지 수치와 거래 #번호를 함께 직접 인용해줘.';

  const lines = [
    '',
    '[답변 원칙]',
    toneLine,
    '- 숫자 하나만 찍지 말고 안전 범위로 제시하며, 표본이 100건 미만이면 통계 오차가 클 수 있으니 신뢰도 한계를 먼저 경고하고 100건 이상에서는 계산된 퍼센티지를 기준으로 냉정하게 판정해줘.',
    citeRule,
    '',
    '[마지막 필수 포함: 즉시 실행 액션]',
    '1. 진입 전(차트 확인): 구조·필터·금지 조건 체크 2~3개',
    '2. 보유 중(운용): SL 무효화, 반익절·본절 이동·트레일링 행동',
    '3. 청산 직후(심리): 연패 쿨다운/중단 기준',
    '4. 당장 멈출 행동 1개 / 고정 실행할 행동 1개',
  ];

  const trimmedNote = userNote.trim();
  if (trimmedNote) {
    lines.push('');
    lines.push(`[추가 고민 / 맥락]`);
    lines.push(trimmedNote);
  }

  return lines.join('\n');
}

function buildBlockTimelineLines(rows: NormalizedRow[]): string[] {
  if (rows.length <= 15) return [];
  const blockSize = 10;
  const blocks: string[] = [];
  for (let start = 0; start < rows.length; start += blockSize) {
    const chunk = rows.slice(start, start + blockSize);
    const wins = chunk.filter((r) => r.won).length;
    const losses = chunk.length - wins;
    const avgPct = chunk.reduce((s, r) => s + r.effectivePct, 0) / chunk.length;
    let eq = 1;
    let maxLs = 0;
    let curLs = 0;
    for (const r of chunk) {
      eq = Math.max(0, eq * (1 + r.effectivePct / 100));
      if (!r.won) {
        curLs += 1;
        if (curLs > maxLs) maxLs = curLs;
      } else {
        curLs = 0;
      }
    }
    const cumPct = (eq - 1) * 100;
    const firstIdx = chunk[0].idx;
    const lastIdx = chunk[chunk.length - 1].idx;
    blocks.push(
      `#${firstIdx}~${lastIdx}(${chunk.length}건): ${wins}승${losses}패 평균${fmtSigned(avgPct, 1)} 복리${fmtSigned(cumPct, 0)}${maxLs >= 3 ? ` ${maxLs}연패` : ''}`,
    );
  }
  // Cap displayed blocks to last 10 blocks to stay concise
  const shown = blocks.slice(-10);
  const lines = [
    `### 구간별 흐름 (10건 단위${blocks.length > 10 ? `, 최근 10구간` : ''})`,
  ];
  for (let i = 0; i < shown.length; i += 2) {
    lines.push(shown[i + 1] ? `- ${shown[i]} | ${shown[i + 1]}` : `- ${shown[i]}`);
  }
  return lines;
}

interface TaggedRow {
  row: NormalizedRow;
  tags: string[];
}

function selectCompactEvidenceRows(
  rows: NormalizedRow[],
  topic: AiPromptTopicId,
): TaggedRow[] {
  const map = new Map<number, TaggedRow>();
  const addTag = (r: NormalizedRow, tag: string) => {
    const existing = map.get(r.idx);
    if (existing) {
      if (!existing.tags.includes(tag)) existing.tags.push(tag);
    } else {
      map.set(r.idx, {row: r, tags: [tag]});
    }
  };

  // 1) Recent 4 trades (current habit & form)
  for (const r of rows.slice(-4)) {
    addTag(r, '최근');
  }

  // 2) For tiltDrill topic, include worst loss streak window (up to 4 consecutive trades)
  if (normalizeAiTopicId(topic) === 'tiltDrill' && rows.length > 5) {
    let bestLen = 0;
    let bestEnd = -1;
    let curLen = 0;
    for (let i = 0; i < rows.length; i++) {
      if (!rows[i].won) {
        curLen += 1;
        if (curLen >= bestLen) {
          bestLen = curLen;
          bestEnd = i;
        }
      } else {
        curLen = 0;
      }
    }
    if (bestEnd >= 0 && bestLen >= 2) {
      const start = Math.max(0, bestEnd - bestLen + 1);
      const end = Math.min(rows.length - 1, bestEnd + 1);
      for (let i = start; i <= end && i < start + 4; i++) {
        addTag(rows[i], '연패');
      }
    }
  }

  // 3) Best 2 wins
  const sortedDesc = [...rows]
    .filter((r) => r.won)
    .sort((a, b) => b.effectivePct - a.effectivePct);
  for (const r of sortedDesc.slice(0, 2)) {
    addTag(r, '최고');
  }

  // 4) Worst 3 losses / liquidations
  const sortedAsc = [...rows]
    .filter((r) => !r.won)
    .sort((a, b) => a.effectivePct - b.effectivePct);
  for (const r of sortedAsc.slice(0, 3)) {
    addTag(r, r.liquidated ? '청산' : '최악');
  }

  // 5) Up to 2 notable MFE give-backs (+0.8% 1x MFE that closed red)
  const giveBacks = rows
    .filter((r) => !r.won && r.mfePct != null && r.mfePct >= 0.8)
    .sort((a, b) => (b.mfePct ?? 0) - (a.mfePct ?? 0));
  for (const r of giveBacks.slice(0, 2)) {
    addTag(r, '반납');
  }

  return [...map.values()]
    .sort((a, b) => a.row.idx - b.row.idx)
    .slice(0, 10);
}

function formatCompactTradeRow(
  r: NormalizedRow,
  includeCat: boolean,
  tagStr?: string,
): string {
  const dp = r.effectivePct;
  const sideShort = r.side === 'LONG' ? 'L' : r.side === 'SHORT' ? 'S' : r.side;
  const levStr = r.isDirectionOnlyRow ? '1x' : `${r.usedLev}x`;

  let exitDesc: string = r.exitType;
  if (r.halfDone === true) {
    const p1 = r.firstHalfPct != null ? fmtSigned(r.firstHalfPct, 1) : '-';
    const p2 = r.secondHalfPct != null ? fmtSigned(r.secondHalfPct, 1) : '-';
    const nh = r.noHalfPct != null ? `,미반${fmtSigned(r.noHalfPct, 1)}` : '';
    exitDesc += `(${p1}/${p2}${nh})`;
  } else if (r.noHalfPct != null) {
    exitDesc += `(미반${fmtSigned(r.noHalfPct, 1)})`;
  }

  const maeMfe =
    r.maePct != null || r.mfePct != null
      ? `${r.maePct != null ? `-${r.maePct.toFixed(1)}` : '-'}/${r.mfePct != null ? `+${r.mfePct.toFixed(1)}` : '-'}`
      : '-';
  const trendStr =
    r.trendAlign === 'follow' ? '순' : r.trendAlign === 'counter' ? '역' : '-';
  const cleanMemo = r.memo ? r.memo.replace(/[|\r\n]+/g, ' ').slice(0, 30) : '';
  const memoOrTrail = cleanMemo || (r.trailPresetName ? r.trailPresetName.slice(0, 18) : '-');

  const cols: (string | number)[] = [r.idx];
  if (includeCat) cols.push(r.categoryLabel);
  if (tagStr !== undefined) cols.push(tagStr || '-');
  cols.push(
    fmtDateCompact(r.dateStr),
    r.symbol.replace(/USDT$/, ''),
    r.tf,
    `${sideShort}${levStr}`,
    `${fmtSigned(dp, 1)}(${fmtSigned(r.rawPct, 2)})`,
    exitDesc,
    maeMfe,
    r.barsHeld ?? '-',
    trendStr,
    memoOrTrail,
  );
  return cols.join('|');
}

interface GroupRateSummary {
  label: string;
  count: number;
  wins: number;
  losses: number;
  liqs: number;
  wr: number;
  tpRate: number;
  slRate: number;
  liqRate: number;
  halfRate: number;
  avgPct: number;
  medianPct: number;
  avg1xPct: number;
  avgWin: number | null;
  avgLoss: number | null;
  payoffRatio: number | null;
  breakEvenWr: number | null;
  evPct: number;
  cumPct: number;
  mddPct: number;
  pf: number | null;
}

function summarizeGroup(rows: NormalizedRow[], label: string): GroupRateSummary {
  const n = rows.length;
  if (!n) {
    return {
      label,
      count: 0,
      wins: 0,
      losses: 0,
      liqs: 0,
      wr: 0,
      tpRate: 0,
      slRate: 0,
      liqRate: 0,
      halfRate: 0,
      avgPct: 0,
      medianPct: 0,
      avg1xPct: 0,
      avgWin: null,
      avgLoss: null,
      payoffRatio: null,
      breakEvenWr: null,
      evPct: 0,
      cumPct: 0,
      mddPct: 0,
      pf: null,
    };
  }

  let wins = 0;
  let liqs = 0;
  let tpCount = 0;
  let slCount = 0;
  let halfCount = 0;
  let sumPct = 0;
  let sum1x = 0;
  let winSum = 0;
  let lossAbsSum = 0;
  let lossCount = 0;
  let eq = 1;
  let peak = 1;
  let maxDd = 0;
  const pcts: number[] = [];

  for (const r of rows) {
    const v = r.effectivePct;
    pcts.push(v);
    sumPct += v;
    sum1x += r.rawPct;
    if (r.won) {
      wins += 1;
      winSum += v;
    } else {
      lossCount += 1;
      lossAbsSum += Math.abs(v);
    }
    if (r.liquidated) liqs += 1;
    if (r.halfDone === true) halfCount += 1;
    if (
      r.exitType === '익절' ||
      r.exitType === '반익+익절' ||
      r.exitType === '반익반본'
    ) {
      tpCount += 1;
    }
    if (r.exitType === '손절' || r.exitType === '반익+손절') {
      slCount += 1;
    }
    eq = Math.max(0, eq * (1 + v / 100));
    if (eq > peak) peak = eq;
    const dd = peak > 0 ? ((peak - eq) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }

  const avgWin = wins > 0 ? winSum / wins : null;
  const avgLoss = lossCount > 0 ? -(lossAbsSum / lossCount) : null;
  const payoffRatio =
    avgWin != null && avgLoss != null && Math.abs(avgLoss) > 0
      ? avgWin / Math.abs(avgLoss)
      : null;
  const breakEvenWr =
    payoffRatio != null && payoffRatio > 0
      ? (1 / (1 + payoffRatio)) * 100
      : null;
  const pf =
    lossAbsSum > 0 ? winSum / lossAbsSum : winSum > 0 ? 99 : null;
  const medianPct = quantile(pcts, 0.5) ?? 0;

  return {
    label,
    count: n,
    wins,
    losses: n - wins,
    liqs,
    wr: (wins / n) * 100,
    tpRate: (tpCount / n) * 100,
    slRate: (slCount / n) * 100,
    liqRate: (liqs / n) * 100,
    halfRate: (halfCount / n) * 100,
    avgPct: sumPct / n,
    medianPct,
    avg1xPct: sum1x / n,
    avgWin,
    avgLoss,
    payoffRatio,
    breakEvenWr,
    evPct: sumPct / n,
    cumPct: (eq - 1) * 100,
    mddPct: maxDd,
    pf,
  };
}

function fmtGroupLine(g: GroupRateSummary): string {
  return (
    `- ${g.label} (${g.count}건): 승률 ${g.wr.toFixed(1)}% | 익절률 ${g.tpRate.toFixed(1)}% · 손절률 ${g.slRate.toFixed(1)}% · 청산 ${g.liqRate.toFixed(1)}%` +
    ` | 평균 ${fmtSigned(g.avgPct)} | 복리 ${fmtSigned(g.cumPct, 1)} | PF ${fmtPf(g.pf)} | MDD -${g.mddPct.toFixed(1)}%`
  );
}

function classifyOrderStyle(r: NormalizedRow): 'limit' | 'market' | null {
  const m = (r.entryMethod || '').toLowerCase();
  const fromOrder = Boolean((r.raw as {fromOrder?: unknown} | undefined)?.fromOrder);
  if (fromOrder || m === 'rect' || m === 'limit' || m === 'pending') return 'limit';
  if (m === 'click' || m === 'market' || m === 'instant') return 'market';
  return null;
}

function buildPeriodShiftLines(rows: NormalizedRow[]): string[] {
  if (rows.length < 20) return [];
  const half = Math.floor(rows.length / 2);
  const earlier = summarizeGroup(rows.slice(0, half), `전반기(${half}건)`);
  const recent = summarizeGroup(rows.slice(half), `최근(${rows.length - half}건)`);
  const wrDelta = recent.wr - earlier.wr;
  const slDelta = recent.slRate - earlier.slRate;
  const avgDelta = recent.avgPct - earlier.avgPct;
  const out = [
    `- [기간 변화: 전반기→최근] 승률 ${earlier.wr.toFixed(1)}%→${recent.wr.toFixed(1)}%(${wrDelta >= 0 ? '+' : ''}${wrDelta.toFixed(1)}%p) | 손절률 ${earlier.slRate.toFixed(1)}%→${recent.slRate.toFixed(1)}%(${slDelta >= 0 ? '+' : ''}${slDelta.toFixed(1)}%p) | 평균 ${fmtSigned(earlier.avgPct)}→${fmtSigned(recent.avgPct)}(${avgDelta >= 0 ? '+' : ''}${avgDelta.toFixed(2)}%p) | PF ${fmtPf(earlier.pf)}→${fmtPf(recent.pf)}`,
  ];
  if (rows.length >= 80) {
    const tail30 = summarizeGroup(rows.slice(-30), '최근 30건');
    out.push(
      `- [최근 30건 모멘텀] 승률 ${tail30.wr.toFixed(1)}% | 익절률 ${tail30.tpRate.toFixed(1)}% · 손절률 ${tail30.slRate.toFixed(1)}% | 평균 ${fmtSigned(tail30.avgPct)} | PF ${fmtPf(tail30.pf)}`,
    );
  }
  return out;
}

function buildSymbolLines(rows: NormalizedRow[]): string[] {
  const symMap = new Map<string, NormalizedRow[]>();
  for (const r of rows) {
    const sym = (r.symbol || '-').replace(/USDT$/, '');
    if (!sym || sym === '-') continue;
    if (!symMap.has(sym)) symMap.set(sym, []);
    symMap.get(sym)!.push(r);
  }
  const list = [...symMap.entries()]
    .filter(([, arr]) => arr.length >= 3)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 6);
  if (list.length < 2) return [];
  return [
    '- [종목별 성적]',
    ...list.map(([sym, arr]) => fmtGroupLine(summarizeGroup(arr, sym))),
  ];
}

function buildVolatilityRegimeLines(rows: NormalizedRow[]): string[] {
  const tracked = rows.filter((r) => r.maePct != null && r.mfePct != null);
  if (tracked.length < 8) return [];
  const low: NormalizedRow[] = [];
  const mid: NormalizedRow[] = [];
  const high: NormalizedRow[] = [];
  for (const r of tracked) {
    const amp = Math.abs(r.maePct!) + Math.abs(r.mfePct!);
    if (amp < 1.5) low.push(r);
    else if (amp < 3.0) mid.push(r);
    else high.push(r);
  }
  const lines: string[] = [];
  if (low.length >= 3) lines.push(fmtGroupLine(summarizeGroup(low, '저변동/횡보(<1.5%)')));
  if (mid.length >= 3) lines.push(fmtGroupLine(summarizeGroup(mid, '중변동(1.5~3.0%)')));
  if (high.length >= 3) lines.push(fmtGroupLine(summarizeGroup(high, '고변동/추세(3.0%+)')));
  if (lines.length < 2) return [];
  return ['- [1x 가격 진폭(장세)별 성적]', ...lines];
}

function buildPlannedRrStats(rows: NormalizedRow[]): {
  count: number;
  avgPlannedRr: number;
  avgRealizedR: number;
  winAvgR: number | null;
  lossAvgR: number | null;
  capturePct: number | null;
  slSlipRate: number;
} | null {
  const plannedRRs: number[] = [];
  const realizedRs: number[] = [];
  const winRs: number[] = [];
  const lossRs: number[] = [];
  let slExceeded = 0;

  for (const r of rows) {
    const slPrice = r.initSl ?? r.sl;
    if (r.entry == null || slPrice == null || r.tp == null) continue;
    const risk1x = (Math.abs(r.entry - slPrice) / r.entry) * 100;
    const reward1x = (Math.abs(r.tp - r.entry) / r.entry) * 100;
    if (risk1x < 0.05 || reward1x < 0.05) continue;
    const prr = reward1x / risk1x;
    const rr = r.rawPct / risk1x;
    if (!Number.isFinite(prr) || !Number.isFinite(rr)) continue;
    plannedRRs.push(prr);
    realizedRs.push(rr);
    if (r.won) winRs.push(rr);
    else lossRs.push(rr);
    if (!r.won && r.rawPct < -risk1x * 1.15) slExceeded += 1;
  }

  if (plannedRRs.length < 5) return null;
  const avgPlannedRr = avg(plannedRRs)!;
  const avgRealizedR = avg(realizedRs)!;
  const winAvgR = avg(winRs);
  const lossAvgR = avg(lossRs);
  const capturePct =
    winAvgR != null && avgPlannedRr > 0 ? (winAvgR / avgPlannedRr) * 100 : null;
  const lossTotal = lossRs.length;
  return {
    count: plannedRRs.length,
    avgPlannedRr,
    avgRealizedR,
    winAvgR,
    lossAvgR,
    capturePct,
    slSlipRate: lossTotal > 0 ? (slExceeded / lossTotal) * 100 : 0,
  };
}

interface LeakCandidate {
  name: string;
  count: number;
  sumPct: number;
  wr: number;
  slRate: number;
  afterCount: number;
  afterWr: number;
  afterAvg: number;
  afterCum: number;
  afterMdd: number;
}

function computeTopLossConditions(rows: NormalizedRow[]): LeakCandidate[] {
  if (rows.length < 4) return [];
  const buckets = new Map<string, NormalizedRow[]>();
  const add = (key: string, r: NormalizedRow) => {
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(r);
  };

  for (const r of rows) {
    add(`조합 ${r.symbol.replace(/USDT$/, '')}·${r.tf}·${r.side}`, r);
    add(`TF ${r.tf}`, r);
    add(`방향 ${r.side}`, r);
    if (r.trendAlign === 'follow') add('MA200 순추세', r);
    if (r.trendAlign === 'counter') add('MA200 역추세', r);
    if (r.halfDone === true) add('반익절 O', r);
    if (r.halfDone === false) add('반익절 X', r);
    if (!r.isDirectionOnlyRow) {
      if (r.usedLev >= 15) add('고배율(15x+)', r);
      else if (r.usedLev >= 8) add('중배율(8~14x)', r);
      else add('저배율(~7x)', r);
    }
    if (r.barsHeld != null) {
      if (r.barsHeld <= 3) add('초단기청산(1~3봉)', r);
      else if (r.barsHeld >= 15) add('장기보유(15봉+)', r);
    }
  }

  const totalN = rows.length;
  const out: LeakCandidate[] = [];
  for (const [name, list] of buckets.entries()) {
    if (list.length < 2 || list.length >= totalN - 1) continue;
    const sumPct = list.reduce((s, r) => s + r.effectivePct, 0);
    if (sumPct >= 0) continue;
    const g = summarizeGroup(list, name);
    const excludedSet = new Set(list.map((r) => r.idx));
    const remaining = rows.filter((r) => !excludedSet.has(r.idx));
    const after = summarizeGroup(remaining, 'after');
    out.push({
      name,
      count: list.length,
      sumPct,
      wr: g.wr,
      slRate: g.slRate,
      afterCount: after.count,
      afterWr: after.wr,
      afterAvg: after.avgPct,
      afterCum: after.cumPct,
      afterMdd: after.mddPct,
    });
  }

  return out.sort((a, b) => a.sumPct - b.sumPct).slice(0, 5);
}

function buildTopicDigestSection(
  topic: AiPromptTopicId,
  p: ReportPayload,
  st: ChartistStats,
  base: GroupRateSummary,
): string[] {
  const rows = p.rows;
  const lines: string[] = [];
  const eb = p.exitBreakdown;

  const pushMaeMfeSummary = () => {
    const winMae = rows
      .filter((r) => r.won && r.maePct != null)
      .map((r) => Math.abs(r.maePct!));
    const winMfe = rows
      .filter((r) => r.won && r.mfePct != null)
      .map((r) => Math.abs(r.mfePct!));
    const lossMae = rows
      .filter((r) => !r.won && r.maePct != null)
      .map((r) => Math.abs(r.maePct!));
    const lossMfe = rows
      .filter((r) => !r.won && r.mfePct != null)
      .map((r) => Math.abs(r.mfePct!));
    const giveBackSum = rows
      .filter((r) => !r.won && r.mfePct != null && r.mfePct >= 0.8)
      .reduce((s, r) => s + r.effectivePct, 0);
    const captureRatios = rows
      .filter((r) => r.won && r.mfePct != null && r.mfePct > 0.05)
      .map((r) => Math.min(200, Math.max(0, (r.rawPct / r.mfePct!) * 100)));
    const avgCapture = avg(captureRatios);

    lines.push(
      `- 수익(1x%): MAE 중앙 -${(quantile(winMae, 0.5) ?? 0).toFixed(2)}% / P75 -${(quantile(winMae, 0.75) ?? 0).toFixed(2)}% / P90 -${(quantile(winMae, 0.9) ?? 0).toFixed(2)}%` +
        ` | MFE 중앙 +${(quantile(winMfe, 0.5) ?? 0).toFixed(2)}% / P75 +${(quantile(winMfe, 0.75) ?? 0).toFixed(2)}%` +
        (avgCapture != null ? ` | MFE 회수율 ${avgCapture.toFixed(0)}%` : ''),
    );
    lines.push(
      `- 손실(1x%): MAE 중앙 -${(quantile(lossMae, 0.5) ?? 0).toFixed(2)}% | MFE 중앙 +${(quantile(lossMfe, 0.5) ?? 0).toFixed(2)}%` +
        ` | +0.8% 순행 후 손실전환 ${st.mfePositiveButLostCount}건(합 ${fmtSigned(giveBackSum, 1)})`,
    );
  };

  const coreTopic = normalizeAiTopicId(topic);

  switch (coreTopic) {
    case 'entry': {
      lines.push('### 2) 진입 타점 · 지정가/시장가 · MA200 추세 · 장세/종목 통합 성적');
      const dirHitRate = (rows.filter((r) => r.rawPct > 0).length / rows.length) * 100;
      lines.push(
        `- [진입 방향 엣지] 1x 방향 적중률 ${dirHitRate.toFixed(1)}% | 1x 평균 변동률 ${fmtSigned(base.avg1xPct, 3)}`,
      );
      const limitRows = rows.filter((r) => classifyOrderStyle(r) === 'limit');
      const marketRows = rows.filter((r) => classifyOrderStyle(r) === 'market');
      if (limitRows.length >= 3 || marketRows.length >= 3) {
        lines.push('- [체결 방식별 성적]');
        const fmtStyle = (arr: NormalizedRow[], name: string) => {
          const g = summarizeGroup(arr, name);
          const maeMed = quantile(
            arr.filter((x) => x.maePct != null).map((x) => Math.abs(x.maePct!)),
            0.5,
          );
          return `${fmtGroupLine(g)}${maeMed != null ? ` | MAE중앙 -${maeMed.toFixed(2)}%` : ''}`;
        };
        if (limitRows.length >= 3) lines.push(fmtStyle(limitRows, '지정가/예약'));
        if (marketRows.length >= 3) lines.push(fmtStyle(marketRows, '시장가/즉시'));
      }
      const follow = rows.filter((r) => r.trendAlign === 'follow');
      const counter = rows.filter((r) => r.trendAlign === 'counter');
      if (follow.length || counter.length) {
        if (follow.length) lines.push(fmtGroupLine(summarizeGroup(follow, 'MA200 순추세')));
        if (counter.length) lines.push(fmtGroupLine(summarizeGroup(counter, 'MA200 역추세')));
        const crossPairs: [string, NormalizedRow[]][] = [];
        for (const tf of ['1h', '4h', '1d']) {
          const fSub = follow.filter((r) => r.tf === tf);
          const cSub = counter.filter((r) => r.tf === tf);
          if (fSub.length >= 2) crossPairs.push([`${tf}·순추세`, fSub]);
          if (cSub.length >= 2) crossPairs.push([`${tf}·역추세`, cSub]);
        }
        if (crossPairs.length) {
          lines.push('- [TF × 추세 교차]');
          for (const [lbl, list] of crossPairs) {
            lines.push(fmtGroupLine(summarizeGroup(list, lbl)));
          }
        }
      }
      const maeRows = rows.filter((r) => r.maePct != null);
      if (maeRows.length) {
        const buckets: [string, NormalizedRow[]][] = [
          ['MAE 0~0.3%(칼타점)', maeRows.filter((r) => Math.abs(r.maePct!) <= 0.3)],
          ['MAE 0.3~0.6%', maeRows.filter((r) => Math.abs(r.maePct!) > 0.3 && Math.abs(r.maePct!) <= 0.6)],
          ['MAE 0.6~1.0%', maeRows.filter((r) => Math.abs(r.maePct!) > 0.6 && Math.abs(r.maePct!) <= 1.0)],
          ['MAE 1.0~1.5%', maeRows.filter((r) => Math.abs(r.maePct!) > 1.0 && Math.abs(r.maePct!) <= 1.5)],
          ['MAE 1.5%+(깊은역행)', maeRows.filter((r) => Math.abs(r.maePct!) > 1.5)],
        ];
        lines.push('- [1x 역행 깊이별 승률·손절률·수익률]');
        for (const [lbl, list] of buckets) {
          if (list.length) lines.push(fmtGroupLine(summarizeGroup(list, lbl)));
        }
      }
      const fastLoss = rows.filter((r) => !r.won && r.barsHeld != null && r.barsHeld <= 3);
      if (fastLoss.length) {
        lines.push(
          `- [3봉 내 즉시 손절/청산] ${fastLoss.length}건 (전체 중 ${((fastLoss.length / rows.length) * 100).toFixed(1)}%, 손실건 중 ${((fastLoss.length / Math.max(1, base.losses)) * 100).toFixed(1)}%)`,
        );
      }
      lines.push(...buildVolatilityRegimeLines(rows));
      lines.push(...buildSymbolLines(rows));
      const tfMap = new Map<string, NormalizedRow[]>();
      const comboMap = new Map<string, NormalizedRow[]>();
      for (const r of rows) {
        if (!tfMap.has(r.tf)) tfMap.set(r.tf, []);
        tfMap.get(r.tf)!.push(r);
        const ck = `${r.symbol.replace(/USDT$/, '')}·${r.tf}·${r.side}`;
        if (!comboMap.has(ck)) comboMap.set(ck, []);
        comboMap.get(ck)!.push(r);
      }
      if (tfMap.size) {
        lines.push('- [타임프레임별]');
        for (const [tf, list] of tfMap.entries()) {
          lines.push(fmtGroupLine(summarizeGroup(list, tf)));
        }
      }
      const combos = [...comboMap.entries()]
        .filter(([, l]) => l.length >= 3)
        .map(([k, l]) => summarizeGroup(l, k))
        .sort((a, b) => b.cumPct - a.cumPct);
      if (combos.length) {
        const shownCombos = combos.length <= 6 ? combos : [...combos.slice(0, 3), ...combos.slice(-3)];
        lines.push('- [상·하위 종목×TF×방향 조합 (3건+)]');
        for (const c of shownCombos) lines.push(fmtGroupLine(c));
      }
      break;
    }

    case 'kill': {
      lines.push('### 2) 최악 조건 TOP 5 (제거 시 %) & 손실 습관 기여율');
      lines.push(
        `- [현재 기준] ${base.count}건 | 승률 ${base.wr.toFixed(1)}% · 익절률 ${base.tpRate.toFixed(1)}% · 손절률 ${base.slRate.toFixed(1)}% · 청산률 ${base.liqRate.toFixed(1)}% | 평균 ${fmtSigned(base.avgPct)} | 복리 ${fmtSigned(base.cumPct, 1)} | MDD -${base.mddPct.toFixed(1)}%`,
      );
      const leaks = computeTopLossConditions(rows);
      if (leaks.length) {
        lines.push('- [제거 시 기대 개선 TOP 5]');
        for (let i = 0; i < leaks.length; i++) {
          const l = leaks[i];
          lines.push(
            `  · ${i + 1}위 [${l.name}]: ${l.count}건(${((l.count / rows.length) * 100).toFixed(1)}%), 승률 ${l.wr.toFixed(1)}%, 손절률 ${l.slRate.toFixed(1)}%, 누적 ${fmtSigned(l.sumPct, 1)}` +
              ` → 제거 시(${l.afterCount}건): 승률 ${l.afterWr.toFixed(1)}%, 평균 ${fmtSigned(l.afterAvg)}, 복리 ${fmtSigned(l.afterCum, 1)}, MDD -${l.afterMdd.toFixed(1)}%`,
          );
        }
      }

      const habitLeaks: {label: string; count: number; sumPct: number}[] = [];
      const counterRows = rows.filter((r) => !r.won && r.trendAlign === 'counter');
      if (counterRows.length) {
        habitLeaks.push({
          label: 'MA200 역추세 손실',
          count: counterRows.length,
          sumPct: counterRows.reduce((s, r) => s + r.effectivePct, 0),
        });
      }
      const giveBackRows = rows.filter((r) => !r.won && r.mfePct != null && r.mfePct >= 0.8);
      if (giveBackRows.length) {
        habitLeaks.push({
          label: '+0.8% 순행 후 손실 반납',
          count: giveBackRows.length,
          sumPct: giveBackRows.reduce((s, r) => s + r.effectivePct, 0),
        });
      }
      const fastSlRows = rows.filter((r) => !r.won && r.barsHeld != null && r.barsHeld <= 3);
      if (fastSlRows.length) {
        habitLeaks.push({
          label: '3봉 내 조기 손절/청산',
          count: fastSlRows.length,
          sumPct: fastSlRows.reduce((s, r) => s + r.effectivePct, 0),
        });
      }
      const liqRows = rows.filter((r) => r.liquidated);
      if (liqRows.length) {
        habitLeaks.push({
          label: '강제청산',
          count: liqRows.length,
          sumPct: liqRows.reduce((s, r) => s + r.effectivePct, 0),
        });
      }
      const afterLossRows: NormalizedRow[] = [];
      for (let i = 1; i < rows.length; i++) {
        if (!rows[i - 1].won && !rows[i].won) afterLossRows.push(rows[i]);
      }
      if (afterLossRows.length) {
        habitLeaks.push({
          label: '패배 직후 연속 패배(틸트)',
          count: afterLossRows.length,
          sumPct: afterLossRows.reduce((s, r) => s + r.effectivePct, 0),
        });
      }
      habitLeaks.sort((a, b) => a.sumPct - b.sumPct);
      if (habitLeaks.length) {
        lines.push('- [습관별 손실 누수 비율]');
        for (let i = 0; i < Math.min(4, habitLeaks.length); i++) {
          const h = habitLeaks[i];
          lines.push(
            `  · ${i + 1}위 ${h.label}: ${h.count}건(전체의 ${((h.count / rows.length) * 100).toFixed(1)}%, 손실의 ${((h.count / Math.max(1, base.losses)) * 100).toFixed(1)}%), 손실합 ${fmtSigned(h.sumPct, 1)}`,
          );
        }
      }

      const wins = rows.filter((r) => r.won);
      const losses = rows.filter((r) => !r.won);
      const prof = (list: NormalizedRow[], name: string) => {
        if (!list.length) return `- ${name}: 0건`;
        const tk = list.filter((r) => r.trendAlign);
        const followRate = tk.length
          ? `${((tk.filter((r) => r.trendAlign === 'follow').length / tk.length) * 100).toFixed(1)}%`
          : '-';
        const halfRate = `${((list.filter((r) => r.halfDone === true).length / list.length) * 100).toFixed(1)}%`;
        const longRate = `${((list.filter((r) => r.side === 'LONG').length / list.length) * 100).toFixed(1)}%`;
        const avgBars = avg(list.filter((r) => r.barsHeld != null).map((r) => r.barsHeld!));
        const mae50 = quantile(list.filter((r) => r.maePct != null).map((r) => Math.abs(r.maePct!)), 0.5);
        return `- [${name} 프로필(${list.length}건)] 순추세율 ${followRate} | 반익률 ${halfRate} | 롱비중 ${longRate} | 보유봉 ${avgBars != null ? avgBars.toFixed(1) : '-'} | MAE중앙 ${mae50 != null ? `-${mae50.toFixed(2)}%` : '-'}`;
      };
      lines.push(prof(wins, '수익군'));
      lines.push(prof(losses, '손실군'));
      break;
    }

    case 'sl': {
      lines.push('### 2) SL 최적화 · 1x MAE 생존율 & 보유봉 분석');
      lines.push(`- [자동 SL 진단] ${p.slOpt.summary}`);
      pushMaeMfeSummary();
      const prrSl = buildPlannedRrStats(rows);
      if (prrSl) {
        lines.push(
          `- [초기 SL 준수 체크(${prrSl.count}건)] 패배 시 초기 SL(-15% 여유) 초과 손실 비율 ${prrSl.slSlipRate.toFixed(1)}% | 평균 손실 실현 ${prrSl.lossAvgR != null ? `${prrSl.lossAvgR.toFixed(2)}R` : '-'}`,
        );
      }
      const maeTracked = rows.filter((r) => r.maePct != null);
      if (maeTracked.length >= 3) {
        const winMae = maeTracked.filter((r) => r.won);
        const lossMae = maeTracked.filter((r) => !r.won);
        const liqMae = maeTracked.filter((r) => r.liquidated);
        lines.push('- [1x SL 컷 폭별 수익 생존율 vs 손실·청산 차단율]');
        for (const cut of [0.5, 0.8, 1.0, 1.2, 1.5, 2.0]) {
          const winKept = winMae.length
            ? (winMae.filter((r) => Math.abs(r.maePct!) < cut).length / winMae.length) * 100
            : 0;
          const lossCut = lossMae.length
            ? (lossMae.filter((r) => Math.abs(r.maePct!) >= cut).length / lossMae.length) * 100
            : 0;
          const liqSaved = liqMae.filter((r) => Math.abs(r.maePct!) >= cut).length;
          lines.push(
            `  · 1x SL -${cut.toFixed(1)}%: 수익건 생존 ${winKept.toFixed(1)}% | 손실건 컷 ${lossCut.toFixed(1)}%${liqMae.length ? ` | 청산 회피 ${((liqSaved / liqMae.length) * 100).toFixed(0)}%(${liqSaved}/${liqMae.length}건)` : ''}`,
          );
        }
      }
      const b1 = rows.filter((r) => r.barsHeld != null && r.barsHeld <= 3);
      const b2 = rows.filter((r) => r.barsHeld != null && r.barsHeld >= 4 && r.barsHeld <= 10);
      const b3 = rows.filter((r) => r.barsHeld != null && r.barsHeld >= 11);
      if (b1.length || b2.length || b3.length) {
        lines.push('- [보유봉 구간별 성적]');
        if (b1.length) lines.push(fmtGroupLine(summarizeGroup(b1, '단기 1~3봉')));
        if (b2.length) lines.push(fmtGroupLine(summarizeGroup(b2, '중기 4~10봉')));
        if (b3.length) lines.push(fmtGroupLine(summarizeGroup(b3, '장기 11봉+')));
      }
      break;
    }

    case 'exit': {
      lines.push('### 2) 반익절 · MFE 도달/회수율 · 장세별 · 트레일링 효율');
      lines.push(`- [반익절 O/X] ${p.partial.summary}`);
      lines.push(`- [목표 반익%] ${p.tpOpt.summary}`);
      const pctOf = (c: number) => `${((c / Math.max(1, eb.total)) * 100).toFixed(1)}%`;
      lines.push(
        `- [청산 비율] 반익 ${pctOf(eb.halfTotal)}(${eb.halfTotal}건: 익절${eb.halfWin}/반본${eb.halfBe}/손절${eb.halfLoss}) | 전량익절 ${pctOf(eb.fullTp)} | 전량손절 ${pctOf(eb.fullSl)} | 청산 ${pctOf(eb.liq)}`,
      );
      if (eb.pairedNoHalfCount > 0 && eb.pairedHalfAvgPct != null && eb.pairedNoHalfAvgPct != null) {
        lines.push(
          `- [동일거래 A/B(${eb.pairedNoHalfCount}건)] 반익 평균 ${fmtSigned(eb.pairedHalfAvgPct)} vs 미반익 ${fmtSigned(eb.pairedNoHalfAvgPct)} (미반익 청산률 ${((eb.pairedNoHalfLiqCount / eb.pairedNoHalfCount) * 100).toFixed(1)}%)`,
        );
      }
      pushMaeMfeSummary();
      const mfeRows = rows.filter((r) => r.mfePct != null);
      if (mfeRows.length >= 3) {
        const reachLine = [0.5, 0.8, 1.0, 1.2, 1.5, 2.0]
          .map((t) => {
            const cnt = mfeRows.filter((r) => r.mfePct! >= t).length;
            return `+${t.toFixed(1)}%:${((cnt / mfeRows.length) * 100).toFixed(1)}%`;
          })
          .join(' | ');
        lines.push(`- [1x MFE 목표 도달 확률] ${reachLine}`);
      }
      lines.push(...buildVolatilityRegimeLines(rows));
      const trailGroups = new Map<string, NormalizedRow[]>();
      for (const r of rows) {
        const key = r.trailPresetName || '수동/고정TP';
        if (!trailGroups.has(key)) trailGroups.set(key, []);
        trailGroups.get(key)!.push(r);
      }
      if (trailGroups.size) {
        lines.push('- [청산/트레일링 방식별 성적]');
        for (const [k, list] of trailGroups.entries()) {
          lines.push(fmtGroupLine(summarizeGroup(list, k)));
        }
      }
      break;
    }

    case 'rrLev': {
      lines.push('### 2) 계획 vs 실현 손익비 · 배율별 낙폭 · 운빨/과최적화 검증');
      const feeGrossEst = base.evPct + st.feeEstSumPct / rows.length;
      lines.push(
        `- 수수료 제외 EV ${fmtSigned(feeGrossEst)} → 실제 EV ${fmtSigned(base.evPct)} (누적 수수료 -${st.feeEstSumPct.toFixed(1)}%p)`,
      );
      if (base.payoffRatio != null && base.breakEvenWr != null) {
        const wrMargin = base.wr - base.breakEvenWr;
        lines.push(
          `- 실현 손익비 ${base.payoffRatio.toFixed(2)}:1 | 손익분기 승률 ${base.breakEvenWr.toFixed(1)}% vs 현재 ${base.wr.toFixed(1)}% (여유 ${wrMargin >= 0 ? '+' : ''}${wrMargin.toFixed(1)}%p)`,
        );
      }
      const prr = buildPlannedRrStats(rows);
      if (prr) {
        lines.push(
          `- [계획 vs 실현 RR(${prr.count}건)] 평균 계획 RR ${prr.avgPlannedRr.toFixed(2)}:1 | 실제 실현 평균 ${prr.avgRealizedR >= 0 ? '+' : ''}${prr.avgRealizedR.toFixed(2)}R (승 ${prr.winAvgR != null ? `+${prr.winAvgR.toFixed(2)}R` : '-'} / 패 ${prr.lossAvgR != null ? `${prr.lossAvgR.toFixed(2)}R` : '-'})${prr.capturePct != null ? ` | 목표RR 달성률 ${prr.capturePct.toFixed(0)}%` : ''} | SL초과율 ${prr.slSlipRate.toFixed(1)}%`,
        );
      }
      lines.push('- [목표 R배수별 필요 승률 vs 현재 승률(' + base.wr.toFixed(1) + '%)]');
      const rParts = [1.0, 1.5, 2.0, 2.5, 3.0].map((rMult) => {
        const reqWr = (1 / (1 + rMult)) * 100;
        const diff = base.wr - reqWr;
        return `${rMult.toFixed(1)}R:${reqWr.toFixed(1)}%(${diff >= 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1)}%p)`;
      });
      lines.push(`  · ${rParts.join(' | ')}`);

      const levMap = new Map<string, NormalizedRow[]>();
      for (const r of rows) {
        const l = r.isDirectionOnlyRow ? 1 : r.usedLev;
        const bk = l <= 5 ? '1~5x' : l <= 10 ? '6~10x' : l <= 20 ? '11~20x' : '21x+';
        if (!levMap.has(bk)) levMap.set(bk, []);
        levMap.get(bk)!.push(r);
      }
      lines.push('- [사용 배율 구간별 실제 성적]');
      for (const [k, list] of levMap.entries()) {
        lines.push(fmtGroupLine(summarizeGroup(list, `배율 ${k}`)));
      }
      const neg1x = rows.filter((r) => r.rawPct < 0).map((r) => Math.abs(r.rawPct));
      const mae1x = rows.filter((r) => r.maePct != null).map((r) => Math.abs(r.maePct!));
      const p75Loss1x = quantile(neg1x, 0.75) ?? quantile(mae1x, 0.75) ?? 1.2;
      const streakN = Math.max(3, st.maxLossStreak);
      lines.push(`- [배율별 ${streakN}연패 낙폭 시뮬 (1x 손실P75 -${p75Loss1x.toFixed(2)}%)]`);
      for (const lv of [3, 5, 10, 15, 20]) {
        const singleRisk = p75Loss1x * lv;
        const streakDd = (1 - Math.pow(Math.max(0.01, 1 - singleRisk / 100), streakN)) * 100;
        const liqHitRate = mae1x.length
          ? (mae1x.filter((m) => m * lv >= 95).length / mae1x.length) * 100
          : 0;
        lines.push(
          `  · ${lv}x: 1회 -${singleRisk.toFixed(1)}% | ${streakN}연패 낙폭 -${streakDd.toFixed(1)}%${mae1x.length ? ` | 강제청산 위험률 ${liqHitRate.toFixed(1)}%` : ''}`,
        );
      }

      const sorted = [...rows].sort((a, b) => b.effectivePct - a.effectivePct);
      const top3Sub = rows.length > 5 ? summarizeGroup(sorted.slice(3), 'Top3 제외') : null;
      const avgLev = rows.reduce((s, r) => s + (r.isDirectionOnlyRow ? 1 : r.usedLev), 0) / rows.length;
      const slip10 = 0.1 * 2 * avgLev;
      lines.push(
        `- [운빨/스트레스 검증] 평균 ${fmtSigned(base.avgPct)} vs 중앙 ${fmtSigned(base.medianPct)}` +
          (top3Sub ? ` | Top3 제외 시 승률 ${top3Sub.wr.toFixed(1)}%, 평균 ${fmtSigned(top3Sub.avgPct)}, PF ${fmtPf(top3Sub.pf)}` : '') +
          ` | 슬리피지+0.10%p 적용 EV ${fmtSigned(base.evPct - slip10)}`,
      );
      break;
    }

    case 'tiltDrill': {
      lines.push('### 2) 전반기 vs 최근 추이 · 연패·틸트 붕괴 · 100판 훈련 기준');
      lines.push(...buildPeriodShiftLines(rows));
      const afterWin: NormalizedRow[] = [];
      const after1Loss: NormalizedRow[] = [];
      const after2Loss: NormalizedRow[] = [];
      let lossRun = 0;
      let streaks2 = 0;
      let streaks3 = 0;
      let streaks4 = 0;
      for (let i = 0; i < rows.length; i++) {
        if (i > 0) {
          if (lossRun === 0) afterWin.push(rows[i]);
          else if (lossRun === 1) after1Loss.push(rows[i]);
          else after2Loss.push(rows[i]);
        }
        if (!rows[i].won) {
          lossRun += 1;
        } else {
          if (lossRun === 2) streaks2 += 1;
          else if (lossRun === 3) streaks3 += 1;
          else if (lossRun >= 4) streaks4 += 1;
          lossRun = 0;
        }
      }
      if (lossRun === 2) streaks2 += 1;
      else if (lossRun === 3) streaks3 += 1;
      else if (lossRun >= 4) streaks4 += 1;

      lines.push(
        `- 연패 빈도: 최대 ${st.maxLossStreak}연패 (2연패 ${streaks2}회 / 3연패 ${streaks3}회 / 4연패+ ${streaks4}회)`,
      );
      const tiltDesc = (list: NormalizedRow[], lbl: string) => {
        if (!list.length) return `- ${lbl}: 0건`;
        const g = summarizeGroup(list, lbl);
        const avgLev =
          list.reduce((s, r) => s + (r.isDirectionOnlyRow ? 1 : r.usedLev), 0) / list.length;
        const tk = list.filter((r) => r.trendAlign);
        const cRate = tk.length
          ? `${((tk.filter((r) => r.trendAlign === 'counter').length / tk.length) * 100).toFixed(1)}%`
          : '-';
        return (
          `- ${lbl}(${g.count}건): 승률 ${g.wr.toFixed(1)}% | 손절률 ${g.slRate.toFixed(1)}% | 청산률 ${g.liqRate.toFixed(1)}%` +
          ` | 평균 ${fmtSigned(g.avgPct)} | 평균배율 ${avgLev.toFixed(1)}x | 역추세율 ${cRate}`
        );
      };
      lines.push(tiltDesc(afterWin, '승리 직후(평상시)'));
      lines.push(tiltDesc(after1Loss, '1패 직후'));
      lines.push(tiltDesc(after2Loss, '2연패+ 직후'));

      const leaks = computeTopLossConditions(rows);
      if (leaks.length) {
        lines.push(
          `- [1순위 교정 대상] ${leaks[0].name} (${leaks[0].count}건, 손실률 ${leaks[0].slRate.toFixed(1)}%, 합 ${fmtSigned(leaks[0].sumPct, 1)} → 제거 시 승률 ${leaks[0].afterWr.toFixed(1)}%, 평균 ${fmtSigned(leaks[0].afterAvg)})`,
        );
      }
      const slBestLbl = p.slOpt.best?.sl1xPct != null ? `-${p.slOpt.best.sl1xPct}%(1x)` : '-';
      const tpBestLbl = p.tpOpt.best?.tp1xPct != null ? `+${p.tpOpt.best.tp1xPct}%(1x)` : '-';
      lines.push(
        `- [5대 진단] 반익:${p.partial.verdict} | TF:${p.timeframe.verdict} | 최적SL:${slBestLbl} | 최적반익:${tpBestLbl} | 추세:${p.trend.verdict}`,
      );
      if (p.sets.length) {
        lines.push('- [최근 세트 흐름]');
        for (const s of p.sets.slice(-5)) {
          lines.push(
            `  · ${s.label}: ${s.count}건, 승률 ${s.wr.toFixed(1)}%, 평균 ${fmtSigned(s.avgPct)}, 복리 ${fmtSigned(s.cumPct, 1)}`,
          );
        }
      }
      break;
    }

    case 'all':
    default: {
      lines.push('### 2) 전반기vs최근 · 진입·청산·종목·5대 진단 통합 리포트');
      lines.push(...buildPeriodShiftLines(rows));
      const dirHitRate = (rows.filter((r) => r.rawPct > 0).length / rows.length) * 100;
      lines.push(`- [진입 1x 방향 적중률] ${dirHitRate.toFixed(1)}% (1x 평균 ${fmtSigned(base.avg1xPct, 3)})`);
      pushMaeMfeSummary();
      if (st.followCount > 0 || st.counterCount > 0) {
        lines.push(fmtGroupLine(summarizeGroup(rows.filter((r) => r.trendAlign === 'follow'), 'MA200 순추세')));
        lines.push(fmtGroupLine(summarizeGroup(rows.filter((r) => r.trendAlign === 'counter'), 'MA200 역추세')));
      }
      lines.push(...buildSymbolLines(rows));
      const prrAll = buildPlannedRrStats(rows);
      if (prrAll) {
        lines.push(
          `- [계획 vs 실현 RR(${prrAll.count}건)] 계획 ${prrAll.avgPlannedRr.toFixed(2)}:1 → 실현 ${prrAll.avgRealizedR >= 0 ? '+' : ''}${prrAll.avgRealizedR.toFixed(2)}R${prrAll.capturePct != null ? ` (목표달성 ${prrAll.capturePct.toFixed(0)}%)` : ''}`,
        );
      }
      if (st.afterLossCount > 0 && st.afterLossWr != null && st.afterLossAvg != null) {
        lines.push(
          `- [손실직후 틸트(${st.afterLossCount}건)] 승률 ${st.afterLossWr.toFixed(1)}%, 평균 ${fmtSigned(st.afterLossAvg)}, 배율 ${st.afterLossAvgLev?.toFixed(1)}x vs 평소 ${st.normalAvg != null ? fmtSigned(st.normalAvg) : '-'}`,
        );
      }
      const leaks = computeTopLossConditions(rows);
      if (leaks.length) {
        lines.push(
          `- [최악 조건 1위] ${leaks[0].name} (${leaks[0].count}건, 승률 ${leaks[0].wr.toFixed(1)}%, 손절률 ${leaks[0].slRate.toFixed(1)}%, ${fmtSigned(leaks[0].sumPct, 1)} → 제거 시 승률 ${leaks[0].afterWr.toFixed(1)}%, 평균 ${fmtSigned(leaks[0].afterAvg)})`,
        );
      }
      const sorted = [...rows].sort((a, b) => b.effectivePct - a.effectivePct);
      if (rows.length > 5) {
        const top3Sub = summarizeGroup(sorted.slice(3), 'Top3 제외');
        lines.push(
          `- [대박 3건 제외] 승률 ${top3Sub.wr.toFixed(1)}%, 평균 ${fmtSigned(top3Sub.avgPct)}, 복리 ${fmtSigned(top3Sub.cumPct, 1)}, PF ${fmtPf(top3Sub.pf)}`,
        );
      }
      const slBestLbl = p.slOpt.best?.sl1xPct != null ? `-${p.slOpt.best.sl1xPct}%(1x)` : '-';
      const tpBestLbl = p.tpOpt.best?.tp1xPct != null ? `+${p.tpOpt.best.tp1xPct}%(1x)` : '-';
      lines.push(`- [반익 O/X] ${p.partial.summary}`);
      lines.push(`- [1h vs 4h] ${p.timeframe.summary}`);
      lines.push(`- [최적 SL / 반익%] SL ${slBestLbl} / 반익 ${tpBestLbl}`);
      if (p.directionPlan) {
        const d = p.directionPlan;
        lines.push(
          `- [추천 세팅] ${d.recLev}x(안전${d.safeLev}x) | SL -${d.sl1xPct.toFixed(2)}%(1x) | 반익 +${d.partial1xPct.toFixed(2)}% | TP +${d.tp1xPct.toFixed(2)}%`,
        );
      }
      break;
    }
  }

  return lines;
}

function buildCompactDataBlock(
  p: ReportPayload,
  maxTrades: number | 'all',
  density: AiPromptDensity,
  topic: AiPromptTopicId,
): {text: string; includedCount: number} {
  const lines: string[] = [];
  const unit = p.isDirectionOnly ? '1x 방향(수수료 차감)' : `기준 ${p.refLev}x`;
  const st = computeChartistStats(p);
  const eb = p.exitBreakdown;
  const relLabel =
    p.core.count >= 200
      ? '높음(200건+)'
      : p.core.count >= 100
        ? '통계 기준 충족(100건+)'
        : `부족(${p.core.count}/100건 미만)`;

  lines.push('---');
  const scopeTxt = p.scopeLabel ? ` | 범위: ${p.scopeLabel}` : '';
  lines.push(
    `[통합 매매 통계] ${getCategoryLabel(p.category)}${scopeTxt} | 총 ${p.core.count}건 (${relLabel}) | ${unit} | 수수료 ${p.feeRate}%`,
  );
  if (p.core.count > 0 && p.core.count < 100) {
    lines.push(
      `※ [표본 주의] 현재 ${p.core.count}건으로 최소 통계 기준(100건) 미만입니다. 퍼센티지 오차가 클 수 있으니 보수적으로 해석하고 100건 이상 누적을 권고하세요.`,
    );
  }
  lines.push('');

  if (p.core.count === 0) {
    lines.push('※ 현재 선택한 범위에 저장된 거래 내역이 없습니다.');
    return {text: lines.join('\n'), includedCount: 0};
  }

  const base = summarizeGroup(p.rows, '전체');

  // 1) Universal Core Snapshot (concise, exact percentage rates)
  lines.push('### 1) 핵심 통합 퍼센티지 지표');
  lines.push(
    `- 승률 ${base.wr.toFixed(1)}% (${base.wins}승 ${base.losses}패) | 익절률 ${base.tpRate.toFixed(1)}% · 손절률 ${base.slRate.toFixed(1)}% · 반익률 ${base.halfRate.toFixed(1)}% · 청산률 ${base.liqRate.toFixed(1)}% (${base.liqs}건)`,
  );
  lines.push(
    `- 평균수익 ${fmtSigned(base.avgPct)} (중앙 ${fmtSigned(base.medianPct)}, 1x ${fmtSigned(base.avg1xPct, 2)}) | 평균이익 ${base.avgWin != null ? fmtSigned(base.avgWin) : '-'} / 평균손실 ${base.avgLoss != null ? fmtSigned(base.avgLoss) : '-'}` +
      (base.payoffRatio != null ? ` | 손익비 ${base.payoffRatio.toFixed(2)}:1` : '') +
      (base.breakEvenWr != null ? ` (손익분기 ${base.breakEvenWr.toFixed(1)}%)` : ''),
  );
  lines.push(
    `- 복리누적 ${fmtSigned(base.cumPct, 1)} | MDD -${base.mddPct.toFixed(1)}% | PF ${fmtPf(base.pf)} | 최대 ${st.maxWinStreak}연승/${st.maxLossStreak}연패 | 수수료 -${st.feeEstSumPct.toFixed(1)}%p`,
  );
  lines.push(
    `- 롱 ${p.longStats.count}건(${p.longStats.count ? `승률 ${p.longStats.wr.toFixed(1)}%, 평균 ${fmtSigned(p.longStats.avgPct)}` : '-'})` +
      ` | 숏 ${p.shortStats.count}건(${p.shortStats.count ? `승률 ${p.shortStats.wr.toFixed(1)}%, 평균 ${fmtSigned(p.shortStats.avgPct)}` : '-'})` +
      ` | 보유봉 전체 ${p.core.avgBars != null ? p.core.avgBars.toFixed(1) : '-'} (승 ${st.winBarsAvg != null ? st.winBarsAvg.toFixed(1) : '-'} / 패 ${st.lossBarsAvg != null ? st.lossBarsAvg.toFixed(1) : '-'})`,
  );

  // 2) Question-Specific Integrated Analytics
  const topicLines = buildTopicDigestSection(topic, p, st, base);
  if (topicLines.length) {
    lines.push('');
    lines.push(...topicLines);
  }

  // Exit type summary line if not already expanded in exit
  if (normalizeAiTopicId(topic) !== 'exit' && eb.items.length) {
    const pctOf = (c: number) => `${((c / Math.max(1, eb.total)) * 100).toFixed(1)}%`;
    lines.push('');
    lines.push(
      `### 3) 청산 유형 비율: 반익 ${pctOf(eb.halfTotal)}(익절${eb.halfWin}/반본${eb.halfBe}/손절${eb.halfLoss}) | 전량익절 ${pctOf(eb.fullTp)} | 전량손절 ${pctOf(eb.fullSl)} | 청산 ${pctOf(eb.liq)} | 보합 ${pctOf(eb.flatOrManual)}`,
    );
  }

  // Category overview only when viewing 'all' with multiple categories
  const activeCats = p.categoryOverview.filter((o) => o.count > 0);
  if (p.category === 'all' && activeCats.length > 1) {
    lines.push('');
    lines.push('### 종류별 현황');
    for (const o of activeCats) {
      lines.push(
        `- ${o.label}: ${o.count}건, 승률 ${o.wr.toFixed(1)}%, 평균 ${fmtSigned(o.avgPct)}, 복리 ${fmtSigned(o.cumPct, 1)}, 청산 ${o.liqs}`,
      );
    }
  }

  // In pure digest mode: return pre-computed integrated stats ONLY (zero raw trade rows)
  if (density === 'digest') {
    return {text: lines.join('\n'), includedCount: 0};
  }

  // Compact / Full modes also include chronological block strip + individual trade rows
  const targetRows: NormalizedRow[] =
    maxTrades === 'all' ? p.rows : p.rows.slice(-maxTrades);
  const includeCat = p.category === 'all';

  if (density === 'compact' && targetRows.length > 15) {
    const timelineLines = buildBlockTimelineLines(targetRows);
    if (timelineLines.length) {
      lines.push('');
      lines.push(...timelineLines);
    }

    const sampled = selectCompactEvidenceRows(targetRows, topic);
    lines.push('');
    lines.push(
      `### 핵심 근거 거래 (전체 ${targetRows.length}건 중 대표 ${sampled.length}건 추출)`,
    );
    lines.push(
      `#|${includeCat ? '구분|' : ''}특징|일시|종목|TF|방향|수익%(1x%)|청산(반익)|MAE/MFE|봉|추세|메모`,
    );
    for (const item of sampled) {
      lines.push(formatCompactTradeRow(item.row, includeCat, item.tags.join(',')));
    }
    return {text: lines.join('\n'), includedCount: sampled.length};
  }

  const truncated = p.rows.length > targetRows.length;
  lines.push('');
  lines.push(
    `### 거래 상세 (${truncated ? `최근 ${targetRows.length}건 / 전체 ${p.rows.length}건` : `전체 ${targetRows.length}건`})`,
  );
  lines.push(
    `#|${includeCat ? '구분|' : ''}일시|종목|TF|방향|수익%(1x%)|청산(반익)|MAE/MFE|봉|추세|메모`,
  );
  for (const r of targetRows) {
    lines.push(formatCompactTradeRow(r, includeCat));
  }

  return {text: lines.join('\n'), includedCount: targetRows.length};
}

export interface BuildAiPromptOptions {
  maxTrades?: number | 'all';
  tone?: AiPromptTone;
  userNote?: string;
  slice?: ReportSliceOptions;
  density?: AiPromptDensity;
}

export interface BuiltAiPromptResult {
  text: string;
  questionPart: string;
  dataPart: string;
  count: number;
  includedCount: number;
  density: AiPromptDensity;
  payload: ReportPayload;
}

export function buildAiPromptText(
  topic: AiPromptTopicId,
  category: ExportCategory,
  ctx: ReportContext,
  options: BuildAiPromptOptions | number | 'all' = 50,
): BuiltAiPromptResult {
  const opts: BuildAiPromptOptions =
    typeof options === 'object' && options !== null
      ? options
      : {maxTrades: options};
  const maxTrades = opts.slice ? 'all' : (opts.maxTrades ?? 50);
  const tone = opts.tone ?? 'action';
  const userNote = opts.userNote ?? '';
  const density: AiPromptDensity = opts.density ?? 'digest';

  const payload = buildReportPayload(category, ctx, opts.slice);
  const question = buildQuestionSection(topic, density);
  const rules = buildToneAndActionRules(tone, userNote, density);
  const questionPart = `${question}\n${rules}`;
  const dataBlock = buildCompactDataBlock(payload, maxTrades, density, topic);

  return {
    text: `${questionPart}\n\n${dataBlock.text}`,
    questionPart,
    dataPart: dataBlock.text,
    count: payload.rows.length,
    includedCount: dataBlock.includedCount,
    density,
    payload,
  };
}

export function splitAiPromptIntoChunks(
  prompt: {text: string; questionPart: string; dataPart: string},
  maxChunkChars = 3800,
): AiPromptChunk[] {
  if (prompt.text.length <= maxChunkChars) {
    return [
      {
        index: 1,
        total: 1,
        text: prompt.text,
        charCount: prompt.text.length,
      },
    ];
  }

  // Split data lines into body segments fitting comfortably under maxChunkChars
  const headerReserve = 210; // reserve for chunk wrapper instruction
  const dataBudget = Math.max(1200, maxChunkChars - headerReserve);
  const dataLines = prompt.dataPart.split('\n');
  const dataSegments: string[] = [];
  let curLines: string[] = [];
  let curLen = 0;

  for (const line of dataLines) {
    const addLen = curLines.length ? line.length + 1 : line.length;
    if (curLines.length > 0 && curLen + addLen > dataBudget) {
      dataSegments.push(curLines.join('\n'));
      curLines = [line];
      curLen = line.length;
    } else {
      curLines.push(line);
      curLen += addLen;
    }
  }
  if (curLines.length) {
    dataSegments.push(curLines.join('\n'));
  }

  // Try attaching questionPart to the last segment if it fits; otherwise make questionPart its own final message
  const lastSeg = dataSegments[dataSegments.length - 1] ?? '';
  const questionCombinedLen = lastSeg.length + 2 + prompt.questionPart.length + headerReserve;
  const attachQuestionToLastData = questionCombinedLen <= maxChunkChars;

  const rawBodies: {body: string; isQuestion: boolean}[] = dataSegments.map((seg, i) => {
    const isLastData = i === dataSegments.length - 1;
    if (isLastData && attachQuestionToLastData) {
      return {body: `${seg}\n\n${prompt.questionPart}`, isQuestion: true};
    }
    return {body: seg, isQuestion: false};
  });

  if (!attachQuestionToLastData) {
    rawBodies.push({body: prompt.questionPart, isQuestion: true});
  }

  const total = rawBodies.length;
  return rawBodies.map((item, idx) => {
    const partNum = idx + 1;
    let wrapperHeader = '';
    if (partNum === 1 && !item.isQuestion) {
      wrapperHeader =
        `[분할 전송 ${partNum}/${total} - 아직 분석하지 마세요]\n` +
        `전체 매매 데이터가 길어 ${total}번에 나눠 보냅니다. 읽고 기억만 한 뒤 "${partNum}/${total} 확인"이라고만 짧게 답해주세요.\n\n`;
    } else if (!item.isQuestion) {
      wrapperHeader =
        `[분할 전송 ${partNum}/${total} - 이어지는 데이터]\n` +
        `앞선 데이터에 이어 기억만 한 뒤 "${partNum}/${total} 확인"이라고만 답해주세요.\n\n`;
    } else {
      wrapperHeader =
        `[분할 전송 ${partNum}/${total} - 마지막 데이터 & 질문]\n` +
        `이제 1/${total}~${total}/${total} 전체 데이터를 합쳐서 아래 질문에 답해주세요.\n\n`;
    }
    const text = `${wrapperHeader}${item.body}`;
    return {
      index: partNum,
      total,
      text,
      charCount: text.length,
    };
  });
}

export type Skill5AiFocus = 'summary' | 'partial' | 'tp' | 'tf' | 'sl' | 'trend';

export const SKILL5_AI_OPTIONS: {
  id: Skill5AiFocus;
  label: string;
  desc: string;
}[] = [
  {id: 'summary', label: '5대 종합 질문', desc: '5가지 진단 결과 통합 해석 + 세팅표'},
  {id: 'partial', label: '① 반익절 O/X', desc: '분할 익절이 실제로 유리한지 검증'},
  {id: 'tp', label: '② 반익절 %', desc: '최적 1차 반익절 목표 범위 진단'},
  {id: 'tf', label: '③ 1H vs 4H', desc: '주력 타임프레임 선택 및 근거'},
  {id: 'sl', label: '④ 최적 SL', desc: 'MAE 기반 안 털리는 SL 폭 설계'},
  {id: 'trend', label: '⑤ 추세/역추세', desc: 'MA200 정렬·교차 성적 및 필터 규칙'},
];

export interface Skill5Snapshot {
  sourceLabel: string;
  totalCount: number;
  lev: number;
  feeRate: number;
  partial: {
    verdictLabel: string;
    summary: string;
    totalTracked: number;
    exactCount: number;
    reconCount: number;
    savedByHalf: number;
    cappedByHalf: number;
    tieCount: number;
    deltaAvgPct: number | null;
    withHalf: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number; liqs: number};
    noHalf: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number; liqs: number};
  };
  tp: {
    verdictLabel: string;
    summary: string;
    total: number;
    exactCount: number;
    estimatedCount: number;
    bestLabel: string;
    winMfeAvg1x: number | null;
    winMfeP50_1x: number | null;
    winMfeP75_1x: number | null;
    lossMfeAvg1x: number | null;
    topCandidates: {label: string; cumPct: number; avgPct: number; wr: number; mddPct: number; hitRate: number}[];
  };
  tf: {
    verdictLabel: string;
    summary: string;
    h1: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number; liqs: number};
    h4: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number; liqs: number};
    d1: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number; liqs: number};
  };
  sl: {
    verdictLabel: string;
    summary: string;
    maeTracked: number;
    total: number;
    bestLabel: string;
    winMaeAvg1x: number | null;
    winMaeP75_1x: number | null;
    winMaeMax1x: number | null;
    lossMaeAvg1x: number | null;
    topCandidates: {label: string; cumPct: number; avgPct: number; wr: number; mddPct: number; stopRate: number; liqs: number}[];
  };
  trend: {
    verdictLabel: string;
    summary: string;
    follow: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number};
    counter: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number};
    cross: {label: string; count: number; wr: number; avgPct: number; pf: number | null}[];
  };
}

function fmtCoreLine(
  title: string,
  s: {count: number; wr: number; avgPct: number; cumPct: number; pf: number | null; mddPct: number; liqs?: number},
): string {
  if (!s.count) return `- ${title}: 표본 없음 (0건)`;
  const liqTxt = typeof s.liqs === 'number' ? ` | 청산 ${s.liqs}건` : '';
  return `- ${title}: ${s.count}건 | 승률 ${s.wr.toFixed(1)}% | 평균 ${fmtSigned(s.avgPct)} | 복리 ${fmtSigned(s.cumPct, 1)} | PF ${fmtPf(s.pf)} | MDD -${s.mddPct.toFixed(1)}%${liqTxt}`;
}

export function buildSkill5AiPrompt(focus: Skill5AiFocus, snap: Skill5Snapshot): string {
  const reliability =
    snap.totalCount >= 40 ? '높음' : snap.totalCount >= 15 ? '보통' : '낮음(표본 수집 중)';

  const headerLines = [
    '[역할] 너는 실전 암호화폐 선물 트레이더를 코칭하는 **기술적 차티스트 겸 통계 리스크 매니저**야.',
  ];

  if (focus === 'partial') {
    headerLines.push(
      '[질문] 아래 **1번 진단: 반익절 O vs X 동일 진입 A/B 비교** 결과를 바탕으로, 내 실력에 반익절이 실제로 맞는지 냉정하게 판정해줘.',
      '1. 반익절이 계좌를 방어한 건수 vs 수익을 제한한 건수, 평균 수익 차이(O−X), 청산·MDD 차이를 비교해 **유지/중단/조건부 적용** 중 결론을 내려줘.',
      '2. 표본 신뢰도를 고려해 과최적화 위험을 짚어줘.',
      '3. 당장 다음 10판 세트에 적용할 **반익절 실행 규칙(If-Then)** 2가지를 써줘.',
    );
  } else if (focus === 'tp') {
    headerLines.push(
      '[질문] 아래 **2번 진단: 최적 반익절(%) 목표 시뮬레이션 및 MFE 분포**를 분석해, 수익을 가장 잘 지키는 1차 반익절 목표 범위를 정해줘.',
      '1. 수익 거래 MFE 평균/중앙/상위 75%와 손실 거래 평균 MFE를 보고, 반익절 목표가 너무 이르거나 늦지 않은지 진단해줘.',
      '2. 상위 후보 %들의 복리·승률·도달률·MDD를 비교해 숫자 하나가 아닌 **보수/권장 안전 범위**를 제시해줘.',
      '3. 반익절 체결 직후 잔여 물량(본절 SL 이동/트레일링)을 관리하는 단계별 행동을 써줘.',
    );
  } else if (focus === 'tf') {
    headerLines.push(
      '[질문] 아래 **3번 진단: 1시간봉(1H) vs 4시간봉(4H) 성적 비교** 데이터를 해석해 내 주력 타임프레임을 정해줘.',
      '1. 승률·평균 수익·PF·MDD·청산 횟수를 종합해 1H와 4H 중 어디가 더 안정적인 엣지를 주는지 평가해줘.',
      '2. 표본 크기 차이에 따른 착시 가능성을 반드시 체크해줘.',
      '3. 주력 TF / 보조 TF / 관망 조건을 포함한 **멀티 타임프레임 진입 체크 순서** 3단계를 작성해줘.',
    );
  } else if (focus === 'sl') {
    headerLines.push(
      '[질문] 아래 **4번 진단: 최적 스탑로스(SL) 시뮬레이션 및 실제 역행(MAE) 분포**로, 안 털리면서 파산을 막는 SL 범위를 설계해줘.',
      '1. 수익 거래의 평균/75%선/최대 MAE와 손실 거래 평균 MAE를 비교해, 현재 내 진입 타점이 급한지 여유로운지 진단해줘.',
      '2. 상위 SL 후보들의 복리·EV·MDD·손절발동률·청산 횟수를 근거로 **안전 SL 범위(1x% 및 배율%)**를 추천해줘.',
      '3. 고정 % SL과 차트 구조(스윙 고/저점 이탈) 무효화 SL을 결합해 배율을 역산하는 실행 공식을 예시로 보여줘.',
    );
  } else if (focus === 'trend') {
    headerLines.push(
      '[질문] 아래 **5번 진단: MA200 추세추종 vs 역추세(1H/4H 교차 포함)** 성적을 분석해 추세 필터 규칙을 만들어줘.',
      '1. 순추세와 역추세의 승률·평균 수익·PF·MDD 격차를 해석하고, 역추세 매매를 **전면 금지**할지 **소액/조건부 허용**할지 결정해줘.',
      '2. 1H/4H × 추세 교차 매트릭스에서 **집중할 조합 1개**와 **피할 조합 1개**를 뽑아줘.',
      '3. 진입 전 3초 안에 MA200 방향·기울기·이격도를 체크하는 **추세 필터 루틴**을 작성해줘.',
    );
  } else {
    headerLines.push(
      '[질문] 아래 **5대 실력진단(반익절 O/X · 최적 반익절% · 1H vs 4H · 최적 SL · MA200 추세/역추세)** 전체 결과를 종합해서, **다음 10판 세트에 그대로 적용할 실전 세팅과 규칙**을 정해줘.',
      '1. 5가지 항목 각각에 대해 **핵심 판정 + 안전 범위 + 주의점(표본/과최적화)**을 표로 정리해줘.',
      '2. 지금 내 성적을 가장 크게 깎아먹고 있는 **1순위 병목**이 무엇인지 짚어줘.',
      '3. 위 진단을 반영한 **다음 10판 세트 고정 세팅**(주력 TF · 권장 배율 · SL 범위 · 반익절% · 추세 필터)과 당장 멈출 행동 1개 / 시작할 행동 1개를 제시해줘.',
    );
  }

  const lines = [
    ...headerLines,
    '',
    '[답변 원칙]',
    '- 숫자 하나만 단정짓지 말고 **보수/권장 안전 범위**로 제시해줘.',
    '- 표본이 30건 미만이면 과최적화 위험을 명확히 경고하고, 반드시 아래 수치를 직접 인용해줘.',
    '',
    '---',
    `[5대 실력진단 데이터] 분류: ${snap.sourceLabel} | 총 ${snap.totalCount}건 (신뢰도: ${reliability}) | 시뮬 기준 배율: ${snap.lev}x | 수수료: ${snap.feeRate}%`,
  ];

  const includeAll = focus === 'summary';

  if (includeAll || focus === 'partial') {
    lines.push('');
    lines.push(`### 1) 반익절 O vs X (판정: ${snap.partial.verdictLabel})`);
    lines.push(`- 요약: ${snap.partial.summary}`);
    lines.push(fmtCoreLine('반익절 O (50% 분할)', snap.partial.withHalf));
    lines.push(fmtCoreLine('반익절 X (100% 홀딩)', snap.partial.noHalf));
    lines.push(
      `- 비교 ${snap.partial.totalTracked}건 (정밀시뮬 ${snap.partial.exactCount} / 역산 ${snap.partial.reconCount}) | 방어/우세 ${snap.partial.savedByHalf}건 · 수익제한 ${snap.partial.cappedByHalf}건 · 동일 ${snap.partial.tieCount}건 | 평균차이(O−X) ${fmtSigned(snap.partial.deltaAvgPct, 2, '%p')}`,
    );
  }

  if (includeAll || focus === 'tp') {
    lines.push('');
    lines.push(`### 2) 최적 반익절 목표 % (추천: ${snap.tp.bestLabel})`);
    lines.push(`- 요약: ${snap.tp.summary}`);
    lines.push(`- 분석 ${snap.tp.total}건 (정밀시뮬 ${snap.tp.exactCount} / MFE추정 ${snap.tp.estimatedCount})`);
    if (snap.tp.winMfeAvg1x != null || snap.tp.lossMfeAvg1x != null) {
      lines.push(
        `- MFE 분포(${snap.lev}x 환산): 수익평균 ${snap.tp.winMfeAvg1x != null ? `+${(snap.tp.winMfeAvg1x * snap.lev).toFixed(1)}%` : '-'} | 수익중앙(50%) ${snap.tp.winMfeP50_1x != null ? `+${(snap.tp.winMfeP50_1x * snap.lev).toFixed(1)}%` : '-'} | 수익상위(75%) ${snap.tp.winMfeP75_1x != null ? `+${(snap.tp.winMfeP75_1x * snap.lev).toFixed(1)}%` : '-'} | 손실중 최고점 ${snap.tp.lossMfeAvg1x != null ? `+${(snap.tp.lossMfeAvg1x * snap.lev).toFixed(1)}%` : '-'}`,
      );
    }
    if (snap.tp.topCandidates.length) {
      lines.push('- 반익 목표 후보 (복리 상위):');
      for (const c of snap.tp.topCandidates) {
        lines.push(
          `  · ${c.label}: 복리 ${fmtSigned(c.cumPct, 1)} | EV ${fmtSigned(c.avgPct)} | 승률 ${c.wr.toFixed(1)}% | 도달 ${c.hitRate.toFixed(0)}% | MDD -${c.mddPct.toFixed(1)}%`,
        );
      }
    }
  }

  if (includeAll || focus === 'tf') {
    lines.push('');
    lines.push(`### 3) 1시간봉(1H) vs 4시간봉(4H) (판정: ${snap.tf.verdictLabel})`);
    lines.push(`- 요약: ${snap.tf.summary}`);
    lines.push(fmtCoreLine('1시간봉 (1H)', snap.tf.h1));
    lines.push(fmtCoreLine('4시간봉 (4H)', snap.tf.h4));
    if (snap.tf.d1.count > 0) {
      lines.push(fmtCoreLine('일봉 (1D 참고)', snap.tf.d1));
    }
  }

  if (includeAll || focus === 'sl') {
    lines.push('');
    lines.push(`### 4) 최적 스탑로스 SL (추천: ${snap.sl.bestLabel})`);
    lines.push(`- 요약: ${snap.sl.summary}`);
    lines.push(`- MAE 기록: ${snap.sl.maeTracked}/${snap.sl.total}건`);
    if (snap.sl.winMaeAvg1x != null || snap.sl.lossMaeAvg1x != null) {
      lines.push(
        `- MAE 분포(${snap.lev}x 환산): 수익평균 ${snap.sl.winMaeAvg1x != null ? `-${(snap.sl.winMaeAvg1x * snap.lev).toFixed(1)}%` : '-'} | 수익75%선 ${snap.sl.winMaeP75_1x != null ? `-${(snap.sl.winMaeP75_1x * snap.lev).toFixed(1)}%` : '-'} | 수익최대버팀 ${snap.sl.winMaeMax1x != null ? `-${(snap.sl.winMaeMax1x * snap.lev).toFixed(1)}%` : '-'} | 손실평균 ${snap.sl.lossMaeAvg1x != null ? `-${(snap.sl.lossMaeAvg1x * snap.lev).toFixed(1)}%` : '-'}`,
      );
    }
    if (snap.sl.topCandidates.length) {
      lines.push('- SL 폭 후보 (복리 상위):');
      for (const c of snap.sl.topCandidates) {
        lines.push(
          `  · ${c.label}: 복리 ${fmtSigned(c.cumPct, 1)} | EV ${fmtSigned(c.avgPct)} | 승률 ${c.wr.toFixed(1)}% | 발동 ${c.stopRate.toFixed(0)}% | MDD -${c.mddPct.toFixed(1)}% | 청산 ${c.liqs}건`,
        );
      }
    }
  }

  if (includeAll || focus === 'trend') {
    lines.push('');
    lines.push(`### 5) MA200 추세추종 vs 역추세 (판정: ${snap.trend.verdictLabel})`);
    lines.push(`- 요약: ${snap.trend.summary}`);
    lines.push(fmtCoreLine('추세추종 (MA200 순방향)', snap.trend.follow));
    lines.push(fmtCoreLine('역추세 (MA200 역방향)', snap.trend.counter));
    if (snap.trend.cross.length) {
      lines.push('- 타임프레임 × 추세 교차:');
      for (const x of snap.trend.cross) {
        lines.push(
          `  · ${x.label}: ${x.count}건 | 승률 ${x.count ? `${x.wr.toFixed(1)}%` : '-'} | 평균 ${x.count ? fmtSigned(x.avgPct) : '-'} | PF ${fmtPf(x.pf)}`,
        );
      }
    }
  }

  return lines.join('\n');
}
