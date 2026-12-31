import { useEffect, useState } from "react";

export type ShortcutCategory =
  | "화면 · 패널"
  | "게임 · 매매"
  | "차트 이동 · 시간봉"
  | "목록 · 초기화 · 작도";

export const SHORTCUT_CATEGORIES: ShortcutCategory[] = [
  "화면 · 패널",
  "게임 · 매매",
  "차트 이동 · 시간봉",
  "목록 · 초기화 · 작도",
];

export interface ShortcutBinding {
  code: string;
  key?: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export type ShortcutActionId =
  | "toggleWings"
  | "openShortcuts"
  | "openPaste"
  | "holdTfStats"
  | "holdProcedure"
  | "latest1m"
  | "startGame"
  | "startCandleGame"
  | "startReview"
  | "startFailReview"
  | "closeCancelAndUndo"
  | "halfClose"
  | "cancelOrClose"
  | "toggleSltp"
  | "togglePastTrades"
  | "jumpLatestPastTrade"
  | "jumpPrevPastTrade"
  | "nudgeLimitLong"
  | "nudgeLimitShort"
  | "stepNext"
  | "stepPrev"
  | "panLeft"
  | "panRight"
  | "panLeftAlt"
  | "panRightAlt"
  | "cycleProcedure"
  | "tf4h"
  | "tf1d"
  | "openGameList"
  | "nextTrade"
  | "prevTradeList"
  | "nextTradeList"
  | "resetAllHistory"
  | "resetCurrentSet"
  | "holdContextMenu"
  | "undoDrawing";

export interface ShortcutActionDef {
  id: ShortcutActionId;
  category: ShortcutCategory;
  label: string;
  hint?: string;
  defaultBinding: ShortcutBinding;
  allowShift?: boolean;
  allowAlt?: boolean;
  secondaryLabel?: string;
  hold?: boolean;
}

export const SHORTCUT_DEFS: ShortcutActionDef[] = [
  // 화면 · 패널
  {
    id: "toggleWings",
    category: "화면 · 패널",
    label: "양쪽 날개(매매 목록 + AI 질문) 열기/닫기",
    hint: "열려 있으면 닫고, 하나라도 닫혀 있으면 모두 열기",
    defaultBinding: { code: "KeyF", key: "f" },
  },
  {
    id: "openShortcuts",
    category: "화면 · 패널",
    label: "단축키 안내 & 설정 열기",
    hint: "상단 ? 버튼으로도 언제든 열 수 있음",
    defaultBinding: { code: "Slash", key: "?", shift: true },
  },
  {
    id: "openPaste",
    category: "화면 · 패널",
    label: "거래 내역 붙여넣기 입력창 열기",
    defaultBinding: { code: "Enter", key: "Enter" },
  },
  {
    id: "holdTfStats",
    category: "화면 · 패널",
    label: "전체 게임 매매 현황 보기 (길게 누름)",
    hint: "봉판단 + 랜덤 통합 · 떼면 닫힘",
    defaultBinding: { code: "Backquote", key: "`" },
    hold: true,
  },
  {
    id: "holdProcedure",
    category: "화면 · 패널",
    label: "현재 세트 현황만 보기 (길게 누름)",
    hint: "떼면 닫힘",
    defaultBinding: { code: "Tab", key: "Tab" },
    hold: true,
  },
  {
    id: "latest1m",
    category: "화면 · 패널",
    label: "설정한 매매모드 최신 차트로 이동",
    hint: "종목·분봉 유지",
    defaultBinding: { code: "KeyE", key: "e" },
  },

  // 게임 · 매매
  {
    id: "startGame",
    category: "게임 · 매매",
    label: "랜덤 게임 시작",
    hint: "결과창이 떠 있을 때도 새 판 시작",
    defaultBinding: { code: "KeyQ", key: "q" },
  },
  {
    id: "startCandleGame",
    category: "게임 · 매매",
    label: "봉판단 게임 시작",
    hint: "선택 종목 · 시간봉 고정",
    defaultBinding: { code: "KeyW", key: "w" },
  },
  {
    id: "startReview",
    category: "게임 · 매매",
    label: "현재 구간 블라인드 복기 연습",
    hint: "현재 모드 · 10x",
    defaultBinding: { code: "KeyV", key: "v" },
  },
  {
    id: "startFailReview",
    category: "게임 · 매매",
    label: "복습 랜덤게임 (지난 패배 차트)",
    hint: "동일 시작봉·구역 무한 복습",
    defaultBinding: { code: "KeyR", key: "r" },
  },
  {
    id: "closeCancelAndUndo",
    category: "게임 · 매매",
    label: "포지션 청산 / 예약 취소 + 최근 그림 삭제",
    defaultBinding: { code: "KeyS", key: "s" },
  },
  {
    id: "halfClose",
    category: "게임 · 매매",
    label: "반익반본 (50% 익절 · +1% 수익 SL 이동)",
    hint: "수익률 +1% 미만 시 본절 SL 보호 · 포지션 보유 중 R 키도 지원",
    defaultBinding: { code: "KeyD", key: "d" },
  },
  {
    id: "cancelOrClose",
    category: "게임 · 매매",
    label: "지정가 취소 / 포지션 청산 / 선택 작도 삭제",
    defaultBinding: { code: "Backspace", key: "Backspace" },
    secondaryLabel: "보조: Delete",
  },
  {
    id: "toggleSltp",
    category: "게임 · 매매",
    label: "SL/TP 모드 전환",
    hint: "포지션·예약 보유 중 동작",
    defaultBinding: { code: "KeyT", key: "t" },
  },
  {
    id: "togglePastTrades",
    category: "목록 · 초기화 · 작도",
    label: "과거 매매 내역 표시 ON/OFF",
    hint: "차트의 과거 매매·지정가 표시 켜기/끄기 (어디서나 동작)",
    defaultBinding: { code: "NumpadSubtract" },
  },
  {
    id: "jumpLatestPastTrade",
    category: "목록 · 초기화 · 작도",
    label: "다음/최신 과거 매매로 이동 (앞으로 돌리기)",
    hint: "과거 구간에서 최신 방향으로 1건씩 자동 애니메이션 복기 (어디서나 동작)",
    defaultBinding: { code: "Numpad2" },
  },
  {
    id: "jumpPrevPastTrade",
    category: "목록 · 초기화 · 작도",
    label: "이전 과거 매매로 이동 (뒤로 돌리기)",
    hint: "최신 기록에서 과거 방향으로 1건씩 자동 애니메이션 복기 (어디서나 동작)",
    defaultBinding: { code: "Numpad5" },
  },
  {
    id: "nudgeLimitLong",
    category: "게임 · 매매",
    label: "지정가 롱 배치 / ↑ 조절 (봉판단 롱)",
    hint: "Shift=SL · Alt=초정밀",
    defaultBinding: { code: "ArrowUp", key: "ArrowUp" },
    allowShift: true,
    allowAlt: true,
  },
  {
    id: "nudgeLimitShort",
    category: "게임 · 매매",
    label: "지정가 숏 배치 / ↓ 조절 (봉판단 숏)",
    hint: "Shift=SL · Alt=초정밀",
    defaultBinding: { code: "ArrowDown", key: "ArrowDown" },
    allowShift: true,
    allowAlt: true,
  },

  // 차트 이동 · 시간봉
  {
    id: "stepNext",
    category: "차트 이동 · 시간봉",
    label: "다음 봉 진행 / 게임 실행",
    hint: "Space 1~20봉 설정 연동",
    defaultBinding: { code: "Space", key: " " },
    secondaryLabel: "보조: ] / .",
  },
  {
    id: "stepPrev",
    category: "차트 이동 · 시간봉",
    label: "이전 봉 되돌리기 (-1봉)",
    defaultBinding: { code: "BracketLeft", key: "[" },
    secondaryLabel: "보조: ,",
  },
  {
    id: "panLeft",
    category: "차트 이동 · 시간봉",
    label: "차트 좌 이동",
    hint: "Shift 조합 시 빠른 이동",
    defaultBinding: { code: "ArrowLeft", key: "ArrowLeft" },
    allowShift: true,
  },
  {
    id: "panRight",
    category: "차트 이동 · 시간봉",
    label: "차트 우 이동",
    hint: "Shift 조합 시 빠른 이동",
    defaultBinding: { code: "ArrowRight", key: "ArrowRight" },
    allowShift: true,
  },
  {
    id: "panLeftAlt",
    category: "차트 이동 · 시간봉",
    label: "차트 좌 이동 (보조 키)",
    hint: "Shift 조합 시 빠른 이동",
    defaultBinding: { code: "Numpad1" },
    allowShift: true,
  },
  {
    id: "panRightAlt",
    category: "차트 이동 · 시간봉",
    label: "차트 우 이동 (보조 키)",
    hint: "Shift 조합 시 빠른 이동",
    defaultBinding: { code: "Numpad3" },
    allowShift: true,
  },
  {
    id: "cycleProcedure",
    category: "차트 이동 · 시간봉",
    label: "현재가 4시간봉 · 1시간봉 전환",
    hint: "Shift 조합 시 역방향 전환",
    defaultBinding: { code: "KeyA", key: "a" },
    allowShift: true,
  },
  {
    id: "tf4h",
    category: "차트 이동 · 시간봉",
    label: "타임프레임 전환 (4H / 1H)",
    defaultBinding: { code: "Numpad4" },
  },
  {
    id: "tf1d",
    category: "차트 이동 · 시간봉",
    label: "타임프레임 전환 (1D / 4H)",
    defaultBinding: { code: "Numpad6" },
  },

  // 목록 · 초기화 · 작도
  {
    id: "openGameList",
    category: "목록 · 초기화 · 작도",
    label: "랜덤게임 매매 목록 열기",
    defaultBinding: { code: "Digit4", key: "4" },
  },
  {
    id: "nextTrade",
    category: "목록 · 초기화 · 작도",
    label: "선택 목록 매매 내역 1건씩 순환",
    defaultBinding: { code: "Digit5", key: "5" },
  },
  {
    id: "prevTradeList",
    category: "목록 · 초기화 · 작도",
    label: "이전 매매 내역 이동",
    defaultBinding: { code: "PageUp", key: "PageUp" },
  },
  {
    id: "nextTradeList",
    category: "목록 · 초기화 · 작도",
    label: "다음 매매 내역 이동",
    defaultBinding: { code: "PageDown", key: "PageDown" },
  },
  {
    id: "resetAllHistory",
    category: "목록 · 초기화 · 작도",
    label: "전체 매매내역 + 전광판 즉시 초기화",
    defaultBinding: { code: "KeyZ", key: "z" },
  },
  {
    id: "resetCurrentSet",
    category: "목록 · 초기화 · 작도",
    label: "지금 진행 중인 매매세트 즉시 초기화",
    defaultBinding: { code: "KeyX", key: "x" },
  },
  {
    id: "holdContextMenu",
    category: "목록 · 초기화 · 작도",
    label: "그림 전체 삭제 (탭) / 우클릭 메뉴 (길게)",
    defaultBinding: { code: "KeyC", key: "c" },
    hold: true,
  },
  {
    id: "undoDrawing",
    category: "목록 · 초기화 · 작도",
    label: "마지막 작도 실행 취소",
    defaultBinding: { code: "KeyZ", key: "z", ctrl: true },
  },
];

const DEF_MAP = new Map<ShortcutActionId, ShortcutActionDef>(
  SHORTCUT_DEFS.map((d) => [d.id, d])
);

const STORAGE_KEY = "tr_custom_shortcuts_v1";

type OverrideMap = Partial<Record<ShortcutActionId, ShortcutBinding | null>>;

const RESERVED_CODES = new Set([
  "Escape",
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "CapsLock",
  "NumLock",
  "ScrollLock",
  "HangulMode",
  "HanjaMode",
  "Lang1",
  "Lang2",
  "ContextMenu",
]);

function normalizeBinding(b: unknown): ShortcutBinding | null {
  if (!b || typeof b !== "object") return null;
  const raw = b as Record<string, unknown>;
  if (typeof raw.code !== "string" || !raw.code.trim()) return null;
  const out: ShortcutBinding = { code: raw.code };
  if (typeof raw.key === "string" && raw.key.length > 0) out.key = raw.key;
  if (raw.ctrl) out.ctrl = true;
  if (raw.shift) out.shift = true;
  if (raw.alt) out.alt = true;
  return out;
}

function loadOverrides(): OverrideMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: OverrideMap = {};
    for (const def of SHORTCUT_DEFS) {
      if (Object.prototype.hasOwnProperty.call(parsed, def.id)) {
        const val = (parsed as Record<string, unknown>)[def.id];
        if (val === null) {
          out[def.id] = null;
        } else {
          const norm = normalizeBinding(val);
          if (norm) out[def.id] = norm;
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

let cachedOverrides: OverrideMap = loadOverrides();
const listeners = new Set<() => void>();

function persistAndNotify(next: OverrideMap) {
  cachedOverrides = next;
  try {
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota errors
  }
  listeners.forEach((fn) => fn());
}

export function subscribeShortcuts(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getEffectiveBinding(
  id: ShortcutActionId
): ShortcutBinding | null {
  if (Object.prototype.hasOwnProperty.call(cachedOverrides, id)) {
    return cachedOverrides[id] ?? null;
  }
  return DEF_MAP.get(id)?.defaultBinding ?? null;
}

export function bindingsEqual(
  a: ShortcutBinding | null | undefined,
  b: ShortcutBinding | null | undefined
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.code === b.code &&
    Boolean(a.ctrl) === Boolean(b.ctrl) &&
    Boolean(a.shift) === Boolean(b.shift) &&
    Boolean(a.alt) === Boolean(b.alt)
  );
}

export function isActionCustomized(id: ShortcutActionId): boolean {
  const def = DEF_MAP.get(id);
  if (!def) return false;
  if (!Object.prototype.hasOwnProperty.call(cachedOverrides, id)) return false;
  return !bindingsEqual(cachedOverrides[id] ?? null, def.defaultBinding);
}

export function setShortcutBinding(
  id: ShortcutActionId,
  binding: ShortcutBinding | null
): void {
  const def = DEF_MAP.get(id);
  if (!def) return;
  const next: OverrideMap = { ...cachedOverrides };
  if (binding !== null && bindingsEqual(binding, def.defaultBinding)) {
    delete next[id];
  } else {
    next[id] = binding;
  }
  persistAndNotify(next);
}

export function replaceShortcutBinding(
  targetId: ShortcutActionId,
  binding: ShortcutBinding,
  conflictIds: ShortcutActionId[]
): void {
  const next: OverrideMap = { ...cachedOverrides };
  for (const cid of conflictIds) {
    if (cid !== targetId) {
      next[cid] = null;
    }
  }
  const def = DEF_MAP.get(targetId);
  if (def && bindingsEqual(binding, def.defaultBinding)) {
    delete next[targetId];
  } else {
    next[targetId] = binding;
  }
  persistAndNotify(next);
}

export function resetShortcutAction(id: ShortcutActionId): void {
  if (!Object.prototype.hasOwnProperty.call(cachedOverrides, id)) return;
  const next: OverrideMap = { ...cachedOverrides };
  delete next[id];
  persistAndNotify(next);
}

export function resetAllShortcuts(): void {
  persistAndNotify({});
}

export function findShortcutConflicts(
  id: ShortcutActionId,
  candidate: ShortcutBinding
): ShortcutActionDef[] {
  const out: ShortcutActionDef[] = [];
  for (const def of SHORTCUT_DEFS) {
    if (def.id === id) continue;
    const eff = getEffectiveBinding(def.id);
    if (eff && bindingsEqual(eff, candidate)) {
      out.push(def);
    }
  }
  return out;
}

const CODE_LABELS: Record<string, string> = {
  Space: "Space",
  Enter: "Enter",
  NumpadEnter: "Num Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Del",
  Insert: "Ins",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadDecimal: "Num .",
};

export function formatShortcutBinding(b: ShortcutBinding | null): string {
  if (!b) return "미지정";
  const parts: string[] = [];
  if (b.ctrl) parts.push("Ctrl");
  if (b.alt) parts.push("Alt");
  if (b.shift && !(b.code === "Slash" && b.key === "?")) {
    parts.push("Shift");
  }

  let keyLabel = CODE_LABELS[b.code];
  if (!keyLabel) {
    if (b.code.startsWith("Key")) {
      keyLabel = b.code.slice(3).toUpperCase();
    } else if (b.code.startsWith("Digit")) {
      keyLabel = b.code.slice(5);
    } else if (b.code.startsWith("Numpad")) {
      keyLabel = `Num ${b.code.slice(6)}`;
    } else if (/^F\d{1,2}$/.test(b.code)) {
      keyLabel = b.code;
    } else if (b.key && b.key.length === 1) {
      keyLabel = b.key.toUpperCase();
    } else {
      keyLabel = b.code;
    }
  }
  if (b.code === "Slash" && b.shift) {
    keyLabel = "?";
  }

  parts.push(keyLabel);
  return parts.join(" + ");
}

export function eventToShortcutBinding(
  e: KeyboardEvent
): { binding?: ShortcutBinding; cancel?: boolean; error?: string } {
  if (e.code === "Escape" || e.key === "Escape") {
    return { cancel: true };
  }
  if (RESERVED_CODES.has(e.code)) {
    return { error: "단독 보조키·한영 전환키는 단축키로 지정할 수 없습니다." };
  }
  if (!e.code) {
    return { error: "인식할 수 없는 키입니다." };
  }
  const binding: ShortcutBinding = { code: e.code };
  if (e.ctrlKey || e.metaKey) binding.ctrl = true;
  if (e.altKey) binding.alt = true;
  if (e.shiftKey) binding.shift = true;
  if (e.key && e.key.length === 1) {
    binding.key = e.code === "Slash" && e.shiftKey ? "?" : e.key.toLowerCase();
  } else if (e.key) {
    binding.key = e.key;
  }
  return { binding };
}

function matchesSingleBinding(
  e: KeyboardEvent,
  b: ShortcutBinding,
  def: ShortcutActionDef,
  strictModifiers: boolean
): boolean {
  const codeMatch =
    e.code === b.code ||
    (b.code === "Slash" && b.shift && e.key === "?") ||
    (!e.code && b.key && e.key.toLowerCase() === b.key.toLowerCase());
  if (!codeMatch) return false;

  const evCtrl = Boolean(e.ctrlKey || e.metaKey);
  const evAlt = Boolean(e.altKey);
  const evShift = Boolean(e.shiftKey);

  if (Boolean(b.ctrl) !== evCtrl) return false;

  if (b.alt) {
    if (!evAlt) return false;
  } else if (evAlt) {
    if (strictModifiers || !def.allowAlt) return false;
  }

  if (b.shift) {
    if (!evShift) return false;
  } else if (evShift) {
    if (strictModifiers || !def.allowShift) return false;
  }

  return true;
}

export function matchesShortcutEvent(
  e: KeyboardEvent,
  id: ShortcutActionId
): boolean {
  const def = DEF_MAP.get(id);
  const b = getEffectiveBinding(id);
  if (!def || !b) return false;
  return matchesSingleBinding(e, b, def, false);
}

export function matchesShortcutKeyup(
  e: KeyboardEvent,
  id: ShortcutActionId
): boolean {
  const b = getEffectiveBinding(id);
  if (!b) return false;
  return (
    e.code === b.code ||
    (Boolean(b.key) && (e.key || "").toLowerCase() === b.key!.toLowerCase())
  );
}

function findMatchedAction(e: KeyboardEvent): ShortcutActionId | null {
  // Pass 1: exact modifier matches take priority (e.g. Ctrl+Z over Z, Shift+S over S)
  for (const def of SHORTCUT_DEFS) {
    const b = getEffectiveBinding(def.id);
    if (!b) continue;
    if (matchesSingleBinding(e, b, def, true)) return def.id;
  }
  // Pass 2: allowShift / allowAlt passthrough matches (e.g. Shift+ArrowLeft, Shift+A, Alt+Numpad5)
  for (const def of SHORTCUT_DEFS) {
    if (!def.allowShift && !def.allowAlt) continue;
    const b = getEffectiveBinding(def.id);
    if (!b) continue;
    if (matchesSingleBinding(e, b, def, false)) return def.id;
  }
  return null;
}

export interface ShortcutCommand {
  type: string;
  delta?: number;
  dir?: number;
  shift?: boolean;
  alt?: boolean;
  market?: boolean;
  src?: string;
  mode?: string;
  tf?: string;
  wrap?: boolean;
  byPrimary?: boolean;
}

export function resolveShortcutCommand(
  e: KeyboardEvent,
  hasOpenOrPending: boolean
): ShortcutCommand {
  const matched = findMatchedAction(e);
  if (matched) {
    switch (matched) {
      case "openShortcuts":
        return { type: "open-shortcuts" };
      case "undoDrawing":
        return { type: "undo-drawing" };
      case "togglePastTrades":
        return { type: "toggle-past-trades" };
      case "jumpLatestPastTrade":
        return { type: "jump-latest-past-trade" };
      case "jumpPrevPastTrade":
        return { type: "jump-prev-past-trade" };
      case "nudgeLimitLong":
        return {
          type: "nudge-order",
          dir: 1,
          shift: e.shiftKey,
          alt: e.altKey,
          market: false,
          src: "arrow",
        };
      case "nudgeLimitShort":
        return {
          type: "nudge-order",
          dir: -1,
          shift: e.shiftKey,
          alt: e.altKey,
          market: false,
          src: "arrow",
        };
      case "panLeft":
      case "panLeftAlt":
        return { type: "pan-chart", delta: -1, shift: e.shiftKey };
      case "panRight":
      case "panRightAlt":
        return { type: "pan-chart", delta: 1, shift: e.shiftKey };
      case "tf4h":
        return { type: "set-tf", tf: "4h" };
      case "tf1d":
        return { type: "set-tf", tf: "1d" };
      case "openGameList":
        return { type: "set-list-mode", mode: "game" };
      case "nextTrade":
        return { type: "move-trade", delta: 1, wrap: true };
      case "prevTradeList":
        return { type: "move-trade", delta: -1 };
      case "nextTradeList":
        return { type: "move-trade", delta: 1 };
      case "openPaste":
        if (e.isComposing) return { type: "none" };
        return { type: "open-paste" };
      case "holdProcedure":
        return { type: "toggle-procedure-modal" };
      case "startGame":
        return { type: "start-game" };
      case "startCandleGame":
        return { type: "start-candle-game" };
      case "closeCancelAndUndo":
        return { type: "close-cancel-and-undo-drawing" };
      case "cycleProcedure":
        return { type: "cycle-procedure", delta: e.shiftKey ? -1 : 1 };
      case "latest1m":
        return { type: "latest-1m" };
      case "resetAllHistory":
        return { type: "reset-all-history" };
      case "resetCurrentSet":
        return { type: "reset-current-set" };
      case "holdContextMenu":
        return { type: "hold-context-menu" };
      case "halfClose":
        return { type: "half-close" };
      case "startFailReview":
        return { type: "start-fail-review" };
      case "startReview":
        return { type: "start-review" };
      case "toggleWings":
        return { type: "toggle-wings" };
      case "cancelOrClose":
        return { type: "cancel-or-close" };
      case "stepNext":
        return { type: "step-bar", delta: 1, byPrimary: true };
      case "stepPrev":
        return { type: "step-bar", delta: -1 };
      case "toggleSltp":
        return hasOpenOrPending ? { type: "toggle-sltp" } : { type: "none" };
      case "holdTfStats":
        // Handled globally before dialog check
        return { type: "none" };
    }
  }

  // Secondary convenience keys when not shadowed by any custom binding
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === "]" || e.key === ".") {
      return { type: "step-bar", delta: 1, byPrimary: false };
    }
    if (e.key === ",") {
      return { type: "step-bar", delta: -1 };
    }
    if (e.key === "Delete") {
      return { type: "cancel-or-close" };
    }
  }

  return { type: "none" };
}

export function useShortcuts() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const unsub = subscribeShortcuts(() => setTick((t) => t + 1));
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === STORAGE_KEY) {
        cachedOverrides = loadOverrides();
        listeners.forEach((fn) => fn());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      unsub();
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const customizedCount = SHORTCUT_DEFS.reduce(
    (acc, def) => acc + (isActionCustomized(def.id) ? 1 : 0),
    0
  );

  return {
    defs: SHORTCUT_DEFS,
    customizedCount,
    getBinding: getEffectiveBinding,
    isCustomized: isActionCustomized,
    setBinding: setShortcutBinding,
    replaceBinding: replaceShortcutBinding,
    resetAction: resetShortcutAction,
    resetAll: resetAllShortcuts,
    findConflicts: findShortcutConflicts,
    format: formatShortcutBinding,
  };
}
