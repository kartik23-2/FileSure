import { FileJson2 } from 'lucide-react';

interface HeaderProps {
  companyName: string | null;
  hasCustomInput: boolean;
  onOpenInput: () => void;
}

export function Header({ companyName, hasCustomInput, onOpenInput }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="flex min-w-0 items-center gap-2.5 text-slate-900 no-underline"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F2D4A] text-white shadow-xs"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 4.5h9l5 5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V6A1.5 1.5 0 0 1 5 4.5Z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M13.5 4.5V10H19M8 14l2.2 2.2L15.5 11"
                stroke="#5EEAD4"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="text-[15px] font-bold tracking-tight text-[#0F2D4A] sm:text-base">
              FileSure
            </span>
            <span className="hidden h-3.5 w-px bg-slate-200 sm:inline-block" aria-hidden="true" />
            <span className="hidden truncate text-xs font-medium text-slate-500 sm:inline">
              {companyName && companyName.length < 44 ? 'Company Story' : 'Company Story'}
            </span>
          </span>
        </a>

        <nav aria-label="Primary sections" className="hidden items-center gap-5 md:flex">
          <a href="#financials" className="text-[13px] font-medium text-slate-600 transition-colors hover:text-[#0F2D4A]">
            Financials
          </a>
          <a href="#snapshot" className="text-[13px] font-medium text-slate-600 transition-colors hover:text-[#0F2D4A]">
            Snapshot
          </a>
          <a href="#timeline" className="text-[13px] font-medium text-slate-600 transition-colors hover:text-[#0F2D4A]">
            Timeline
          </a>
          <a href="#audit" className="text-[13px] font-medium text-slate-600 transition-colors hover:text-[#0F2D4A]">
            Data audit
          </a>
          <a href="#ledger" className="text-[13px] font-medium text-slate-600 transition-colors hover:text-[#0F2D4A]">
            Filings
          </a>
        </nav>

        <button
          type="button"
          onClick={onOpenInput}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:text-[13px] ${
            hasCustomInput
              ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
              : 'border-slate-200 bg-white text-[#0F2D4A] hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <FileJson2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{hasCustomInput ? 'Custom JSON' : 'Load JSON'}</span>
        </button>
      </div>
    </header>
  );
}
