import {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  MessageSquarePlus,
  X,
} from 'lucide-react';
import {
  type ExportCategory,
  type ReportContext,
  buildReportPayload,
} from './reportExporter';
import {
  AI_PROMPT_TABS,
  AI_PROMPT_TOPICS,
  type AiPromptTabId,
  type AiPromptTone,
  type AiPromptTopicId,
  buildAiPromptText,
} from './aiPromptBuilder';
import {resolveTradeResult} from './skillInsights';

interface AiPromptPanelProps {
  open: boolean;
  onClose: () => void;
  ctx: ReportContext;
  onCopied?: (msg: string) => void;
  onOpenReport?: () => void;
  onOpenLatestRps?: (mode: 'game' | 'candle') => void;
  focusRequest?: {
    topic?: AiPromptTopicId;
    cat?: ExportCategory;
    preview?: boolean;
    seq: number;
  } | null;
}

const CAT_TABS: {id: ExportCategory; label: string}[] = [
  {id: 'all', label: '전체'},
  {id: 'game', label: '랜덤'},
  {id: 'real', label: '실전'},
  {id: 'candle', label: '봉판단'},
];

const TONE_OPTIONS: {id: AiPromptTone; label: string; desc: string}[] = [
  {id: 'action', label: '행동·룰북', desc: '체크리스트·If-Then 중심'},
  {id: 'strict', label: '냉정·직설', desc: '위로 없이 약점 직격'},
  {id: 'simple', label: '쉽게·요약', desc: '핵심만 짧고 쉽게'},
];

const SCOPE_OPTIONS: {id: 'recent30' | 'recent50' | 'all'; label: string; val: number | 'all'}[] = [
  {id: 'recent30', label: '30건', val: 30},
  {id: 'recent50', label: '50건', val: 50},
  {id: 'all', label: '전체', val: 'all'},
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
}: AiPromptPanelProps) {
  const [cat, setCat] = useState<ExportCategory>('all');
  const [tab, setTab] = useState<AiPromptTabId>('core');
  const [tone, setTone] = useState<AiPromptTone>('action');
  const [scope, setScope] = useState<'recent30' | 'recent50' | 'all'>('recent50');
  const [noteOpen, setNoteOpen] = useState(false);
  const [userNote, setUserNote] = useState('');
  const [copiedId, setCopiedId] = useState<AiPromptTopicId | null>(null);
  const [previewTopic, setPreviewTopic] = useState<AiPromptTopicId | null>(null);

  useEffect(() => {
    if (!focusRequest?.seq) return;
    if (focusRequest.cat) setCat(focusRequest.cat);
    if (focusRequest.topic) {
      const found = AI_PROMPT_TOPICS.find((t) => t.id === focusRequest.topic);
      if (found) setTab(found.tab);
      if (focusRequest.preview) setPreviewTopic(focusRequest.topic);
    }
  }, [focusRequest?.seq, focusRequest?.cat, focusRequest?.topic, focusRequest?.preview]);

  const counts = useMemo(() => {
    const real = (ctx.realTrades || []).length;
    const virt = (ctx.virtualTrades || []).length;
    const rev = (ctx.reviewTrades || []).length;
    const gameActive = (ctx.gameTrades || []).length;
    const liq = (ctx.liquidatedSets || []).reduce(
      (sum, s) => sum + ((s?.items || []).length || 0),
      0,
    );
    const candle = (ctx.candleTrades || []).length;
    return {
      all: real + virt + rev + gameActive + liq + candle,
      game: gameActive + liq,
      real,
      candle,
    };
  }, [
    ctx.realTrades,
    ctx.virtualTrades,
    ctx.reviewTrades,
    ctx.gameTrades,
    ctx.liquidatedSets,
    ctx.candleTrades,
  ]);

  const maxTrades = useMemo(
    () => SCOPE_OPTIONS.find((s) => s.id === scope)?.val ?? 50,
    [scope],
  );

  const payload = useMemo(() => {
    if (!open) return null;
    return buildReportPayload(cat, ctx);
  }, [open, cat, ctx]);

  const activeTopics = useMemo(
    () => AI_PROMPT_TOPICS.filter((t) => t.tab === tab),
    [tab],
  );

  const activeTabDef = useMemo(
    () => AI_PROMPT_TABS.find((t) => t.id === tab) ?? AI_PROMPT_TABS[0],
    [tab],
  );

  const previewData = useMemo(() => {
    if (!open || !previewTopic) return null;
    return buildAiPromptText(previewTopic, cat, ctx, {
      maxTrades,
      tone,
      userNote,
    });
  }, [open, previewTopic, cat, ctx, maxTrades, tone, userNote]);

  const rpsMode: 'game' | 'candle' = cat === 'candle' ? 'candle' : 'game';
  const rpsStats = useMemo(() => {
    const SET_SIZE = 10;
    if (!open) {
      return {
        n: 0,
        completed: 0,
        mw: 0,
        ml: 0,
        curDots: Array.from({length: SET_SIZE}, () => 'empty' as const),
      };
    }
    const list = rpsMode === 'candle' ? ctx.candleTrades || [] : ctx.gameTrades || [];
    const n = list.length;
    const completed = Math.floor(n / SET_SIZE);
    let mw = 0;
    let ml = 0;
    for (let m = 0; m < completed; m++) {
      const chunk = list.slice(m * SET_SIZE, m * SET_SIZE + SET_SIZE);
      let w = 0;
      let eq = 1;
      for (const it of chunk) {
        const res = resolveTradeResult(it, rpsMode);
        if (res.won) w += 1;
        eq = Math.max(0, eq * (1 + res.pct / 100));
      }
      if (w >= 6 || (w === 5 && eq >= 1)) mw += 1;
      else ml += 1;
    }
    const curStart = n === 0 ? 0 : n % SET_SIZE === 0 ? n - SET_SIZE : n - (n % SET_SIZE);
    const curDots = Array.from({length: SET_SIZE}, (_, i) => {
      const it = list[curStart + i];
      if (!it) return 'empty' as const;
      return resolveTradeResult(it, rpsMode).won ? ('win' as const) : ('loss' as const);
    });
    return {n, completed, mw, ml, curDots};
  }, [open, rpsMode, ctx.candleTrades, ctx.gameTrades]);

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
  const totalInCat = counts[cat];

  const handleCopy = async (topicId: AiPromptTopicId, label: string) => {
    const res = buildAiPromptText(topicId, cat, ctx, {
      maxTrades,
      tone,
      userNote,
    });
    const ok = await copyTextSafe(res.text);
    if (ok) {
      setCopiedId(topicId);
      const scopeTxt =
        res.includedCount < res.count
          ? `최근 ${res.includedCount}/${res.count}건`
          : `${res.count}건`;
      onCopied?.(`"${label}" 복사 완료 (${scopeTxt} · 약 ${Math.round(res.text.length / 100) / 10}천자)`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === topicId ? null : prev));
      }, 1800);
    } else {
      onCopied?.('클립보드 복사에 실패했습니다. 미리보기에서 직접 복사해 주세요.');
      setPreviewTopic(topicId);
    }
  };

  return (
    <>
      <aside
        aria-label="AI 질문 복사 패널"
        className="flex h-full w-[274px] shrink-0 flex-col border-l border-white/[0.08] bg-[#090d14] text-[#eef2f7] select-none"
      >
        {/* Header — single crisp hairline, quiet unboxed count */}
        <div className="flex h-[41px] shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0b1019] px-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-[12px] font-bold tracking-[-0.015em] text-[#eef2f7] whitespace-nowrap truncate">
              AI 질문 복사
            </span>
            <span className="font-mono-num text-[10px] text-slate-400 whitespace-nowrap">
              {totalInCat}건
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="오른쪽 AI 질문 패널 접기"
            aria-label="오른쪽 AI 질문 패널 접기"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.07] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Data scope & minimal hairline summary */}
        <div className="px-3 pt-3 pb-2.5 border-b border-white/[0.07] space-y-2.5">
          <div className="grid grid-cols-4 gap-0.5 rounded-lg bg-[#06090f] p-0.5 border border-white/[0.08]">
            {CAT_TABS.map((t) => {
              const active = cat === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCat(t.id)}
                  className={`rounded-md py-1 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white/[0.1] text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {eb && eb.total > 0 ? (
            <div className="grid grid-cols-4 divide-x divide-white/[0.08] py-0.5 text-center font-mono-num">
              <div>
                <div className="text-[9px] font-sans text-slate-500">반익</div>
                <div className="text-[12px] font-bold text-[#38bdf8] mt-0.5">{eb.halfTotal}</div>
              </div>
              <div>
                <div className="text-[9px] font-sans text-slate-500">익절</div>
                <div className="text-[12px] font-bold text-[#00e68a] mt-0.5">{eb.fullTp}</div>
              </div>
              <div>
                <div className="text-[9px] font-sans text-slate-500">손절</div>
                <div className="text-[12px] font-bold text-[#ff3855] mt-0.5">{eb.fullSl}</div>
              </div>
              <div>
                <div className="text-[9px] font-sans text-slate-500">청산</div>
                <div className="text-[12px] font-bold text-[#f0b44c] mt-0.5">{eb.liq}</div>
              </div>
            </div>
          ) : (
            <div className="text-[10px] text-slate-500 px-0.5">
              저장된 내역이 쌓이면 자동 집계됩니다
            </div>
          )}

          {/* 10-Round Set Tracker — clean matte row */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-semibold text-slate-200 whitespace-nowrap">
                  {rpsMode === 'candle' ? '봉판단' : '게임'} 10판 세트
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
                            : 'bg-white/[0.15]'
                      }`}
                    />
                  ))}
                </span>
              </div>
              <div className="font-mono-num text-[9.5px] text-slate-400 whitespace-nowrap">
                {rpsStats.mw}승 {rpsStats.ml}패 · {counts.all}/30회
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

        {/* Prompt Category Tabs */}
        <div className="px-3 pt-2.5 pb-1.5 space-y-1.5">
          <div className="grid grid-cols-4 gap-0.5 border-b border-white/[0.08]">
            {AI_PROMPT_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  title={t.desc}
                  className={`pb-1.5 pt-0.5 text-[10.5px] font-bold border-b-2 -mb-px whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[#38bdf8] text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="text-[9.5px] text-slate-500 truncate px-0.5">
            {activeTabDef.desc}
          </div>
        </div>

        {/* Prompt List — calm flat rows, crisp hairline */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-1 space-y-1.5">
          {activeTopics.map((topic) => {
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

          <div className="flex items-center justify-between gap-2 text-[9.5px]">
            <span className="text-slate-500 font-medium shrink-0">포함 건수</span>
            <div className="inline-flex rounded-md border border-white/[0.08] bg-[#0b0f17] p-0.5">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`px-2 py-0.5 rounded text-[9.5px] font-semibold whitespace-nowrap cursor-pointer ${
                    scope === opt.id
                      ? 'bg-white/[0.12] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {onOpenReport && (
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
                  {AI_PROMPT_TOPICS.find((t) => t.id === previewTopic)?.title}
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-400 font-mono-num">
                  {previewData.includedCount}/{previewData.count}건 · {previewData.text.length.toLocaleString()}자 ·{' '}
                  {TONE_OPTIONS.find((o) => o.id === tone)?.label}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const label =
                      AI_PROMPT_TOPICS.find((t) => t.id === previewTopic)?.title ||
                      'AI 질문';
                    void handleCopy(previewTopic, label);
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
                      전체 복사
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
            <textarea
              readOnly
              value={previewData.text}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-h-[340px] w-full resize-none bg-[#06090f] p-4 font-mono-num text-[11px] leading-relaxed text-slate-200 outline-none select-text"
            />
          </div>
        </div>
      )}
    </>
  );
}
