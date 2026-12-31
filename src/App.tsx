/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {Component, type ErrorInfo, type ReactNode, useEffect} from 'react';
import {TradingApp} from './trading/restoredCore.js';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {error: null};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {error};
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App render error:', error, info);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#070709] text-zinc-100 p-6">
          <div className="max-w-md w-full rounded-xl border border-rose-500/40 bg-[#111117] p-5 space-y-3 shadow-2xl">
            <div className="text-sm font-bold text-rose-300">
              화면을 불러오는 중 오류가 발생했습니다
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed break-all">
              {this.state.error.message || '알 수 없는 렌더링 오류'}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 h-8 rounded border border-sky-500/50 bg-sky-500/20 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
              >
                새로고침
              </button>
              <button
                type="button"
                onClick={() => this.setState({error: null})}
                className="px-3.5 h-8 rounded border border-zinc-700 bg-zinc-800 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                다시 시도
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface DocumentPiPApi {
  requestWindow: (opts: {width: number; height: number}) => Promise<Window>;
}

export default function App() {
  useEffect(() => {
    let pipWin: Window | null = null;
    let barEl: HTMLDivElement | null = null;
    let placeholder: HTMLDivElement | null = null;

    function copyStyles(targetDoc: Document) {
      targetDoc.documentElement.className = document.documentElement.className;
      targetDoc.body.className = document.body.className;
      targetDoc.body.style.cssText =
        'margin:0;padding:0;background:#080b12;color:#f1f5f9;overflow:hidden;display:flex;flex-direction:column;width:100vw;height:100vh;';
      targetDoc.title = '매매 복기 & 레버리지 분석기 (PiP)';
      document.head
        .querySelectorAll('link[rel=stylesheet],style')
        .forEach((node) => targetDoc.head.appendChild(node.cloneNode(true)));
    }

    function closePip() {
      const appRoot = document.getElementById('root');
      if (pipWin && !pipWin.closed) {
        const moved = pipWin.document.getElementById('root');
        if (moved && placeholder && placeholder.parentNode) {
          placeholder.parentNode.replaceChild(moved, placeholder);
          placeholder = null;
        }
        try {
          pipWin.close();
        } catch {
          // ignore
        }
      } else if (appRoot && placeholder && placeholder.parentNode) {
        placeholder.remove();
        placeholder = null;
      }
      pipWin = null;
      barEl = null;
      setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
    }

    async function openPip() {
      if (pipWin && !pipWin.closed) return;
      const api = (
        window as Window & {documentPictureInPicture?: DocumentPiPApi}
      ).documentPictureInPicture;
      if (!api || typeof api.requestWindow !== 'function') {
        try {
          if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen();
          } else {
            await document.exitFullscreen();
          }
        } catch {
          // ignore
        }
        return;
      }
      try {
        const pw = await api.requestWindow({
          width: Math.min(920, Math.max(520, Math.round(screen.availWidth * 0.56))),
          height: Math.min(620, Math.max(380, Math.round(screen.availHeight * 0.6))),
        });
        copyStyles(pw.document);
        barEl = pw.document.createElement('div');
        barEl.style.cssText =
          'height:28px;flex-shrink:0;padding:0 10px;display:flex;align-items:center;justify-content:space-between;background:#0a0f1a;border-bottom:1px solid rgba(56,189,248,.35);font-size:11px;color:#e2e8f0;user-select:none;cursor:pointer;font-family:sans-serif;';
        barEl.title = '바 더블클릭: 이 모니터에서 전체화면 토글';
        barEl.innerHTML =
          '<span><b style="color:#4fffb0">매매 복기 · PiP 모드</b> <span style="color:#94a3b8;font-size:10px;margin-left:6px">바 더블클릭 = 전체화면</span></span>';
        const btns = pw.document.createElement('div');
        btns.style.cssText = 'display:flex;gap:6px;';
        const fsBtn = pw.document.createElement('button');
        fsBtn.textContent = '전체';
        fsBtn.style.cssText =
          'padding:1px 7px;border:1px solid rgba(56,189,248,.4);border-radius:4px;background:rgba(56,189,248,.16);color:#bae6fd;font-size:10px;cursor:pointer;';
        const toggleFs = async () => {
          try {
            if (pw.document.fullscreenElement) {
              await pw.document.exitFullscreen();
            } else {
              await pw.document.documentElement.requestFullscreen();
            }
          } catch {
            // ignore
          }
        };
        fsBtn.onclick = toggleFs;
        const xBtn = pw.document.createElement('button');
        xBtn.textContent = '복귀';
        xBtn.style.cssText =
          'padding:1px 7px;border:1px solid rgba(255, 56, 85,.4);border-radius:4px;background:rgba(255, 56, 85,.16);color:#ffadb9;font-size:10px;cursor:pointer;';
        xBtn.onclick = closePip;
        btns.appendChild(fsBtn);
        btns.appendChild(xBtn);
        barEl.appendChild(btns);
        barEl.ondblclick = (e) => {
          e.preventDefault();
          toggleFs();
        };

        const appRoot = document.getElementById('root');
        if (!appRoot || !appRoot.parentNode) return;
        placeholder = document.createElement('div');
        placeholder.style.cssText =
          'min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070709;color:#cbd5e1;font-family:sans-serif;font-size:13px;';
        placeholder.innerHTML =
          '<div style="text-align:center"><div style="margin-bottom:10px">독립 PiP 창에서 실행 중입니다</div><button style="padding:8px 14px;border:1px solid rgba(56,189,248,.45);border-radius:8px;background:rgba(56,189,248,.18);color:#e0f2fe;cursor:pointer">본 창으로 복귀</button></div>';
        const restoreBtn = placeholder.querySelector('button');
        if (restoreBtn) {
          restoreBtn.onclick = closePip;
        }
        appRoot.parentNode.insertBefore(placeholder, appRoot);
        const wrap = pw.document.createElement('div');
        wrap.style.cssText =
          'flex:1;min-height:0;width:100%;overflow:hidden;position:relative;';
        wrap.appendChild(appRoot);
        pw.document.body.appendChild(barEl);
        pw.document.body.appendChild(wrap);

        const fwd = (ev: KeyboardEvent) => {
          const target = ev.target as HTMLElement | null;
          if (
            target &&
            (target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.tagName === 'SELECT') &&
            ev.key !== 'Escape'
          ) {
            return;
          }
          if (ev.key === 'Tab' || ev.key === ' ' || ev.code === 'Backquote') {
            ev.preventDefault();
          }
          window.dispatchEvent(
            new KeyboardEvent(ev.type, {
              key: ev.key,
              code: ev.code,
              shiftKey: ev.shiftKey,
              ctrlKey: ev.ctrlKey,
              altKey: ev.altKey,
              metaKey: ev.metaKey,
              repeat: ev.repeat,
              bubbles: true,
              cancelable: true,
            }),
          );
        };
        pw.addEventListener('keydown', fwd, true);
        pw.addEventListener('keyup', fwd, true);
        pw.addEventListener('resize', () =>
          window.dispatchEvent(new Event('resize')),
        );
        pw.document.addEventListener('fullscreenchange', () => {
          fsBtn.textContent = pw.document.fullscreenElement ? '축소' : '전체';
          setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
        });
        pw.addEventListener('pagehide', closePip, {once: true});
        pipWin = pw;
        setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
      } catch {
        // ignore
      }
    }

    const onOpenPip = () => {
      void openPip();
    };
    const onDblClick = (e: MouseEvent) => {
      if (e.button !== 0 || pipWin) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest?.(
          'input,textarea,select,button,a,[role=button],[role=dialog]',
        )
      ) {
        return;
      }
      void openPip();
    };

    window.addEventListener('trading-open-pip', onOpenPip);
    window.addEventListener('dblclick', onDblClick, true);
    return () => {
      window.removeEventListener('trading-open-pip', onOpenPip);
      window.removeEventListener('dblclick', onDblClick, true);
      closePip();
    };
  }, []);

  return (
    <AppErrorBoundary>
      <TradingApp />
    </AppErrorBoundary>
  );
}
