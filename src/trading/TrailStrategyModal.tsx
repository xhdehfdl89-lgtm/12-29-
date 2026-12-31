import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

export interface TrailCfg {
  enabled: boolean;
  presetId?: string;
  presetLabel?: string;
  initSlPct: number;
  earlyLock?: boolean;
  tpMode: "rr" | "pct" | "close";
  tpRoePct: number;
  tpRrMult: number;
  halfRatio: number;
  noHalf: boolean;
  lockMode: "rr" | "roe";
  lockRr: number;
  lockPct: number;
  trailUnit: "rr" | "roe";
  trailGapRr: number;
  trailGapPct: number;
  trailMode: "gap" | "step" | "lock";
  timeHalfBars: number;
  earlyLockDelayBars?: number;
}

export interface TrailPreset {
  id: string;
  label: string;
  tag: string;
  desc: string;
  cfg: Omit<TrailCfg, "enabled" | "presetId" | "presetLabel">;
}

export interface NextSetTrailQueue {
  id: string;
  label: string;
  cfg: TrailCfg;
  targetMode: "game" | "candle";
  queuedAt: number;
}

interface TrailStrategyModalProps {
  open: boolean;
  onClose: () => void;
  isGameMode: boolean;
  curSetNo: number;
  curSetProg: number;
  setSize?: number;
  lev: number;
  feeRate: number;
  cfg: TrailCfg;
  presets: TrailPreset[];
  customPresets: TrailPreset[];
  nextSetTrail: NextSetTrailQueue | null;
  queueMode: "now" | "next";
  onChangeQueueMode: (mode: "now" | "next") => void;
  onApplyPreset: (preset: TrailPreset) => void;
  onCancelQueue: () => void;
  onUpdateCfg: (patch: Partial<TrailCfg>) => void;
  onSaveCustom: (name: string) => boolean;
  onDeleteCustom: (id: string) => void;
  sameCfg: (a: Partial<TrailCfg>, b: Partial<TrailCfg>) => boolean;
  formatShort: (cfg: TrailCfg | Partial<TrailCfg>) => string;
}

interface DraftValues {
  sl: string;
  half: string;
  tpPct: string;
  lockPct: string;
  gapPct: string;
  timeHalf: string;
  earlyLockDelay: string;
}

function clampRound(val: number, min: number, max: number, digits = 1): number {
  const clamped = Math.max(min, Math.min(max, val));
  const f = Math.pow(10, digits);
  return Math.round(clamped * f) / f;
}

function makeDraft(cfg: TrailCfg): DraftValues {
  const slRoe = Number(cfg.initSlPct) || 5;
  const hr =
    cfg.noHalf || Number(cfg.halfRatio) === 0
      ? 0
      : Math.round((Number(cfg.halfRatio) || 0.5) * 100);
  const tpPctVal =
    cfg.tpMode === "rr"
      ? clampRound(slRoe * (Number(cfg.tpRrMult) || 2), 0.5, 100, 1)
      : clampRound(Number(cfg.tpRoePct ?? 10), 0.5, 100, 1);
  const lockPctVal =
    cfg.lockMode === "rr"
      ? clampRound(slRoe * (Number(cfg.lockRr) || 0), -50, 50, 1)
      : clampRound(Number(cfg.lockPct ?? 1), -50, 50, 1);
  const gapPctVal =
    cfg.trailUnit === "rr"
      ? clampRound(slRoe * (Number(cfg.trailGapRr) || 1.5), 1, 100, 1)
      : clampRound(Number(cfg.trailGapPct ?? 10), 1, 100, 1);
  const delayBars = Math.max(1, Math.min(50, Math.round(Number(cfg.earlyLockDelayBars ?? 3) || 3)));
  return {
    sl: String(slRoe),
    half: String(hr),
    tpPct: String(tpPctVal),
    lockPct: String(lockPctVal),
    gapPct: String(gapPctVal),
    timeHalf: String(Math.round(Number(cfg.timeHalfBars) || 0)),
    earlyLockDelay: String(delayBars),
  };
}

function SimpleNumberRow(props: {
  label: string;
  badge?: string;
  hint: string;
  value: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (raw: string) => void;
  onBlur: () => void;
  controls?: React.ReactNode;
}) {
  const { label, badge, hint, value, unit, min, max, step, onChange, onBlur, controls } = props;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-slate-800/80 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {badge && (
            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-[10px] font-bold text-sky-300">
              {badge}
            </span>
          )}
          <span className="text-[13.5px] font-semibold text-slate-100">{label}</span>
          {controls}
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">{hint}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          aria-label={label}
          className="w-22 h-9 rounded-lg border border-slate-700 bg-[#080c14] px-2.5 text-right font-mono-num text-[14px] font-semibold text-white outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
        />
        <span className="w-6 text-[12.5px] font-medium text-slate-400">{unit}</span>
      </div>
    </div>
  );
}

export const TrailStrategyModal: React.FC<TrailStrategyModalProps> = ({
  open,
  onClose,
  isGameMode,
  curSetNo,
  curSetProg,
  setSize = 10,
  lev,
  feeRate,
  cfg,
  presets,
  customPresets,
  nextSetTrail,
  queueMode,
  onChangeQueueMode,
  onApplyPreset,
  onCancelQueue,
  onUpdateCfg,
  onSaveCustom,
  onDeleteCustom,
  sameCfg,
  formatShort,
}) => {
  const [draft, setDraft] = useState<DraftValues>(() => makeDraft(cfg));
  const [customName, setCustomName] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(makeDraft(cfg));
    }
  }, [
    open,
    cfg.presetId,
    cfg.initSlPct,
    cfg.earlyLock,
    cfg.halfRatio,
    cfg.noHalf,
    cfg.tpMode,
    cfg.tpRrMult,
    cfg.tpRoePct,
    cfg.lockMode,
    cfg.lockRr,
    cfg.lockPct,
    cfg.trailUnit,
    cfg.trailGapRr,
    cfg.trailGapPct,
    cfg.trailMode,
    cfg.timeHalfBars,
    cfg.earlyLockDelayBars,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const safeLev = Math.max(1, Number(lev) || 5);
  const feeRoe = (Number(feeRate) || 0) * 2 * safeLev;
  const slRoe = Number(cfg.initSlPct) || 5;
  const sl1x = slRoe / safeLev;
  const isLockOnly = cfg.trailMode === "lock";
  const isNoHalf = isLockOnly || cfg.noHalf || Number(cfg.halfRatio) === 0;
  const halfPct = isNoHalf ? 0 : Math.round((Number(cfg.halfRatio) || 0.5) * 100);
  const styleKey: "partial" | "trail" | "lock" = isLockOnly
    ? "lock"
    : isNoHalf
      ? "trail"
      : "partial";

  const earlyLockOn = isLockOnly ? true : cfg.earlyLock !== false;
  const delayBars = Math.max(1, Math.min(50, Math.round(Number(cfg.earlyLockDelayBars ?? 3) || 3)));
  const tpRoe =
    cfg.tpMode === "rr"
      ? slRoe * (Number(cfg.tpRrMult) || 2)
      : Number(cfg.tpRoePct ?? 10);
  const tp1x = tpRoe / safeLev;

  const effLockRoe =
    cfg.lockMode === "rr"
      ? clampRound(slRoe * (Number(cfg.lockRr) || 0), -50, 50, 1)
      : Number(cfg.lockPct ?? 1);
  const lock1x = effLockRoe / safeLev;
  const earlyTrigRoe = effLockRoe > 0 ? Math.max(0.5, effLockRoe) : 1;

  const gapRoe =
    cfg.trailUnit === "rr"
      ? slRoe * (Number(cfg.trailGapRr) || 1.5)
      : Number(cfg.trailGapPct ?? 10);
  const feeWarn = feeRoe >= slRoe - 0.5;

  const lockText =
    effLockRoe === 0
      ? "본전(0%)"
      : effLockRoe > 0
        ? `+${effLockRoe}% (가격 +${lock1x.toFixed(2)}%)`
        : `${effLockRoe}%`;

  const setField = (
    key: keyof DraftValues,
    raw: string,
    min: number,
    max: number,
    digits: number,
    apply: (n: number) => Partial<TrailCfg>,
  ) => {
    setDraft((prev) => ({ ...prev, [key]: raw }));
    if (raw.trim() === "" || raw.trim() === "-" || raw.endsWith(".")) return;
    const num = Number(raw);
    if (Number.isFinite(num) && num >= min && num <= max) {
      onUpdateCfg(apply(clampRound(num, min, max, digits)));
    }
  };

  const blurField = (
    key: keyof DraftValues,
    fallback: number,
    min: number,
    max: number,
    digits: number,
    apply: (n: number) => Partial<TrailCfg>,
  ) => {
    const raw = draft[key].trim();
    const num = raw === "" || raw === "-" ? fallback : Number(raw);
    const finalVal = Number.isFinite(num) ? clampRound(num, min, max, digits) : fallback;
    setDraft((prev) => ({ ...prev, [key]: String(finalVal) }));
    onUpdateCfg(apply(finalVal));
  };

  const handleStyleSwitch = (nextStyle: "partial" | "trail" | "lock") => {
    const pctBase: Partial<TrailCfg> = {
      earlyLock: true,
      tpMode: cfg.tpMode === "close" ? "close" : "pct",
      tpRoePct: clampRound(tpRoe, 0.5, 100, 1),
      lockMode: "roe",
      lockPct: clampRound(effLockRoe, -50, 50, 1),
      trailUnit: "roe",
      trailGapPct: clampRound(gapRoe, 1, 100, 1),
    };
    if (nextStyle === "lock") {
      onUpdateCfg({
        ...pctBase,
        trailMode: "lock",
        noHalf: true,
        halfRatio: 0,
        tpMode: "pct",
        tpRoePct: clampRound(effLockRoe > 0 ? effLockRoe : 1, 0.5, 100, 1),
        lockMode: "roe",
        lockPct: clampRound(effLockRoe, -50, 50, 1),
      });
    } else if (nextStyle === "trail") {
      onUpdateCfg({
        ...pctBase,
        trailMode: cfg.trailMode === "step" ? "step" : "gap",
        noHalf: true,
        halfRatio: 0,
      });
    } else {
      onUpdateCfg({
        ...pctBase,
        trailMode: cfg.trailMode === "lock" ? "step" : cfg.trailMode,
        noHalf: false,
        halfRatio: cfg.halfRatio > 0 ? cfg.halfRatio : 0.5,
        tpMode: "pct",
        tpRoePct: cfg.trailMode === "lock" && tpRoe <= 2 ? 10 : clampRound(tpRoe, 0.5, 100, 1),
      });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSaveCustom(customName)) {
      setCustomName("");
    }
  };

  return (
    <div
      data-ctrail-modal="1"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-[4px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trail-modal-title"
        className="w-[min(94vw,940px)] max-h-[88vh] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0b101b] text-slate-100 shadow-[0_28px_80px_rgba(0,0,0,0.88)] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h2 id="trail-modal-title" className="text-[18px] font-bold tracking-tight text-white">
              자동 손절 상향 · 반익절 · 추세 추적 설정
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-slate-400">
              <span>{isGameMode ? "랜덤게임" : "봉판단"}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">세트 #{curSetNo} ({curSetProg}/{setSize}판)</span>
              <span aria-hidden="true">·</span>
              <span>
                적용 중:{" "}
                <strong className="font-semibold text-emerald-300">
                  {cfg.presetLabel || "직접 설정"}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              role="group"
              aria-label="전략 적용 시점"
              className="inline-flex items-center rounded-lg border border-slate-700/80 bg-[#070a12] p-1"
            >
              <button
                type="button"
                onClick={() => onChangeQueueMode("now")}
                className={`px-3 h-7.5 rounded-md text-[12px] font-semibold whitespace-nowrap transition-colors ${
                  queueMode === "now"
                    ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                지금 적용
              </button>
              <button
                type="button"
                onClick={() => onChangeQueueMode("next")}
                className={`px-3 h-7.5 rounded-md text-[12px] font-semibold whitespace-nowrap transition-colors ${
                  queueMode === "next"
                    ? "bg-amber-500/20 text-amber-200 border border-amber-400/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                다음 세트부터
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="inline-flex items-center justify-center w-8.5 h-8.5 rounded-lg border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Queued notice */}
        {nextSetTrail && (
          <div className="shrink-0 flex items-center justify-between gap-4 px-6 py-2 border-b border-amber-500/30 bg-amber-500/10 text-[12px] text-amber-100">
            <span>
              다음 세트(#{curSetNo + 1}) 시작 시{" "}
              <strong className="font-semibold text-amber-300">{nextSetTrail.label}</strong> 전략으로 바뀝니다.
            </span>
            <button
              type="button"
              onClick={onCancelQueue}
              className="shrink-0 text-[11.5px] font-semibold text-amber-300 hover:text-white underline cursor-pointer"
            >
              예약 취소
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto scroll-thin px-6 py-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* Left column: 4 Clean Presets + Custom Combos */}
            <section className="lg:col-span-5 space-y-5">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-3">
                  <h3 className="text-[14px] font-bold text-white">빠른 선택 (4가지)</h3>
                  <span className="text-[11.5px] text-slate-400">
                    {queueMode === "next" ? "다음 세트 예약" : "누르면 바로 적용"}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {presets.map((pr) => {
                    const isActive = sameCfg(cfg, pr.cfg);
                    const isQueued = nextSetTrail?.id === pr.id;
                    const isPrimary = pr.id === "darvas_1pct";
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => onApplyPreset(pr)}
                        className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                          isActive
                            ? "border-emerald-400/75 bg-emerald-500/12"
                            : isQueued
                              ? "border-amber-400/70 bg-amber-500/10"
                              : isPrimary
                                ? "border-sky-400/45 bg-sky-500/[0.08] hover:border-sky-400/75 hover:bg-sky-500/[0.13]"
                                : "border-slate-800 bg-[#0f1624] hover:border-slate-600 hover:bg-[#141d2e]"
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[14px] font-bold text-white">{pr.label}</span>
                          <span
                            className={`text-[11px] font-semibold whitespace-nowrap ${
                              isActive
                                ? "text-emerald-300"
                                : isQueued
                                  ? "text-amber-300"
                                  : isPrimary
                                    ? "text-sky-300"
                                    : "text-slate-400"
                            }`}
                          >
                            {isQueued ? "예약됨" : isActive ? "적용 중" : pr.tag}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-300/90">
                          {pr.desc}
                        </p>
                        <div className="mt-2 pt-2 border-t border-slate-800/80 font-mono-num text-[10.5px] text-slate-400">
                          {formatShort(pr.cfg)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved custom combos */}
              <div className="pt-4 border-t border-slate-800">
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <h3 className="text-[13px] font-bold text-slate-200">내가 저장한 설정</h3>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {customPresets.length} / 6
                  </span>
                </div>

                {customPresets.length > 0 && (
                  <div className="space-y-1.5 mb-2.5">
                    {customPresets.map((pr) => {
                      const isActive = sameCfg(cfg, pr.cfg);
                      const isQueued = nextSetTrail?.id === pr.id;
                      return (
                        <div
                          key={pr.id}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                            isActive
                              ? "border-emerald-400/70 bg-emerald-500/12"
                              : isQueued
                                ? "border-amber-400/65 bg-amber-500/10"
                                : "border-slate-800 bg-[#0f1624]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onApplyPreset(pr)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="text-[12.5px] font-semibold text-white truncate">
                              {pr.label}
                            </div>
                            <div className="mt-0.5 font-mono-num text-[10.5px] text-slate-400 truncate">
                              {formatShort(pr.cfg)}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustom(pr.id)}
                            aria-label={`${pr.label} 삭제`}
                            className="shrink-0 w-7 h-7 rounded-md text-[15px] leading-none text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <form onSubmit={handleSave} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={12}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="설정 이름 (예: +1% 다바스)"
                    className="flex-1 min-w-0 h-9 rounded-lg border border-slate-700 bg-[#080c14] px-3 text-[12.5px] text-white placeholder:text-slate-500 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
                  />
                  <button
                    type="submit"
                    className="shrink-0 h-9 px-3.5 rounded-lg border border-sky-400/50 bg-sky-500/20 hover:bg-sky-500/30 text-[12.5px] font-semibold text-sky-100 whitespace-nowrap cursor-pointer"
                  >
                    저장
                  </button>
                </form>
              </div>
            </section>

            {/* Right column: 3-Stage Step-by-Step Rules (all in %) */}
            <section className="lg:col-span-7 lg:pl-6 lg:border-l lg:border-slate-800 space-y-4">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <h3 className="text-[14px] font-bold text-white">매매 진행 방식</h3>
                  <span className="font-mono-num text-[11.5px] text-slate-400">
                    {safeLev}배 기준 · 왕복 수수료 {feeRoe.toFixed(1)}%
                  </span>
                </div>

                {/* 3 clear workflow buttons */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      id: "partial" as const,
                      title: "SL상향 → 반익 → 추세",
                      sub: `${delayBars}봉후 SL↑ 후 반익절+다바스`,
                    },
                    {
                      id: "trail" as const,
                      title: "SL상향 → 전량 추세",
                      sub: "반익절 없이 전량 다바스·추적",
                    },
                    {
                      id: "lock" as const,
                      title: `${delayBars}봉 후 SL만 올림`,
                      sub: "반익절·추적 없이 SL만 상향",
                    },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleStyleSwitch(m.id)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        styleKey === m.id
                          ? "border-sky-400/75 bg-sky-500/15 text-white"
                          : "border-slate-800 bg-[#0f1624] text-slate-300 hover:border-slate-600"
                      }`}
                    >
                      <div className="text-[12.5px] font-bold">{m.title}</div>
                      <div className="mt-0.5 text-[10.5px] text-slate-400 leading-snug">{m.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Essential inputs in chronological execution order */}
              <div className="rounded-xl border border-slate-800/90 bg-[#080d17] px-4 py-1">
                <SimpleNumberRow
                  label="초기 손절 폭"
                  hint={`진입 직후 방향이 틀렸을 때 최대 손실 한도 (${safeLev}배에서 가격 ${sl1x.toFixed(2)}% 역행 시 정리)`}
                  value={draft.sl}
                  unit="%"
                  min={0.5}
                  max={99}
                  step={0.5}
                  onChange={(raw) =>
                    setField("sl", raw, 0.5, 99, 1, (n) => ({
                      initSlPct: n,
                    }))
                  }
                  onBlur={() =>
                    blurField("sl", 5, 0.5, 99, 1, (n) => ({
                      initSlPct: n,
                    }))
                  }
                />

                {/* Stage 1: Delayed SL raise (default 3 bars after entry) */}
                <SimpleNumberRow
                  badge={earlyLockOn ? `1단계 · ${delayBars}봉 이후` : "1단계 · 꺼짐"}
                  label="방향 맞으면 올릴 SL 지점"
                  hint={
                    earlyLockOn
                      ? `목표 수익률을 기다리지 않고, 진입봉 이후 ${delayBars}봉부터 수익 +${earlyTrigRoe.toFixed(1)}% 이상 나면 스탑로스를 ${lockText}으로 올립니다.`
                      : "조기 SL 상향이 꺼져 있습니다. 목표 수익률에 도달한 뒤에야 SL이 올라갑니다."
                  }
                  controls={
                    !isLockOnly ? (
                      <button
                        type="button"
                        onClick={() => onUpdateCfg({ earlyLock: !earlyLockOn })}
                        className={`px-2 h-5 rounded text-[10.5px] font-semibold border cursor-pointer ${
                          earlyLockOn
                            ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                            : "border-slate-700 bg-slate-800 text-slate-400"
                        }`}
                      >
                        {earlyLockOn ? `${delayBars}봉 이후 자동 켜짐` : "꺼짐"}
                      </button>
                    ) : undefined
                  }
                  value={draft.lockPct}
                  unit="%"
                  min={-50}
                  max={50}
                  step={0.5}
                  onChange={(raw) =>
                    setField("lockPct", raw, -50, 50, 1, (n) => ({
                      lockMode: "roe",
                      lockPct: n,
                      ...(isLockOnly && n >= 0.5 ? { tpMode: "pct", tpRoePct: n } : {}),
                    }))
                  }
                  onBlur={() =>
                    blurField("lockPct", 1, -50, 50, 1, (n) => ({
                      lockMode: "roe",
                      lockPct: n,
                      ...(isLockOnly && n >= 0.5 ? { tpMode: "pct", tpRoePct: n } : {}),
                    }))
                  }
                />

                {earlyLockOn && (
                  <SimpleNumberRow
                    label="SL 상향 시작 봉"
                    hint={`진입봉 이후 ${delayBars}봉째부터 수익 +${earlyTrigRoe.toFixed(1)}% 도달 시 SL을 ${lockText}으로 올립니다. (기본 3봉, 1 = 바로 다음 봉)`}
                    value={draft.earlyLockDelay}
                    unit="봉"
                    min={1}
                    max={50}
                    step={1}
                    onChange={(raw) =>
                      setField("earlyLockDelay", raw, 1, 50, 0, (n) => ({
                        earlyLockDelayBars: Math.round(n),
                      }))
                    }
                    onBlur={() =>
                      blurField("earlyLockDelay", 3, 1, 50, 0, (n) => ({
                        earlyLockDelayBars: Math.round(n),
                      }))
                    }
                  />
                )}

                {/* Stage 2: Partial TP / Trend start target */}
                {styleKey !== "lock" &&
                  (cfg.tpMode === "close" ? (
                    <div className="flex items-center justify-between py-3 border-b border-slate-800/80">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-[10px] font-bold text-sky-300">
                            2단계 · 경과 후
                          </span>
                          <span className="text-[13.5px] font-semibold text-slate-100">
                            {styleKey === "partial" ? "반익절 시점" : "추세 추적 시작 시점"}
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] text-slate-400">
                          첫 수익 마감 봉에서 바로 2단계로 넘어갑니다.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpdateCfg({ tpMode: "pct" })}
                        className="px-2.5 h-8 rounded-lg border border-slate-700 text-[11.5px] text-sky-300 hover:bg-slate-800 cursor-pointer"
                      >
                        % 목표로 바꾸기
                      </button>
                    </div>
                  ) : (
                    <SimpleNumberRow
                      badge="2단계 · 경과 후"
                      label={styleKey === "partial" ? "반익절 목표 수익률" : "추세 추적 시작 수익률"}
                      hint={
                        styleKey === "partial"
                          ? `1단계 SL 방어를 켠 상태로 보다가 수익 +${tpRoe.toFixed(1)}% (가격 +${tp1x.toFixed(2)}%) 도달 시 ${halfPct}%를 반익절합니다.`
                          : `1단계 SL 방어를 켠 상태로 보다가 수익 +${tpRoe.toFixed(1)}% 도달 시 다바스/고점 추적을 시작합니다.`
                      }
                      value={draft.tpPct}
                      unit="%"
                      min={0.5}
                      max={100}
                      step={0.5}
                      onChange={(raw) =>
                        setField("tpPct", raw, 0.5, 100, 1, (n) => ({
                          tpMode: "pct",
                          tpRoePct: n,
                        }))
                      }
                      onBlur={() =>
                        blurField("tpPct", 10, 0.5, 100, 1, (n) => ({
                          tpMode: "pct",
                          tpRoePct: n,
                        }))
                      }
                    />
                  ))}

                {styleKey === "partial" && (
                  <SimpleNumberRow
                    label="반익절 비중"
                    hint={`+${tpRoe.toFixed(1)}% 도달 시 ${halfPct}%를 먼저 익절하고, 나머지 ${100 - halfPct}%로 3단계 추세를 먹습니다.`}
                    value={draft.half}
                    unit="%"
                    min={5}
                    max={90}
                    step={5}
                    onChange={(raw) =>
                      setField("half", raw, 5, 90, 0, (n) => ({
                        halfRatio: Math.round((n / 100) * 100) / 100,
                        noHalf: false,
                      }))
                    }
                    onBlur={() =>
                      blurField("half", 50, 5, 90, 0, (n) => ({
                        halfRatio: Math.round((n / 100) * 100) / 100,
                        noHalf: false,
                      }))
                    }
                  />
                )}

                {/* Stage 3: Darvas Box / Trailing */}
                {styleKey !== "lock" && (
                  <SimpleNumberRow
                    badge="3단계 · 추세"
                    label="추세 따라가는 간격"
                    controls={
                      <div className="inline-flex rounded-md border border-slate-700/80 bg-[#070a12] p-0.5 text-[10.5px]">
                        <button
                          type="button"
                          onClick={() => onUpdateCfg({ trailMode: "step" })}
                          className={`px-2 h-5 rounded font-semibold cursor-pointer ${
                            cfg.trailMode === "step"
                              ? "bg-sky-500/25 text-sky-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          다바스 박스(계단)
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateCfg({ trailMode: "gap" })}
                          className={`px-2 h-5 rounded font-semibold cursor-pointer ${
                            cfg.trailMode !== "step"
                              ? "bg-sky-500/25 text-sky-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          부드럽게
                        </button>
                      </div>
                    }
                    hint={
                      cfg.trailMode === "step"
                        ? `${gapRoe.toFixed(1)}% 단위 새 박스를 돌파할 때마다 손절선(박스 하단)을 한 칸씩 올려 추세를 끝까지 먹습니다.`
                        : `고점 대비 수익률이 ${gapRoe.toFixed(1)}% (가격 ${(gapRoe / safeLev).toFixed(2)}%)만큼 밀리면 자동 익절합니다.`
                    }
                    value={draft.gapPct}
                    unit="%"
                    min={1}
                    max={100}
                    step={1}
                    onChange={(raw) =>
                      setField("gapPct", raw, 1, 100, 1, (n) => ({
                        trailUnit: "roe",
                        trailGapPct: n,
                      }))
                    }
                    onBlur={() =>
                      blurField("gapPct", 10, 1, 100, 1, (n) => ({
                        trailUnit: "roe",
                        trailGapPct: n,
                      }))
                    }
                  />
                )}
              </div>

              {/* Collapsible Advanced Options */}
              <div className="rounded-xl border border-slate-800/80 bg-[#080c14]">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-2.5 text-[12px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  <span>세부 규칙 더보기 (첫 수익봉 기준 · 시간 제한)</span>
                  {showAdvanced ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {showAdvanced && (
                  <div className="px-4 pb-3 pt-1 border-t border-slate-800/80 space-y-3 text-[12px]">
                    {styleKey !== "lock" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <span className="text-slate-300">2단계 발동 기준</span>
                        <div className="inline-flex rounded-md border border-slate-700/80 bg-[#070a12] p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => onUpdateCfg({ tpMode: "pct" })}
                            className={`px-2.5 h-6 rounded font-medium cursor-pointer ${
                              cfg.tpMode !== "close"
                                ? "bg-sky-500/25 text-sky-200"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            목표 % 도달
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateCfg({ tpMode: "close" })}
                            className={`px-2.5 h-6 rounded font-medium cursor-pointer ${
                              cfg.tpMode === "close"
                                ? "bg-sky-500/25 text-sky-200"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            첫 수익봉 마감
                          </button>
                        </div>
                      </div>
                    )}

                    <SimpleNumberRow
                      label="시간 제한 (N봉 경과 시)"
                      hint="지정 봉 수가 지나도 2단계 목표에 못 닿으면 종가 기준으로 실행합니다. (0 = 사용 안 함)"
                      value={draft.timeHalf}
                      unit="봉"
                      min={0}
                      max={160}
                      step={1}
                      onChange={(raw) =>
                        setField("timeHalf", raw, 0, 160, 0, (n) => ({
                          timeHalfBars: Math.round(n),
                        }))
                      }
                      onBlur={() =>
                        blurField("timeHalf", 0, 0, 160, 0, (n) => ({
                          timeHalfBars: Math.round(n),
                        }))
                      }
                    />
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Footer summary */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-6 py-3.5 border-t border-slate-800 bg-[#080c14]">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[12.5px] leading-relaxed text-slate-200">
              <strong className="font-semibold text-white">{safeLev}배 요약:</strong>{" "}
              손절 <span className="font-mono-num text-rose-300">-{slRoe}%</span>
              {" → "}
              {isLockOnly ? (
                <>
                  진입 {delayBars}봉 이후 수익 <span className="font-mono-num text-emerald-300">+{earlyTrigRoe.toFixed(1)}%</span> 이상이면 SL을{" "}
                  <strong className="text-sky-300">{lockText}</strong>으로 올리고 끝까지 봅니다.
                </>
              ) : (
                <>
                  {earlyLockOn ? (
                    <>
                      진입 {delayBars}봉 이후 <span className="font-mono-num text-emerald-300">+{earlyTrigRoe.toFixed(1)}%</span> 도달 시 SL{" "}
                      <strong className="text-sky-300">{lockText}</strong> 상향 →{" "}
                    </>
                  ) : null}
                  {cfg.tpMode === "close"
                    ? "첫 수익봉에서 "
                    : (
                      <>
                        <span className="font-mono-num text-emerald-300">+{tpRoe.toFixed(1)}%</span> 도달 시{" "}
                      </>
                    )}
                  {halfPct === 0 ? "전량 " : `${halfPct}% 반익절 후 나머지 `}
                  {gapRoe.toFixed(1)}% {cfg.trailMode === "step" ? "다바스 박스(계단)" : "고점 추적"}로 추세를 먹습니다.
                </>
              )}
            </p>
            {feeWarn && (
              <p className="text-[11.5px] text-amber-300">
                참고: 현재 왕복 수수료({feeRoe.toFixed(1)}%)가 손절 폭({slRoe}%)에 가까워 실제 손실이 더 클 수 있습니다.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 h-9.5 px-6 rounded-lg bg-emerald-500/20 border border-emerald-400/60 hover:bg-emerald-500/30 text-[13px] font-bold text-emerald-100 whitespace-nowrap cursor-pointer"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  );
};
