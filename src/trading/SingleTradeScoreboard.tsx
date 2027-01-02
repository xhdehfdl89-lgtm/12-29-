import {memo, useCallback, useEffect, useState} from 'react';
import {X} from 'lucide-react';
import {FloatingResultFrame} from './FloatingResultFrame';
import {CELEBRATION_VISIBLE_EVENT} from './MatchResultCelebration';

export interface SingleTradeScoreboardRow {
  label: string;
  valTxt: string;
  col: string;
}

export interface SingleTradeScoreboardPayload {
  key: string;
  accent: string;
  side: string;
  lev: number;
  isDirOnly: boolean;
  badgeTxt: string;
  heroMain: string;
  heroPctTxt?: string;
  heroWonTxt: string;
  progress: number | null;
  rows: SingleTradeScoreboardRow[];
  footerLeft: string;
  footerRight: string;
}

export const SINGLE_SCOREBOARD_EVENT = 'trading-single-scoreboard-data';

declare global {
  interface Window {
    __singleTradeScoreboardPayload?: SingleTradeScoreboardPayload | null;
    __singleScoreboardObsBox?: {
      left: number;
      top: number;
      right: number;
      bottom: number;
    } | null;
    __lastSingleSbSig?: string;
  }
}

function accentToGradient(accent: string): string {
  const c = (accent || '').toLowerCase();
  if (
    c.includes('00e68a') ||
    c.includes('4fffb0') ||
    c.includes('00c975') ||
    c.includes('10d69c') ||
    c.includes('16c79a')
  ) {
    return 'radial-gradient(280px 120px at 50% 0%, rgba(0, 230, 138, 0.18), transparent 72%)';
  }
  if (
    c.includes('ff3855') ||
    c.includes('ff2442') ||
    c.includes('ff7589') ||
    c.includes('ff4d67') ||
    c.includes('f45b69')
  ) {
    return 'radial-gradient(280px 120px at 50% 0%, rgba(255, 56, 85, 0.20), transparent 72%)';
  }
  if (c.includes('f59e0b') || c.includes('f0b44c') || c.includes('facc15')) {
    return 'radial-gradient(280px 120px at 50% 0%, rgba(250, 204, 21, 0.14), transparent 72%)';
  }
  return 'radial-gradient(280px 120px at 50% 0%, rgba(56, 189, 248, 0.14), transparent 72%)';
}

export const SingleTradeScoreboard = memo(function SingleTradeScoreboard({
  suppressed = false,
}: {
  suppressed?: boolean;
}) {
  const [payload, setPayload] = useState<SingleTradeScoreboardPayload | null>(() =>
    typeof window !== 'undefined' ? (window.__singleTradeScoreboardPayload ?? null) : null,
  );
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [celebrationOpen, setCelebrationOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? !!window.__matchCelebrationOpen : false,
  );

  useEffect(() => {
    const onData = (ev: Event) => {
      const next = (ev as CustomEvent<SingleTradeScoreboardPayload | null>).detail ?? null;
      setPayload(next);
      if (!next) {
        setDismissedKey(null);
      }
    };
    const onCelVis = (ev: Event) => {
      setCelebrationOpen(!!(ev as CustomEvent<boolean>).detail);
    };
    const onDismiss = (ev: Event) => {
      const k = (ev as CustomEvent<string | null>).detail;
      if (k) setDismissedKey(k);
    };
    window.addEventListener(SINGLE_SCOREBOARD_EVENT, onData);
    window.addEventListener(CELEBRATION_VISIBLE_EVENT, onCelVis);
    window.addEventListener('trading-single-scoreboard-dismiss', onDismiss);
    return () => {
      window.removeEventListener(SINGLE_SCOREBOARD_EVENT, onData);
      window.removeEventListener(CELEBRATION_VISIBLE_EVENT, onCelVis);
      window.removeEventListener('trading-single-scoreboard-dismiss', onDismiss);
    };
  }, []);

  const visible = !suppressed && !celebrationOpen && !!payload && dismissedKey !== payload.key;

  const handleRectChange = useCallback(
    (rect: {left: number; top: number; right: number; bottom: number} | null) => {
      if (typeof window !== 'undefined') {
        window.__singleScoreboardObsBox = rect;
      }
    },
    [],
  );

  useEffect(() => {
    if (!visible && typeof window !== 'undefined') {
      window.__singleScoreboardObsBox = null;
    }
  }, [visible]);

  if (!visible || !payload) return null;

  const isLong = payload.side === 'LONG';
  const sideTxt = payload.isDirOnly
    ? isLong
      ? '▲ 롱 1x'
      : '▼ 숏 1x'
    : `${isLong ? '▲ 롱' : '▼ 숏'} ${payload.lev}x`;

  const wonCol = payload.heroWonTxt.startsWith('+')
    ? 'text-[#9effd3]'
    : payload.heroWonTxt.startsWith('-') || payload.heroWonTxt.startsWith('청산')
      ? 'text-[#ffadb9]'
      : 'text-slate-300';

  const hasFoot = !!(payload.footerLeft || payload.footerRight);

  return (
    <FloatingResultFrame
      ariaLabel="단일 매매 결과"
      zIndexClass="z-30"
      storageKey="trading_single_scoreboard_layout_v1"
      syncEvent="trading-single-scoreboard-layout"
      defaultWidth={276}
      minWidth={210}
      maxWidth={560}
      minHeight={102}
      defaultPos={{top: 70, right: 92}}
      onCardRectChange={handleRectChange}
      accentGradient={accentToGradient(payload.accent)}
      headerLeft={
        <div className="flex items-center gap-1.5 min-w-0 w-full">
          <span
            className={`font-mono-num text-[11px] font-bold shrink-0 ${
              isLong ? 'text-[#38bdf8]' : 'text-[#fb923c]'
            }`}
          >
            {sideTxt}
          </span>
          {payload.badgeTxt && (
            <span className="text-[10px] font-medium text-slate-300 truncate ml-auto">
              {payload.badgeTxt}
            </span>
          )}
        </div>
      }
      onClose={() => setDismissedKey(payload.key)}
      closeTitle="단일 매매 박스 닫기"
      closeIcon={<X className="w-3.5 h-3.5" />}
      body={
        <div className="space-y-2.5">
          {/* Hero: current bankroll (extra large, vivid rich green/red) */}
          <div className="flex items-baseline justify-between gap-2 pt-0.5">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <div
                className={`font-mono-num font-extrabold leading-[1.05] tracking-[-0.04em] truncate ${
                  payload.heroMain.length > 11
                    ? 'text-[24px]'
                    : payload.heroMain.length > 9
                      ? 'text-[28px]'
                      : 'text-[32px]'
                }`}
                style={{color: payload.accent || '#4fffb0'}}
              >
                {payload.heroMain}
              </div>
              {payload.heroPctTxt && (
                <span className="font-mono-num text-[12px] font-bold text-[#facc15] shrink-0 whitespace-nowrap">
                  {payload.heroPctTxt}
                </span>
              )}
            </div>
            {payload.heroWonTxt && (
              <div
                className={`font-mono-num text-[11px] font-bold shrink-0 ${wonCol}`}
              >
                {payload.heroWonTxt}
              </div>
            )}
          </div>

          {/* Live reveal progress bar */}
          {payload.progress != null && (
            <div className="h-[3px] w-full rounded-full bg-slate-400/20 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(3, Math.min(100, payload.progress * 100))}%`,
                  backgroundColor: payload.accent || '#00e68a',
                }}
              />
            </div>
          )}

          {/* Compact single 매매 손익 row (판돈 변화 removed) */}
          {payload.rows.length > 0 && (
            <div className="border-t border-white/[0.12] pt-2 space-y-1">
              {payload.rows.map((rw, idx) => (
                <div
                  key={`${rw.label}-${idx}`}
                  className="flex items-center justify-between gap-2 text-[11.5px] leading-tight"
                >
                  <span className="font-medium text-slate-300 truncate">
                    {rw.label}
                  </span>
                  <span
                    className="font-mono-num font-bold shrink-0"
                    style={{color: rw.col || '#e2e8f0'}}
                  >
                    {rw.valTxt}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Optional footer strip (only used during live playback) */}
          {hasFoot && (
            <div className="border-t border-white/[0.08] pt-1 flex items-center justify-between gap-2 font-mono-num text-[10px] font-medium">
              <span className="text-slate-400 shrink-0">{payload.footerLeft}</span>
              <span
                className={`truncate ${
                  payload.footerRight.includes('(+')
                    ? 'text-[#4fffb0]'
                    : payload.footerRight.includes('(-')
                      ? 'text-[#ff7589]'
                      : 'text-slate-300'
                }`}
              >
                {payload.footerRight}
              </span>
            </div>
          )}
        </div>
      }
    />
  );
});
