import { useState } from 'react';
import { AlertTriangle, ArrowDownRight, CalendarRange, FileCheck2, Info } from 'lucide-react';
import type { AdjustedFinancialView, CompanyStory } from '../lib/types';

interface ExecutiveStoryProps {
  story: CompanyStory;
  view: AdjustedFinancialView;
  hasCustomInput: boolean;
}

export function ExecutiveStory({ story, view, hasCustomInput }: ExecutiveStoryProps) {
  const [expandName, setExpandName] = useState(false);
  const showTruncated = story.company.length > 90 && !expandName;
  const displayedName = showTruncated ? `${story.company.slice(0, 90)}…` : story.company;

  const highAnomalies = story.anomalies.filter((a) => a.severity === 'high');

  return (
    <section
      id="top"
      className="rounded-2xl border border-slate-200 border-t-[3px] border-t-[#0F2D4A] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7 lg:p-8"
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {story.sourceNote ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
            <Info className="h-3 w-3 text-slate-500" aria-hidden="true" />
            Sample data · fictional record
          </span>
        ) : null}
        {hasCustomInput ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 font-medium text-teal-800 ring-1 ring-teal-200/70">
            Custom input active
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 tabular">
          <CalendarRange className="h-3 w-3 text-slate-400" aria-hidden="true" />
          {story.spanLabel}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 tabular">
          <FileCheck2 className="h-3 w-3 text-slate-400" aria-hidden="true" />
          {story.uniqueFilingCount} active · {story.rawRowCount} raw rows
        </span>
      </div>

      <div className="mt-4">
        <h1 className="wrap-anywhere text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl lg:text-[34px] lg:leading-[1.15]">
          {displayedName}
        </h1>
        {story.company.length > 90 ? (
          <button
            type="button"
            onClick={() => setExpandName((prev) => !prev)}
            className="mt-1 text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            {expandName ? 'Shorten title' : 'Show full company name'}
          </button>
        ) : null}
        {story.sourceNote ? (
          <p className="mt-1.5 text-xs text-slate-500">{story.sourceNote}</p>
        ) : null}
      </div>

      <div className="mt-5 max-w-3xl space-y-2.5 text-[15px] leading-relaxed text-slate-700 sm:text-[15.5px]">
        {view.executiveParagraphs.map((para, idx) => (
          <p key={idx} className={idx === 0 ? 'font-medium text-slate-800' : ''}>
            {para}
          </p>
        ))}
      </div>

      <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {view.kpis.map((kpi) => {
          const accentClass =
            kpi.tone === 'positive'
              ? 'border-emerald-200/80 bg-emerald-50/40'
              : kpi.tone === 'negative'
                ? 'border-rose-200/80 bg-rose-50/40'
                : kpi.tone === 'warning'
                  ? 'border-amber-200/90 bg-amber-50/50'
                  : 'border-slate-200/90 bg-slate-50/50';
          const valueClass =
            kpi.tone === 'positive'
              ? 'text-emerald-900'
              : kpi.tone === 'negative'
                ? 'text-rose-900'
                : kpi.tone === 'warning'
                  ? 'text-amber-950'
                  : 'text-[#0F172A]';
          return (
            <div
              key={kpi.label}
              className={`rounded-xl border px-4 py-3.5 ${accentClass}`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {kpi.label}
              </p>
              <p className={`mt-1.5 text-xl font-bold tracking-tight tabular ${valueClass}`}>
                {kpi.value}
              </p>
              <p className="mt-1 text-xs text-slate-600">{kpi.sublabel}</p>
            </div>
          );
        })}
      </div>

      {highAnomalies.length > 0 || story.missingFys.length > 0 ? (
        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-[13px] leading-snug text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <span className="font-semibold">
                {highAnomalies.length > 0
                  ? `${highAnomalies.length} high-priority data ${highAnomalies.length === 1 ? 'flag' : 'flags'}`
                  : 'Data gap detected'}
                {story.missingFys.length > 0
                  ? ` + ${story.missingFys.length} missing ${story.missingFys.length === 1 ? 'year' : 'years'} (FY ${story.missingFys.slice(0, 2).join(', ')})`
                  : ''}
                :{' '}
              </span>
              <span className="text-amber-900/90">
                {highAnomalies.map((a) => a.title).join(' · ')}
              </span>
            </div>
          </div>
          <a
            href="#audit"
            className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg bg-amber-900/10 px-3 py-1.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-900/15 sm:self-center"
          >
            <span>See audit details</span>
            <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : null}
    </section>
  );
}
