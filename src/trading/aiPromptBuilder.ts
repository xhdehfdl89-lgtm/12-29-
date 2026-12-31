import {
  type ExportCategory,
  type NormalizedRow,
  type ReportContext,
  type ReportPayload,
  buildReportPayload,
  getCategoryLabel,
} from './reportExporter';

export type AiPromptTabId = 'core' | 'entry' | 'exit' | 'risk';

export type AiPromptTone = 'action' | 'strict' | 'simple';

export type AiPromptTopicId =
  // 핵심 (core)
  | 'all'
  | 'skill5'
  | 'edge'
  | 'kill'
  | 'overfit'
  // 진입·차티스트 (entry)
  | 'trend'
  | 'entryTiming'
  | 'biasTf'
  | 'setupFilter'
  // 청산·손익 (exit)
  | 'sl'
  | 'halfTp'
  | 'fullTp'
  | 'rr'
  // 리스크·심리·훈련 (risk)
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
  {id: 'core', label: '핵심', desc: '종합·진입/청산 분리·제거·검증'},
  {id: 'entry', label: '진입', desc: 'MA200·타점·TF/방향·A급 자리'},
  {id: 'exit', label: '청산', desc: 'SL·반익절·전량TP/트레일링·손익비'},
  {id: 'risk', label: '리스크', desc: '배율·연패틸트·습관·10판 세트 미션'},
];

export interface AiPromptTopicDef {
  id: AiPromptTopicId;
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
  // ── 탭 1: 핵심 ───────────────────────────────────────────
  {
    id: 'all',
    tab: 'core',
    title: '종합 진단 & 행동 로드맵',
    shortDesc: '진입·청산·배율·심리 통합 + 이번 주 할 일 1~3순위',
    badge: '종합',
    accent: 'text-sky-300',
    btnCls: 'border-sky-400/45 bg-sky-500/12 hover:bg-sky-500/20 text-sky-50',
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'skill5',
    tab: 'core',
    title: '5대 실력진단 종합 해석',
    shortDesc: '반익절 O/X·반익%·1H/4H·최적 SL·MA200 추세 통합 질문',
    badge: '5대',
    accent: 'text-violet-300',
    btnCls: 'border-violet-400/45 bg-violet-500/12 hover:bg-violet-500/20 text-violet-50',
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'edge',
    tab: 'core',
    title: '진입 실력 vs 청산 실력 분리',
    shortDesc: '방향 판독력 문제인지, SL·익절 운용 문제인지 판정',
    badge: '핵심',
    accent: 'text-emerald-300',
    btnCls: 'border-emerald-500/35 bg-emerald-950/20 hover:border-emerald-400/60 hover:bg-emerald-500/14 text-emerald-50',
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'kill',
    tab: 'core',
    title: '당장 버릴 최악 조건 1개',
    shortDesc: '손실 기여 1위 조건 제거 + 진입 전 1초 금지 체크',
    badge: '제거',
    accent: 'text-rose-300',
    btnCls: `${BASE_BTN} hover:border-rose-400/55 hover:bg-rose-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'overfit',
    tab: 'core',
    title: '진짜 실력 vs 운빨·과최적화',
    shortDesc: '대박 2~3건 제외 검증·표본 신뢰도·스트레스 테스트',
    badge: '검증',
    accent: 'text-violet-300',
    btnCls: `${BASE_BTN} hover:border-violet-400/55 hover:bg-violet-500/12`,
    activeCls: ACTIVE_CLS,
  },

  // ── 탭 2: 진입 (차티스트) ────────────────────────────────
  {
    id: 'trend',
    tab: 'entry',
    title: 'MA200 추세 vs 역추세 필터',
    shortDesc: '순추세·역추세 성적 비교 → 추세 판독 실행 규칙',
    badge: '추세',
    accent: 'text-sky-300',
    btnCls: `${BASE_BTN} hover:border-sky-400/55 hover:bg-sky-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'entryTiming',
    tab: 'entry',
    title: '진입 타점·지정가·마감 확인',
    shortDesc: 'MAE 깊이 분석: 추격진입·이른 지정가·봉마감 진단',
    badge: '타점',
    accent: 'text-emerald-300',
    btnCls: `${BASE_BTN} hover:border-emerald-400/55 hover:bg-emerald-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'biasTf',
    tab: 'entry',
    title: '롱·숏 편향 & TF 궁합 진단',
    shortDesc: '종목×TF×방향 조합별 집중/축소/금지 행동 지정',
    badge: '조합',
    accent: 'text-amber-300',
    btnCls: `${BASE_BTN} hover:border-amber-400/55 hover:bg-amber-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'setupFilter',
    tab: 'entry',
    title: 'A급 자리 vs 잡자리 기준표',
    shortDesc: '수익·손실 공통 패턴 분리 → 진입 전 5개 체크리스트',
    badge: '기준',
    accent: 'text-emerald-300',
    btnCls: 'border-emerald-500/35 bg-emerald-950/18 hover:border-emerald-400/60 hover:bg-emerald-500/14 text-emerald-50',
    activeCls: ACTIVE_CLS,
  },

  // ── 탭 3: 청산·손익 ──────────────────────────────────────
  {
    id: 'sl',
    tab: 'exit',
    title: '스탑로스(SL) 폭 & 무효화 위치',
    shortDesc: '수익건 MAE 기반 안 털리는 범위 + 기술적 SL 규칙',
    badge: 'SL',
    accent: 'text-rose-300',
    btnCls: `${BASE_BTN} hover:border-rose-400/55 hover:bg-rose-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'halfTp',
    tab: 'exit',
    title: '반익절 타이밍·비중 최적화',
    shortDesc: '반익 O/X 동일거래 비교·반익반본·1차 수익% 범위',
    badge: '반익',
    accent: 'text-sky-300',
    btnCls: `${BASE_BTN} hover:border-sky-400/55 hover:bg-sky-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'fullTp',
    tab: 'exit',
    title: '최종 익절(TP) & 트레일링 효율',
    shortDesc: 'MFE 미회수 진단·추세 따라가기 전략 보완 액션',
    badge: 'TP',
    accent: 'text-emerald-300',
    btnCls: `${BASE_BTN} hover:border-emerald-400/55 hover:bg-emerald-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'rr',
    tab: 'exit',
    title: '손익비·수수료·기대값 구조',
    shortDesc: '승률 vs 평균이익 vs 평균손실 중 1순위 개선 레버',
    badge: '손익',
    accent: 'text-violet-300',
    btnCls: `${BASE_BTN} hover:border-violet-400/55 hover:bg-violet-500/12`,
    activeCls: ACTIVE_CLS,
  },

  // ── 탭 4: 리스크·심리·훈련 ───────────────────────────────
  {
    id: 'lev',
    tab: 'risk',
    title: '안전 배율 & 포지션 사이징',
    shortDesc: '보수/권장/상한 범위·1회 리스크%·연패 낙폭표',
    badge: '배율',
    accent: 'text-amber-300',
    btnCls: `${BASE_BTN} hover:border-amber-400/55 hover:bg-amber-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'tilt',
    tab: 'risk',
    title: '연패·틸트 추적 & 쿨다운 룰',
    shortDesc: '손절 직후 배율/역추세/승률 변화 + 중단 규칙',
    badge: '심리',
    accent: 'text-rose-300',
    btnCls: `${BASE_BTN} hover:border-rose-400/55 hover:bg-rose-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'habit',
    tab: 'risk',
    title: '고쳐야할 습관 TOP 3 (증거형)',
    shortDesc: '거래 #번호 근거 If-Then 교정 규칙 & 강점 유지',
    badge: '습관',
    accent: 'text-rose-300',
    btnCls: `${BASE_BTN} hover:border-rose-400/55 hover:bg-rose-500/12`,
    activeCls: ACTIVE_CLS,
  },
  {
    id: 'drill',
    tab: 'risk',
    title: '다음 10판 세트 훈련 미션',
    shortDesc: '딱 1규칙 고정 · 10판 = 1세트로 누적 훈련',
    badge: '미션',
    accent: 'text-sky-300',
    btnCls: 'border-sky-400/40 bg-sky-950/25 hover:border-sky-400/65 hover:bg-sky-500/16 text-sky-50',
    activeCls: ACTIVE_CLS,
  },
];

function fmtSigned(v: number | null | undefined, digits = 2, suffix = '%'): string {
  if (v == null || !Number.isFinite(v)) return '-';
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}${suffix}`;
}

function fmtPf(pf: number | null | undefined): string {
  if (pf == null || !Number.isFinite(pf)) return '-';
  if (pf >= 99) return '∞';
  return pf.toFixed(2);
}

function fmtPriceCompact(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return '-';
  if (v >= 1000) return v.toFixed(1).replace(/\.0$/, '');
  if (v >= 1) return v.toFixed(3).replace(/\.?0+$/, '');
  return v.toFixed(5).replace(/\.?0+$/, '');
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
    feeEstSumPct += p.feeRate * 2 * lev;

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

function buildQuestionSection(topic: AiPromptTopicId): string {
  switch (topic) {
    case 'skill5':
      return [
        '[역할] 너는 실전 선물 트레이더를 코칭하는 **기술적 차티스트 겸 통계 리스크 매니저**야.',
        '[질문] 아래 **5대 실력진단(반익절 O/X · 최적 반익절% · 1H vs 4H · 최적 SL · MA200 추세/역추세)** 결과를 하나로 묶어 해석하고, 과최적화 없는 **즉시 적용할 실전 세팅과 규칙**을 정해줘.',
        '1. **반익절 O vs X & 목표 %**: 반익절이 실제로 계좌를 지키고 있는지 수익을 갉아먹는지 판정하고, 안전한 **1차 반익절 목표 범위(1x% 및 배율%)**를 제안해줘.',
        '2. **1H vs 4H 타임프레임**: 어느 타임프레임이 내 현재 판독력에 더 맞는지 평가하고, 주력 TF와 보조/관망 TF 운영 방식을 정해줘.',
        '3. **최적 SL 범위**: 수익 거래 MAE 분포와 손절 발동률·MDD를 근거로 **안 털리면서 큰 손실을 막는 안전 SL 범위**를 알려줘.',
        '4. **MA200 추세 vs 역추세**: 순추세와 역추세 성적 차이(1H/4H 교차 포함)를 해석해, 역추세를 금지할지 축소 허용할지 결정해줘.',
        '5. **최종 요약 표**: 위 5가지 진단을 반영한 **다음 10판 세트 고정 세팅표** (주력 TF · 배율 · SL · 반익절% · 추세 필터)와 당장 버릴 습관 1개를 써줘.',
      ].join('\n');

    case 'edge':
      return [
        '[역할] 너는 실전 선물 트레이더를 코칭하는 **기술적 차티스트 겸 리스크 매니저**야.',
        '[질문] 내 실력을 올리는 가장 중요한 진단으로, 아래 데이터에서 **진입 실력(차트 판독)**과 **청산 실력(포지션 운용)**을 완전히 분리해서 평가해줘.',
        '1. **진입 실력**: 1x 변동률(rawPct), 수익/손실별 MAE·MFE 분포, MA200 추세 정렬 승률로 "방향과 자리 선택 능력"이 플러스 엣지인지 진단해줘.',
        '2. **청산 실력**: +0.8% 이상 순행(MFE)했다가 손실로 끝난 건수, 수익/손실 평균 보유봉 차이("수익은 빨리 자르고 손실은 오래 버티는가?"), 반익절 O/X 비교로 "운용 능력"을 진단해줘.',
        '3. **최종 판정**: 지금 나는 ① 차트 진입(구조/타점/필터) 먼저 공부해야 해, ② 청산(SL/반익/트레일링) 먼저 고쳐야 해? 우선순위 1개와 정확한 차트 학습 행동 3가지를 제시해줘.',
      ].join('\n');

    case 'kill':
      return [
        '[역할] 너는 수익곡선을 가장 빠르게 개선하는 **트레이딩 리스크 코치**야.',
        '[질문] "뭘 더 잘할까"보다 **"가장 크게 잃는 조건 1개부터 제거"**하고 싶어. 아래 데이터에서 **지금 당장 금지해야 할 최악의 조건 1개**를 찾아줘.',
        '1. 종목×TF×방향 조합, MA200 추세/역추세, 배율, 반익절 여부, 보유봉 구간을 비교해 **손실 기여도가 가장 큰 조건 TOP 3**를 표로 정리해줘.',
        '2. 1위 조건을 제거했을 때 총 건수·승률·평균 수익·MDD가 어떻게 바뀌는지 추정해줘 (표본이 작으면 반드시 경고).',
        '3. 내가 차트에서 주문 버튼을 누르기 **1초 전에 멈출 수 있는 구체적인 금지 체크 기준**을 1문장으로 써줘.',
      ].join('\n');

    case 'overfit':
      return [
        '[역할] 너는 통계적 검증에 엄격한 **퀀트 겸 실전 트레이더**야.',
        '[질문] 지금 내 성적이 **반복 가능한 진짜 실력**인지, 아니면 **운 좋은 대박 2~3건 + 과최적화 착시**인지 냉정하게 판정해줘.',
        '1. 상위 2~3건을 제외한 합산/평균 수익률(데이터 요약 포함)을 보고, 기본기(중앙값)가 플러스인지 마이너스인지 평가해줘.',
        '2. 현재 추천되는 배율·SL·반익절 수치가 몇 건의 표본에 기대고 있는지 신뢰도 등급(낮음/보통/높음)으로 표시해줘.',
        '3. 수수료·슬리피지가 0.05~0.10%p 더 늘거나 승률이 -5%p 떨어지는 **불리한 스트레스 테스트**에서도 살아남는지 추정해줘.',
      ].join('\n');

    case 'trend':
      return [
        '[역할] 너는 **추세추종 & 시장구조 전문 기술적 차티스트**야.',
        '[질문] 아래 내 **MA200 순추세 vs 역추세** 성적을 정밀 분석해서, 차트에서 추세를 판단하고 대응하는 **정확한 행동 기준**을 잡아줘.',
        '1. 순추세(follow)와 역추세(counter) 각각의 건수·승률·평균 수익·손실 심각도를 비교해줘.',
        '2. 역추세를 아예 금지해야 하는지, 아니면 "확실한 조건(예: 상위봉 지지/저항·장악형 마감·절반 리스크)"에서만 제한적으로 허용할지 결정해줘.',
        '3. 차트를 열었을 때 **MA200 위치·기울기·가격 이격도·직전 스윙 고점/저점(BOS/CHoCH)**을 어떤 순서로 확인하고 진입할지 4단계 루틴으로 작성해줘.',
      ].join('\n');

    case 'entryTiming':
      return [
        '[역할] 너는 가격행동(Price Action)과 체결 타이밍에 강한 **기술적 차티스트**야.',
        '[질문] 아래 데이터의 **MAE/MFE와 진입~청산 흐름**을 보고 내 **진입 타점 문제**(추격진입, 성급한 지정가, 봉 마감 미확인)를 진단해줘.',
        '1. 수익 거래의 MAE 중앙값/P75와 손실 거래의 MFE 중앙값을 비교해, 진입 직후 역행을 너무 자주 맞는지(타점이 얕거나 급한지) 진단해줘.',
        '2. 지정가 대기 매매 vs 봉 마감 확인 후 시장가 진입 중 내 성향과 현재 TF에 어느 쪽이 유리할지 기술적으로 설명해줘.',
        '3. 내가 차트에서 당장 써먹을 **진입 트리거 룰**(리테스트 확인, 캔들 꼬리·몸통 마감 조건, 박스권 경계 대기) 3가지를 구체적으로 제시해줘.',
      ].join('\n');

    case 'biasTf':
      return [
        '[역할] 너는 멀티 타임프레임(MTF)을 중시하는 **기술적 차티스트**야.',
        '[질문] 아래 데이터의 **종목 × 타임프레임(1h/4h 등) × 방향(롱/숏)** 성적을 분해해서 내 주력 조합과 회피 조합을 정확히 나눠줘.',
        '1. 롱 편향/숏 편향이 있는지, 1h와 4h 중 어느 봉이 내 판독력과 리듬에 더 잘 맞는지 표로 정리해줘.',
        '2. **주력 집중 조합 / 소액·관망 조합 / 금지 조합** 3등급으로 분류해줘 (표본 부족 조합은 별도 표기).',
        '3. 상위봉(HTF)에서 방향을 잡고 하위봉(LTF)에서 타점을 잡는 **멀티 타임프레임 체크 순서**를 내 주력 TF 기준으로 작성해줘.',
      ].join('\n');

    case 'setupFilter':
      return [
        '[역할] 너는 고확률 셋업만 선별하는 **전업 기술적 차티스트**야.',
        '[질문] 아래 내 **가장 잘된 거래 TOP 5**와 **가장 잘못된 거래 WORST 5**를 비교해서, 나만의 **A급 자리 vs 잡자리 구분 기준표**를 만들어줘.',
        '1. 수익 거래(#번호 인용)와 큰 손실 거래(#번호 인용)가 TF·추세·MAE·MFE·보유봉·반익절·트레일링에서 어떻게 갈리는지 비교해줘.',
        '2. 앞으로 차트를 볼 때 **진입 전 반드시 O/X로 체크할 5가지 조건**을 만들어줘 (5개 중 4개 이상 O면 A급, 3개 이하 진입 금지).',
        '3. 애매한 횡보장·잡자리에서 손이 나가는 걸 막는 **"관망도 포지션이다" 실행 행동** 2가지를 제시해줘.',
      ].join('\n');

    case 'sl':
      return [
        '[역할] 너는 차트 무효화(Invalidation) 기반 손절을 가르치는 **기술적 차티스트**야.',
        '[질문] 아래 내 **MAE 분포와 손절·청산 이력**을 바탕으로, **퍼센트(%) 끼워맞추기**가 아닌 **차트 구조와 연결된 스탑로스(SL) 규칙**을 만들어줘.',
        '1. 수익난 거래의 MAE 중앙값/P75를 근거로, 노이즈에 쓸데없이 안 털리면서 큰 손실을 막는 **허용 SL 범위(1x% 및 배율%)**를 제시해줘.',
        '2. 고정 % SL과 기술적 무효화 라인(직전 스윙 고/저점, 박스 이탈, 추세선/MA 이탈)을 어떻게 결합해야 하는지 설명해줘. ("SL 폭에 맞춰 배율을 역산하는 사이징 공식" 포함!)',
        '3. +0.8% 이상 수익권이었다가 손실로 뒤집힌 거래를 기준으로 **언제 SL을 본절(수수료 포함 BE)로 올릴지** 정확한 트리거를 제안해줘.',
      ].join('\n');

    case 'halfTp':
      return [
        '[역할] 너는 분할청산 기대값을 검증하는 **트레이딩 전략가**야.',
        '[질문] 아래 내 **반익절 O/X 데이터(동일 거래 미반익 비교 포함)**를 정밀 분석해서 **반익절 타이밍과 비중 행동 기준**을 정해줘.',
        '1. 반익절 적용 평균 vs 미반익 가상 평균, 반익+익절 / 반익반본 / 반익+손절 비중을 비교해, 지금 반익절이 계좌를 지키고 있는지 수익을 갉아먹는지 판정해줘.',
        '2. 수익 거래의 MFE 분포를 보고 **1차 반익절 목표 범위(1x% 및 R배수)**와 **권장 반익 비중(30% / 50% / 70%)** 시나리오를 비교해줘.',
        '3. 반익절 직후 잔여 물량을 차트에서 어떻게 관리할지(수수료 반영 본절 SL 이동, 직전 눌림 저점 트레일링 등) 구체적인 단계별 행동을 써줘.',
      ].join('\n');

    case 'fullTp':
      return [
        '[역할] 너는 추세를 끝까지 먹는 청산을 설계하는 **기술적 차티스트**야.',
        '[질문] 아래 내 **MFE(최대 도달 수익)와 최종 청산 수익, 트레일링 전략별 결과**를 분석해서 **최종 익절(TP)·트레일링 운용법**을 최적화해줘.',
        '1. 수익 거래들이 MFE 대비 실제 얼마를 회수하고 있는지 진단해서, "일찍 팔아 놓친 수익"과 "끝까지 버티다 반납한 수익" 중 어느 쪽이 문제인지 짚어줘.',
        '2. 현재 기본 전략인 **추세 따라가기 트레일링**이 내 성적과 TF에 맞는지, 어떤 장세(강한 추세 vs 박스권)에서 수동 분할/고정 TP로 전환해야 하는지 알려줘.',
        '3. 차트에서 **트레일링 스탑을 끌어올릴/내릴 기술적 기준**(스윙 저점/고점 갱신, 직전 봉 꼬리, MA 이탈 등)을 3단계로 정리해줘.',
      ].join('\n');

    case 'rr':
      return [
        '[역할] 너는 기대값과 수수료 효율을 계산하는 **트레이딩 리스크 분석가**야.',
        '[질문] 아래 데이터의 **승률 · 평균 이익 · 평균 손실 · 누적 수수료 드래그**를 분해해서, 내 **손익비와 기대값**을 올리는 가장 빠른 레버를 찾아줘.',
        '1. 수수료 포함/제외 관점에서 현재 기대값과 손익분기 승률이 얼마나 여유(또는 부족)한지 계산해줘.',
        '2. 지금 기대값을 가장 크게 개선하는 우선순위가 **① 승률 올리기 ② 평균 손실 줄이기 ③ 평균 이익 키우기 ④ 매매 횟수/수수료 줄이기** 중 무엇인지 1~4위로 매겨줘.',
        '3. 1.5R / 2R / 3R 목표 구조별 손익분기 승률과 내 현재 데이터와의 궁합을 표로 비교해줘.',
      ].join('\n');

    case 'lev':
      return [
        '[역할] 너는 파산 확률을 0%에 가깝게 통제하는 **선물 리스크 매니저**야.',
        '[질문] 아래 데이터로 "최대 수익 배율"이 아니라 **계좌가 살아남는 안전 배율 범위 & 포지션 사이징 공식**을 설계해줘.',
        '1. 보수/권장/상한 3단계 배율 **범위**와 근거(1x 변동폭, MAE 분포, 최대 연패, 현재 MDD, 강제청산 건수)를 제시해줘.',
        '2. 내 1회 손절 폭이 넓어질 때 배율을 자동으로 낮춰 **1회 계좌 손실액(예: 1%~2%)을 항상 일정하게 고정하는 계산법**을 예시로 보여줘.',
        '3. 5연패·8연패·현재 최대 연패 재발 시 예상 계좌 낙폭과 복구에 필요한 수익률을 표로 계산해줘.',
      ].join('\n');

    case 'tilt':
      return [
        '[역할] 너는 트레이딩 심리와 뇌동매매를 교정하는 **퍼포먼스 코치**야.',
        '[질문] 아래 매매 기록을 **시간·번호 순서 그대로** 읽고, **연패·복구심리(틸트)**가 내 계좌를 망가뜨리는 지점을 정확히 찾아줘.',
        '1. "손절 직후 다음 매매" vs "평상시 매매"의 승률·평균 수익·평균 배율·역추세 비율 차이를 해석해줘.',
        '2. 연패 구간(#번호)에서 규칙을 깨거나 급하게 재진입·물타기·과배율로 이어진 흔적이 있는지 구체적으로 짚어줘.',
        '3. 틸트가 오기 전에 자동으로 차트를 닫게 만드는 **3단계 쿨다운/강제중단 행동 프로토콜**(1연패/2연패/일일 손실한도)을 만들어줘.',
      ].join('\n');

    case 'habit':
      return [
        '[역할] 너는 실전 복기 코치야. 위로 말고 **행동이 바뀌는 피드백**만 해줘.',
        '[질문] 아래 기록에서 **수익을 깎아먹는 매매 습관 TOP 3**를 **거래 #번호 증거**와 함께 찾고, 각각을 차트에서 바로 실행할 **If-Then 교정 규칙**으로 바꿔줘.',
        '1. 큰 손실·청산·반납 거래에 반복되는 패턴(역추세, 성급한 진입, 손실 오래 버티기, 수익 조기 청산, 반익절 누락 등)을 지목해줘.',
        '2. 각 나쁜 습관마다 **"만약 [차트/계좌 상황]이면, 즉시 [구체적 행동]한다"** 형식으로 규칙을 써줘.',
        '3. 지금 이미 잘하고 있어서 반드시 유지해야 할 **핵심 강점 습관 2가지**도 거래 근거와 함께 알려줘.',
      ].join('\n');

    case 'drill':
      return [
        '[역할] 너는 체계적인 실전 트레이닝을 설계하는 **차티스트 헤드코치**야.',
        '[질문] 나는 **딱 10판 = 1세트(10회 매매 세트)** 단위로 끊어서 집중 훈련하며 기록을 쌓고 있어. 아래 데이터를 바탕으로 **다음 10판 세트 × 3세트(총 30판) 맞춤 미션**을 설계해줘.',
        '1. 지금 데이터에서 가장 큰 누수를 막는 **딱 1가지 핵심 훈련 규칙**을 정하고 왜 그게 1순위인지 설명해줘.',
        '2. 다음 10판 세트 동안 고정할 실전 세팅(주력 종목/TF, 배율 범위, 추세 필터, SL 무효화 기준, 반익절·트레일링 방식)을 1개 표로 만들어줘.',
        '3. 3세트(30판) 누적 시 **합격 / 보완 / 즉시 중단** 수치 기준과, 매 10판 세트 끝난 뒤 10초 만에 체크할 **1줄 복기 질문 2개**를 작성해줘.',
      ].join('\n');

    case 'all':
    default:
      return [
        '[역할] 너는 실전 암호화폐 선물 트레이더를 전담 코칭하는 **기술적 차티스트 겸 리스크 매니저**야.',
        '[질문] 나는 **10판 = 1세트(10회 매매 세트)** 단위로 끊어 연습하며 데이터를 모았어. 아래 기록을 정밀하게 분석해서, 과최적화(숫자 하나 찍기) 없이 **보수적이고 바로 실행 가능한 종합 행동 로드맵**을 작성해줘.',
        '1. **진입 실력 vs 청산 실력 분리 판정** (방향 판독이 문제인지, SL·반익·트레일링 운용이 문제인지)',
        '2. **버려야 할 최악 조건 1개 & 주력 집중 조건 1개** (종목/TF/방향/MA200 추세 근거)',
        '3. **안전 배율 범위 & SL·반익·TP 권장 범위** (MAE/MFE 분포, 수수료 드래그, 최대 연패 낙폭 근거)',
        '4. **연패·틸트 & 고쳐야 할 매매 습관 TOP 3** (거래 #번호 근거 + If-Then 교정 규칙)',
        '5. **다음 10판 세트(10판=1세트)에서 딱 1가지로 고정할 핵심 훈련 미션**',
      ].join('\n');
  }
}

function buildToneAndActionRules(tone: AiPromptTone, userNote: string): string {
  const toneLine =
    tone === 'strict'
      ? '- **말투/강도**: 냉정하고 직설적인 독설 코치 톤으로. 듣기 좋은 위로 없이 내 변명과 치명적 약점을 정면으로 짚어줘.'
      : tone === 'simple'
        ? '- **말투/강도**: 복잡한 통계 용어를 줄이고, 초보 차티스트도 1분 안에 이해할 수 있게 짧고 쉬운 핵심 표·불릿으로 요약해줘.'
        : '- **말투/강도**: 기술적 차티스트가 차트 앞에서 즉시 실행할 수 있는 **구체적 행동 · 체크리스트 · If-Then 룰북** 중심으로 써줘.';

  const lines = [
    '',
    '[필수 답변 원칙]',
    toneLine,
    '- 숫자 하나만 단정짓지 말고 **안전 범위**로 제시하고, 표본이 30건 미만이면 과최적화·신뢰도 한계를 반드시 경고해줘.',
    '- 추상적인 원론("원칙을 지켜라", "욕심 버려라")은 금지. 반드시 위 데이터 수치와 거래 번호(#)를 직접 인용해줘.',
    '',
    '[마지막에 반드시 포함할 "차티스트·트레이더 실행 액션"]',
    '1. **차트 열었을 때 (진입 전)**: 확인할 구조/필터/금지 조건 체크 2~3개',
    '2. **포지션 보유 중 (운용)**: SL 무효화 기준, 반익절·본절 이동·트레일링 전환 행동',
    '3. **청산/손절 직후 (심리·복기)**: 연패 시 쿨다운/중단 행동 및 1줄 복기 항목',
    '4. **이번 주 즉시 바꿀 것**: 당장 **멈출 행동 1개** / 새로 **시작할 행동 1개**',
  ];

  const trimmedNote = userNote.trim();
  if (trimmedNote) {
    lines.push('');
    lines.push(`[내 현재 고민 / 추가 맥락]`);
    lines.push(trimmedNote);
  }

  return lines.join('\n');
}

function buildCompactDataBlock(p: ReportPayload, maxTrades: number | 'all'): string {
  const lines: string[] = [];
  const unit = p.isDirectionOnly ? '1x 방향' : `기준 ${p.refLev}x`;
  const st = computeChartistStats(p);

  lines.push('---');
  lines.push(`[내 매매 데이터] 구분: ${getCategoryLabel(p.category)} | 총 ${p.core.count}건 | ${unit} | 수수료 ${p.feeRate}% | 기준시각 ${p.exportedAtDisplay}`);
  lines.push('');

  if (p.core.count === 0) {
    lines.push('※ 현재 선택한 구분에 저장된 거래 내역이 없습니다.');
    return lines.join('\n');
  }

  lines.push('### 1) 핵심 성과 요약');
  lines.push(
    `- 승률: ${p.core.wr.toFixed(1)}% (${p.core.wins}승 ${p.core.losses}패 / 청산 ${p.core.liqs}건)` +
      ` | 평균: ${fmtSigned(p.core.avgPct)} | 복리누적: ${fmtSigned(p.core.cumPct, 1)}` +
      ` | MDD: -${p.core.mddPct.toFixed(1)}% | PF: ${fmtPf(p.core.pf)}`,
  );
  lines.push(
    `- 평균이익/손실: ${p.core.avgWin != null ? fmtSigned(p.core.avgWin, 2) : '-'} / ${p.core.avgLoss != null ? fmtSigned(p.core.avgLoss, 2) : '-'}` +
      ` | 최대이익/손실: ${p.core.maxWin != null ? fmtSigned(p.core.maxWin, 1) : '-'} / ${p.core.maxLoss != null ? fmtSigned(p.core.maxLoss, 1) : '-'}` +
      ` | 평균보유봉: 전체 ${p.core.avgBars != null ? p.core.avgBars.toFixed(1) : '-'} / 승 ${st.winBarsAvg != null ? st.winBarsAvg.toFixed(1) : '-'} / 패 ${st.lossBarsAvg != null ? st.lossBarsAvg.toFixed(1) : '-'}`,
  );
  lines.push(
    `- 롱: ${p.longStats.count}건(${p.longStats.count ? `${p.longStats.wr.toFixed(1)}%, 평균 ${fmtSigned(p.longStats.avgPct)}` : '-'})` +
      ` | 숏: ${p.shortStats.count}건(${p.shortStats.count ? `${p.shortStats.wr.toFixed(1)}%, 평균 ${fmtSigned(p.shortStats.avgPct)}` : '-'})`,
  );

  lines.push('');
  lines.push('### 2) 기술적 판독(MAE/MFE·추세)·심리·과최적화 지표');
  lines.push(
    `- 수익 거래(1x%): MAE 중앙 ${st.winMaeP50 != null ? `-${st.winMaeP50.toFixed(2)}%` : '-'} / P75 ${st.winMaeP75 != null ? `-${st.winMaeP75.toFixed(2)}%` : '-'}` +
      ` | MFE 중앙 ${st.winMfeP50 != null ? `+${st.winMfeP50.toFixed(2)}%` : '-'} / P75 ${st.winMfeP75 != null ? `+${st.winMfeP75.toFixed(2)}%` : '-'}`,
  );
  lines.push(
    `- 손실 거래(1x%): MAE 중앙 ${st.lossMaeP50 != null ? `-${st.lossMaeP50.toFixed(2)}%` : '-'} | MFE 중앙 ${st.lossMfeP50 != null ? `+${st.lossMfeP50.toFixed(2)}%` : '-'}` +
      ` | +0.8% 이상 순행 후 손실 전환: ${st.mfePositiveButLostCount}건`,
  );
  if (st.followCount > 0 || st.counterCount > 0) {
    lines.push(
      `- MA200 정렬: 순추세 ${st.followCount}건(${st.followWr != null ? `승률 ${st.followWr.toFixed(1)}%, 평균 ${fmtSigned(st.followAvg)}` : '-'})` +
        ` | 역추세 ${st.counterCount}건(${st.counterWr != null ? `승률 ${st.counterWr.toFixed(1)}%, 평균 ${fmtSigned(st.counterAvg)}` : '-'})`,
    );
  }
  lines.push(
    `- 연승/연패: 최대 ${st.maxWinStreak}연승 / ${st.maxLossStreak}연패 | 누적 예상 왕복수수료(배율반영): -${st.feeEstSumPct.toFixed(1)}%p`,
  );
  if (st.afterLossCount > 0 && st.afterLossWr != null && st.afterLossAvg != null) {
    let tiltLine =
      `- 손실 직후 매매(${st.afterLossCount}건): 승률 ${st.afterLossWr.toFixed(1)}%, 평균 ${fmtSigned(st.afterLossAvg)}, 배율 ${st.afterLossAvgLev?.toFixed(1)}x` +
      ` vs 평상시: 평균 ${st.normalAvg != null ? fmtSigned(st.normalAvg) : '-'}, 배율 ${st.normalAvgLev != null ? `${st.normalAvgLev.toFixed(1)}x` : '-'}`;
    if (st.afterLossCounterRate != null && st.normalCounterRate != null) {
      tiltLine += ` | 역추세 비율: 직후 ${st.afterLossCounterRate.toFixed(0)}% vs 평상시 ${st.normalCounterRate.toFixed(0)}%`;
    }
    lines.push(tiltLine);
  }
  if (st.exTop2Sum != null && st.exTop2Avg != null) {
    let rLine = `- 대박 제외 검증: 상위2건 제외 합산 ${fmtSigned(st.exTop2Sum, 1)} (평균 ${fmtSigned(st.exTop2Avg)})`;
    if (st.exTop3Sum != null && st.exTop3Avg != null && st.top3Sum != null) {
      rLine += ` | 상위3건 제외 합산 ${fmtSigned(st.exTop3Sum, 1)} (평균 ${fmtSigned(st.exTop3Avg)}) [상위3합 ${fmtSigned(st.top3Sum, 1)} / 전체 ${fmtSigned(st.totalSum, 1)}]`;
    }
    lines.push(rLine);
  }

  const eb = p.exitBreakdown;
  if (eb.items.length) {
    lines.push('');
    lines.push('### 3) 청산 유형 분포 (반익절 / 익절 / 손절 / 청산)');
    lines.push(
      `- 반익절 총 ${eb.halfTotal}건 (반익+익절 ${eb.halfWin} / 반익반본 ${eb.halfBe} / 반익+손절 ${eb.halfLoss} / 기타 ${eb.halfOther})` +
        ` | 전량익절 ${eb.fullTp}건 | 손절 ${eb.fullSl}건 | 청산 ${eb.liq}건 | 보합/수동 ${eb.flatOrManual}건`,
    );
    for (const it of eb.items) {
      lines.push(
        `  · ${it.label}: ${it.count}건 (${it.sharePct.toFixed(1)}%), 평균 ${fmtSigned(it.avgPct)}, 합산 ${fmtSigned(it.sumPct, 1)}`,
      );
    }
    if (
      eb.pairedNoHalfCount > 0 &&
      eb.pairedHalfAvgPct != null &&
      eb.pairedNoHalfAvgPct != null
    ) {
      lines.push(
        `- 동일 거래 반익절 비교(${eb.pairedNoHalfCount}건): 반익절 적용 평균 ${fmtSigned(eb.pairedHalfAvgPct)} vs 미반익 가상 평균 ${fmtSigned(eb.pairedNoHalfAvgPct)} (미반익 시 청산 ${eb.pairedNoHalfLiqCount}건)`,
      );
    }
  }

  if (st.trailSummaries.length) {
    lines.push('');
    lines.push('### 4) 트레일링 전략별 성과');
    for (const ts of st.trailSummaries) lines.push(`- ${ts}`);
  }

  if (st.comboSummaries.length) {
    lines.push('');
    lines.push('### 5) 종목×TF×방향 조합 (상·하위, 2건 이상)');
    for (const cs of st.comboSummaries) lines.push(`- ${cs}`);
  }

  lines.push('');
  lines.push('### 6) 자동 5대 진단 요약');
  lines.push(`- 반익절 O vs X: ${p.partial.summary}`);
  lines.push(`- 1h vs 4h: ${p.timeframe.summary}`);
  lines.push(`- 최적 SL: ${p.slOpt.summary}`);
  lines.push(`- 최적 반익절%: ${p.tpOpt.summary}`);
  lines.push(`- MA200 추세/역추세: ${p.trend.summary}`);

  if (p.directionPlan) {
    const d = p.directionPlan;
    lines.push('');
    lines.push('### 7) 봉판단 추천 세팅');
    lines.push(
      `- 추천 ${d.recLev}x(안정 ${d.safeLev}x/최대 ${d.maxLev}x) | SL -${d.sl1xPct.toFixed(2)}%(1x)/-${d.slLevPct.toFixed(1)}%(${d.recLev}x)` +
        ` | 반익절 +${d.partial1xPct.toFixed(2)}%(${d.partialRr}R) | 최종TP +${d.tp1xPct.toFixed(2)}%(${d.tpRr}R)` +
        ` | 손익분기승률 ${d.breakEvenWr.toFixed(1)}% | 1x기대값 ${fmtSigned(d.planExp1x)}`,
    );
  }

  if (p.categoryOverview.length) {
    lines.push('');
    lines.push('### 종류별 현황');
    for (const o of p.categoryOverview) {
      if (!o.count) continue;
      lines.push(`- ${o.label}: ${o.count}건, 승률 ${o.wr.toFixed(1)}%, 평균 ${fmtSigned(o.avgPct)}, 복리 ${fmtSigned(o.cumPct, 1)}, 청산 ${o.liqs}`);
    }
  }

  if (p.sets.length) {
    lines.push('');
    lines.push(`### ${p.category === 'candle' || p.category === 'game' ? '세트별' : '타임프레임별'} 현황`);
    for (const s of p.sets.slice(-12)) {
      lines.push(`- ${s.label}: ${s.count}건(${s.wins}승${s.losses}패), 승률 ${s.wr.toFixed(1)}%, 평균 ${fmtSigned(s.avgPct)}, 복리 ${fmtSigned(s.cumPct, 1)}, MDD -${s.mddPct.toFixed(1)}%, ${s.note}`);
    }
  }

  if (p.symbolBreakdown.length) {
    lines.push('');
    lines.push('### 종목별 현황');
    for (const s of p.symbolBreakdown.slice(0, 8)) {
      lines.push(`- ${s.label}: ${s.count}건, 승률 ${s.wr.toFixed(1)}%, 평균 ${fmtSigned(s.avgPct)}, 복리 ${fmtSigned(s.cumPct, 1)}, ${s.note}`);
    }
  }

  const rows: NormalizedRow[] =
    maxTrades === 'all' ? p.rows : p.rows.slice(-maxTrades);
  const truncated = p.rows.length > rows.length;

  lines.push('');
  lines.push(
    `### 거래 상세 (${truncated ? `최근 ${rows.length}건 / 전체 ${p.rows.length}건` : `전체 ${rows.length}건`})`,
  );
  lines.push('#|구분|일시|종목|TF|방향|배율|수익%|1x%|청산유형|반익|1차%|2차%|미반익%|MAE|MFE|봉|초기SL|TP|트레일링|추세|사유|메모');
  for (const r of rows) {
    const dp = r.effectivePct;
    const halfFlag = r.halfDone === true ? 'O' : r.halfDone === false ? 'X' : '-';
    const trendStr = r.trendAlign === 'follow' ? '추세' : r.trendAlign === 'counter' ? '역추세' : '-';
    const cleanMemo = r.memo ? r.memo.replace(/[|\r\n]+/g, ' ').slice(0, 40) : '';
    const cleanReason = r.reason.replace(/[|\r\n]+/g, ' ');
    lines.push(
      [
        r.idx,
        r.categoryLabel,
        r.dateStr,
        r.symbol,
        r.tf,
        r.side,
        r.isDirectionOnlyRow ? '1x' : `${r.usedLev}x`,
        fmtSigned(dp),
        fmtSigned(r.rawPct),
        r.exitType,
        halfFlag,
        r.firstHalfPct != null ? fmtSigned(r.firstHalfPct, 1) : '-',
        r.secondHalfPct != null ? fmtSigned(r.secondHalfPct, 1) : '-',
        r.noHalfPct != null ? fmtSigned(r.noHalfPct, 1) : '-',
        r.maePct != null ? `-${r.maePct.toFixed(2)}%` : '-',
        r.mfePct != null ? `+${r.mfePct.toFixed(2)}%` : '-',
        r.barsHeld ?? '-',
        fmtPriceCompact(r.initSl ?? r.sl),
        fmtPriceCompact(r.tp),
        r.trailPresetName || '-',
        trendStr,
        cleanReason,
        cleanMemo,
      ].join('|'),
    );
  }

  return lines.join('\n');
}

export interface BuildAiPromptOptions {
  maxTrades?: number | 'all';
  tone?: AiPromptTone;
  userNote?: string;
}

export function buildAiPromptText(
  topic: AiPromptTopicId,
  category: ExportCategory,
  ctx: ReportContext,
  options: BuildAiPromptOptions | number | 'all' = 50,
): {text: string; count: number; includedCount: number; payload: ReportPayload} {
  const opts: BuildAiPromptOptions =
    typeof options === 'object' && options !== null
      ? options
      : {maxTrades: options};
  const maxTrades = opts.maxTrades ?? 50;
  const tone = opts.tone ?? 'action';
  const userNote = opts.userNote ?? '';

  const payload = buildReportPayload(category, ctx);
  const question = buildQuestionSection(topic);
  const rules = buildToneAndActionRules(tone, userNote);
  const dataBlock = buildCompactDataBlock(payload, maxTrades);
  const includedCount =
    maxTrades === 'all' ? payload.rows.length : Math.min(payload.rows.length, maxTrades);

  return {
    text: `${question}\n${rules}\n\n${dataBlock}`,
    count: payload.rows.length,
    includedCount,
    payload,
  };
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
