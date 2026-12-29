import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Code2, Search, X } from 'lucide-react';
import {
  formatExactInr,
  formatHumanDate,
  formatInrFromLakhs,
  formatRawAmount,
} from '../lib/formatters';
import type { CompanyStory, DisplayUnit, FilingStatus, NormalizedFiling } from '../lib/types';

interface FilingLedgerProps {
  story: CompanyStory;
  displayUnit: DisplayUnit;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  jumpNonce: number;
}

const PAGE_SIZE = 25;

function statusBadgeClass(status: FilingStatus): string {
  switch (status) {
    case 'canonical':
      return 'bg-emerald-50 text-emerald-800 ring-emerald-200';
    case 'superseded':
      return 'bg-sky-50 text-sky-800 ring-sky-200';
    case 'duplicate':
      return 'bg-slate-100 text-slate-700 ring-slate-200';
    case 'invalid':
      return 'bg-rose-50 text-rose-800 ring-rose-200';
  }
}

function summarizeFigures(row: NormalizedFiling, displayUnit: DisplayUnit): string {
  if (row.formKind === 'accounts') {
    if (row.revenueLakhs === null) return row.statusReason ?? 'Invalid figures';
    return `Rev ${formatInrFromLakhs(row.revenueLakhs, displayUnit, { compact: true })} · Profit ${formatInrFromLakhs(row.profitLakhs, displayUnit, { compact: true })}`;
  }
  if (row.formKind === 'incorporation') {
    return `${row.directors.join(', ') || '—'}${row.capitalInr !== null ? ` · ${formatExactInr(row.capitalInr)}` : ''}`;
  }
  if (row.formKind === 'annual_return') {
    return row.shareholders !== null ? `${row.shareholders} shareholders` : '—';
  }
  if (row.formKind === 'share_allotment') {
    return `${row.shares?.toLocaleString('en-IN') ?? '—'} sh · ${formatExactInr(row.raisedInr)}`;
  }
  if (row.formKind === 'loan_registered' || row.formKind === 'loan_repaid') {
    return `${row.lender ?? '—'} · ${formatExactInr(row.amountInr)}`;
  }
  if (row.formKind === 'director_left' || row.formKind === 'director_joined') {
    return row.personName ?? '—';
  }
  return row.note ?? '—';
}

export function FilingLedger({
  story,
  displayUnit,
  searchQuery,
  onChangeSearch,
  jumpNonce,
}: FilingLedgerProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | FilingStatus | 'flagged'>('all');
  const [page, setPage] = useState(1);
  const [openRawUid, setOpenRawUid] = useState<string | null>(null);

  useEffect(() => {
    if (jumpNonce > 0) {
      setStatusFilter('all');
      setPage(1);
    }
  }, [jumpNonce]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return story.ledger.filter((row) => {
      if (statusFilter === 'flagged') {
        if (row.flagIds.length === 0 && row.status === 'canonical') return false;
      } else if (statusFilter !== 'all' && row.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        row.id,
        row.form,
        row.financialYear ?? '',
        row.resolvedFy ?? '',
        row.filedIso ?? '',
        row.rawFiled ?? '',
        row.lender ?? '',
        row.personName ?? '',
        row.directors.join(' '),
        row.note ?? '',
        row.status,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [story.ledger, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <section
      id="ledger"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6 lg:p-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
            All source filings ({story.rawRowCount})
          </h2>
          <p className="mt-1 text-[13px] text-slate-600">
            Paginated ledger including active, superseded, duplicate, and quarantined rows. Click &ldquo;JSON&rdquo; on any row to inspect the original record.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              onChangeSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID, form, FY, name…"
            aria-label="Search filings"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white sm:text-[13px]"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => {
                onChangeSearch('');
                setPage(1);
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {(
          [
            ['all', `All (${story.rawRowCount})`],
            ['canonical', `Active (${story.uniqueFilingCount})`],
            ['flagged', 'Flagged'],
            ['superseded', `Superseded (${story.supersededCount})`],
            ['duplicate', `Duplicate (${story.duplicateCount})`],
            ['invalid', `Invalid (${story.invalidCount})`],
          ] as Array<['all' | FilingStatus | 'flagged', string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setStatusFilter(key);
              setPage(1);
            }}
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
              statusFilter === key
                ? 'border-[#0F2D4A] bg-[#0F2D4A] text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {pageRows.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
          No filings match your search or filter.
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Form</th>
                  <th className="px-3 py-2.5">Filed Date</th>
                  <th className="px-3 py-2.5">FY</th>
                  <th className="px-3 py-2.5">Key Figures / Details</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Raw</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.map((row) => (
                  <tr
                    key={row.uid}
                    className={
                      row.status === 'invalid'
                        ? 'bg-rose-50/40'
                        : row.status !== 'canonical'
                          ? 'bg-slate-50/60 text-slate-600'
                          : 'hover:bg-slate-50/60'
                    }
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono font-medium text-slate-900">
                      {row.id}
                    </td>
                    <td className="wrap-anywhere max-w-[160px] px-3 py-2.5 font-medium text-slate-800">
                      {row.form}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular text-slate-700">
                      {formatHumanDate(row.filedIso, row.rawFiled)}
                      {row.dateFormat === 'dmy' ? (
                        <span className="ml-1.5 rounded bg-sky-50 px-1 py-0.5 font-mono text-[10px] text-sky-800">
                          DMY
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular text-slate-600">
                      {row.financialYear ?? (row.resolvedFy ? `${row.resolvedFy}*` : '—')}
                    </td>
                    <td className="wrap-anywhere max-w-[280px] px-3 py-2.5 text-slate-700">
                      {summarizeFigures(row, displayUnit)}
                      {row.formKind === 'accounts' && row.rawUnit ? (
                        <span className="ml-1.5 text-[11px] text-slate-500">
                          (raw: {formatRawAmount(row.rawRevenue, row.unit)})
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ${statusBadgeClass(row.status)}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenRawUid((prev) => (prev === row.uid ? null : row.uid))
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-50"
                      >
                        <Code2 className="h-3 w-3" aria-hidden="true" />
                        JSON
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="mt-4 space-y-2.5 md:hidden">
            {pageRows.map((row) => (
              <div
                key={row.uid}
                className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{row.id}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${statusBadgeClass(row.status)}`}
                    >
                      {row.status}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {formatHumanDate(row.filedIso, row.rawFiled)}
                  </span>
                </div>
                <p className="wrap-anywhere mt-1.5 font-semibold text-slate-900">
                  {row.form}{' '}
                  {row.financialYear ? (
                    <span className="font-normal text-slate-500">· FY {row.financialYear}</span>
                  ) : null}
                </p>
                <p className="wrap-anywhere mt-1 text-slate-700">
                  {summarizeFigures(row, displayUnit)}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setOpenRawUid((prev) => (prev === row.uid ? null : row.uid))
                  }
                  className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-teal-800 hover:underline"
                >
                  <Code2 className="h-3 w-3" aria-hidden="true" />
                  {openRawUid === row.uid ? 'Hide raw JSON' : 'Inspect raw JSON'}
                </button>
                {openRawUid === row.uid ? (
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-slate-100">
                    {JSON.stringify(row.raw, null, 2)}
                  </pre>
                ) : null}
              </div>
            ))}
          </div>

          {/* Desktop raw JSON drawer below table when selected */}
          {openRawUid ? (
            <div className="mt-3 hidden rounded-xl bg-slate-900 p-4 md:block">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-mono">
                  Raw source record (
                  {pageRows.find((r) => r.uid === openRawUid)?.id ?? 'row'})
                </span>
                <button
                  type="button"
                  onClick={() => setOpenRawUid(null)}
                  className="rounded px-2 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  Close
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto font-mono text-xs text-slate-100">
                {JSON.stringify(
                  pageRows.find((r) => r.uid === openRawUid)?.raw ?? {},
                  null,
                  2,
                )}
              </pre>
            </div>
          ) : null}

          <div className="mt-4 flex flex-col gap-2 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <p className="tabular">
              Showing {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length} rows
              <span className="ml-2 text-slate-400">
                (*FY derived from filing date when source financial_year is null)
              </span>
            </p>
            {totalPages > 1 ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
                <span className="tabular font-medium">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
