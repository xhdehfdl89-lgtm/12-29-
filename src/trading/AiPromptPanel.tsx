import {type ReactNode, useEffect, useMemo, useState} from 'react';
import {
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileDown,
  Keyboard,
  List,
  LocateFixed,
  MessageSquarePlus,
  Music,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Trophy,
  Volume2,
  VolumeX,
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
import {
  BGM_SYNC_EVENT,
  getBgmVolume,
  isBgmMuted,
  setBgmMuted,
  setBgmVolume,
  toggleBgmMuted,
  unlockBgmOnGesture,
} from './gameBgm';
import {
  getSfxVolume,
  isSfxMuted,
  setSfxMuted,
  setSfxVolume,
  toggleSfxMuted,
} from './gameSounds';

export type DataScopeMode = 'recent100' | 'recent200' | 'recent300' | 'all';
export type RightWingTab = 'trades' | 'level' | 'menu' | 'ai';

export interface WingSymbolOption {
  sym: string;
  label: string;
  title?: string;
  gold?: boolean;
}

export interface WingAutoRaiseSlState {
  enabled: boolean;
  unit: 'roe' | '1x';
  triggerPct: number;
  lockPct: number;
}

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
  // Relocated chart header controls
  modeTf?: '1h' | '4h' | '1d';
  onSwitchModeTf?: (tf: '1h' | '4h' | '1d') => void;
  symLock?: string;
  symOptions?: WingSymbolOption[];
  onSelectSymLock?: (sym: string) => void;
  gameTfMix?: boolean;
  onToggleGameTfMix?: () => void;
  autoLock5m?: boolean;
  inLockWindow?: boolean;
  onToggleAutoLock5m?: () => void;
  onQuickLock5m?: (tf: '1h' | '4h') => void;
  isGameMode?: boolean;
  isReviewMode?: boolean;
  trailEnabled?: boolean;
  onSetTrailEnabled?: (enabled: boolean) => void;
  trailPresetLabel?: string;
  trailSummary?: string;
  hasNextSetTrail?: boolean;
  nextSetTrailLabel?: string;
  onOpenTrailModal?: () => void;
  autoRaiseSl?: WingAutoRaiseSlState;
  onUpdateAutoRaiseSl?: (patch: Partial<WingAutoRaiseSlState>) => void;
  spaceStep?: number;
  onChangeSpaceStep?: (n: number) => void;
  liveLev?: number;
  onChangeLiveLev?: (lev: number) => boolean | void;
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
  tradesContent?: ReactNode;
  tradesCountLabel?: string;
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
      // fall through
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

/** Material 3 Dark Expressive Switch */
function M3Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e4e4e7]/70 ${
        checked ? 'bg-[#e4e4e7]' : 'bg-[#26262b]'
      }`}
    >
      <span
        className={`pointer-events-none block rounded-full transition-transform duration-150 ease-out ${
          checked
            ? 'h-[18px] w-[18px] translate-x-[21px] bg-[#09090b]'
            : 'h-[14px] w-[14px] translate-x-[5px] bg-[#8a8a93]'
        }`}
      />
    </button>
  );
}

/** Clean M3 section title (quiet unboxed label) */
function SectionLabel({
  children,
  trailing,
}: {
  children: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-1 pb-2 pt-0.5">
      <h3 className="text-[11.5px] font-semibold tracking-[0.01em] text-[#e4e4e7]">
        {children}
      </h3>
      {trailing}
    </div>
  );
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
  tradesContent,
  tradesCountLabel,
}: AiPromptPanelProps) {
  const [internalTab, setInternalTab] = useState<RightWingTab>('menu');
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

  // Audio state synced with global BGM & SFX stores
  const [bgmMuted, setBgmMutedState] = useState(() => isBgmMuted());
  const [bgmVol, setBgmVol] = useState(() => Math.round(getBgmVolume() * 100));
  const [sfxMuted, setSfxMutedState] = useState(() => isSfxMuted());
  const [sfxVol, setSfxVol] = useState(() => Math.round(getSfxVolume() * 100));

  useEffect(() => {
    const syncBgm = () => {
      setBgmMutedState(isBgmMuted());
      setBgmVol(Math.round(getBgmVolume() * 100));
    };
    window.addEventListener(BGM_SYNC_EVENT, syncBgm);
    return () => window.removeEventListener(BGM_SYNC_EVENT, syncBgm);
  }, []);

  const [cat, setCat] = useState<ExportCategory>('all');
  const [tone, setTone] = useState<AiPromptTone>('action');
  const [density, setDensity] = useState<AiPromptDensity>('digest');
  const [scopeMode, setScopeMode] = useState<DataScopeMode>('recent100');
  const [noteOpen, setNoteOpen] = useState(false);
  const [userNote, setUserNote] = useState('');
  const [copiedId, setCopiedId] = useState<AiPromptTopicId | null>(null);
  const [previewTopic, setPreviewTopic] = useState<AiPromptTopicId | null>(null);
  const [previewChunkIdx, setPreviewChunkIdx] = useState<number>(0);
  const [levInput, setLevInput] = useState<string>(() => String(wingActions?.liveLev || 10));

  useEffect(() => {
    if (wingActions?.liveLev != null) {
      setLevInput(String(wingActions.liveLev));
    }
  }, [wingActions?.liveLev]);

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
    {id: 'recent100', label: '100'},
    {id: 'recent200', label: '200'},
    {id: 'recent300', label: '300'},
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
        className="flex h-full w-[336px] shrink-0 flex-col border-l border-white/[0.08] bg-[#09090b] text-[#e4e4e7] select-none"
      >
        {/* Google Material 3 Clean Header */}
        <div className="flex h-[52px] shrink-0 items-center justify-between px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {currentTab === 'level' && <RankCrest emblem={activeEmblem} size={24} />}
            <div className="min-w-0">
              <div className="flex items-center gap-2 leading-tight">
                <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#f4f4f5] whitespace-nowrap truncate">
                  {currentTab === 'trades'
                    ? '매매 목록'
                    : currentTab === 'level'
                      ? '계급장 · 레벨'
                      : currentTab === 'menu'
                        ? '메뉴 · 설정'
                        : 'AI 질문'}
                </h2>
                {currentTab === 'trades' && tradesCountLabel && (
                  <span className="font-mono-num text-[11px] font-medium text-[#8a8a93]">
                    {tradesCountLabel}
                  </span>
                )}
                {currentTab === 'ai' && (
                  <span
                    className="font-mono-num text-[11px] font-medium text-[#e4e4e7]"
                    title={`전체 ${totalInCat}건 중 ${selectedCount}건 제출`}
                  >
                    {selectedCount}건
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-mono-num text-[#8a8a93] whitespace-nowrap">
                <span style={{color: activeEmblem.accentSoft}} className="font-semibold">
                  {activeEmblem.shortName}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeRankTrack.lp}
                  {activeLpInfo.targetLp ? `/${activeLpInfo.targetLp}` : ''} LP
                </span>
                <span aria-hidden="true">·</span>
                <span>Lv.{activeRankLv}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="패널 닫기"
            aria-label="통합 패널 닫기"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#8a8a93] hover:bg-white/[0.08] hover:text-[#f4f4f5] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Google Material 3 Bottom-Indicator Navigation Tabs */}
        <div
          role="tablist"
          aria-label="통합 패널 탭"
          className="grid shrink-0 grid-cols-4 border-b border-white/[0.08] px-2"
        >
          {(
            [
              {id: 'trades' as RightWingTab, label: '목록', Icon: List},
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
                className={`relative flex h-11 flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#e4e4e7]/60 ${
                  active ? 'text-[#e4e4e7]' : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                }`}
              >
                <Icon className="w-[15px] h-[15px] shrink-0" />
                <span className={active ? 'font-semibold' : ''}>{label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-1/2 h-[2.5px] w-10 -translate-x-1/2 rounded-t-full bg-[#e4e4e7]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 0: Unified Trade List */}
        {currentTab === 'trades' && (
          <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#09090b]">
            {tradesContent ?? (
              <div className="py-12 text-center text-[12px] text-[#8a8a93]">
                연결된 매매 목록이 없습니다.
              </div>
            )}
          </div>
        )}

        {/* Tab 1: Level & Crest Showcase */}
        {currentTab === 'level' && (
          <RankShowcaseTab
            focusMode={currentLevelMode}
            onFocusModeChange={setCurrentLevelMode}
            gameLev={ctx.gameLev || 5}
            onStartGame={wingActions?.onStartGame}
            onNotify={onCopied}
          />
        )}

        {/* Tab 2: Google Settings-Style Menu */}
        {currentTab === 'menu' && (
          <div className="flex flex-1 min-h-0 flex-col overflow-y-auto px-4 py-4 space-y-5">
            {wingActions ? (
              <>
                {/* Primary Play Action Pair */}
                <section>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={wingActions.onStartGame}
                      aria-pressed={wingActions.activePlayMode === 'game'}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        wingActions.activePlayMode === 'game'
                          ? 'bg-[#e4e4e7] text-[#09090b]'
                          : 'bg-[#1a1a1e] text-[#e4e4e7] hover:bg-[#2a3140]'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      랜덤 게임 (Q)
                    </button>
                    <button
                      type="button"
                      onClick={wingActions.onStartFailReview}
                      aria-pressed={wingActions.activePlayMode === 'failReview'}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        wingActions.activePlayMode === 'failReview'
                          ? 'bg-[#f5c451] text-[#3c2d00]'
                          : 'bg-[#1a1a1e] text-[#e4e4e7] hover:bg-[#2a3140]'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      복습 (R)
                      {wingActions.failedCount > 0 && (
                        <span className="font-mono-num text-[11px] opacity-80">
                          {wingActions.failedCount}
                        </span>
                      )}
                    </button>
                  </div>
                </section>

                {/* Audio Mixer Sheet (BGM + SFX) */}
                <section>
                  <SectionLabel>사운드</SectionLabel>
                  <div className="rounded-2xl bg-[#0f0f12] divide-y divide-white/[0.06]">
                    <div className="px-3.5 py-3 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Music
                            className={`w-4 h-4 shrink-0 ${bgmMuted ? 'text-[#666670]' : 'text-[#e4e4e7]'}`}
                          />
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium text-[#e4e4e7]">
                              배경음악 (BGM)
                            </div>
                            <div className="text-[10.5px] text-[#8a8a93]">
                              게임 진행 중 자동 재생 · {bgmMuted ? '음소거' : `${bgmVol}%`}
                            </div>
                          </div>
                        </div>
                        <M3Switch
                          checked={!bgmMuted}
                          label="배경음악 켜기/끄기"
                          onChange={() => {
                            const next = toggleBgmMuted();
                            setBgmMutedState(next);
                            if (!next) unlockBgmOnGesture();
                          }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={bgmMuted ? 0 : bgmVol}
                        aria-label="배경음악 볼륨"
                        onChange={(ev) => {
                          const v = Number(ev.target.value);
                          setBgmVol(v);
                          setBgmVolume(v / 100);
                          if (v > 0 && bgmMuted) {
                            setBgmMuted(false);
                            setBgmMutedState(false);
                          }
                          unlockBgmOnGesture();
                        }}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#26262b] accent-[#e4e4e7]"
                      />
                    </div>

                    <div className="px-3.5 py-3 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {sfxMuted ? (
                            <VolumeX className="w-4 h-4 shrink-0 text-[#666670]" />
                          ) : (
                            <Volume2 className="w-4 h-4 shrink-0 text-[#e4e4e7]" />
                          )}
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-medium text-[#e4e4e7]">
                              효과음 (SFX)
                            </div>
                            <div className="text-[10.5px] text-[#8a8a93]">
                              체결 · LP 변화 알림음 · {sfxMuted ? '음소거' : `${sfxVol}%`}
                            </div>
                          </div>
                        </div>
                        <M3Switch
                          checked={!sfxMuted}
                          label="효과음 켜기/끄기"
                          onChange={() => {
                            const next = toggleSfxMuted();
                            setSfxMutedState(next);
                          }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={sfxMuted ? 0 : sfxVol}
                        aria-label="효과음 볼륨"
                        onChange={(ev) => {
                          const v = Number(ev.target.value);
                          setSfxVol(v);
                          setSfxVolume(v / 100);
                          if (v > 0 && sfxMuted) {
                            setSfxMuted(false);
                            setSfxMutedState(false);
                          }
                        }}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#26262b] accent-[#e4e4e7]"
                      />
                    </div>
                  </div>
                </section>

                {/* Timeframe & Symbol Sheet */}
                <section>
                  <SectionLabel
                    trailing={
                      wingActions.symLock ? (
                        <span className="font-mono-num text-[10.5px] text-[#8a8a93]">
                          {wingActions.symLock === 'ALL'
                            ? '전체 종목'
                            : `${wingActions.symLock.replace('USDT', '')} 고정`}
                        </span>
                      ) : null
                    }
                  >
                    차트 · 종목 설정
                  </SectionLabel>
                  <div className="rounded-2xl bg-[#0f0f12] divide-y divide-white/[0.06]">
                    {wingActions.onSwitchModeTf && (
                      <div className="p-3.5 space-y-2">
                        <div className="text-[12px] font-medium text-[#e4e4e7]">시간봉 모드</div>
                        <div className="grid grid-cols-3 gap-1 rounded-full bg-[#09090b] p-1">
                          {(
                            [
                              {id: '1h', label: '1시간봉'},
                              {id: '4h', label: '4시간봉'},
                              {id: '1d', label: '일봉'},
                            ] as const
                          ).map((tf) => {
                            const active = wingActions.modeTf === tf.id;
                            return (
                              <button
                                key={tf.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => wingActions.onSwitchModeTf?.(tf.id)}
                                className={`h-8 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors duration-150 ${
                                  active
                                    ? 'bg-[#2a384e] text-[#c2e7ff]'
                                    : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                                }`}
                              >
                                {tf.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {wingActions.symOptions && wingActions.onSelectSymLock && (
                      <div className="p-3.5 space-y-2">
                        <div className="text-[12px] font-medium text-[#e4e4e7]">종목 고정</div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {wingActions.symOptions.map((opt) => {
                            const active = wingActions.symLock === opt.sym;
                            return (
                              <button
                                key={opt.sym}
                                type="button"
                                aria-pressed={active}
                                title={opt.title}
                                onClick={() => wingActions.onSelectSymLock?.(opt.sym)}
                                className={`h-8 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                                  active
                                    ? opt.gold
                                      ? 'bg-[#4f3d14] text-[#f5c451]'
                                      : 'bg-[#2a384e] text-[#c2e7ff]'
                                    : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a] hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {wingActions.onToggleGameTfMix && (
                      <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[#e4e4e7]">
                            시간봉 다양화
                          </div>
                          <div className="text-[10.5px] text-[#8a8a93]">
                            {wingActions.gameTfMix ? '15m~1d 매 판 섞기' : '선택 시간봉 고정'}
                          </div>
                        </div>
                        <M3Switch
                          checked={!!wingActions.gameTfMix}
                          label="랜덤게임 시간봉 다양화"
                          onChange={wingActions.onToggleGameTfMix}
                        />
                      </div>
                    )}

                    {(wingActions.onToggleAutoLock5m || wingActions.onQuickLock5m) && (
                      <div className="px-3.5 py-3 space-y-2.5">
                        {wingActions.onToggleAutoLock5m && (
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium text-[#e4e4e7]">
                                마감 5분전 자동고정
                              </div>
                              <div className="text-[10.5px] text-[#8a8a93]">
                                캔들 마감 직전 최신 차트로 복귀
                              </div>
                            </div>
                            <M3Switch
                              checked={!!wingActions.autoLock5m}
                              label="마감 5분전 자동고정"
                              onChange={wingActions.onToggleAutoLock5m}
                            />
                          </div>
                        )}
                        {wingActions.onQuickLock5m && (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => wingActions.onQuickLock5m?.('1h')}
                              aria-pressed={wingActions.autoLock5m && wingActions.modeTf === '1h'}
                              className={`h-8 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                                wingActions.autoLock5m && wingActions.modeTf === '1h'
                                  ? wingActions.inLockWindow
                                    ? 'bg-[#4f3d14] text-[#f5c451]'
                                    : 'bg-[#2a384e] text-[#c2e7ff]'
                                  : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a]'
                              }`}
                            >
                              1시간 마감5분전
                            </button>
                            <button
                              type="button"
                              onClick={() => wingActions.onQuickLock5m?.('4h')}
                              aria-pressed={wingActions.autoLock5m && wingActions.modeTf === '4h'}
                              className={`h-8 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                                wingActions.autoLock5m && wingActions.modeTf === '4h'
                                  ? wingActions.inLockWindow
                                    ? 'bg-[#4f3d14] text-[#f5c451]'
                                    : 'bg-[#2a384e] text-[#c2e7ff]'
                                  : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a]'
                              }`}
                            >
                              4시간 마감5분전
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </section>

                {/* Trade Execution Sheet */}
                <section>
                  <SectionLabel>진입 · 진행</SectionLabel>
                  <div className="rounded-2xl bg-[#0f0f12] divide-y divide-white/[0.06]">
                    {wingActions.isGameMode && wingActions.onSetTrailEnabled && (
                      <div className="p-3.5 space-y-2.5">
                        <div className="grid grid-cols-2 gap-1 rounded-full bg-[#09090b] p-1">
                          <button
                            type="button"
                            aria-pressed={!!wingActions.trailEnabled}
                            onClick={() => wingActions.onSetTrailEnabled?.(true)}
                            className={`h-8 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                              wingActions.trailEnabled
                                ? 'bg-[#2a384e] text-[#c2e7ff]'
                                : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                            }`}
                          >
                            트레일링
                          </button>
                          <button
                            type="button"
                            aria-pressed={!wingActions.trailEnabled}
                            onClick={() => wingActions.onSetTrailEnabled?.(false)}
                            className={`h-8 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                              !wingActions.trailEnabled
                                ? 'bg-[#2a384e] text-[#c2e7ff]'
                                : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                            }`}
                          >
                            수동
                          </button>
                        </div>

                        {wingActions.trailEnabled && wingActions.onOpenTrailModal && (
                          <button
                            type="button"
                            onClick={wingActions.onOpenTrailModal}
                            className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#1a1a1e] px-3 py-2.5 text-left hover:bg-[#272e3a] transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-[12px] font-semibold text-[#e4e4e7] truncate">
                                {wingActions.trailPresetLabel || '직접 설정'}
                              </div>
                              <div className="font-mono-num text-[10.5px] text-[#8a8a93] truncate">
                                {wingActions.trailSummary}
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 shrink-0 text-[#8a8a93]" />
                          </button>
                        )}
                      </div>
                    )}

                    {wingActions.isGameMode &&
                      !wingActions.trailEnabled &&
                      wingActions.autoRaiseSl &&
                      wingActions.onUpdateAutoRaiseSl && (
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[12.5px] font-medium text-[#e4e4e7]">
                              SL 자동 올림
                            </span>
                            <M3Switch
                              checked={wingActions.autoRaiseSl.enabled}
                              label="SL 자동 올림"
                              onChange={() =>
                                wingActions.onUpdateAutoRaiseSl?.({
                                  enabled: !wingActions.autoRaiseSl?.enabled,
                                })
                              }
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {[
                              {t: 1, l: 1, lbl: '+1% → SL+1%'},
                              {t: 2, l: 0, lbl: '+2% → 본전'},
                              {t: 3, l: 1, lbl: '+3% → SL+1%'},
                              {t: 5, l: 2, lbl: '+5% → SL+2%'},
                            ].map((pr) => (
                              <button
                                key={pr.lbl}
                                type="button"
                                onClick={() =>
                                  wingActions.onUpdateAutoRaiseSl?.({
                                    enabled: true,
                                    triggerPct: pr.t,
                                    lockPct: pr.l,
                                  })
                                }
                                className={`h-8 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-colors ${
                                  wingActions.autoRaiseSl?.triggerPct === pr.t &&
                                  wingActions.autoRaiseSl?.lockPct === pr.l
                                    ? 'bg-[#2a384e] text-[#c2e7ff]'
                                    : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a]'
                                }`}
                              >
                                {pr.lbl}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block">
                              <span className="text-[10px] text-[#8a8a93]">도달 (%)</span>
                              <input
                                type="number"
                                step="0.1"
                                min="0.1"
                                max="100"
                                value={wingActions.autoRaiseSl.triggerPct}
                                onChange={(ev) => {
                                  const v = Math.max(0.1, Math.min(100, Number(ev.target.value) || 1));
                                  wingActions.onUpdateAutoRaiseSl?.({triggerPct: v});
                                }}
                                className="mt-1 h-8 w-full rounded-lg bg-[#09090b] px-2.5 font-mono-num text-[11.5px] text-[#f4f4f5] outline-none focus:ring-2 focus:ring-[#e4e4e7]/60"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[10px] text-[#8a8a93]">SL 이동 (%)</span>
                              <input
                                type="number"
                                step="0.1"
                                min="-20"
                                max="100"
                                value={wingActions.autoRaiseSl.lockPct}
                                onChange={(ev) => {
                                  const v = Math.max(-20, Math.min(100, Number(ev.target.value) || 0));
                                  wingActions.onUpdateAutoRaiseSl?.({lockPct: v});
                                }}
                                className="mt-1 h-8 w-full rounded-lg bg-[#09090b] px-2.5 font-mono-num text-[11.5px] text-[#f4f4f5] outline-none focus:ring-2 focus:ring-[#e4e4e7]/60"
                              />
                            </label>
                          </div>
                        </div>
                      )}

                    {wingActions.onChangeSpaceStep &&
                      (!wingActions.isGameMode || !wingActions.trailEnabled) && (
                        <div className="p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-[12px]">
                            <span className="font-medium text-[#e4e4e7]">Space 진행 봉 수</span>
                            <span className="font-mono-num font-semibold text-[#e4e4e7]">
                              {wingActions.spaceStep || 1}봉씩
                            </span>
                          </div>
                          <div className="grid grid-cols-5 gap-1">
                            {[1, 3, 5, 10, 20].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => wingActions.onChangeSpaceStep?.(n)}
                                className={`h-8 rounded-lg font-mono-num text-[11px] font-semibold cursor-pointer transition-colors ${
                                  wingActions.spaceStep === n
                                    ? 'bg-[#2a384e] text-[#c2e7ff]'
                                    : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a]'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                    {!wingActions.isGameMode &&
                      !wingActions.isReviewMode &&
                      wingActions.onChangeLiveLev && (
                        <div className="p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-[12px]">
                            <span className="font-medium text-[#e4e4e7]">지정가 예약 배율</span>
                            <span className="font-mono-num font-semibold text-[#e4e4e7]">
                              {wingActions.liveLev || 10}x
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {[1, 3, 5, 10, 15, 20, 30, 50, 75, 100, 125].map((lv) => (
                              <button
                                key={lv}
                                type="button"
                                onClick={() => wingActions.onChangeLiveLev?.(lv)}
                                className={`h-7 rounded-lg font-mono-num text-[11px] font-semibold cursor-pointer transition-colors ${
                                  wingActions.liveLev === lv
                                    ? 'bg-[#2a384e] text-[#c2e7ff]'
                                    : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a]'
                                }`}
                              >
                                {lv}x
                              </button>
                            ))}
                          </div>
                          <form
                            onSubmit={(ev) => {
                              ev.preventDefault();
                              wingActions.onChangeLiveLev?.(Number(levInput));
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="number"
                              min={1}
                              max={125}
                              step={1}
                              value={levInput}
                              onChange={(ev) => setLevInput(ev.target.value)}
                              placeholder="1~125"
                              className="h-8 w-full rounded-lg bg-[#09090b] px-2.5 font-mono-num text-[11.5px] text-[#f4f4f5] outline-none focus:ring-2 focus:ring-[#e4e4e7]/60"
                            />
                            <button
                              type="submit"
                              className="h-8 shrink-0 rounded-full bg-[#2a384e] px-3.5 text-[11px] font-semibold text-[#c2e7ff] hover:bg-[#354661] cursor-pointer"
                            >
                              적용
                            </button>
                          </form>
                        </div>
                      )}
                  </div>
                </section>

                {/* Chart Display Sheet */}
                <section>
                  <SectionLabel>차트 표시</SectionLabel>
                  <div className="rounded-2xl bg-[#0f0f12] divide-y divide-white/[0.06]">
                    <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TrendingUp className="w-4 h-4 shrink-0 text-[#8a8a93]" />
                        <span className="text-[12.5px] font-medium text-[#e4e4e7]">
                          200일선 단독 표시
                        </span>
                      </div>
                      <M3Switch
                        checked={wingActions.maMode === '200'}
                        label="200일선 단독 표시"
                        onChange={wingActions.onToggleMa200}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {wingActions.alarmOn ? (
                          <Bell className="w-4 h-4 shrink-0 text-[#f5c451]" />
                        ) : (
                          <BellOff className="w-4 h-4 shrink-0 text-[#8a8a93]" />
                        )}
                        <span className="text-[12.5px] font-medium text-[#e4e4e7]">
                          그림 터치 알람
                        </span>
                      </div>
                      <M3Switch
                        checked={wingActions.alarmOn}
                        label="그림 터치 알람"
                        onChange={wingActions.onToggleAlarm}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={wingActions.onAlignZoom}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer rounded-b-2xl"
                    >
                      <span className="inline-flex items-center gap-2.5 text-[12.5px] font-medium text-[#e4e4e7]">
                        <LocateFixed className="w-4 h-4 text-[#e4e4e7]" />
                        현재 봉 위치 정렬
                      </span>
                      <span className="font-mono-num text-[11px] font-medium text-[#8a8a93]">
                        {wingActions.zoomPct}% · {wingActions.candleCount}봉
                      </span>
                    </button>
                  </div>
                </section>

                {/* Files & Backup Sheet */}
                <section>
                  <SectionLabel>파일 · 도구</SectionLabel>
                  <div className="rounded-2xl bg-[#0f0f12] divide-y divide-white/[0.06]">
                    <button
                      type="button"
                      onClick={wingActions.onSaveStandaloneHtml}
                      title="기존 HTML 파일을 직접 골라 바로 덮어씁니다 (기본 파일명: trading-review-standalone.html)."
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer rounded-t-2xl"
                    >
                      <span className="inline-flex items-center gap-2.5 text-[12.5px] font-semibold text-[#e4e4e7]">
                        <FileDown className="w-4 h-4 shrink-0" />
                        단일 HTML 다운로드
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#8a8a93]" />
                    </button>

                    <button
                      type="button"
                      onClick={wingActions.onOpenBackup}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5 text-[12.5px] font-medium text-[#e4e4e7]">
                        <Download className="w-4 h-4 text-[#8a8a93]" />
                        백업 · 보고서
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#8a8a93]" />
                    </button>

                    <button
                      type="button"
                      onClick={wingActions.onOpenShortcuts}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer rounded-b-2xl"
                    >
                      <span className="inline-flex items-center gap-2.5 text-[12.5px] font-medium text-[#e4e4e7]">
                        <Keyboard className="w-4 h-4 text-[#8a8a93]" />
                        단축키 설정
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#8a8a93]" />
                    </button>
                  </div>
                </section>
              </>
            ) : (
              <div className="py-10 text-center text-[12px] text-[#8a8a93]">
                연결된 차트 메뉴가 없습니다.
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Google Gemini-Inspired AI Prompt Tab */}
        {currentTab === 'ai' && (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
              {/* Unified Submission Config & Live Metrics Sheet */}
              <section>
                <SectionLabel
                  trailing={
                    <span
                      className={`font-mono-num text-[10.5px] font-medium whitespace-nowrap ${
                        sampleEst.chars <= MAX_SINGLE_CHAT_CHARS
                          ? 'text-[#26d9a2]'
                          : 'text-[#f5c451]'
                      }`}
                      title={`예상 길이 약 ${sampleEst.chars.toLocaleString()}자 (3,800자 초과 시 자동 분할 복사 가능)`}
                    >
                      ~{(sampleEst.chars / 1000).toFixed(1)}k자
                    </span>
                  }
                >
                  제출 자료
                </SectionLabel>

                <div className="rounded-2xl bg-[#0f0f12] p-3.5 space-y-3">
                  {/* Category + Scope */}
                  <div className="grid grid-cols-2 gap-1 rounded-full bg-[#09090b] p-1">
                    {CAT_TABS.map((t) => {
                      const active = cat === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectCat(t.id)}
                          className={`h-7 rounded-full text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#2a384e] text-[#c2e7ff]'
                              : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-4 gap-0.5 rounded-full bg-[#09090b] p-0.5">
                    {scopeButtonList.map((opt) => {
                      const active = scopeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setScopeMode(opt.id)}
                          className={`h-7 rounded-full text-[10.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#2a384e] text-[#c2e7ff]'
                              : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Density + Sample Threshold */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex rounded-full bg-[#09090b] p-0.5">
                      {(
                        [
                          {id: 'digest', label: '통합 %'},
                          {id: 'compact', label: '+표본'},
                          {id: 'full', label: '+전건'},
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDensity(d.id)}
                          className={`h-6 rounded-full px-2.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            density === d.id
                              ? 'bg-[#2a384e] text-[#c2e7ff]'
                              : 'text-[#8a8a93] hover:text-[#e4e4e7]'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>

                    {meetsMinSample ? (
                      <span className="font-mono-num text-[10px] font-medium text-[#26d9a2]">
                        {selectedCount}건 준비됨
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5 text-[10px] text-[#f5c451]">
                        <span className="font-mono-num">{selectedCount}/100건</span>
                        {cat !== 'all' && counts.all >= MIN_STAT_TRADES && (
                          <button
                            type="button"
                            onClick={() => {
                              setCat('all');
                              setScopeMode('recent100');
                            }}
                            className="underline underline-offset-2 text-[#f5c451] hover:text-white cursor-pointer"
                          >
                            전체로
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean 4-column typographic stats */}
                  {eb && eb.total > 0 ? (
                    <div className="grid grid-cols-4 border-t border-white/[0.06] pt-3 text-center font-mono-num">
                      <div>
                        <div className="text-[10px] font-sans text-[#8a8a93]">반익률</div>
                        <div className="mt-0.5 text-[13px] font-semibold text-[#e4e4e7]">
                          {((eb.halfTotal / eb.total) * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#8a8a93]">익절률</div>
                        <div className="mt-0.5 text-[13px] font-semibold text-[#26d9a2]">
                          {(((eb.fullTp + eb.halfWin + eb.halfBe) / eb.total) * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#8a8a93]">손절률</div>
                        <div className="mt-0.5 text-[13px] font-semibold text-[#ff6b81]">
                          {(((eb.fullSl + eb.halfLoss) / eb.total) * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-[#8a8a93]">청산률</div>
                        <div className="mt-0.5 text-[13px] font-semibold text-[#f5c451]">
                          {((eb.liq / eb.total) * 100).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-white/[0.06] pt-2.5 text-[11px] text-[#8a8a93]">
                      선택한 범위에 저장된 내역이 없습니다
                    </div>
                  )}

                  {/* Compact 10-round summary row */}
                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                    <span className="font-mono-num text-[10.5px] text-[#8a8a93] whitespace-nowrap">
                      <strong className="font-sans font-medium text-[#e4e4e7] mr-1.5">랜덤 10판</strong>
                      {rpsStats.mw}승 {rpsStats.ml}패 · {counts[rpsMode]}건
                    </span>
                    {onOpenLatestRps && rpsStats.completed > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenLatestRps(rpsMode)}
                        className="rounded-full bg-[#1a1a1e] px-2.5 py-1 text-[10px] font-semibold text-[#e4e4e7] hover:bg-[#2a3140] cursor-pointer whitespace-nowrap"
                      >
                        결과 보기
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Prompt List — numbered M3 tonal rows */}
              <section className="space-y-2">
                <SectionLabel
                  trailing={
                    <span className="text-[10px] text-[#8a8a93]">클릭 시 바로 복사</span>
                  }
                >
                  핵심 질문 7선
                </SectionLabel>

                {AI_PROMPT_TOPICS.map((topic, idx) => {
                  const isCopied = copiedId === topic.id;
                  const num = String(idx + 1).padStart(2, '0');
                  return (
                    <div key={topic.id} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopy(topic.id, topic.title)}
                        className={`group flex flex-1 min-w-0 items-start gap-2.5 rounded-2xl px-3.5 py-2.5 text-left transition-colors duration-150 cursor-pointer ${
                          isCopied
                            ? 'bg-[#193026] text-[#99f2d5]'
                            : 'bg-[#0f0f12] text-[#e4e4e7] hover:bg-[#222732]'
                        }`}
                      >
                        <span
                          className={`mt-0.5 font-mono-num text-[10.5px] font-semibold shrink-0 ${
                            isCopied ? 'text-[#26d9a2]' : 'text-[#666670] group-hover:text-[#e4e4e7]'
                          }`}
                        >
                          {num}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold tracking-[-0.01em] truncate">
                              {topic.title}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-medium shrink-0 whitespace-nowrap ${
                                isCopied ? 'text-[#26d9a2]' : 'text-[#8a8a93] group-hover:text-[#e4e4e7]'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  복사됨
                                </>
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10.5px] leading-snug text-[#8a8a93]">
                            {topic.shortDesc}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTopic(topic.id)}
                        title={`${topic.title} 내용 미리보기`}
                        aria-label={`${topic.title} 미리보기`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0f0f12] text-[#8a8a93] hover:bg-[#222732] hover:text-[#e4e4e7] transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </section>

              {/* Optional custom memo */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setNoteOpen((v) => !v)}
                  className={`w-full inline-flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    userNote.trim()
                      ? 'bg-[#362c14] text-[#f5c451]'
                      : 'bg-[#0f0f12] text-[#b4b4bc] hover:bg-[#222732]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
                    {userNote.trim() ? '고민 메모 반영 중' : '고민 한 줄 추가 (선택)'}
                  </span>
                  <span className="text-[10px] text-[#8a8a93]">{noteOpen ? '닫기' : '열기'}</span>
                </button>
                {noteOpen && (
                  <div className="mt-2 space-y-1.5">
                    <textarea
                      value={userNote}
                      onChange={(e) => setUserNote(e.target.value)}
                      rows={2}
                      placeholder="예: 박스권 휩쏘에 자주 털림, 손절 후 바로 재진입함"
                      className="w-full resize-none rounded-xl bg-[#0f0f12] px-3 py-2 text-[11.5px] leading-snug text-[#f4f4f5] placeholder:text-[#666670] outline-none focus:ring-2 focus:ring-[#e4e4e7]/60 select-text"
                    />
                    {userNote && (
                      <button
                        type="button"
                        onClick={() => setUserNote('')}
                        className="text-[10.5px] text-[#8a8a93] hover:text-[#ff6b81] cursor-pointer px-1"
                      >
                        메모 비우기
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Inline split-send helper bar */}
            {splitState && splitState.chunks.length > 1 && (
              <div className="border-t border-white/[0.06] bg-[#1a1812] px-4 py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#f5c451] truncate">
                    분할 복사 ({splitState.chunks.length}파트)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSplitState(null)}
                    aria-label="분할 복사 닫기"
                    className="text-[#8a8a93] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {splitState.chunks.map((chunk) => {
                    const done = !!splitState.copiedMask[chunk.index];
                    return (
                      <button
                        key={chunk.index}
                        type="button"
                        onClick={() => void handleCopyChunk(chunk, splitState.title)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono-num text-[10.5px] font-semibold cursor-pointer ${
                          done
                            ? 'bg-[#193026] text-[#26d9a2]'
                            : 'bg-[#26262b] text-[#f5c451] hover:bg-[#363d4b]'
                        }`}
                      >
                        {done && <Check className="w-3 h-3" />}
                        {chunk.index}/{chunk.total}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Footer controls */}
            <div className="shrink-0 border-t border-white/[0.06] px-4 py-3 space-y-2 bg-[#09090b]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#8a8a93] shrink-0">답변 톤</span>
                <div className="inline-flex rounded-full bg-[#0f0f12] p-0.5">
                  {TONE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.desc}
                      onClick={() => setTone(opt.id)}
                      className={`h-7 rounded-full px-2.5 text-[10.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        tone === opt.id
                          ? 'bg-[#2a384e] text-[#c2e7ff]'
                          : 'text-[#8a8a93] hover:text-[#e4e4e7]'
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
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-full bg-[#1a1a1e] hover:bg-[#2a3140] text-[12px] font-semibold text-[#e4e4e7] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  보고서 파일 저장
                </button>
              )}
            </div>
          </>
        )}
      </aside>

      {/* Preview Modal (M3 Dark Tonal) */}
      {previewTopic && previewData && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center modal-backdrop-obsidian p-4"
          onClick={() => setPreviewTopic(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="AI 질문 미리보기"
            className="flex max-h-[82vh] w-full max-w-2xl flex-col rounded-3xl bg-[#0f0f12] border border-white/[0.08] modal-card-obsidian overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-[#f4f4f5]">
                  {AI_PROMPT_TOPICS.find((t) => t.id === normalizeAiTopicId(previewTopic))?.title}
                </div>
                <div className="mt-0.5 text-[11px] text-[#8a8a93] font-mono-num">
                  {getCategoryLabel(cat)} · {previewData.payload.scopeLabel || `${previewData.count}건`} ·{' '}
                  {density === 'digest'
                    ? `통합 % (${previewData.count}건)`
                    : density === 'compact'
                      ? `표본 (${previewData.includedCount}/${previewData.count}건)`
                      : `전건 (${previewData.includedCount}/${previewData.count}건)`}{' '}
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
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#e4e4e7] hover:bg-[#ffffff] text-[12px] font-semibold text-[#09090b] cursor-pointer whitespace-nowrap"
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
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#8a8a93] hover:bg-white/[0.08] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {previewChunks.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] bg-[#09090b] px-5 py-2.5">
                <span className="text-[11px] font-medium text-[#f5c451] mr-1">
                  3,800자 분할 ({previewChunks.length}파트):
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewChunkIdx(0)}
                  className={`rounded-full px-3 py-1 text-[10.5px] font-semibold cursor-pointer ${
                    previewChunkIdx === 0
                      ? 'bg-[#2a384e] text-[#c2e7ff]'
                      : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a]'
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
                      className={`rounded-full px-3 py-1 font-mono-num text-[10.5px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-[#193026] text-[#26d9a2]'
                          : 'bg-[#1a1a1e] text-[#b4b4bc] hover:bg-[#272e3a]'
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
              className="flex-1 min-h-[340px] w-full resize-none bg-[#09090b] p-5 font-mono-num text-[11.5px] leading-relaxed text-[#e4e4e7] outline-none select-text"
            />
          </div>
        </div>
      )}
    </>
  );
}
