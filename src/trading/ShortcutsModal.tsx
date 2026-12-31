import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Search, Trash2, X } from "lucide-react";
import {
  SHORTCUT_CATEGORIES,
  ShortcutActionDef,
  ShortcutActionId,
  ShortcutBinding,
  ShortcutCategory,
  eventToShortcutBinding,
  formatShortcutBinding,
  useShortcuts,
} from "./shortcutStore";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

interface PendingConflict {
  targetId: ShortcutActionId;
  binding: ShortcutBinding;
  conflicts: ShortcutActionDef[];
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const {
    defs,
    customizedCount,
    getBinding,
    isCustomized,
    setBinding,
    replaceBinding,
    resetAction,
    resetAll,
    findConflicts,
    format,
  } = useShortcuts();

  const [category, setCategory] = useState<"ALL" | ShortcutCategory>("ALL");
  const [query, setQuery] = useState("");
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState<PendingConflict | null>(null);

  useEffect(() => {
    if (!open) {
      setRecordingId(null);
      setConflict(null);
      setNotice(null);
    }
  }, [open]);

  // Capture phase listener for key recording & Esc handling
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (recordingId) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const res = eventToShortcutBinding(e);
        if (res.cancel) {
          setRecordingId(null);
          setNotice("키 변경을 취소했습니다.");
          return;
        }
        if (res.error || !res.binding) {
          setNotice(res.error || "사용할 수 없는 키입니다.");
          return;
        }
        const conflicts = findConflicts(recordingId, res.binding);
        if (conflicts.length > 0) {
          setRecordingId(null);
          setConflict({
            targetId: recordingId,
            binding: res.binding,
            conflicts,
          });
          setNotice(null);
          return;
        }
        setBinding(recordingId, res.binding);
        const label = defs.find((d) => d.id === recordingId)?.label ?? "";
        setNotice(
          `'${label}' 단축키를 [${formatShortcutBinding(res.binding)}](으)로 저장했습니다.`
        );
        setRecordingId(null);
        setConflict(null);
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (conflict) {
          setConflict(null);
          return;
        }
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, recordingId, conflict, defs, findConflicts, setBinding, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return defs.filter((d) => {
      if (category !== "ALL" && d.category !== category) return false;
      if (!q) return true;
      const eff = format(getBinding(d.id)).toLowerCase();
      return (
        d.label.toLowerCase().includes(q) ||
        (d.hint && d.hint.toLowerCase().includes(q)) ||
        d.category.toLowerCase().includes(q) ||
        eff.includes(q)
      );
    });
  }, [defs, category, query, getBinding, format]);

  const grouped = useMemo(() => {
    const map = new Map<ShortcutCategory, ShortcutActionDef[]>();
    for (const cat of SHORTCUT_CATEGORIES) {
      map.set(cat, []);
    }
    for (const item of filtered) {
      map.get(item.category)?.push(item);
    }
    return SHORTCUT_CATEGORIES.map((cat) => ({
      cat,
      items: map.get(cat) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [filtered]);

  if (!open) return null;

  const targetConflictDef = conflict
    ? defs.find((d) => d.id === conflict.targetId)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !recordingId) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="키보드 단축키 안내 및 사용자 설정"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#080c14] border border-slate-800 rounded-xl shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0b101b]">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[14px] font-bold tracking-tight text-slate-100 truncate">
              키보드 단축키 안내 &amp; 설정
            </h2>
            {customizedCount > 0 && (
              <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/35">
                변경 {customizedCount}개
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {customizedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  resetAll();
                  setConflict(null);
                  setRecordingId(null);
                  setNotice("모든 단축키를 기본값으로 복원했습니다.");
                }}
                className="flex items-center gap-1 px-2.5 h-7 rounded-md border border-slate-700 bg-slate-800/70 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
                title="모든 단축키를 기본값으로 되돌리기"
              >
                <RotateCcw className="w-3 h-3" />
                전체 복원
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Category tabs */}
        <div className="px-4 sm:px-5 pt-3 pb-2.5 border-b border-slate-800/80 bg-[#090e18] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="기능명 또는 키 검색..."
                className="w-full h-8 pl-8 pr-7 rounded-md border border-slate-800 bg-[#0c1220] text-[12px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <span className="text-[11px] text-slate-400">
              키 버튼을 클릭한 뒤 원하는 키를 누르세요
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["ALL", ...SHORTCUT_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 h-6.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                    active
                      ? "bg-[#f5b82e]/15 text-[#f5b82e] border-[#f5b82e]/45"
                      : "bg-[#0d1322] text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                  }`}
                >
                  {cat === "ALL" ? "전체" : cat}
                </button>
              );
            })}
          </div>

          {conflict && targetConflictDef && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-amber-500/45 bg-amber-500/10 text-[11.5px] text-amber-100">
              <span>
                <b className="font-mono text-amber-300">
                  [{format(conflict.binding)}]
                </b>{" "}
                키는{" "}
                <b>
                  {conflict.conflicts.map((c) => `'${c.label}'`).join(", ")}
                </b>
                에서 이미 사용 중입니다. 교체할까요?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    replaceBinding(
                      conflict.targetId,
                      conflict.binding,
                      conflict.conflicts.map((c) => c.id)
                    );
                    setNotice(
                      `'${targetConflictDef.label}' 키를 [${format(conflict.binding)}](으)로 교체했습니다. (기존 항목 해제)`
                    );
                    setConflict(null);
                  }}
                  className="px-2.5 h-6 rounded bg-amber-500 text-slate-950 font-semibold text-[11px] hover:bg-amber-400 cursor-pointer"
                >
                  교체 (기존 해제)
                </button>
                <button
                  type="button"
                  onClick={() => setConflict(null)}
                  className="px-2 h-6 rounded border border-amber-400/40 text-amber-200 text-[11px] hover:bg-amber-500/20 cursor-pointer"
                >
                  취소
                </button>
              </div>
            </div>
          )}

          {notice && !conflict && (
            <div className="px-3 py-1.5 rounded-md border border-sky-500/35 bg-sky-500/10 text-[11px] text-sky-200">
              {notice}
            </div>
          )}
        </div>

        {/* Scrollable shortcut list */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3 space-y-4">
          {grouped.length === 0 && (
            <div className="py-10 text-center text-[12px] text-slate-500">
              검색 결과가 없습니다.
            </div>
          )}

          {grouped.map(({ cat, items }) => (
            <section key={cat} className="space-y-1">
              <h3 className="text-[11px] font-bold tracking-wide text-slate-400 px-1 pb-1 border-b border-slate-800/80">
                {cat}
              </h3>
              <div className="divide-y divide-slate-800/50">
                {items.map((def) => {
                  const eff = getBinding(def.id);
                  const custom = isCustomized(def.id);
                  const isRec = recordingId === def.id;

                  return (
                    <div
                      key={def.id}
                      className={`flex items-center justify-between gap-3 py-2 px-1.5 rounded-md transition-colors ${
                        isRec ? "bg-sky-500/10" : "hover:bg-slate-900/50"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[12px] font-medium text-slate-200">
                            {def.label}
                          </span>
                          {def.hold && (
                            <span className="px-1.5 py-0.2 rounded text-[9.5px] bg-violet-500/15 text-violet-300 border border-violet-500/30">
                              길게 누름
                            </span>
                          )}
                          {custom && (
                            <span className="px-1.5 py-0.2 rounded text-[9.5px] bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              변경됨
                            </span>
                          )}
                        </div>
                        {(def.hint || def.secondaryLabel) && (
                          <div className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                            {[def.hint, def.secondaryLabel]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setConflict(null);
                            setNotice(null);
                            setRecordingId((cur) =>
                              cur === def.id ? null : def.id
                            );
                          }}
                          title="클릭 후 원하는 키를 눌러 변경 (Esc 취소)"
                          className={`min-w-[82px] h-7 px-2.5 rounded-md border font-mono text-[11px] font-semibold cursor-pointer ${
                            isRec
                              ? "border-sky-400 bg-sky-500/20 text-sky-200"
                              : eff === null
                                ? "border-slate-800 bg-slate-900/70 text-slate-500 hover:border-slate-700 hover:text-slate-300"
                                : custom
                                  ? "border-sky-500/55 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25"
                                  : "border-[#2f2f3c] bg-[#16161e] text-[#f5b82e] hover:border-[#f5b82e]/50 hover:bg-[#1e1e29]"
                          }`}
                        >
                          {isRec ? "키 입력..." : format(eff)}
                        </button>

                        {eff !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              setBinding(def.id, null);
                              setRecordingId(null);
                              setConflict(null);
                              setNotice(`'${def.label}' 단축키를 해제했습니다.`);
                            }}
                            title="이 단축키 해제"
                            aria-label={`${def.label} 해제`}
                            className="w-6.5 h-6.5 flex items-center justify-center rounded border border-transparent text-slate-500 hover:text-rose-300 hover:border-rose-500/35 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}

                        {custom && (
                          <button
                            type="button"
                            onClick={() => {
                              resetAction(def.id);
                              setRecordingId(null);
                              setConflict(null);
                              setNotice(
                                `'${def.label}' 단축키를 기본값 [${format(def.defaultBinding)}](으)로 복원했습니다.`
                              );
                            }}
                            title={`기본값(${format(def.defaultBinding)})으로 복원`}
                            aria-label={`${def.label} 기본값 복원`}
                            className="w-6.5 h-6.5 flex items-center justify-center rounded border border-transparent text-slate-400 hover:text-emerald-300 hover:border-emerald-500/35 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {/* Static mouse hints */}
          <section className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px] text-slate-400">
            <div className="flex items-center justify-between py-1">
              <span className="font-mono text-slate-300">좌측 더블클릭</span>
              <span>독립 PiP 작은 창 띄우기 (상단 바 더블클릭 = 전체화면)</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="font-mono text-slate-300">Esc</span>
              <span>열린 창·작도·측정 취소 (고정 단축키)</span>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-t border-slate-800 bg-[#0b101b] text-[11px] text-slate-400">
          <span>
            변경 사항은 이 브라우저에 자동 저장되며, 한/영 상태와 무관하게 물리
            키 위치 기준으로 동작합니다.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 h-7 rounded-md border border-slate-700 bg-slate-800 text-slate-100 font-medium hover:bg-slate-700 transition-colors cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
