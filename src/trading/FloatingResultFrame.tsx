import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {Minus, Plus, RotateCcw} from 'lucide-react';

function ScaledSlot({
  scale,
  className,
  children,
}: {
  scale: number;
  className: string;
  children: ReactNode;
}) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [innerHeight, setInnerHeight] = useState<number | null>(null);
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const isDefault = Math.abs(safeScale - 1) < 0.005;

  useEffect(() => {
    if (isDefault) {
      setInnerHeight(null);
      return;
    }
    const el = innerRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.offsetHeight;
      if (h > 0) setInnerHeight(h);
    };
    measure();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isDefault, safeScale]);

  if (isDefault) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div className={className}>
      <div
        className="relative w-full overflow-hidden"
        style={{
          height: innerHeight != null ? `${Math.ceil(innerHeight * safeScale)}px` : undefined,
        }}
      >
        <div
          ref={innerRef}
          style={{
            width: `${100 / safeScale}%`,
            transform: `scale(${safeScale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export interface FloatingCardLayout {
  x: number | null;
  y: number | null;
  width: number;
  height: number | null;
  scale: number;
}

const STORAGE_KEY = 'trading_result_card_layout_v1';
const SYNC_EVENT = 'trading-result-card-layout';

const DEFAULT_LAYOUT: FloatingCardLayout = {
  x: null,
  y: null,
  width: 276,
  height: null,
  scale: 1,
};

const MIN_W = 228;
const MAX_W = 640;
const MIN_H = 220;
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.45;
const SCALE_STEP = 0.1;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function loadLayout(): FloatingCardLayout {
  if (typeof window === 'undefined') return DEFAULT_LAYOUT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<FloatingCardLayout>;
    return {
      x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : null,
      y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : null,
      width:
        typeof parsed.width === 'number' && Number.isFinite(parsed.width)
          ? clamp(parsed.width, MIN_W, MAX_W)
          : DEFAULT_LAYOUT.width,
      height:
        typeof parsed.height === 'number' && Number.isFinite(parsed.height)
          ? Math.max(MIN_H, parsed.height)
          : null,
      scale:
        typeof parsed.scale === 'number' && Number.isFinite(parsed.scale)
          ? clamp(Math.round(parsed.scale * 100) / 100, MIN_SCALE, MAX_SCALE)
          : 1,
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function persistLayout(next: FloatingCardLayout) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, {detail: next}));
  } catch {
    // ignore storage errors
  }
}

interface FloatingResultFrameProps {
  ariaLabel: string;
  zIndexClass?: string;
  accentGradient: string;
  headerLeft: ReactNode;
  onClose: () => void;
  closeTitle?: string;
  closeIcon: ReactNode;
  body: ReactNode;
  footer: ReactNode;
}

export function FloatingResultFrame({
  ariaLabel,
  zIndexClass = 'z-40',
  accentGradient,
  headerLeft,
  onClose,
  closeTitle = '결과 패널 닫기 (Esc)',
  closeIcon,
  body,
  footer,
}: FloatingResultFrameProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<FloatingCardLayout>(loadLayout);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const dragStateRef = useRef<{
    mode: 'move' | 'resize-br' | 'resize-bl';
    startPointerX: number;
    startPointerY: number;
    startLeft: number;
    startTop: number;
    startW: number;
    startH: number;
    parentW: number;
    parentH: number;
    scaleX: number;
    scaleY: number;
  } | null>(null);

  // Sync changes made on the other result card (single vs 3-round)
  useEffect(() => {
    const onSync = (ev: Event) => {
      const detail = (ev as CustomEvent<FloatingCardLayout>).detail;
      if (detail) setLayout(detail);
    };
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, []);

  const clampToParent = useCallback(() => {
    if (dragStateRef.current) return;
    const el = cardRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return;
    const cur = layoutRef.current;
    const pw = parent.clientWidth;
    const ph = parent.clientHeight;
    if (pw <= 0 || ph <= 0) return;

    const maxW = Math.max(MIN_W, Math.min(MAX_W, pw - 16));
    const nw = clamp(cur.width, MIN_W, maxW);
    const maxH = Math.max(MIN_H, ph - 16);
    const nh = cur.height != null ? clamp(cur.height, MIN_H, maxH) : null;
    const renderedH = nh ?? (el.offsetHeight || MIN_H);
    const nx = cur.x != null ? clamp(cur.x, 6, Math.max(6, pw - nw - 6)) : null;
    const ny =
      cur.y != null ? clamp(cur.y, 6, Math.max(6, ph - Math.min(renderedH, ph - 12) - 6)) : null;

    if (nx !== cur.x || ny !== cur.y || nw !== cur.width || nh !== cur.height) {
      const next = {...cur, x: nx, y: ny, width: nw, height: nh};
      setLayout(next);
      persistLayout(next);
    }
  }, []);

  // Re-clamp inside container when window resizes or scale changes
  useEffect(() => {
    const rafId = window.requestAnimationFrame(clampToParent);
    window.addEventListener('resize', clampToParent);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', clampToParent);
    };
  }, [clampToParent, layout.scale]);

  const commitLayout = useCallback((next: FloatingCardLayout) => {
    setLayout(next);
    persistLayout(next);
  }, []);

  const startInteraction = useCallback(
    (mode: 'move' | 'resize-br' | 'resize-bl', e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (mode === 'move' && target?.closest('button')) return;

      const el = cardRef.current;
      const parent = el?.offsetParent as HTMLElement | null;
      if (!el || !parent) return;

      e.preventDefault();
      e.stopPropagation();

      const cRect = el.getBoundingClientRect();
      const baseW = el.offsetWidth || cRect.width || MIN_W;
      const baseH = el.offsetHeight || cRect.height || MIN_H;
      const scaleX = baseW > 0 && cRect.width > 0 ? cRect.width / baseW : 1;
      const scaleY = baseH > 0 && cRect.height > 0 ? cRect.height / baseH : 1;

      dragStateRef.current = {
        mode,
        startPointerX: e.clientX,
        startPointerY: e.clientY,
        startLeft: el.offsetLeft,
        startTop: el.offsetTop,
        startW: baseW,
        startH: baseH,
        parentW: parent.clientWidth,
        parentH: parent.clientHeight,
        scaleX,
        scaleY,
      };

      const onMove = (me: PointerEvent) => {
        const ds = dragStateRef.current;
        if (!ds) return;
        const dx = (me.clientX - ds.startPointerX) / ds.scaleX;
        const dy = (me.clientY - ds.startPointerY) / ds.scaleY;
        const cur = layoutRef.current;

        if (ds.mode === 'move') {
          const nx = clamp(ds.startLeft + dx, 6, Math.max(6, ds.parentW - ds.startW - 6));
          const ny = clamp(
            ds.startTop + dy,
            6,
            Math.max(6, ds.parentH - Math.min(ds.startH, ds.parentH - 12) - 6),
          );
          setLayout({...cur, x: Math.round(nx), y: Math.round(ny)});
          return;
        }

        const maxW = Math.max(MIN_W, Math.min(MAX_W, ds.parentW - 12));
        const maxH = Math.max(MIN_H, ds.parentH - 12);
        const ny = clamp(ds.startTop, 6, Math.max(6, ds.parentH - MIN_H - 6));
        const nh = clamp(Math.round(ds.startH + dy), MIN_H, Math.max(MIN_H, Math.min(maxH, ds.parentH - ny - 6)));

        if (ds.mode === 'resize-br') {
          const nx = clamp(ds.startLeft, 6, Math.max(6, ds.parentW - MIN_W - 6));
          const nw = clamp(
            Math.round(ds.startW + dx),
            MIN_W,
            Math.max(MIN_W, Math.min(maxW, ds.parentW - nx - 6)),
          );
          setLayout({...cur, x: Math.round(nx), y: Math.round(ny), width: nw, height: nh});
        } else {
          // resize-bl keeps right edge anchored
          const rightEdge = clamp(ds.startLeft + ds.startW, MIN_W + 6, Math.max(MIN_W + 6, ds.parentW - 6));
          const nw = clamp(
            Math.round(ds.startW - dx),
            MIN_W,
            Math.max(MIN_W, Math.min(maxW, rightEdge - 6)),
          );
          const nx = Math.max(6, rightEdge - nw);
          setLayout({...cur, x: Math.round(nx), y: Math.round(ny), width: nw, height: nh});
        }
      };

      const onUp = () => {
        if (dragStateRef.current) {
          dragStateRef.current = null;
          persistLayout(layoutRef.current);
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [],
  );

  const handleScaleDelta = (delta: number) => {
    const cur = layoutRef.current;
    const nextScale = clamp(Math.round((cur.scale + delta) * 100) / 100, MIN_SCALE, MAX_SCALE);
    const el = cardRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    const ratio = nextScale / (cur.scale || 1);
    const maxW = parent ? Math.max(MIN_W, Math.min(MAX_W, parent.clientWidth - 16)) : MAX_W;
    const nextW = clamp(Math.round(cur.width * ratio), MIN_W, maxW);
    const maxH = parent ? Math.max(MIN_H, parent.clientHeight - 16) : 1200;
    const nextH = cur.height != null ? clamp(Math.round(cur.height * ratio), MIN_H, maxH) : null;
    const estH = nextH ?? Math.round((el?.offsetHeight || MIN_H) * ratio);
    const nextX =
      cur.x != null && parent ? clamp(cur.x, 6, Math.max(6, parent.clientWidth - nextW - 6)) : cur.x;
    const nextY =
      cur.y != null && parent
        ? clamp(cur.y, 6, Math.max(6, parent.clientHeight - Math.min(estH, parent.clientHeight - 12) - 6))
        : cur.y;
    commitLayout({...cur, scale: nextScale, width: nextW, height: nextH, x: nextX, y: nextY});
  };

  const handleReset = () => {
    commitLayout(DEFAULT_LAYOUT);
  };

  const isCustom =
    layout.x !== null ||
    layout.y !== null ||
    layout.height !== null ||
    layout.width !== DEFAULT_LAYOUT.width ||
    layout.scale !== 1;

  const isDefaultPos = layout.x === null || layout.y === null;
  const posStyle = isDefaultPos
    ? {top: 44, right: 102}
    : {left: layout.x as number, top: layout.y as number};

  return (
    <div
      ref={cardRef}
      role="region"
      aria-label={ariaLabel}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className={`absolute ${zIndexClass} flex max-w-[calc(100%-16px)] max-h-[calc(100%-16px)] flex-col rounded-2xl border border-white/[0.15] bg-[#090d14]/95 text-[#eef2f7] shadow-[0_20px_52px_rgba(0,0,0,0.68)] overflow-hidden`}
      style={{
        ...posStyle,
        width: `${layout.width}px`,
        height: layout.height != null ? `${layout.height}px` : undefined,
        backgroundImage: accentGradient,
      }}
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={(e) => startInteraction('move', e)}
        onDoubleClick={handleReset}
        title="드래그해서 이동 · 더블클릭 시 기본 위치로 복귀"
        className="flex h-[40px] shrink-0 items-center justify-between gap-1.5 border-b border-white/[0.08] bg-[#0b1019]/95 px-2.5 cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">{headerLeft}</div>

        {/* Zoom / Reset / Close controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => handleScaleDelta(-SCALE_STEP)}
            disabled={layout.scale <= MIN_SCALE}
            title="결과창 축소"
            aria-label="결과창 축소"
            className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="font-mono-num text-[9.5px] text-slate-400 min-w-[28px] text-center">
            {Math.round(layout.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleScaleDelta(SCALE_STEP)}
            disabled={layout.scale >= MAX_SCALE}
            title="결과창 확대"
            aria-label="결과창 확대"
            className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
          {isCustom && (
            <button
              type="button"
              onClick={handleReset}
              title="기본 위치·크기로 초기화"
              aria-label="기본 위치·크기로 초기화"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-white/[0.08] hover:text-[#38bdf8] cursor-pointer ml-0.5"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title={closeTitle}
            aria-label={closeTitle}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.08] hover:text-white cursor-pointer ml-0.5"
          >
            {closeIcon}
          </button>
        </div>
      </div>

      {/* Scalable Body (cross-browser transform scale) */}
      <ScaledSlot
        scale={layout.scale}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-3"
      >
        {body}
      </ScaledSlot>

      {/* Sticky Footer (cross-browser transform scale) */}
      <ScaledSlot
        scale={Math.min(1.15, Math.max(0.9, layout.scale))}
        className="relative border-t border-white/[0.08] bg-[#070a10] p-3"
      >
        {footer}
      </ScaledSlot>

      {/* Corner Resize Handles (Bottom-Left & Bottom-Right) */}
      <div
        onPointerDown={(e) => startInteraction('resize-bl', e)}
        title="드래그해서 크기 조절"
        aria-label="왼쪽 아래 크기 조절"
        className="absolute bottom-0 left-0 h-4 w-4 cursor-nesw-resize touch-none flex items-end justify-start p-0.5 group"
      >
        <span className="block h-2 w-2 border-l-2 border-b-2 border-white/[0.22] rounded-bl-sm group-hover:border-[#38bdf8]/80" />
      </div>
      <div
        onPointerDown={(e) => startInteraction('resize-br', e)}
        title="드래그해서 크기 조절"
        aria-label="오른쪽 아래 크기 조절"
        className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize touch-none flex items-end justify-end p-0.5 group"
      >
        <span className="block h-2 w-2 border-r-2 border-b-2 border-white/[0.22] rounded-br-sm group-hover:border-[#38bdf8]/80" />
      </div>
    </div>
  );
}
