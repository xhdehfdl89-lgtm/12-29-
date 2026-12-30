import {useState} from 'react';
import {Download, FileSpreadsheet, FileText, FileCode2, Globe} from 'lucide-react';
import {
  type ExportCategory,
  type ExportFormat,
  type ReportContext,
  downloadCategoryReport,
} from './reportExporter';

interface CategoryExportSectionProps {
  ctx: ReportContext;
  realCount: number;
  candleCount: number;
  gameCount: number;
  liqCount: number;
  totalCount: number;
  onDownloaded?: (msg: string) => void;
}

const CATEGORIES: {
  id: ExportCategory;
  label: string;
  sub: string;
  accent: string;
  activeCls: string;
}[] = [
  {
    id: 'candle',
    label: '봉판단',
    sub: '1x 방향 연습 · Tab 추천세팅 포함',
    accent: 'text-amber-300',
    activeCls: 'border-amber-400/70 bg-amber-500/15 text-amber-100',
  },
  {
    id: 'real',
    label: '실제 매매',
    sub: '실전 기록 · ` 5대 진단 포함',
    accent: 'text-sky-300',
    activeCls: 'border-sky-400/70 bg-sky-500/15 text-sky-100',
  },
  {
    id: 'game',
    label: '랜덤게임 연습',
    sub: '청산 세트 포함 · Tab/` 현황 포함',
    accent: 'text-emerald-300',
    activeCls: 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100',
  },
  {
    id: 'all',
    label: '전체 통합',
    sub: '모든 기록 · 종합 현황·진단 포함',
    accent: 'text-violet-300',
    activeCls: 'border-violet-400/70 bg-violet-500/15 text-violet-100',
  },
];

export function CategoryExportSection({
  ctx,
  realCount,
  candleCount,
  gameCount,
  liqCount,
  totalCount,
  onDownloaded,
}: CategoryExportSectionProps) {
  const [cat, setCat] = useState<ExportCategory>('candle');
  const [lastMsg, setLastMsg] = useState<string | null>(null);

  const countFor = (id: ExportCategory) => {
    if (id === 'candle') return candleCount;
    if (id === 'real') return realCount;
    if (id === 'game') return gameCount + liqCount;
    return totalCount;
  };

  const selectedCount = countFor(cat);

  const handleDownload = (fmt: ExportFormat) => {
    const res = downloadCategoryReport(cat, fmt, ctx);
    const msg = `${res.filename} (${res.count}건 · 현황 정리 포함) 내려받기 완료`;
    setLastMsg(msg);
    onDownloaded?.(msg);
    window.setTimeout(() => setLastMsg(null), 3200);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-sky-500/30 bg-[#0b1220] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[12px] font-extrabold text-zinc-100">
            종류별 보고서 다운로드 (AI 분석용 · 반익절/익절/손절 상세 포함)
          </div>
          <div className="text-[10.5px] text-slate-400 mt-0.5">
            요약 지표, 청산 유형 분포(반익절·익절·손절·청산), 추천 세팅, 5대 진단, 상세 내역(1차/2차 수익·미반익 비교·SL·TP·트레일링·추세)과 JSON 컬럼 설명(fieldGuide)이 함께 저장됩니다.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {CATEGORIES.map((c) => {
          const n = countFor(c.id);
          const active = cat === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`rounded-lg border p-2 text-left transition-colors cursor-pointer ${
                active
                  ? c.activeCls
                  : 'border-[#243044] bg-[#0d1422] text-zinc-300 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold">{c.label}</span>
                <span className={`font-mono-num text-[11px] font-extrabold ${active ? 'text-white' : c.accent}`}>
                  {n}
                </span>
              </div>
              <div className="mt-0.5 text-[9.5px] leading-snug opacity-80">
                {c.sub}
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={() => handleDownload('html')}
          className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-sky-400/55 bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-35 text-[11px] font-bold text-sky-100 cursor-pointer disabled:cursor-not-allowed"
          title="브라우저로 바로 열어보고 PDF 인쇄도 가능한 종합 보고서"
        >
          <Globe className="w-3.5 h-3.5" />
          HTML 보고서
        </button>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={() => handleDownload('csv')}
          className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-35 text-[11px] font-bold text-emerald-200 cursor-pointer disabled:cursor-not-allowed"
          title="엑셀/구글 시트에서 여는 요약+전체내역 CSV"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          CSV (요약+표)
        </button>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={() => handleDownload('md')}
          className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-35 text-[11px] font-bold text-amber-200 cursor-pointer disabled:cursor-not-allowed"
          title="노션/옵시디언/메모용 마크다운 보고서"
        >
          <FileText className="w-3.5 h-3.5" />
          MD 보고서
        </button>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={() => handleDownload('json')}
          className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-violet-400/45 bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-35 text-[11px] font-bold text-violet-200 cursor-pointer disabled:cursor-not-allowed"
          title="요약 지표·진단·거래 내역이 담긴 JSON 보고서"
        >
          <FileCode2 className="w-3.5 h-3.5" />
          JSON 보고서
        </button>
      </div>

      {selectedCount === 0 && (
        <div className="text-[10.5px] text-slate-400">
          선택한 종류에 저장된 거래 내역이 아직 없습니다.
        </div>
      )}
      {lastMsg && (
        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-emerald-300">
          <Download className="w-3 h-3" />
          {lastMsg}
        </div>
      )}
    </div>
  );
}
