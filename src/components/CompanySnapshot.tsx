import { AlertCircle, Landmark, PieChart, Users } from 'lucide-react';
import {
  formatCompactInrFromRupees,
  formatExactInr,
  formatHumanDate,
} from '../lib/formatters';
import type { CompanyStory, DisplayUnit } from '../lib/types';

interface CompanySnapshotProps {
  story: CompanyStory;
  displayUnit: DisplayUnit;
}

export function CompanySnapshot({ story, displayUnit }: CompanySnapshotProps) {
  const { directors, equity, loans } = story;
  const visibleLoans = loans.slice(0, 4);
  const hiddenLoanCount = Math.max(0, loans.length - visibleLoans.length);
  const latestSh =
    equity.shareholderHistory.length > 0
      ? equity.shareholderHistory[equity.shareholderHistory.length - 1]
      : null;

  return (
    <section id="snapshot" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Board of Directors */}
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-2 text-[#0F2D4A]">
          <Users className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-sm font-bold tracking-tight">Board of directors</h2>
        </div>

        <div className="mt-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Current (from filings)
          </p>
          {directors.current.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {directors.current.slice(0, 10).map((name) => (
                <span
                  key={name}
                  className="wrap-anywhere rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900"
                >
                  {name}
                </span>
              ))}
              {directors.current.length > 10 ? (
                <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600">
                  +{directors.current.length - 10} more
                </span>
              ) : null}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-500">No director filings found.</p>
          )}
        </div>

        {directors.history.length > 0 ? (
          <ul className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            {directors.history.slice(0, 6).map((evt) => (
              <li key={`${evt.uid}-${evt.name}-${evt.action}`} className="flex items-start justify-between gap-2">
                <span className="wrap-anywhere">
                  <strong className="font-semibold text-slate-800">{evt.name}</strong>{' '}
                  {evt.action === 'appointed'
                    ? 'appointed at incorporation'
                    : evt.action === 'joined'
                      ? 'joined the board'
                      : 'left the board'}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-slate-500">
                  {formatHumanDate(evt.filedIso)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {/* Equity & Shareholders */}
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-2 text-[#0F2D4A]">
          <PieChart className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-sm font-bold tracking-tight">Equity &amp; shareholders</h2>
        </div>

        <dl className="mt-3.5 space-y-2.5 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-slate-500">Initial capital</dt>
            <dd className="font-semibold text-slate-900 tabular">
              {equity.initialCapitalInr !== null
                ? `${formatCompactInrFromRupees(equity.initialCapitalInr, displayUnit)}`
                : '—'}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-slate-500">
              Allotments ({equity.allotments.length})
            </dt>
            <dd className="font-semibold text-slate-900 tabular">
              {equity.totalRaisedInr > 0
                ? formatCompactInrFromRupees(equity.totalRaisedInr, displayUnit)
                : '—'}
            </dd>
          </div>
          {equity.allotments.length === 1 && equity.allotments[0]?.impliedPriceInr ? (
            <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-600">
              {equity.allotments[0].shares?.toLocaleString('en-IN')} shares issued on{' '}
              {formatHumanDate(equity.allotments[0].filedIso)} (implied{' '}
              <span className="font-semibold text-slate-800">
                {formatExactInr(equity.allotments[0].impliedPriceInr)}/share
              </span>
              ; face value &amp; premium split not stated).
            </p>
          ) : null}
          <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2.5">
            <dt className="text-slate-500">Latest shareholders</dt>
            <dd className="font-semibold text-slate-900 tabular">
              {latestSh ? `${latestSh.shareholders} (FY ${latestSh.fy})` : '—'}
            </dd>
          </div>
        </dl>

        {equity.shareholderHistory.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] text-slate-600">
            {equity.shareholderHistory.slice(-4).map((sh) => (
              <span
                key={sh.fy}
                className="rounded border border-slate-200 bg-white px-2 py-0.5 tabular"
              >
                {sh.fy}: <strong className="text-slate-900">{sh.shareholders}</strong>
              </span>
            ))}
          </div>
        ) : null}
        {equity.missingAnnualReturnFys.length > 0 ? (
          <p className="mt-2 text-[11px] text-slate-500">
            Annual returns absent for {equity.missingAnnualReturnFys.length}{' '}
            {equity.missingAnnualReturnFys.length === 1 ? 'FY' : 'FYs'}.
          </p>
        ) : null}
      </div>

      {/* Debt & Loans */}
      <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-2 text-[#0F2D4A]">
          <Landmark className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-sm font-bold tracking-tight">Loans &amp; charges</h2>
        </div>

        {loans.length === 0 ? (
          <p className="mt-3.5 text-xs text-slate-500">No loan filings appear in this dataset.</p>
        ) : (
          <div className="mt-3.5 space-y-3">
            {visibleLoans.map((loan) => {
              const isConflict = loan.status === 'conflict';
              const isRepaid = loan.status === 'repaid';
              return (
                <div
                  key={loan.key}
                  className={`rounded-xl border px-3 py-2.5 text-xs ${
                    isConflict
                      ? 'border-rose-200 bg-rose-50/50'
                      : isRepaid
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="wrap-anywhere font-bold text-slate-900">{loan.lender}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        isConflict
                          ? 'bg-rose-100 text-rose-800'
                          : isRepaid
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isConflict
                        ? 'Date conflict'
                        : isRepaid
                          ? 'Repaid'
                          : loan.status === 'unmatched_repayment'
                            ? 'Unmatched'
                            : 'Active'}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-slate-800 tabular">
                    {loan.amountInr !== null
                      ? `${formatCompactInrFromRupees(loan.amountInr, displayUnit)} (${formatExactInr(loan.amountInr)})`
                      : 'Amount not stated'}
                  </p>
                  <p className="mt-1.5 flex items-start gap-1.5 leading-snug text-slate-600">
                    {isConflict ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" aria-hidden="true" />
                    ) : null}
                    <span>{loan.explanation}</span>
                  </p>
                </div>
              );
            })}
            {hiddenLoanCount > 0 ? (
              <p className="text-[11px] text-slate-500">
                +{hiddenLoanCount} more loan records available in the Filing Ledger below.
              </p>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
