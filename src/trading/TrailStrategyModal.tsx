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
  earlyLockTriggerPct?: number;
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
  targetMode: "game";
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
  earlyLockTrigger: string;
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
  const delayBars = Math.max(1, Math.min(50, Math.round(Number(cfg.earlyLockDelayBars ?? 10) || 10)));
  const triggerPct = clampRound(Number(cfg.earlyLockTriggerPct ?? 10) || 10, 0.5, 100, 1);
  return {
    sl: String(slRoe),
    half: String(hr),
    tpPct: String(tpPctVal),
    lockPct: String(lockPctVal),
    gapPct: String(gapPctVal),
    timeHalf: String(Math.round(Number(cfg.timeHalfBars) || 0)),
    earlyLockDelay: String(delayBars),
    earlyLockTrigger: String(triggerPct),
  };
}

function InlineNum(props: {
  value: string;
  unit: string;
  label: string;
  min: number;
  max: number;
  step: number;
  onChange: (raw: string) => void;
  onBlur: () => void;
}) {
  const { value, unit, label, min, max, step, onChange, onBlur } = props;
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="w-16 h-8 rounded-lg border border-slate-600/80 bg-[#070b12] px-2 text-right font-mono-num text-[14px] font-bold text-white outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
      />
      <span className="text-[12.5px] font-semibold text-slate-300">{unit}</span>
    </span>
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
  const [showMore, setShowMore] = useState(false);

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
    cfg.earlyLockTriggerPct,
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
  const styleKey: "lock" | "partial" | "trail" = isLockOnly
    ? "lock"
    : isNoHalf
      ? "trail"
      : "partial";

  const earlyLockOn = isLockOnly ? true : cfg.earlyLock !== false;
  const delayBars = Math.max(1, Math.min(50, Math.round(Number(cfg.earlyLockDelayBars ?? 10) || 10)));
  const tpRoe =
    cfg.tpMode === "rr"
      ? slRoe * (Number(cfg.tpRrMult) || 2)
      : Number(cfg.tpRoePct ?? 10);
  const tp1x = tpRoe / safeLev;

  const effLockRoe =
    cfg.lockMode === "rr"
      ? clampRound(slRoe * (Number(cfg.lockRr) || 0), -50, 50, 1)
      : Number(cfg.lockPct ?? 1);
  const earlyTrigRoe = clampRound(
    Number(cfg.earlyLockTriggerPct ?? 10) || 10,
    0.5,
    100,
    1,
  );
  const earlyTrig1x = earlyTrigRoe / safeLev;

  const gapRoe =
    cfg.trailUnit === "rr"
      ? slRoe * (Number(cfg.trailGapRr) || 1.5)
      : Number(cfg.trailGapPct ?? 10);
  const gap1x = gapRoe / safeLev;
  const feeWarn = feeRoe >= slRoe - 0.5;

  const lockLabel =
    effLockRoe === 0 ? "본전(0%)" : effLockRoe > 0 ? `+${effLockRoe}%` : `${effLockRoe}%`;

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

  const handleStyleSwitch = (nextStyle: "lock" | "partial" | "trail") => {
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
        tpRoePct: clampRound(Math.max(effLockRoe > 0 ? effLockRoe : 1, earlyTrigRoe), 0.5, 100, 1),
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
        className="w-[min(94vw,680px)] max-h-[88vh] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0b101b] text-slate-100 shadow-[0_28px_80px_rgba(0,0,0,0.88)] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h2 id="trail-modal-title" className="text-[17px] font-bold tracking-tight text-white">
              자동 손절 · 익절 규칙
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-400">
              랜덤게임 · {safeLev}배 기준 · 세트 #{curSetNo} ({curSetProg}/{setSize}판)
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="group"
              aria-label="적용 시점"
              className="inline-flex items-center rounded-lg border border-slate-700/80 bg-[#070a12] p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeQueueMode("now")}
                className={`px-2.5 h-7 rounded-md text-[11.5px] font-semibold whitespace-nowrap cursor-pointer ${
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
                className={`px-2.5 h-7 rounded-md text-[11.5px] font-semibold whitespace-nowrap cursor-pointer ${
                  queueMode === "next"
                    ? "bg-amber-500/20 text-amber-200 border border-amber-400/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                다음 세트
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {nextSetTrail && (
          <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-2 border-b border-amber-500/30 bg-amber-500/10 text-[12px] text-amber-100">
            <span>
              다음 세트(#{curSetNo + 1})부터{" "}
              <strong className="font-semibold text-amber-300">{nextSetTrail.label}</strong> 적용 예정
            </span>
            <button
              type="button"
              onClick={onCancelQueue}
              className="shrink-0 text-[11.5px] font-semibold text-amber-300 hover:text-white underline cursor-pointer"
            >
              취소
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto scroll-thin px-6 py-5 space-y-5">
          {/* Quick Presets */}
          <div>
            <div className="text-[12px] font-bold text-slate-300 mb-2">빠르게 고르기</div>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((pr) => {
                const isActive = sameCfg(cfg, pr.cfg);
                const isQueued = nextSetTrail?.id === pr.id;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => onApplyPreset(pr)}
                    className={`text-left rounded-xl border px-3 py-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? "border-emerald-400/75 bg-emerald-500/12"
                        : isQueued
                          ? "border-amber-400/70 bg-amber-500/10"
                          : "border-slate-800 bg-[#0f1624] hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[13px] font-bold text-white truncate">{pr.label}</span>
                      {(isActive || isQueued) && (
                        <span
                          className={`text-[10px] font-bold shrink-0 ${
                            isQueued ? "text-amber-300" : "text-emerald-300"
                          }`}
                        >
                          {isQueued ? "예약" : "선택됨"}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-400">{pr.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3 Plain-Korean Rules */}
          <div className="space-y-3">
            {/* Step 1: Initial Stop Loss */}
            <div className="rounded-xl border border-slate-800 bg-[#080d17] px-4 py-3.5">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-500/20 border border-rose-400/40 text-[11px] font-extrabold text-rose-300">
                  1
                </span>
                <span className="text-[13.5px] font-bold text-white">처음 손절</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-7 text-[13px] text-slate-200 leading-relaxed">
                <span>예상과 반대로 가도 최대</span>
                <span className="text-rose-300 font-bold">-</span>
                <InlineNum
                  value={draft.sl}
                  unit="%"
                  label="처음 손절"
                  min={0.5}
                  max={99}
                  step={0.5}
                  onChange={(raw) => setField("sl", raw, 0.5, 99, 1, (n) => ({ initSlPct: n }))}
                  onBlur={() => blurField("sl", 5, 0.5, 99, 1, (n) => ({ initSlPct: n }))}
                />
                <span>까지만 잃고 자동으로 끝냅니다.</span>
              </div>
              <p className="mt-1.5 pl-7 text-[11px] text-slate-400 font-mono-num">
                {safeLev}배 기준 실제 가격 약 -{sl1x.toFixed(2)}% 움직이면 손절 · 왕복 수수료 약 {feeRoe.toFixed(1)}% 포함
              </p>
            </div>

            {/* Step 2: Raise SL Rule (OR condition) */}
            <div className="rounded-xl border border-slate-800 bg-[#080d17] px-4 py-3.5">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-sky-500/20 border border-sky-400/40 text-[11px] font-extrabold text-sky-300">
                    2
                  </span>
                  <span className="text-[13.5px] font-bold text-white">손절선(SL) 올리기</span>
                </div>
                {!isLockOnly && (
                  <button
                    type="button"
                    onClick={() => onUpdateCfg({ earlyLock: !earlyLockOn })}
                    className={`px-2.5 h-6 rounded-md text-[11px] font-bold border cursor-pointer ${
                      earlyLockOn
                        ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                        : "border-slate-700 bg-slate-800 text-slate-400"
                    }`}
                  >
                    {earlyLockOn ? "켜짐" : "꺼짐"}
                  </button>
                )}
              </div>

              {earlyLockOn ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 pl-7 text-[13px] text-slate-200 leading-relaxed">
                    <span>수익이</span>
                    <span className="text-emerald-300 font-bold">+</span>
                    <InlineNum
                      value={draft.earlyLockTrigger}
                      unit="%"
                      label="SL 올릴 수익 조건"
                      min={0.5}
                      max={100}
                      step={0.5}
                      onChange={(raw) =>
                        setField("earlyLockTrigger", raw, 0.5, 100, 1, (n) => ({
                          earlyLockTriggerPct: n,
                        }))
                      }
                      onBlur={() =>
                        blurField("earlyLockTrigger", 10, 0.5, 100, 1, (n) => ({
                          earlyLockTriggerPct: n,
                        }))
                      }
                    />
                    <span className="font-bold text-sky-300">되거나</span>
                    <InlineNum
                      value={draft.earlyLockDelay}
                      unit="봉"
                      label="SL 올릴 경과 봉 조건"
                      min={1}
                      max={50}
                      step={1}
                      onChange={(raw) =>
                        setField("earlyLockDelay", raw, 1, 50, 0, (n) => ({
                          earlyLockDelayBars: Math.round(n),
                        }))
                      }
                      onBlur={() =>
                        blurField("earlyLockDelay", 10, 1, 50, 0, (n) => ({
                          earlyLockDelayBars: Math.round(n),
                        }))
                      }
                    />
                    <span>지나면 손절선을</span>
                    <InlineNum
                      value={draft.lockPct}
                      unit="%"
                      label="올릴 손절선 위치"
                      min={-50}
                      max={50}
                      step={0.5}
                      onChange={(raw) =>
                        setField("lockPct", raw, -50, 50, 1, (n) => ({
                          lockMode: "roe",
                          lockPct: n,
                          ...(isLockOnly && n >= 0.5
                            ? { tpMode: "pct", tpRoePct: Math.max(n, earlyTrigRoe) }
                            : {}),
                        }))
                      }
                      onBlur={() =>
                        blurField("lockPct", 1, -50, 50, 1, (n) => ({
                          lockMode: "roe",
                          lockPct: n,
                          ...(isLockOnly && n >= 0.5
                            ? { tpMode: "pct", tpRoePct: Math.max(n, earlyTrigRoe) }
                            : {}),
                        }))
                      }
                    />
                    <span>로 올립니다.</span>
                  </div>
                  <p className="mt-1.5 pl-7 text-[11px] text-slate-400">
                    ※ {delayBars}봉이 지나도 아직 손실 중이면 안 올리고, 종가가 {lockLabel} 이상일 때만 올립니다.
                    <span className="font-mono-num ml-1.5">
                      (+{earlyTrigRoe}% = 가격 약 +{earlyTrig1x.toFixed(2)}%)
                    </span>
                  </p>
                </>
              ) : (
                <p className="pl-7 text-[12px] text-slate-400">
                  꺼져 있습니다. 아래 3단계 목표에 닿기 전까지는 처음 손절(-{slRoe}%)을 유지합니다.
                </p>
              )}
            </div>

            {/* Step 3: How to take profit */}
            <div className="rounded-xl border border-slate-800 bg-[#080d17] px-4 py-3.5">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-extrabold text-emerald-300">
                  3
                </span>
                <span className="text-[13.5px] font-bold text-white">그 다음 수익 챙기기</span>
              </div>

              <div className="grid grid-cols-3 gap-2 pl-7 mb-3">
                {[
                  { id: "lock" as const, title: "SL만 올리고 끝까지", sub: "가장 단순" },
                  { id: "partial" as const, title: "절반 익절 + 따라가기", sub: "안정적" },
                  { id: "trail" as const, title: "전량 따라가기", sub: "큰 추세" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleStyleSwitch(m.id)}
                    className={`rounded-lg border px-2.5 py-2 text-center transition-colors cursor-pointer ${
                      styleKey === m.id
                        ? "border-emerald-400/75 bg-emerald-500/15 text-white"
                        : "border-slate-800 bg-[#0f1624] text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <div className="text-[12px] font-bold leading-tight">{m.title}</div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{m.sub}</div>
                  </button>
                ))}
              </div>

              {styleKey === "lock" ? (
                <p className="pl-7 text-[12px] text-slate-400">
                  반익절이나 고점 추적 없이, 2단계에서 올린 손절선({lockLabel})에 닿을 때까지 그냥 들고 갑니다.
                </p>
              ) : (
                <div className="space-y-2.5 pl-7 text-[13px] text-slate-200">
                  {cfg.tpMode === "close" ? (
                    <div className="flex items-center justify-between gap-2 text-[12px] text-slate-300">
                      <span>첫 수익 마감 봉에서 바로 시작합니다.</span>
                      <button
                        type="button"
                        onClick={() => onUpdateCfg({ tpMode: "pct" })}
                        className="text-sky-300 underline cursor-pointer shrink-0"
                      >
                        %로 바꾸기
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span>수익</span>
                      <span className="text-emerald-300 font-bold">+</span>
                      <InlineNum
                        value={draft.tpPct}
                        unit="%"
                        label="익절 또는 추적 시작 수익"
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
                      <span>
                        가 되면{" "}
                        {styleKey === "partial" ? `${halfPct}% 먼저 익절하고 따라갑니다.` : "따라가기를 시작합니다."}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono-num">
                        (가격 +{tp1x.toFixed(2)}%)
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <span>따라가는 방식:</span>
                    <div className="inline-flex rounded-md border border-slate-700/80 bg-[#070a12] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onUpdateCfg({ trailMode: "step" })}
                        className={`px-2.5 h-6 rounded font-semibold cursor-pointer ${
                          cfg.trailMode === "step"
                            ? "bg-sky-500/25 text-sky-200"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        칸 단위(박스)
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateCfg({ trailMode: "gap" })}
                        className={`px-2.5 h-6 rounded font-semibold cursor-pointer ${
                          cfg.trailMode !== "step"
                            ? "bg-sky-500/25 text-sky-200"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        고점 대비 밀림
                      </button>
                    </div>
                    <InlineNum
                      value={draft.gapPct}
                      unit="%"
                      label="따라가는 간격"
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
                    <span className="text-[11px] text-slate-400 font-mono-num">
                      (가격 {gap1x.toFixed(2)}%)
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Extra Options & Saved Combos */}
          <div className="rounded-xl border border-slate-800/80 bg-[#080c14]">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-[12px] font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              <span>더 자세한 설정 (반익절 비중 · 시간 제한 · 내 설정 저장)</span>
              {showMore ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showMore && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 space-y-3.5 text-[12px] text-slate-300">
                {styleKey === "partial" && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>먼저 익절할 비중 (기본 50%)</span>
                    <InlineNum
                      value={draft.half}
                      unit="%"
                      label="반익절 비중"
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
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>시간 제한 (0 = 사용 안 함)</span>
                  <InlineNum
                    value={draft.timeHalf}
                    unit="봉"
                    label="시간 제한"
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

                {styleKey !== "lock" && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>3단계 시작 방식</span>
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

                <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between text-[11.5px] font-semibold text-slate-300">
                    <span>내 설정 저장하기</span>
                    <span className="font-mono-num text-slate-500">{customPresets.length} / 6</span>
                  </div>
                  {customPresets.length > 0 && (
                    <div className="space-y-1.5">
                      {customPresets.map((pr) => {
                        const isActive = sameCfg(cfg, pr.cfg);
                        return (
                          <div
                            key={pr.id}
                            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                              isActive
                                ? "border-emerald-400/70 bg-emerald-500/12"
                                : "border-slate-800 bg-[#0f1624]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onApplyPreset(pr)}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="text-[12px] font-semibold text-white truncate">
                                {pr.label}
                              </div>
                              <div className="font-mono-num text-[10px] text-slate-400 truncate">
                                {formatShort(pr.cfg)}
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCustom(pr.id)}
                              aria-label={`${pr.label} 삭제`}
                              className="shrink-0 w-6 h-6 rounded text-[14px] text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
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
                      placeholder="이름 (예: 내 기본 설정)"
                      className="flex-1 min-w-0 h-8 rounded-lg border border-slate-700 bg-[#070b12] px-2.5 text-[12px] text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="shrink-0 h-8 px-3 rounded-lg border border-sky-400/50 bg-sky-500/20 hover:bg-sky-500/30 text-[12px] font-semibold text-sky-100 cursor-pointer"
                    >
                      저장
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer: Simple 1-line summary */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 border-t border-slate-800 bg-[#080c14]">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[12.5px] leading-relaxed text-slate-200">
              <strong className="text-white">요약:</strong>{" "}
              <span className="text-rose-300 font-semibold">-{slRoe}% 손절</span>
              {" → "}
              {earlyLockOn ? (
                <>
                  <span className="text-emerald-300 font-semibold">+{earlyTrigRoe}%</span> 벌거나{" "}
                  <span className="text-sky-300 font-semibold">{delayBars}봉</span> 지나면 손절선을{" "}
                  <strong className="text-sky-200">{lockLabel}</strong>로 올림
                  {" → "}
                </>
              ) : null}
              {styleKey === "lock" ? (
                "그대로 끝까지 보유"
              ) : cfg.tpMode === "close" ? (
                `첫 수익봉부터 ${gapRoe}% ${cfg.trailMode === "step" ? "칸 단위로" : "고점 대비"} 추적`
              ) : (
                <>
                  <span className="text-emerald-300 font-semibold">+{tpRoe}%</span>에서{" "}
                  {halfPct === 0 ? "전량 " : `${halfPct}% 익절 후 `}
                  {gapRoe}% {cfg.trailMode === "step" ? "칸 단위로" : "고점 대비"} 추적
                </>
              )}
            </p>
            {feeWarn && (
              <p className="text-[11px] text-amber-300">
                현재 왕복 수수료({feeRoe.toFixed(1)}%)가 손절 폭(-{slRoe}%)과 가까워 실제 손실이 조금 더 클 수 있어요.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 h-9 px-6 rounded-lg bg-emerald-500/20 border border-emerald-400/60 hover:bg-emerald-500/30 text-[13px] font-bold text-emerald-100 whitespace-nowrap cursor-pointer"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  );
};
