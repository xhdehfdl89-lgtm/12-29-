import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

export interface TrailCfg {
  enabled: boolean;
  presetId?: string;
  presetLabel?: string;
  initSlPct: number;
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
  trailMode: "gap" | "step";
  timeHalfBars: number;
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
  tpRr: string;
  tpPct: string;
  lockRr: string;
  lockPct: string;
  gapRr: string;
  gapPct: string;
  timeHalf: string;
}

function makeDraft(cfg: TrailCfg): DraftValues {
  const hr = cfg.noHalf || Number(cfg.halfRatio) === 0 ? 0 : Math.round((Number(cfg.halfRatio) || 0.5) * 100);
  return {
    sl: String(cfg.initSlPct ?? 5),
    half: String(hr),
    tpRr: String(cfg.tpRrMult ?? 2),
    tpPct: String(cfg.tpRoePct ?? 10),
    lockRr: String(cfg.lockRr ?? 0.5),
    lockPct: String(cfg.lockPct ?? 2.5),
    gapRr: String(cfg.trailGapRr ?? 1.5),
    gapPct: String(cfg.trailGapPct ?? 15),
    timeHalf: String(Math.round(Number(cfg.timeHalfBars) || 0)),
  };
}

function clampRound(val: number, min: number, max: number, digits = 1): number {
  const clamped = Math.max(min, Math.min(max, val));
  const f = Math.pow(10, digits);
  return Math.round(clamped * f) / f;
}

function NumberRow(props: {
  label: string;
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
  const { label, hint, value, unit, min, max, step, onChange, onBlur, controls } = props;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 border-b border-slate-800/80 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[14px] font-semibold text-slate-100">{label}</span>
          {controls}
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-400">{hint}</p>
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
          className="w-24 h-10 rounded-lg border border-slate-700 bg-[#080c14] px-3 text-right font-mono-num text-[15px] font-semibold text-white outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
        />
        <span className="w-7 text-[13px] font-medium text-slate-400">{unit}</span>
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

  useEffect(() => {
    if (open) {
      setDraft(makeDraft(cfg));
    }
  }, [open, cfg.presetId, cfg.initSlPct, cfg.halfRatio, cfg.noHalf, cfg.tpMode, cfg.tpRrMult, cfg.tpRoePct, cfg.lockMode, cfg.lockRr, cfg.lockPct, cfg.trailUnit, cfg.trailGapRr, cfg.trailGapPct, cfg.trailMode, cfg.timeHalfBars]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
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
  const halfPct = cfg.noHalf || Number(cfg.halfRatio) === 0 ? 0 : Math.round((Number(cfg.halfRatio) || 0.5) * 100);
  const tpRr = Number(cfg.tpRrMult) || 2;
  const tpRoe = cfg.tpMode === "rr" ? slRoe * tpRr : Number(cfg.tpRoePct) || 10;
  const tp1x = tpRoe / safeLev;
  const gapRoe = cfg.trailUnit === "rr" ? slRoe * (Number(cfg.trailGapRr) || 1.5) : Number(cfg.trailGapPct) || 15;
  const feeWarn = feeRoe >= slRoe - 0.5;
  const lockText =
    cfg.lockMode === "rr"
      ? Number(cfg.lockRr) === 0
        ? "본전"
        : Number(cfg.lockRr) > 0
          ? `손절 폭의 +${cfg.lockRr}배 이익`
          : `손절 폭의 ${cfg.lockRr}배`
      : Number(cfg.lockPct) === 0
        ? "본전"
        : Number(cfg.lockPct) > 0
          ? `+${cfg.lockPct}% 이익`
          : `${cfg.lockPct}%`;
  const gapLabel =
    cfg.trailUnit === "rr"
      ? `손절 폭의 ${cfg.trailGapRr}배(${gapRoe.toFixed(1)}%)`
      : `${cfg.trailGapPct}%`;

  const setField = (
    key: keyof DraftValues,
    raw: string,
    min: number,
    max: number,
    digits: number,
    apply: (n: number) => Partial<TrailCfg>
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
    apply: (n: number) => Partial<TrailCfg>
  ) => {
    const raw = draft[key].trim();
    const num = raw === "" || raw === "-" ? fallback : Number(raw);
    const finalVal = Number.isFinite(num) ? clampRound(num, min, max, digits) : fallback;
    setDraft((prev) => ({ ...prev, [key]: String(finalVal) }));
    onUpdateCfg(apply(finalVal));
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
        className="w-[min(94vw,980px)] max-h-[88vh] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0b101b] text-slate-100 shadow-[0_28px_80px_rgba(0,0,0,0.88)] overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-6 sm:px-8 py-5 border-b border-slate-800">
          <div className="min-w-0">
            <h2 id="trail-modal-title" className="text-[19px] font-bold tracking-tight text-white">
              세트 #{curSetNo} 전략 설정
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-slate-400">
              <span>{isGameMode ? "랜덤게임" : "봉판단"}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{curSetProg} / 20판 진행 중</span>
              <span aria-hidden="true">·</span>
              <span>
                현재 적용:{" "}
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
                className={`px-3.5 h-8 rounded-md text-[12.5px] font-semibold whitespace-nowrap transition-colors ${
                  queueMode === "now"
                    ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                지금 바로 적용
              </button>
              <button
                type="button"
                onClick={() => onChangeQueueMode("next")}
                className={`px-3.5 h-8 rounded-md text-[12.5px] font-semibold whitespace-nowrap transition-colors ${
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
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-700/80 bg-slate-900/70 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Queued notice */}
        {nextSetTrail && (
          <div className="shrink-0 flex items-center justify-between gap-4 px-6 sm:px-8 py-2.5 border-b border-amber-500/30 bg-amber-500/10 text-[12.5px] text-amber-100">
            <span>
              다음 세트(#{curSetNo + 1})가 시작되면{" "}
              <strong className="font-semibold text-amber-300">{nextSetTrail.label}</strong> 전략으로 자동 바뀝니다.
            </span>
            <button
              type="button"
              onClick={onCancelQueue}
              className="shrink-0 text-[12px] font-semibold text-amber-300 hover:text-white underline cursor-pointer"
            >
              예약 취소
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto scroll-thin px-6 sm:px-8 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left column: Friendly presets + Saved combos */}
            <section className="lg:col-span-6 space-y-6">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-3.5">
                  <h3 className="text-[14.5px] font-bold text-white">추천 전략 고르기</h3>
                  <span className="text-[12px] text-slate-400">
                    {queueMode === "next" ? "누르면 다음 세트에 예약됩니다" : "누르면 바로 적용됩니다"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {presets.map((pr) => {
                    const isActive = sameCfg(cfg, pr.cfg);
                    const isQueued = nextSetTrail?.id === pr.id;
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => onApplyPreset(pr)}
                        className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                          pr.id === "btc_opt" ? "sm:col-span-2 " : ""
                        }${
                          isActive
                            ? "border-emerald-400/75 bg-emerald-500/12"
                            : isQueued
                              ? "border-amber-400/70 bg-amber-500/10"
                              : pr.id === "btc_opt"
                                ? "border-sky-400/45 bg-sky-500/[0.08] hover:border-sky-400/75 hover:bg-sky-500/[0.13]"
                                : "border-slate-800 bg-[#0f1624] hover:border-slate-600 hover:bg-[#141d2e]"
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[14.5px] font-bold text-white">{pr.label}</span>
                          <span
                            className={`text-[11px] font-semibold whitespace-nowrap ${
                              isActive
                                ? "text-emerald-300"
                                : isQueued
                                  ? "text-amber-300"
                                  : "text-slate-400"
                            }`}
                          >
                            {isQueued ? "예약됨" : isActive ? "적용 중" : pr.tag}
                          </span>
                        </div>
                        <p className="mt-2 text-[12px] leading-relaxed text-slate-300/90">
                          {pr.desc}
                        </p>
                        <div className="mt-3 pt-2.5 border-t border-slate-800/80 font-mono-num text-[11px] text-slate-400">
                          {formatShort(pr.cfg)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved custom combos */}
              <div className="pt-5 border-t border-slate-800">
                <div className="flex items-baseline justify-between gap-2 mb-3">
                  <h3 className="text-[13.5px] font-bold text-slate-200">내가 저장한 조합</h3>
                  <span className="font-mono-num text-[11.5px] text-slate-400">
                    {customPresets.length} / 6
                  </span>
                </div>

                {customPresets.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
                    {customPresets.map((pr) => {
                      const isActive = sameCfg(cfg, pr.cfg);
                      const isQueued = nextSetTrail?.id === pr.id;
                      return (
                        <div
                          key={pr.id}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 ${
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
                            <div className="text-[13px] font-semibold text-white truncate">
                              {pr.label}
                            </div>
                            <div className="mt-0.5 font-mono-num text-[11px] text-slate-400 truncate">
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
                    placeholder="현재 설정 이름 (예: 내 단타용)"
                    className="flex-1 min-w-0 h-10 rounded-lg border border-slate-700 bg-[#080c14] px-3 text-[13px] text-white placeholder:text-slate-500 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
                  />
                  <button
                    type="submit"
                    className="shrink-0 h-10 px-4 rounded-lg border border-sky-400/50 bg-sky-500/20 hover:bg-sky-500/30 text-[13px] font-semibold text-sky-100 whitespace-nowrap cursor-pointer"
                  >
                    조합 저장
                  </button>
                </form>
              </div>
            </section>

            {/* Right column: Direct numeric inputs */}
            <section className="lg:col-span-6 lg:pl-6 lg:border-l lg:border-slate-800">
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <h3 className="text-[14.5px] font-bold text-white">숫자로 직접 조절</h3>
                <span className="font-mono-num text-[12px] text-slate-400">
                  현재 {safeLev}배 기준 · 왕복 수수료 {feeRoe.toFixed(1)}%
                </span>
              </div>
              <p className="text-[12px] text-slate-400 mb-3">
                칸을 누르고 숫자키로 원하는 값을 바로 입력하면 즉시 반영됩니다.
              </p>

              <div className="divide-y-0">
                <NumberRow
                  label="손절 폭"
                  hint={`배율 적용 기준 손실 한도입니다. (${safeLev}배에서 가격이 ${sl1x.toFixed(2)}% 반대로 가면 정리)`}
                  value={draft.sl}
                  unit="%"
                  min={0.5}
                  max={99}
                  step={0.5}
                  onChange={(raw) =>
                    setField("sl", raw, 0.5, 99, 1, (n) => ({
                      initSlPct: n,
                      ...(cfg.lockMode === "rr" ? { lockPct: clampRound(n * (Number(cfg.lockRr) || 0), -50, 50, 1) } : {}),
                      ...(cfg.trailUnit === "rr" ? { trailGapPct: clampRound(n * (Number(cfg.trailGapRr) || 1.5), 5, 100, 1) } : {}),
                    }))
                  }
                  onBlur={() =>
                    blurField("sl", 5, 0.5, 99, 1, (n) => ({
                      initSlPct: n,
                    }))
                  }
                />

                <NumberRow
                  label="먼저 챙길 비중 (반익절)"
                  hint={
                    halfPct === 0
                      ? "0%로 두면 중간에 팔지 않고 끝까지 들고갑니다."
                      : `목표에 닿으면 ${halfPct}%를 먼저 챙기고, 나머지 ${100 - halfPct}%는 끝까지 따라갑니다.`
                  }
                  value={draft.half}
                  unit="%"
                  min={0}
                  max={90}
                  step={5}
                  onChange={(raw) =>
                    setField("half", raw, 0, 90, 0, (n) => ({
                      halfRatio: n === 0 ? 0 : Math.round((n / 100) * 100) / 100,
                      noHalf: n === 0,
                    }))
                  }
                  onBlur={() =>
                    blurField("half", 50, 0, 90, 0, (n) => ({
                      halfRatio: n === 0 ? 0 : Math.round((n / 100) * 100) / 100,
                      noHalf: n === 0,
                    }))
                  }
                />

                {/* Target row with simple mode selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 border-b border-slate-800/80">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[14px] font-semibold text-slate-100">
                        {halfPct === 0 ? "추적 시작 목표" : "1차 익절 목표"}
                      </span>
                      <div className="inline-flex items-center rounded-md border border-slate-700/80 bg-[#070a12] p-0.5 text-[11px]">
                        {(
                          [
                            { id: "rr", label: "손절 배수" },
                            { id: "pct", label: "수익률 %" },
                            { id: "close", label: "첫 수익봉" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateCfg({ tpMode: opt.id })}
                            className={`px-2 h-6 rounded text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                              cfg.tpMode === opt.id
                                ? "bg-sky-500/25 text-sky-200"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                      {cfg.tpMode === "close"
                        ? "진입 후 수익으로 마감된 첫 봉 종가에서 바로 보호 규칙을 시작합니다."
                        : cfg.tpMode === "rr"
                          ? `손절 폭의 몇 배 수익(+${tpRoe.toFixed(1)}% · 가격 ${tp1x.toFixed(2)}%)에서 시작할까요?`
                          : `이 수익률(가격 ${(Number(cfg.tpRoePct) / safeLev).toFixed(2)}%)에 닿으면 시작합니다.`}
                    </p>
                  </div>
                  {cfg.tpMode === "close" ? (
                    <span className="text-[12.5px] font-medium text-slate-400 shrink-0 pr-2">자동 감지</span>
                  ) : cfg.tpMode === "rr" ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0.5}
                        max={10}
                        step={0.1}
                        value={draft.tpRr}
                        onChange={(e) =>
                          setField("tpRr", e.target.value, 0.5, 10, 1, (n) => ({
                            tpMode: "rr",
                            tpRrMult: n,
                            tpRoePct: clampRound(slRoe * n, 0.5, 100, 1),
                          }))
                        }
                        onBlur={() =>
                          blurField("tpRr", 2, 0.5, 10, 1, (n) => ({
                            tpMode: "rr",
                            tpRrMult: n,
                            tpRoePct: clampRound(slRoe * n, 0.5, 100, 1),
                          }))
                        }
                        aria-label="목표 배수"
                        className="w-24 h-10 rounded-lg border border-slate-700 bg-[#080c14] px-3 text-right font-mono-num text-[15px] font-semibold text-white outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
                      />
                      <span className="w-7 text-[13px] font-medium text-slate-400">배</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0.5}
                        max={100}
                        step={0.5}
                        value={draft.tpPct}
                        onChange={(e) =>
                          setField("tpPct", e.target.value, 0.5, 100, 1, (n) => ({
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
                        aria-label="목표 수익률"
                        className="w-24 h-10 rounded-lg border border-slate-700 bg-[#080c14] px-3 text-right font-mono-num text-[15px] font-semibold text-white outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
                      />
                      <span className="w-7 text-[13px] font-medium text-slate-400">%</span>
                    </div>
                  )}
                </div>

                {/* Protection floor */}
                <NumberRow
                  label="도달 후 지키는 선"
                  hint="목표에 닿은 뒤 남은 물량의 최소 방어선입니다. 0은 본전, 음수는 약간의 손실 허용입니다."
                  value={cfg.lockMode === "rr" ? draft.lockRr : draft.lockPct}
                  unit={cfg.lockMode === "rr" ? "배" : "%"}
                  min={cfg.lockMode === "rr" ? -2 : -50}
                  max={cfg.lockMode === "rr" ? 5 : 50}
                  step={cfg.lockMode === "rr" ? 0.1 : 0.5}
                  controls={
                    <div className="inline-flex items-center rounded-md border border-slate-700/80 bg-[#070a12] p-0.5 text-[11px]">
                      {(
                        [
                          { id: "rr", label: "손절 배수" },
                          { id: "roe", label: "수익률 %" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateCfg({ lockMode: opt.id })}
                          className={`px-2 h-6 rounded text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                            cfg.lockMode === opt.id
                              ? "bg-sky-500/25 text-sky-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  }
                  onChange={(raw) =>
                    cfg.lockMode === "rr"
                      ? setField("lockRr", raw, -2, 5, 1, (n) => ({
                          lockMode: "rr",
                          lockRr: n,
                          lockPct: clampRound(slRoe * n, -50, 50, 1),
                        }))
                      : setField("lockPct", raw, -50, 50, 1, (n) => ({
                          lockMode: "roe",
                          lockPct: n,
                        }))
                  }
                  onBlur={() =>
                    cfg.lockMode === "rr"
                      ? blurField("lockRr", 0, -2, 5, 1, (n) => ({
                          lockMode: "rr",
                          lockRr: n,
                          lockPct: clampRound(slRoe * n, -50, 50, 1),
                        }))
                      : blurField("lockPct", 0, -50, 50, 1, (n) => ({
                          lockMode: "roe",
                          lockPct: n,
                        }))
                  }
                />

                {/* Trailing gap */}
                <NumberRow
                  label="따라가는 간격"
                  hint="최고점에서 이 간격만큼 되돌리면 나머지를 자동 정리합니다. 클수록 큰 파동을 오래 견딥니다."
                  value={cfg.trailUnit === "rr" ? draft.gapRr : draft.gapPct}
                  unit={cfg.trailUnit === "rr" ? "배" : "%"}
                  min={cfg.trailUnit === "rr" ? 0.5 : 5}
                  max={cfg.trailUnit === "rr" ? 6 : 100}
                  step={cfg.trailUnit === "rr" ? 0.1 : 1}
                  controls={
                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex items-center rounded-md border border-slate-700/80 bg-[#070a12] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onUpdateCfg({ trailUnit: "rr" })}
                          className={`px-2 h-6 rounded text-[11px] font-medium cursor-pointer ${
                            cfg.trailUnit === "rr"
                              ? "bg-sky-500/25 text-sky-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          배수
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateCfg({ trailUnit: "roe" })}
                          className={`px-2 h-6 rounded text-[11px] font-medium cursor-pointer ${
                            cfg.trailUnit === "roe"
                              ? "bg-sky-500/25 text-sky-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          %
                        </button>
                      </div>
                      <div className="inline-flex items-center rounded-md border border-slate-700/80 bg-[#070a12] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onUpdateCfg({ trailMode: "gap" })}
                          className={`px-2 h-6 rounded text-[11px] font-medium cursor-pointer ${
                            cfg.trailMode === "gap"
                              ? "bg-sky-500/25 text-sky-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          부드럽게
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateCfg({ trailMode: "step" })}
                          className={`px-2 h-6 rounded text-[11px] font-medium cursor-pointer ${
                            cfg.trailMode === "step"
                              ? "bg-sky-500/25 text-sky-200"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          계단식
                        </button>
                      </div>
                    </div>
                  }
                  onChange={(raw) =>
                    cfg.trailUnit === "rr"
                      ? setField("gapRr", raw, 0.5, 6, 1, (n) => ({
                          trailUnit: "rr",
                          trailGapRr: n,
                          trailGapPct: clampRound(slRoe * n, 5, 100, 1),
                        }))
                      : setField("gapPct", raw, 5, 100, 1, (n) => ({
                          trailUnit: "roe",
                          trailGapPct: n,
                        }))
                  }
                  onBlur={() =>
                    cfg.trailUnit === "rr"
                      ? blurField("gapRr", 1.5, 0.5, 6, 1, (n) => ({
                          trailUnit: "rr",
                          trailGapRr: n,
                          trailGapPct: clampRound(slRoe * n, 5, 100, 1),
                        }))
                      : blurField("gapPct", 15, 5, 100, 1, (n) => ({
                          trailUnit: "roe",
                          trailGapPct: n,
                        }))
                  }
                />

                {/* Optional time-based partial take-profit */}
                <NumberRow
                  label={halfPct === 0 ? "시간 제한 보호" : "시간 제한 반익절"}
                  hint={
                    halfPct === 0
                      ? "몇 봉이 지나도 목표에 못 닿으면 수익 중일 때 보호 추적을 미리 시작합니다. 0이면 사용하지 않습니다."
                      : "몇 봉이 지나도 목표에 못 닿으면 종가에서 미리 덜어냅니다. 0이면 사용하지 않습니다."
                  }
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
            </section>
          </div>
        </div>

        {/* Footer summary */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-6 sm:px-8 py-4 border-t border-slate-800 bg-[#080c14]">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[12.5px] leading-relaxed text-slate-200">
              <strong className="font-semibold text-white">{safeLev}배 기준 요약:</strong>{" "}
              가격이 <span className="font-mono-num text-rose-300">{sl1x.toFixed(2)}%</span> 밀리면 손절(-{slRoe}%),{" "}
              {cfg.tpMode === "close"
                ? "첫 수익봉 종가에서 "
                : (
                  <>
                    <span className="font-mono-num text-emerald-300">{tp1x.toFixed(2)}%</span> 오르면{" "}
                  </>
                )}
              {halfPct === 0 ? "전체 물량을 " : `${halfPct}%를 먼저 챙기고 나머지는 `}
              {lockText} 선을 지킨 채 {gapLabel} 간격({cfg.trailMode === "step" ? "계단식" : "부드럽게"})으로 따라갑니다.
            </p>
            {feeWarn && (
              <p className="text-[12px] text-amber-300">
                참고: 현재 왕복 수수료({feeRoe.toFixed(1)}%)가 손절 폭({slRoe}%)에 가까워 실제 손실이 -{(slRoe + feeRoe).toFixed(1)}%까지 커질 수 있습니다.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 h-10 px-6 rounded-lg bg-emerald-500/20 border border-emerald-400/60 hover:bg-emerald-500/30 text-[13.5px] font-bold text-emerald-100 whitespace-nowrap cursor-pointer"
          >
            완료
          </button>
        </div>
      </div>
    </div>
  );
};
