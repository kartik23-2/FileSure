import { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronDown, ChevronUp, FileText } from 'lucide-react';
import {
  formatCompactInrFromRupees,
  formatExactInr,
  formatHumanDate,
  formatInrFromLakhs,
  formatRawAmount,
} from '../lib/formatters';
import type {
  AnomalyItem,
  CompanyStory,
  DisplayUnit,
  NormalizedFiling,
  TimelineYearGroup,
} from '../lib/types';

type TimelineFilter = 'all' | 'financials' | 'governance' | 'loans' | 'issues';

interface TimelineSectionProps {
  story: CompanyStory;
  displayUnit: DisplayUnit;
  correctedFy: string | null;
  onJumpToFiling: (id: string) => void;
}

function describeFiling(row: NormalizedFiling, displayUnit: DisplayUnit): string {
  switch (row.formKind) {
    case 'incorporation':
      return `Incorporated${row.directors.length > 0 ? ` with directors ${row.directors.join(', ')}` : ''}${row.capitalInr !== null ? ` and ${formatCompactInrFromRupees(row.capitalInr, displayUnit)} initial capital` : ''}.`;
    case 'accounts': {
      const rev = formatInrFromLakhs(row.revenueLakhs, displayUnit);
      const prof = formatInrFromLakhs(row.profitLakhs, displayUnit);
      return `Accounts (${row.financialYear ?? row.resolvedFy ?? 'n/a'}): revenue ${rev}, ${row.profitLakhs !== null && row.profitLakhs < 0 ? `loss ${formatInrFromLakhs(Math.abs(row.profitLakhs), displayUnit)}` : `profit ${prof}`}${row.note ? ` — "${row.note}"` : ''}.`;
    }
    case 'annual_return':
      return `Annual return filed${row.shareholders !== null ? ` — ${row.shareholders} shareholders recorded` : ''}.`;
    case 'share_allotment': {
      const implied =
        row.shares && row.shares > 0 && row.raisedInr !== null
          ? ` (implied ${formatExactInr(row.raisedInr / row.shares)}/share)`
          : '';
      return `Share allotment: ${row.shares?.toLocaleString('en-IN') ?? '—'} shares raised ${formatCompactInrFromRupees(row.raisedInr, displayUnit)}${implied}.`;
    }
    case 'loan_registered':
      return `Loan registered from ${row.lender ?? 'unspecified lender'} for ${formatCompactInrFromRupees(row.amountInr, displayUnit)} (${formatExactInr(row.amountInr)}).`;
    case 'loan_repaid':
      return `Loan repayment recorded for ${row.lender ?? 'unspecified lender'} (${formatExactInr(row.amountInr)}).`;
    case 'director_left':
      return `${row.personName ?? 'Director'} left the board.`;
    case 'director_joined':
      return `${row.personName ?? 'Director'} joined the board.`;
    default:
      return `${row.form}${row.note ? ` — ${row.note}` : ''}.`;
  }
}

function matchesFilter(group: TimelineYearGroup, filter: TimelineFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'issues') return group.hasAnyIssue;
  if (filter === 'financials') {
    return group.isGap || group.events.some((e) => e.formKind === 'accounts');
  }
  if (filter === 'governance') {
    return group.events.some(
      (e) =>
        e.formKind === 'incorporation' ||
        e.formKind === 'director_left' ||
        e.formKind === 'director_joined' ||
        e.formKind === 'share_allotment' ||
        e.formKind === 'annual_return',
    );
  }
  if (filter === 'loans') {
    return group.events.some(
      (e) => e.formKind === 'loan_registered' || e.formKind === 'loan_repaid',
    );
  }
  return true;
}

export function TimelineSection({
  story,
  displayUnit,
  correctedFy,
  onJumpToFiling,
}: TimelineSectionProps) {
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [newestFirst, setNewestFirst] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [visibleLimit, setVisibleLimit] = useState(14);

  const anomalyMap = useMemo(() => {
    const map = new Map<string, AnomalyItem>();
    for (const a of story.anomalies) {
      map.set(a.id, a);
    }
    return map;
  }, [story.anomalies]);

  const filteredGroups = useMemo(() => {
    const filtered = story.timelineGroups.filter((g) => matchesFilter(g, filter));
    return newestFirst ? filtered.slice().reverse() : filtered;
  }, [story.timelineGroups, filter, newestFirst]);

  const shownGroups = filteredGroups.slice(0, visibleLimit);

  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section
      id="timeline"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6 lg:p-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
            Year-by-year story
          </h2>
          <p className="mt-1 text-[13px] text-slate-600">
            Ordered chronologically by parsed filing date (not raw JSON order). Expand any year to inspect source filings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewestFirst((prev) => !prev)}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 sm:self-auto"
        >
          <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{newestFirst ? 'Newest first' : 'Oldest first'}</span>
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {(
          [
            ['all', 'All years'],
            ['financials', 'Financials'],
            ['governance', 'Board & Equity'],
            ['loans', 'Loans'],
            ['issues', 'With issues'],
          ] as Array<[TimelineFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setFilter(key);
              setVisibleLimit(14);
            }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              filter === key
                ? 'border-[#0F2D4A] bg-[#0F2D4A] text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {shownGroups.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
          No financial years match this filter.
        </div>
      ) : (
        <ol className="relative mt-6 space-y-4 border-l-2 border-slate-200 pl-5 sm:pl-6">
          {shownGroups.map((group) => {
            const isExpanded = Boolean(expandedKeys[group.key]);
            const canonicalEvents = group.events.filter((e) => e.status === 'canonical');
            const nonCanonicalCount = group.events.length - canonicalEvents.length;
            const visibleEvents = isExpanded ? group.events : canonicalEvents.slice(0, 6);
            const extraEventsCount =
              !isExpanded && canonicalEvents.length > 6 ? canonicalEvents.length - 6 : 0;

            const dotClass = group.isGap
              ? 'border-amber-500 bg-white'
              : group.hasHighIssue
                ? 'border-rose-600 bg-rose-600'
                : group.hasAnyIssue
                  ? 'border-amber-500 bg-amber-500'
                  : 'border-[#0F2D4A] bg-[#0F2D4A]';

            const pt = group.accountsPoint;
            const isPtAdjusted = Boolean(pt && pt.hasSuspectUnit && correctedFy === pt.fy);
            const displayRev =
              isPtAdjusted && pt && pt.altRevenueLakhs !== null
                ? pt.altRevenueLakhs
                : pt?.revenueLakhs ?? null;
            const displayProf =
              isPtAdjusted && pt && pt.altProfitLakhs !== null
                ? pt.altProfitLakhs
                : pt?.profitLakhs ?? null;

            return (
              <li key={group.key} className="relative">
                <span
                  aria-hidden="true"
                  className={`absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2 sm:-left-[31px] ${dotClass}`}
                />

                <div
                  className={`rounded-xl border p-4 transition-colors ${
                    group.isGap
                      ? 'border-dashed border-amber-300 bg-amber-50/50'
                      : group.hasHighIssue
                        ? 'border-rose-200 bg-rose-50/25'
                        : 'border-slate-200 bg-slate-50/40'
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#0F2D4A] px-2 py-0.5 text-xs font-bold text-white tabular">
                          {group.isUndated ? 'Undated' : `FY ${group.fy}`}
                        </span>
                        {group.isGap ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            Missing year
                          </span>
                        ) : null}
                        {pt?.hasSuspectUnit ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            {isPtAdjusted && pt.suggestedUnit
                              ? `Shown as ${pt.suggestedUnit} (unverified)`
                              : 'Suspected unit error'}
                          </span>
                        ) : null}
                        {pt?.isRevised ? (
                          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                            Revised filing used
                          </span>
                        ) : null}
                        {pt && pt.duplicateCount > 0 ? (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                            Duplicate merged
                          </span>
                        ) : null}
                        {group.anomalyIds.some(
                          (id) => anomalyMap.get(id)?.category === 'date_conflict',
                        ) ? (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            Date conflict
                          </span>
                        ) : null}
                        {pt?.isPartialFirstYear ? (
                          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            Partial year
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-2 text-sm font-semibold leading-snug text-slate-900">
                        {group.headline}
                      </p>
                    </div>

                    {pt && pt.hasAccounts ? (
                      <div className="flex shrink-0 gap-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs tabular sm:flex-col sm:gap-0.5 sm:text-right">
                        <span className="text-slate-500">
                          Rev:{' '}
                          <strong className="font-bold text-slate-900">
                            {formatInrFromLakhs(displayRev, displayUnit, { compact: true })}
                          </strong>
                        </span>
                        <span className="text-slate-500">
                          {displayProf !== null && displayProf < 0 ? 'Loss' : 'Profit'}:{' '}
                          <strong
                            className={`font-bold ${
                              displayProf !== null && displayProf < 0
                                ? 'text-rose-700'
                                : 'text-teal-800'
                            }`}
                          >
                            {formatInrFromLakhs(displayProf, displayUnit, { compact: true })}
                          </strong>
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {!group.isGap && group.events.length > 0 ? (
                    <ul className="mt-3 space-y-1.5 border-t border-slate-200/70 pt-3 text-[13px] text-slate-700">
                      {visibleEvents.map((evt) => (
                        <li
                          key={evt.uid}
                          className={`flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3 ${
                            evt.status !== 'canonical' ? 'text-slate-500' : ''
                          }`}
                        >
                          <div className="wrap-anywhere min-w-0">
                            <span>{describeFiling(evt, displayUnit)}</span>
                            {evt.status !== 'canonical' ? (
                              <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                                {evt.status}
                              </span>
                            ) : null}
                            {isExpanded ? (
                              <span className="ml-2 block font-mono text-[11px] text-slate-500 sm:inline">
                                [{evt.id}
                                {evt.rawFiled && evt.dateFormat === 'dmy'
                                  ? ` · raw date "${evt.rawFiled}"`
                                  : ''}
                                {evt.formKind === 'accounts' && evt.rawUnit
                                  ? ` · raw ${formatRawAmount(evt.rawRevenue, evt.unit)} / ${formatRawAmount(evt.rawProfit, evt.unit)}`
                                  : ''}
                                ]
                              </span>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => onJumpToFiling(evt.id)}
                              className="font-mono text-teal-700 hover:text-teal-900 hover:underline"
                            >
                              {evt.id}
                            </button>
                            <span className="font-mono text-slate-500">
                              {formatHumanDate(evt.filedIso, evt.rawFiled)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {!group.isGap && (nonCanonicalCount > 0 || extraEventsCount > 0 || group.events.length > 0) ? (
                    <button
                      type="button"
                      onClick={() => toggleExpanded(group.key)}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#0F2D4A] hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>
                        {isExpanded
                          ? 'Hide source details'
                          : nonCanonicalCount > 0
                            ? `Show source details (+${nonCanonicalCount} superseded/duplicate)`
                            : extraEventsCount > 0
                              ? `Show all ${canonicalEvents.length} filings in FY ${group.fy}`
                              : 'Show raw source details'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {filteredGroups.length > visibleLimit ? (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 16)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F2D4A] hover:bg-slate-50"
          >
            Show more years ({filteredGroups.length - visibleLimit} remaining)
          </button>
        </div>
      ) : null}
    </section>
  );
}
