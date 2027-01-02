import {useEffect, useMemo, useState} from 'react';
import {
  Bell,
  BellOff,
  Check,
  Copy,
  Download,
  Eye,
  FileDown,
  Keyboard,
  LocateFixed,
  MessageSquarePlus,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  type ExportCategory,
  type ReportContext,
  type ReportSliceOptions,
  buildReportPayload,
  getCategoryLabel,
} from './reportExporter';
import {
  AI_PROMPT_TOPICS,
  type AiPromptChunk,
  type AiPromptDensity,
  type AiPromptTone,
  type AiPromptTopicId,
  buildAiPromptText,
  normalizeAiTopicId,
  splitAiPromptIntoChunks,
} from './aiPromptBuilder';
import {resolveTradeResult} from './skillInsights';
import {RankCrest, RankShowcaseTab} from './RankBadge';
import {
  type RankGameMode,
  getApexTargetInfo,
  getEmblemByIndex,
  getLevelFromPromotions,
  useRankProgress,
} from './rankStore';

export type DataScopeMode = 'recent100' | 'recent200' | 'recent300' | 'all';
export type RightWingTab = 'level' | 'menu' | 'ai';

export interface WingMenuActions {
  maMode: string;
  onToggleMa200: () => void;
  alarmOn: boolean;
  onToggleAlarm: () => void;
  zoomPct: number;
  candleCount: number;
  onAlignZoom: () => void;
  onSaveStandaloneHtml: () => void;
  onOpenBackup: () => void;
  onOpenShortcuts: () => void;
  onStartGame: () => void;
  onStartFailReview: () => void;
  failedCount: number;
  activePlayMode: 'game' | 'failReview' | 'live' | 'review';
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

const MIN_STAT_TRADES = 100;
const MAX_SINGLE_CHAT_CHARS = 3800;

interface AiPromptPanelProps {
  open: boolean;
  onClose: () => void;
  ctx: ReportContext;
  onCopied?: (msg: string) => void;
  onOpenReport?: () => void;
  onOpenLatestRps?: (mode: 'game') => void;
  focusRequest?: {
    topic?: AiPromptTopicId;
    cat?: ExportCategory;
    scopeMode?: DataScopeMode;
    setId?: string;
    preview?: boolean;
    seq: number;
  } | null;
  activeTab?: RightWingTab;
  onTabChange?: (tab: RightWingTab) => void;
  levelFocusMode?: RankGameMode;
  onLevelFocusModeChange?: (mode: RankGameMode) => void;
  wingActions?: WingMenuActions;
}

const CAT_TABS: {id: ExportCategory; label: string}[] = [
  {id: 'all', label: '전체'},
  {id: 'game', label: '랜덤'},
];

const TONE_OPTIONS: {id: AiPromptTone; label: string; desc: string}[] = [
  {id: 'action', label: '행동·룰북', desc: '체크리스트·If-Then 중심'},
  {id: 'strict', label: '냉정·직설', desc: '위로 없이 약점 직격'},
  {id: 'simple', label: '쉽게·요약', desc: '핵심만 짧고 쉽게'},
];

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy textarea copy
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

export function AiPromptPanel({
  open,
  onClose,
  ctx,
  onCopied,
  onOpenReport,
  onOpenLatestRps,
  focusRequest,
  activeTab,
  onTabChange,
  levelFocusMode,
  onLevelFocusModeChange,
  wingActions,
}: AiPromptPanelProps) {
  const [internalTab, setInternalTab] = useState<RightWingTab>('level');
  const [internalLevelMode, setInternalLevelMode] = useState<RankGameMode>('game');
  const currentTab: RightWingTab = activeTab ?? internalTab;
  const setCurrentTab = (next: RightWingTab) => {
    if (onTabChange) onTabChange(next);
    else setInternalTab(next);
  };
  const currentLevelMode: RankGameMode = levelFocusMode ?? internalLevelMode;
  const setCurrentLevelMode = (next: RankGameMode) => {
    if (onLevelFocusModeChange) onLevelFocusModeChange(next);
    else setInternalLevelMode(next);
  };
  const rankProgress = useRankProgress();
  const activeRankTrack = rankProgress[currentLevelMode];
  const activeRankLv = getLevelFromPromotions(activeRankTrack.promotions);
  const activeEmblem = getEmblemByIndex(activeRankTrack.emblemTierIdx);
  const activeLpInfo = getApexTargetInfo(activeRankTrack.emblemTierIdx, activeRankTrack.lp);
  void activeRankLv;

  const [cat, setCat] = useState<ExportCategory>('all');
  const [tone, setTone] = useState<AiPromptTone>('action');
  const [density, setDensity] = useState<AiPromptDensity>('digest');
  const [scopeMode, setScopeMode] = useState<DataScopeMode>('recent100');
  const [noteOpen, setNoteOpen] = useState(false);
  const [userNote, setUserNote] = useState('');
  const [copiedId, setCopiedId] = useState<AiPromptTopicId | null>(null);
  const [previewTopic, setPreviewTopic] = useState<AiPromptTopicId | null>(null);
  const [previewChunkIdx, setPreviewChunkIdx] = useState<number>(0);
  const [splitState, setSplitState] = useState<{
    title: string;
    topicId: AiPromptTopicId;
    chunks: AiPromptChunk[];
    copiedMask: Record<number, boolean>;
  } | null>(null);

  useEffect(() => {
    if (!focusRequest?.seq) return;
    if (focusRequest.cat) {
      setCat(focusRequest.cat === 'real' ? 'all' : focusRequest.cat);
    }
    if (focusRequest.scopeMode) {
      if (
        focusRequest.scopeMode === 'recent100' ||
        focusRequest.scopeMode === 'recent200' ||
        focusRequest.scopeMode === 'recent300' ||
        focusRequest.scopeMode === 'all'
      ) {
        setScopeMode(focusRequest.scopeMode);
      } else {
        setScopeMode('recent100');
      }
    }
    if (focusRequest.topic) {
      const normalized = normalizeAiTopicId(focusRequest.topic);
      if (focusRequest.preview) setPreviewTopic(normalized);
    }
    if (onTabChange) onTabChange('ai');
    else setInternalTab('ai');
  }, [
    focusRequest?.seq,
    focusRequest?.cat,
    focusRequest?.scopeMode,
    focusRequest?.topic,
    focusRequest?.preview,
  ]);

  const counts = useMemo(() => {
    const virt = (ctx.virtualTrades || []).length;
    const rev = (ctx.reviewTrades || []).length;
    const gameActive = (ctx.gameTrades || []).length;
    const liq = (ctx.liquidatedSets || []).reduce(
      (sum, s) => sum + ((s?.items || []).length || 0),
      0,
    );
    return {
      all: virt + rev + gameActive + liq,
      game: gameActive + liq,
      real: 0,
    };
  }, [
    ctx.virtualTrades,
    ctx.reviewTrades,
    ctx.gameTrades,
    ctx.liquidatedSets,
  ]);

  const sliceOpts = useMemo<ReportSliceOptions>(() => {
    if (scopeMode === 'recent100') return {mode: 'recent', recentCount: 100};
    if (scopeMode === 'recent200') return {mode: 'recent', recentCount: 200};
    if (scopeMode === 'recent300') return {mode: 'recent', recentCount: 300};
    return {mode: 'all'};
  }, [scopeMode]);

  const scopeButtonList: {id: DataScopeMode; label: string}[] = [
    {id: 'recent100', label: '최근 100'},
    {id: 'recent200', label: '최근 200'},
    {id: 'recent300', label: '최근 300'},
    {id: 'all', label: '전체'},
  ];

  const payload = useMemo(() => {
    if (!open) return null;
    return buildReportPayload(cat, ctx, sliceOpts);
  }, [open, cat, ctx, sliceOpts]);

  const previewData = useMemo(() => {
    if (!open || !previewTopic) return null;
    return buildAiPromptText(previewTopic, cat, ctx, {
      maxTrades: 'all',
      tone,
      userNote,
      slice: sliceOpts,
      density,
    });
  }, [open, previewTopic, cat, ctx, sliceOpts, tone, userNote, density]);

  const previewChunks = useMemo(() => {
    if (!previewData) return [];
    return splitAiPromptIntoChunks(previewData, MAX_SINGLE_CHAT_CHARS);
  }, [previewData]);

  const sampleEst = useMemo(() => {
    if (!open) return {chars: 0, chunks: 1};
    const res = buildAiPromptText('all', cat, ctx, {
      maxTrades: 'all',
      tone,
      userNote,
      slice: sliceOpts,
      density,
    });
    const chunks = splitAiPromptIntoChunks(res, MAX_SINGLE_CHAT_CHARS);
    return {chars: res.text.length, chunks: chunks.length};
  }, [open, cat, ctx, tone, userNote, sliceOpts, density]);

  useEffect(() => {
    setSplitState(null);
  }, [cat, scopeMode, density, tone, userNote]);

  useEffect(() => {
    setPreviewChunkIdx(0);
  }, [previewTopic, density, cat, scopeMode]);

  type RpsDot = 'empty' | 'win' | 'loss' | 'flat';
  const rpsMode: 'game' = 'game';
  const rpsStats = useMemo(() => {
    const SET_SIZE = 10;
    if (!open) {
      return {
        n: 0,
        completed: 0,
        mw: 0,
        ml: 0,
        curDots: Array.from({length: SET_SIZE}, (): RpsDot => 'empty'),
      };
    }
    const list = ctx.gameTrades || [];
    const n = list.length;
    const completed = Math.floor(n / SET_SIZE);
    let mw = 0;
    let ml = 0;
    for (let m = 0; m < completed; m++) {
      const chunk = list.slice(m * SET_SIZE, m * SET_SIZE + SET_SIZE);
      let w = 0;
      let eq = 1;
      for (const it of chunk) {
        const res = resolveTradeResult(it, rpsMode, ctx.feeRate);
        if (res.won) w += 1;
        eq = Math.max(0, eq * (1 + res.pct / 100));
      }
      if (w >= 6 || (w === 5 && eq >= 1)) mw += 1;
      else ml += 1;
    }
    const curStart = n === 0 ? 0 : n % SET_SIZE === 0 ? n - SET_SIZE : n - (n % SET_SIZE);
    const curDots: RpsDot[] = Array.from({length: SET_SIZE}, (_, i): RpsDot => {
      const it = list[curStart + i];
      if (!it) return 'empty';
      const res = resolveTradeResult(it, rpsMode, ctx.feeRate);
      return res.won ? 'win' : 'loss';
    });
    return {n, completed, mw, ml, curDots};
  }, [open, ctx.gameTrades, ctx.feeRate]);

  useEffect(() => {
    if (!open || !previewTopic) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setPreviewTopic(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, previewTopic]);

  if (!open) return null;

  const eb = payload?.exitBreakdown;
  const selectedCount = payload?.core.count ?? counts[cat];
  const totalInCat = counts[cat];
  const meetsMinSample = selectedCount >= MIN_STAT_TRADES;

  const handleSelectCat = (nextCat: ExportCategory) => {
    setCat(nextCat);
  };

  const handleCopy = async (topicId: AiPromptTopicId, label: string) => {
    const res = buildAiPromptText(topicId, cat, ctx, {
      maxTrades: 'all',
      tone,
      userNote,
      slice: sliceOpts,
      density,
    });
    const chunks = splitAiPromptIntoChunks(res, MAX_SINGLE_CHAT_CHARS);
    const ok = await copyTextSafe(res.text);
    if (ok) {
      setCopiedId(topicId);
      const scopeDesc = res.payload.scopeLabel || `${res.count}건`;
      const charK = (res.text.length / 1000).toFixed(1);
      if (chunks.length > 1) {
        setSplitState({title: label, topicId, chunks, copiedMask: {}});
        onCopied?.(
          `"${label}" 전체 복사 (${scopeDesc} · ${charK}천자) · 글자제한 시 아래 ${chunks.length}분할 복사 가능`,
        );
      } else {
        setSplitState(null);
        onCopied?.(
          `"${label}" 복사 완료 (${getCategoryLabel(cat)} · ${scopeDesc} · ${charK}천자)`,
        );
      }
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === topicId ? null : prev));
      }, 1800);
    } else {
      onCopied?.('클립보드 복사에 실패했습니다. 미리보기에서 직접 복사해 주세요.');
      setPreviewTopic(topicId);
    }
  };

  const handleCopyChunk = async (chunk: AiPromptChunk, label: string) => {
    const ok = await copyTextSafe(chunk.text);
    if (ok) {
      setSplitState((prev) =>
        prev
          ? {
              ...prev,
              copiedMask: {...prev.copiedMask, [chunk.index]: true},
            }
          : prev,
      );
      onCopied?.(
        `"${label}" [${chunk.index}/${chunk.total}] 파트 복사 완료 (${chunk.charCount.toLocaleString()}자)`,
      );
    } else {
      onCopied?.('클립보드 복사에 실패했습니다.');
    }
  };

  return (
    <>
      <aside
        aria-label="오른쪽 통합 메뉴 패널"
        className="flex h-full w-[304px] shrink-0 flex-col border-l border-white/[0.08] bg-[#090d14] text-[#eef2f7] select-none"
      >
        {/* Header */}
        <div className="flex h-[41px] shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0b1019] px-3">
          <div className="flex items-center gap-2 min-w-0">
            {currentTab === 'level' && <RankCrest emblem={activeEmblem} size={22} />}
            <span className="text-[12px] font-bold tracking-[-0.015em] text-[#eef2f7] whitespace-nowrap truncate">
              {currentTab === 'level'
                ? '계급장 · 누적 레벨'
                : currentTab === 'menu'
                  ? '차트 메뉴 · 저장'
                  : 'AI 질문 복사'}
            </span>
            {currentTab === 'ai' && (
              <span
                className="font-mono-num text-[10px] text-[#38bdf8] font-semibold whitespace-nowrap"
                title={`전체 ${totalInCat}건 중 ${selectedCount}건 제출`}
              >
                {selectedCount}건
              </span>
            )}
            <span
              className="font-mono-num text-[10px] font-extrabold whitespace-nowrap"
              style={{color: activeEmblem.accentSoft}}
              title={`${activeEmblem.name} ${activeRankTrack.lp}${activeLpInfo.targetLp ? ` / ${activeLpInfo.targetLp}` : ''} LP`}
            >
              {activeEmblem.shortName} · {activeRankTrack.lp}
              {activeLpInfo.targetLp ? `/${activeLpInfo.targetLp}` : ''}LP
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="오른쪽 패널 접기"
            aria-label="오른쪽 패널 접기"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.07] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 3-Tab Switcher: 레벨 | 메뉴 | AI 질문 */}
        <div className="shrink-0 border-b border-white/[0.08] bg-[#070b12] px-2.5 py-1.5">
          <div
            role="tablist"
            aria-label="오른쪽 패널 탭"
            className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.08] bg-[#05080d] p-0.5"
          >
            {(
              [
                {id: 'level' as RightWingTab, label: '레벨', Icon: Trophy},
                {id: 'menu' as RightWingTab, label: '메뉴', Icon: SlidersHorizontal},
                {id: 'ai' as RightWingTab, label: 'AI 질문', Icon: Sparkles},
              ] as const
            ).map(({id, label, Icon}) => {
              const active = currentTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setCurrentTab(id)}
                  className={`inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? id === 'level'
                        ? 'bg-amber-500/18 text-amber-100 border border-amber-400/45'
                        : id === 'menu'
                          ? 'bg-emerald-500/16 text-emerald-100 border border-emerald-400/40'
                          : 'bg-[#38bdf8]/20 text-[#e0f2fe] border border-[#38bdf8]/45'
                      : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab 1: Level & LoL-style Crest Showcase */}
        {currentTab === 'level' && (
          <RankShowcaseTab
            focusMode={currentLevelMode}
            onFocusModeChange={setCurrentLevelMode}
            gameLev={ctx.gameLev || 5}
            onStartGame={wingActions?.onStartGame}
            onNotify={onCopied}
          />
        )}

        {/* Tab 2: Reorganized Chart Menus & File Save */}
        {currentTab === 'menu' && (
          <div className="flex flex-1 min-h-0 flex-col overflow-y-auto px-3 py-3 space-y-3.5">
            {wingActions ? (
              <>
                {/* Group 1: Chart Display */}
                <section className="space-y-1.5">
                  <div className="px-0.5 text-[10.5px] font-bold text-slate-300">차트 표시</div>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={wingActions.onToggleMa200}
                      aria-pressed={wingActions.maMode === '200'}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left cursor-pointer transition-colors ${
                        wingActions.maMode === '200'
                          ? 'border-white/55 bg-white/[0.11] text-white'
                          : 'border-white/[0.08] bg-white/[0.025] text-slate-200 hover:bg-white/[0.055]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-[11px] font-semibold">
                        <TrendingUp className="w-3.5 h-3.5 text-slate-300" />
                        200일선 단독 표시
                      </span>
                      <span
                        className={`font-mono-num text-[10px] font-bold ${
                          wingActions.maMode === '200' ? 'text-white' : 'text-slate-500'
                        }`}
                      >
                        {wingActions.maMode === '200' ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={wingActions.onToggleAlarm}
                      aria-pressed={wingActions.alarmOn}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left cursor-pointer transition-colors ${
                        wingActions.alarmOn
                          ? 'border-amber-400/55 bg-amber-500/15 text-amber-100'
                          : 'border-white/[0.08] bg-white/[0.025] text-slate-200 hover:bg-white/[0.055]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-[11px] font-semibold">
                        {wingActions.alarmOn ? (
                          <Bell className="w-3.5 h-3.5 text-amber-300" />
                        ) : (
                          <BellOff className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        그림 터치 알람
                      </span>
                      <span
                        className={`font-mono-num text-[10px] font-bold ${
                          wingActions.alarmOn ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {wingActions.alarmOn ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={wingActions.onAlignZoom}
                      className="flex w-full items-center justify-between rounded-lg border border-white/[0.08] bg-white/[0.025] px-2.5 py-2 text-left text-slate-200 hover:bg-white/[0.055] cursor-pointer transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 text-[11px] font-semibold">
                        <LocateFixed className="w-3.5 h-3.5 text-sky-300" />
                        현재 봉 위치 정렬
                      </span>
                      <span className="font-mono-num text-[10.5px] font-bold text-sky-300">
                        {wingActions.zoomPct}% · {wingActions.candleCount}봉
                      </span>
                    </button>
                  </div>
                </section>

                {/* Group 2: Save & Backup */}
                <section className="space-y-1.5">
                  <div className="px-0.5 text-[10.5px] font-bold text-slate-300">파일 · 백업 · 설정</div>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={wingActions.onSaveStandaloneHtml}
                      title="기존 HTML 파일을 직접 골라 바로 덮어씁니다 (기본 파일명: trading-review-standalone.html)."
                      className="flex w-full items-center justify-between rounded-lg border border-emerald-400/55 bg-emerald-500/18 px-3 py-2.5 text-left text-emerald-100 hover:border-emerald-300 hover:bg-emerald-500/26 cursor-pointer transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 text-[11.5px] font-extrabold">
                        <FileDown className="w-4 h-4 shrink-0 text-emerald-300" />
                        단일 HTML 다운로드
                      </span>
                      <span className="text-[9.5px] font-semibold text-emerald-200/80 whitespace-nowrap">
                        덮어쓰기
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={wingActions.onOpenBackup}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-2 text-[10.5px] font-semibold text-slate-200 hover:bg-white/[0.07] cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-300" />
                        백업 · 보고서
                      </button>
                      <button
                        type="button"
                        onClick={wingActions.onOpenShortcuts}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-2 text-[10.5px] font-semibold text-slate-200 hover:bg-white/[0.07] cursor-pointer whitespace-nowrap"
                      >
                        <Keyboard className="w-3.5 h-3.5 text-slate-300" />
                        단축키 설정
                      </button>
                    </div>
                  </div>
                </section>
              </>
            ) : (
              <div className="py-8 text-center text-[11px] text-slate-500">
                연결된 차트 메뉴가 없습니다.
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Existing AI Prompt Panel */}
        {currentTab === 'ai' && (
          <>
        {/* Submission Data Selector (Category + Scope + Set Picker) */}
        <div className="px-3 pt-2.5 pb-2.5 border-b border-white/[0.07] space-y-2">
          {/* Category tabs */}
          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-[#06090f] p-0.5 border border-white/[0.08]">
            {CAT_TABS.map((t) => {
              const active = cat === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectCat(t.id)}
                  className={`rounded-md py-1 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white/[0.12] text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Scope selector (최근 100 / 최근 200 / 최근 300 / 전체) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] text-slate-400 px-0.5">
              <span className="font-semibold text-slate-300">제출할 자료</span>
              <span className="font-mono-num text-[9.5px] text-slate-400 truncate max-w-[175px]">
                {payload?.scopeLabel || `전체 (${totalInCat}건)`}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-0.5 rounded-lg bg-[#06090f] p-0.5 border border-white/[0.08]">
              {scopeButtonList.map((opt) => {
                const active = scopeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScopeMode(opt.id)}
                    className={`rounded-md py-1 text-[9.5px] font-semibold whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#38bdf8]/22 text-[#e0f2fe] border border-[#38bdf8]/45'
                        : 'border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 100-trade statistical threshold indicator */}
          {meetsMinSample ? (
            <div className="flex items-center justify-between rounded-md border border-emerald-400/30 bg-emerald-500/[0.08] px-2 py-1 text-[9.5px] text-emerald-200">
              <span className="font-semibold">통계 기준 충족 (100건+)</span>
              <span className="font-mono-num font-bold text-emerald-300">
                {selectedCount}건 %계산
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/[0.08] px-2 py-1 text-[9.5px] text-amber-200">
              <span className="truncate">
                최소 100건 권장 ({selectedCount}/100건)
              </span>
              {cat !== 'all' && counts.all >= MIN_STAT_TRADES && (
                <button
                  type="button"
                  onClick={() => {
                    setCat('all');
                    setScopeMode('recent100');
                  }}
                  className="shrink-0 rounded border border-amber-300/45 bg-amber-400/15 hover:bg-amber-400/25 px-1.5 py-0.5 text-[9px] font-semibold text-amber-100 cursor-pointer whitespace-nowrap"
                >
                  전체({counts.all}건)로
                </button>
              )}
            </div>
          )}

          {/* Density toggle + live character count indicator */}
          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <div className="inline-flex rounded-md border border-white/[0.08] bg-[#06090f] p-0.5">
              <button
                type="button"
                title="개별 매매 표 없이 질문에 맞춘 손절률·익절률·수익률·분포·시뮬레이션 통합 퍼센티지만 간결하게 제출합니다"
                onClick={() => setDensity('digest')}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold whitespace-nowrap cursor-pointer ${
                  density === 'digest'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                통합 %
              </button>
              <button
                type="button"
                title="통합 % + 10건 흐름 + 최근·최고·최악 대표 거래 최대 10건을 함께 제출합니다"
                onClick={() => setDensity('compact')}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold whitespace-nowrap cursor-pointer ${
                  density === 'compact'
                    ? 'bg-[#38bdf8]/20 text-[#e0f2fe] border border-[#38bdf8]/45'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                +표본
              </button>
              <button
                type="button"
                title="선택한 범위의 모든 개별 거래 표를 포함합니다 (3,800자 초과 시 자동 분할 복사)"
                onClick={() => setDensity('full')}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold whitespace-nowrap cursor-pointer ${
                  density === 'full'
                    ? 'bg-white/[0.12] text-white border border-white/[0.18]'
                    : 'border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                +전건
              </button>
            </div>
            <span
              className={`font-mono-num text-[9.5px] font-semibold whitespace-nowrap ${
                sampleEst.chars <= MAX_SINGLE_CHAT_CHARS
                  ? 'text-emerald-300/90'
                  : 'text-amber-300/90'
              }`}
              title={`예상 길이 약 ${sampleEst.chars.toLocaleString()}자 (3,800자 초과 시 자동 분할 복사 가능)`}
            >
              ~{(sampleEst.chars / 1000).toFixed(1)}천자
              {sampleEst.chunks > 1 ? ` · ${sampleEst.chunks}분할` : ' · 1회 OK'}
            </span>
          </div>

          {eb && eb.total > 0 ? (
            <div className="grid grid-cols-4 divide-x divide-white/[0.08] py-0.5 text-center font-mono-num">
              <div title={`반익절 ${eb.halfTotal}/${eb.total}건 (익절 ${eb.halfWin} · 반본 ${eb.halfBe} · 손절 ${eb.halfLoss}${eb.halfOther ? ` · 기타 ${eb.halfOther}` : ''})`}>
                <div className="text-[9px] font-sans text-slate-500">반익률</div>
                <div className="text-[11px] font-bold text-[#38bdf8] mt-0.5">
                  {((eb.halfTotal / eb.total) * 100).toFixed(1)}%
                </div>
              </div>
              <div title={`AI 복사 기준 동일: 전량익절 ${eb.fullTp} + 반익익절 ${eb.halfWin} + 반익반본 ${eb.halfBe} = ${eb.fullTp + eb.halfWin + eb.halfBe}/${eb.total}건`}>
                <div className="text-[9px] font-sans text-slate-500">익절률</div>
                <div className="text-[11px] font-bold text-[#00e68a] mt-0.5">
                  {(((eb.fullTp + eb.halfWin + eb.halfBe) / eb.total) * 100).toFixed(1)}%
                </div>
              </div>
              <div title={`AI 복사 기준 동일: 전량손절 ${eb.fullSl} + 반익손절 ${eb.halfLoss} = ${eb.fullSl + eb.halfLoss}/${eb.total}건`}>
                <div className="text-[9px] font-sans text-slate-500">손절률</div>
                <div className="text-[11px] font-bold text-[#ff3855] mt-0.5">
                  {(((eb.fullSl + eb.halfLoss) / eb.total) * 100).toFixed(1)}%
                </div>
              </div>
              <div title={`강제청산 ${eb.liq}/${eb.total}건`}>
                <div className="text-[9px] font-sans text-slate-500">청산률</div>
                <div className="text-[11px] font-bold text-[#f0b44c] mt-0.5">
                  {((eb.liq / eb.total) * 100).toFixed(1)}%
                </div>
              </div>
            </div>
          ) : (
            <div className="text-[10px] text-slate-500 px-0.5">
              선택한 범위에 저장된 내역이 없습니다
            </div>
          )}

          {/* 10-Round Set Tracker — clean matte row */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-semibold text-slate-200 whitespace-nowrap">
                  랜덤 10판 세트
                </span>
                <span className="inline-flex items-center gap-0.5">
                  {rpsStats.curDots.map((d, idx) => (
                    <span
                      key={idx}
                      className={`inline-block h-1.5 w-1.5 rounded-full ${
                        d === 'win'
                          ? 'bg-[#00e68a]'
                          : d === 'loss'
                            ? 'bg-[#ff3855]'
                            : d === 'flat'
                              ? 'bg-slate-400/75'
                              : 'bg-white/[0.15]'
                      }`}
                    />
                  ))}
                </span>
              </div>
              <div className="font-mono-num text-[9.5px] text-slate-400 whitespace-nowrap">
                {rpsStats.mw}승 {rpsStats.ml}패 · 누적 {counts[rpsMode]}건
              </div>
            </div>
            {onOpenLatestRps && rpsStats.completed > 0 && (
              <button
                type="button"
                onClick={() => onOpenLatestRps(rpsMode)}
                className="shrink-0 rounded-md border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.09] px-2 py-1 text-[9.5px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
              >
                결과
              </button>
            )}
          </div>
        </div>

        {/* Streamlined 7 Core Questions Header */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
          <span className="text-[10.5px] font-bold text-slate-200">
            실력 향상 핵심 질문 7선
          </span>
          <span className="text-[9px] text-slate-500">
            % 통계 맞춤
          </span>
        </div>

        {/* Prompt List — calm flat rows, crisp hairline */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-1 space-y-1.5">
          {AI_PROMPT_TOPICS.map((topic) => {
            const isCopied = copiedId === topic.id;
            return (
              <div key={topic.id} className="flex items-stretch gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopy(topic.id, topic.title)}
                  className={`group flex-1 min-w-0 rounded-lg border px-2.5 py-2 text-left cursor-pointer ${
                    isCopied
                      ? 'border-[#00e68a]/55 bg-[#00e68a]/12 text-emerald-50'
                      : 'border-white/[0.08] bg-white/[0.025] hover:border-white/[0.18] hover:bg-white/[0.055] text-[#eef2f7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold tracking-[-0.01em] truncate">
                      {topic.title}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[9.5px] font-medium shrink-0 whitespace-nowrap ${
                        isCopied ? 'text-[#00e68a]' : 'text-slate-500 group-hover:text-slate-300'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3" />
                          복사됨
                        </>
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[9.5px] leading-snug text-slate-400">
                    {topic.shortDesc}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTopic(topic.id)}
                  title={`${topic.title} 내용 미리보기`}
                  className="inline-flex w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.02] text-slate-500 hover:border-white/[0.18] hover:bg-white/[0.06] hover:text-slate-200 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {/* Optional custom memo */}
          <div className="pt-1.5 pb-1">
            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className={`w-full inline-flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[10px] font-medium cursor-pointer ${
                userNote.trim()
                  ? 'border-[#f0b44c]/40 bg-[#f0b44c]/10 text-[#fde68a]'
                  : 'border-white/[0.07] bg-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <MessageSquarePlus className="w-3 h-3 shrink-0" />
                {userNote.trim() ? '고민 메모 반영 중' : '고민 한 줄 추가 (선택)'}
              </span>
              <span className="text-[9px] text-slate-500">{noteOpen ? '닫기' : '열기'}</span>
            </button>
            {noteOpen && (
              <div className="mt-1.5 space-y-1">
                <textarea
                  value={userNote}
                  onChange={(e) => setUserNote(e.target.value)}
                  rows={2}
                  placeholder="예: 박스권 휩쏘에 자주 털림, 손절 후 바로 재진입함"
                  className="w-full resize-none rounded-lg border border-white/[0.12] bg-[#06090f] px-2.5 py-1.5 text-[10px] leading-snug text-zinc-100 placeholder:text-slate-500 outline-none focus:border-[#38bdf8]/60 select-text"
                />
                {userNote && (
                  <button
                    type="button"
                    onClick={() => setUserNote('')}
                    className="text-[9.5px] text-slate-500 hover:text-[#ff3855] cursor-pointer"
                  >
                    메모 비우기
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Inline split-send helper bar when last copied prompt > 3,800 chars */}
        {splitState && splitState.chunks.length > 1 && (
          <div className="border-t border-amber-400/25 bg-amber-500/[0.06] px-3 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-amber-200 truncate">
                글자 제한 시 순서대로 복사 ({splitState.chunks.length}분할)
              </span>
              <button
                type="button"
                onClick={() => setSplitState(null)}
                aria-label="분할 복사 닫기"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {splitState.chunks.map((chunk) => {
                const done = !!splitState.copiedMask[chunk.index];
                return (
                  <button
                    key={chunk.index}
                    type="button"
                    onClick={() => void handleCopyChunk(chunk, splitState.title)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono-num text-[9.5px] font-semibold cursor-pointer ${
                      done
                        ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-200'
                        : 'border-amber-400/35 bg-[#090d14] text-amber-100 hover:bg-amber-500/15'
                    }`}
                  >
                    {done && <Check className="w-2.5 h-2.5" />}
                    {chunk.index}/{chunk.total}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer controls */}
        <div className="border-t border-white/[0.08] px-3 py-2.5 space-y-2 bg-[#070a10]">
          <div className="flex items-center justify-between gap-2 text-[9.5px]">
            <span className="text-slate-500 font-medium shrink-0">답변 톤</span>
            <div className="inline-flex rounded-md border border-white/[0.08] bg-[#0b0f17] p-0.5">
              {TONE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.desc}
                  onClick={() => setTone(opt.id)}
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold whitespace-nowrap cursor-pointer ${
                    tone === opt.id
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {onOpenReport && !wingActions && (
            <button
              type="button"
              onClick={onOpenReport}
              className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/[0.22] text-[10.5px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              보고서 파일 저장
            </button>
          )}
        </div>
          </>
        )}
      </aside>

      {/* Preview Modal */}
      {previewTopic && previewData && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center modal-backdrop-obsidian p-4"
          onClick={() => setPreviewTopic(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="AI 질문 미리보기"
            className="flex max-h-[82vh] w-full max-w-2xl flex-col rounded-xl border border-white/[0.12] bg-[#0b0f17] modal-card-obsidian overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[#eef2f7]">
                  {AI_PROMPT_TOPICS.find((t) => t.id === normalizeAiTopicId(previewTopic))?.title}
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-400 font-mono-num">
                  {getCategoryLabel(cat)} · {previewData.payload.scopeLabel || `${previewData.count}건`} ·{' '}
                  {density === 'digest'
                    ? `통합 % (${previewData.count}건 계산)`
                    : density === 'compact'
                      ? `표본 포함 (${previewData.includedCount}/${previewData.count}건)`
                      : `전건 표 (${previewData.includedCount}/${previewData.count}건)`}{' '}
                  · {previewData.text.length.toLocaleString()}자 ·{' '}
                  {TONE_OPTIONS.find((o) => o.id === tone)?.label}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const label =
                      AI_PROMPT_TOPICS.find((t) => t.id === normalizeAiTopicId(previewTopic))?.title ||
                      'AI 질문';
                    if (previewChunkIdx > 0 && previewChunks[previewChunkIdx - 1]) {
                      void handleCopyChunk(previewChunks[previewChunkIdx - 1], label);
                    } else {
                      void handleCopy(previewTopic, label);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#38bdf8]/45 bg-[#38bdf8]/15 hover:bg-[#38bdf8]/25 text-[11px] font-semibold text-[#e0f2fe] cursor-pointer whitespace-nowrap"
                >
                  {copiedId === previewTopic ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      복사됨
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {previewChunkIdx > 0
                        ? `파트 ${previewChunkIdx}/${previewChunks.length} 복사`
                        : '전체 복사'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTopic(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {previewChunks.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.08] bg-[#080c13] px-4 py-2">
                <span className="text-[10px] font-semibold text-amber-300 mr-1">
                  3,800자 분할 ({previewChunks.length}파트):
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewChunkIdx(0)}
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                    previewChunkIdx === 0
                      ? 'border-[#38bdf8]/55 bg-[#38bdf8]/18 text-[#e0f2fe]'
                      : 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:text-white'
                  }`}
                >
                  전체 ({previewData.text.length.toLocaleString()}자)
                </button>
                {previewChunks.map((chunk) => {
                  const active = previewChunkIdx === chunk.index;
                  const label =
                    AI_PROMPT_TOPICS.find((t) => t.id === normalizeAiTopicId(previewTopic))?.title || 'AI 질문';
                  return (
                    <button
                      key={chunk.index}
                      type="button"
                      onClick={() => {
                        setPreviewChunkIdx(chunk.index);
                        void handleCopyChunk(chunk, label);
                      }}
                      className={`rounded-md border px-2 py-1 font-mono-num text-[10px] font-semibold cursor-pointer ${
                        active
                          ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                          : 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:text-white'
                      }`}
                    >
                      {chunk.index}/{chunk.total} 복사 ({chunk.charCount.toLocaleString()}자)
                    </button>
                  );
                })}
              </div>
            )}
            <textarea
              readOnly
              value={
                previewChunkIdx > 0 && previewChunks[previewChunkIdx - 1]
                  ? previewChunks[previewChunkIdx - 1].text
                  : previewData.text
              }
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-h-[340px] w-full resize-none bg-[#06090f] p-4 font-mono-num text-[11px] leading-relaxed text-slate-200 outline-none select-text"
            />
          </div>
        </div>
      )}
    </>
  );
}
