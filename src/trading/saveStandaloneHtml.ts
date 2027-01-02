export const FIXED_STANDALONE_FILENAME = 'trading-review-standalone.html';

export type SaveStandaloneHtmlResult =
  | {ok: true; method: 'overwrite' | 'download'; filename: string}
  | {ok: false; cancelled: true}
  | {ok: false; cancelled?: false; error: string};

interface SaveFilePickerWritable {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
}

interface SaveFilePickerHandle {
  name?: string;
  createWritable: () => Promise<SaveFilePickerWritable>;
}

interface WindowWithFilePicker extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<SaveFilePickerHandle>;
}

function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as {name?: unknown}).name === 'AbortError'
  );
}

function isValidStandaloneHtml(text: string): boolean {
  if (typeof text !== 'string' || text.length < 100_000) return false;
  return /<title>[\s\S]*?매매\s*복기[\s\S]*?<\/title>/i.test(text) && /id\s*=\s*["']root["']/i.test(text);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function fetchStandaloneHtmlBlob(): Promise<Blob> {
  const candidates = [`./${FIXED_STANDALONE_FILENAME}`, `/${FIXED_STANDALONE_FILENAME}`];
  let lastError = '단일 HTML 파일을 불러오지 못했습니다.';

  for (const url of candidates) {
    let res: Response;
    try {
      res = await fetch(url, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      continue;
    }

    if (!res.ok) {
      let detail = '';
      try {
        const text = (await res.text()).trim();
        if (text && !text.startsWith('<')) {
          detail = `: ${text.slice(0, 120)}`;
        }
      } catch {
        // ignore body read errors
      }
      lastError = `HTTP ${res.status}${detail}`;
      // On 404 try the next candidate URL; on server errors return immediately with detail.
      if (res.status === 404) continue;
      throw new Error(lastError);
    }

    const htmlText = await res.text();
    if (!isValidStandaloneHtml(htmlText)) {
      lastError = '올바른 단일 HTML 파일 응답이 아닙니다.';
      continue;
    }

    return new Blob([htmlText], {type: 'text/html;charset=utf-8'});
  }

  throw new Error(lastError);
}

/**
 * Fetches the latest standalone HTML and saves it with a fixed default filename
 * (`trading-review-standalone.html`). On browsers that support `showSaveFilePicker`
 * outside restricted iframes, lets the user pick an existing file to overwrite
 * directly in place. Falls back cleanly to a normal download otherwise.
 */
export async function saveStandaloneHtmlFile(
  onStatus?: (msg: string) => void,
): Promise<SaveStandaloneHtmlResult> {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return {ok: false, error: '이미 단일 HTML 파일로 실행 중입니다.'};
  }

  const pickerFn =
    typeof window !== 'undefined'
      ? (window as WindowWithFilePicker).showSaveFilePicker
      : undefined;

  let handle: SaveFilePickerHandle | null = null;
  let fetchPromise: Promise<Blob> | null = null;

  if (typeof pickerFn === 'function') {
    try {
      // Kick off fetch immediately alongside the save picker so user gesture
      // activation is never lost waiting for an on-demand server build.
      fetchPromise = fetchStandaloneHtmlBlob();
      fetchPromise.catch(() => {
        // Prevent unhandled rejection while the file picker dialog is open;
        // the real error is handled below when awaiting fetchPromise.
      });
      handle = await pickerFn.call(window, {
        suggestedName: FIXED_STANDALONE_FILENAME,
        types: [
          {
            description: 'HTML 파일',
            accept: {'text/html': ['.html', '.htm']},
          },
        ],
      });
    } catch (err) {
      if (isAbortError(err)) {
        return {ok: false, cancelled: true};
      }
      // SecurityError (e.g. iframe restriction), NotAllowedError, or unsupported options -> fall back to download.
      handle = null;
    }
  }

  let blob: Blob;
  try {
    onStatus?.('단일 HTML 파일을 준비하는 중...');
    blob = await (fetchPromise ?? fetchStandaloneHtmlBlob());
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  if (handle) {
    try {
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return {
        ok: true,
        method: 'overwrite',
        filename: handle.name || FIXED_STANDALONE_FILENAME,
      };
    } catch (err) {
      if (isAbortError(err)) {
        return {ok: false, cancelled: true};
      }
      // If writing directly failed, fall back to standard download with fixed filename.
    }
  }

  triggerDownload(blob, FIXED_STANDALONE_FILENAME);
  return {
    ok: true,
    method: 'download',
    filename: FIXED_STANDALONE_FILENAME,
  };
}
