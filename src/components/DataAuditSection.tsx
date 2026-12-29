import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { AnomalySeverity, CompanyStory } from '../lib/types';

interface DataAuditSectionProps {
  story: CompanyStory;
  onJumpToFiling: (id: string) => void;
}

const SEVERITY_STYLES: Record<
  AnomalySeverity,
  { label: string; badge: string; border: string }
> = {
  high: {
    label: 'High priority',
    badge: 'bg-rose-100 text-rose-800',
    border: 'border-l-rose-600',
  },
  medium: {
    label: 'Cleaned / gap',
    badge: 'bg-amber-100 text-amber-900',
    border: 'border-l-amber-500',
  },
  low: {
    label: 'Formatting',
    badge: 'bg-sky-100 text-sky-900',
    border: 'border-l-sky-500',
  },
  info: {
    label: 'Context note',
    badge: 'bg-slate-100 text-slate-700',
    border: 'border-l-slate-400',
  },
};

export function DataAuditSection({ story, onJumpToFiling }: DataAuditSectionProps) {
  const [severityFilter, setSeverityFilter] = useState<'all' | AnomalySeverity>('all');

  const counts = {
    high: story.anomalies.filter((a) => a.severity === 'high').length,
    medium: story.anomalies.filter((a) => a.severity === 'medium').length,
    low: story.anomalies.filter((a) => a.severity === 'low').length,
    info: story.anomalies.filter((a) => a.severity === 'info').length,
  };

  const filtered =
    severityFilter === 'all'
      ? story.anomalies
      : story.anomalies.filter((a) => a.severity === severityFilter);

  return (
    <section
      id="audit"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6 lg:p-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h2 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
              Data problems found &amp; how we handled them
            </h2>
          </div>
          <p className="mt-1 max-w-2xl text-[13px] text-slate-600">
            We never silently alter, invent, or delete filings. Uncertain values are flagged transparently while exact source rows stay inspectable below.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {(
            [
              ['all', `All (${story.anomalies.length})`],
              ['high', `High (${counts.high})`],
              ['medium', `Medium (${counts.medium})`],
              ['low', `Low (${counts.low})`],
              ['info', `Notes (${counts.info})`],
            ] as Array<['all' | AnomalySeverity, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSeverityFilter(key)}
              className={`rounded-full border px-2.5 py-1 transition-colors ${
                severityFilter === key
                  ? 'border-[#0F2D4A] bg-[#0F2D4A] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 text-sm text-emerald-900">
          No issues in this category.
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {filtered.map((item) => {
            const style = SEVERITY_STYLES[item.severity];
            return (
              <article
                key={item.id}
                className={`rounded-xl border border-slate-200 border-l-4 bg-slate-50/40 p-4 ${style.border}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.badge}`}
                  >
                    {style.label}
                  </span>
                  {item.financialYear ? (
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 tabular">
                      FY {item.financialYear}
                    </span>
                  ) : null}
                  {item.affectedIds.slice(0, 6).map((fid) => (
                    <button
                      key={`${item.id}-${fid}`}
                      type="button"
                      onClick={() => onJumpToFiling(fid)}
                      className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-teal-800 ring-1 ring-teal-200 transition-colors hover:bg-teal-50"
                    >
                      {fid}
                    </button>
                  ))}
                </div>

                <h3 className="mt-2 text-[15px] font-bold text-[#0F172A]">{item.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-700">{item.summary}</p>

                <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      What the source data says
                    </p>
                    <p className="wrap-anywhere mt-1 leading-relaxed text-slate-700">
                      {item.sourceEvidence}
                    </p>
                  </div>
                  <div className="rounded-lg border border-teal-200/70 bg-teal-50/40 px-3 py-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-teal-800">
                      How we handled it
                    </p>
                    <p className="mt-1 leading-relaxed text-slate-800">{item.handling}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
