import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import {
  formatInrFromLakhs,
  formatPct,
  formatRawAmount,
  unitWord,
} from '../lib/formatters';
import type {
  AdjustedFinancialView,
  CompanyStory,
  DisplayUnit,
  FinancialYearPoint,
} from '../lib/types';

interface FinancialsSectionProps {
  story: CompanyStory;
  view: AdjustedFinancialView;
  displayUnit: DisplayUnit;
  onChangeUnit: (unit: DisplayUnit) => void;
  correctedFy: string | null;
  onToggleCorrectedFy: (fy: string | null) => void;
}

interface ChartDatum {
  fy: string;
  label: string;
  revenue: number | null;
  profit: number | null;
  margin: number | null;
  hasAccounts: boolean;
  hasSuspectUnit: boolean;
  isRevised: boolean;
  isPartialFirstYear: boolean;
  point: FinancialYearPoint;
}

function CustomTooltip({
  active,
  payload,
  displayUnit,
  correctedFy,
  metricMode,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  displayUnit: DisplayUnit;
  correctedFy: string | null;
  metricMode: 'amount' | 'margin';
}) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;
  const { point } = datum;

  if (!point.hasAccounts) {
    return (
      <div className="max-w-xs rounded-xl border border-dashed border-slate-300 bg-white px-3.5 py-2.5 text-xs shadow-lg">
        <p className="font-bold text-slate-900">FY {point.fy}</p>
        <p className="mt-1 text-slate-600">
          No Accounts filing appears in this dataset. Left blank rather than estimated.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-1.5">
        <span className="font-bold text-slate-900">FY {point.fy}</span>
        <span className="font-mono text-[11px] text-slate-500">{point.accountsId}</span>
      </div>

      <div className="mt-2 space-y-1.5 tabular">
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Revenue</span>
          <span className="font-semibold text-[#0F2D4A]">
            {formatInrFromLakhs(point.revenueLakhs, displayUnit)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Profit / Loss</span>
          <span
            className={`font-semibold ${
              (point.profitLakhs ?? 0) < 0 ? 'text-rose-700' : 'text-teal-700'
            }`}
          >
            {formatInrFromLakhs(point.profitLakhs, displayUnit)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Net margin</span>
          <span className="font-semibold text-slate-800">{formatPct(point.marginPct)}</span>
        </div>
        {point.yoyRevenuePct !== null && metricMode === 'amount' ? (
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">
              {point.yoyGapYears > 1 ? `${point.yoyGapYears}-yr rev change` : 'YoY rev change'}
            </span>
            <span className="font-medium text-slate-700">
              {formatPct(point.yoyRevenuePct, { signed: true })}
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
        <p>
          Reported: {formatRawAmount(point.rawRevenue, point.rawUnit)} rev /{' '}
          {formatRawAmount(point.rawProfit, point.rawUnit)} profit
        </p>
        {point.isRevised ? (
          <p className="mt-0.5 font-medium text-slate-700">
            Revised filing (original superseded & kept in audit log)
          </p>
        ) : null}
        {point.isPartialFirstYear && point.activeMonthsApprox !== null ? (
          <p className="mt-0.5 text-slate-600">
            Partial year (~{point.activeMonthsApprox} months active)
          </p>
        ) : null}
        {point.hasSuspectUnit && point.suggestedUnit ? (
          <p className="mt-1 rounded bg-amber-50 px-1.5 py-1 font-medium text-amber-900">
            {correctedFy === point.fy
              ? `Adjusted view: reading "${unitWord(point.rawUnit!)}" as "${unitWord(point.suggestedUnit)}" (unverified).`
              : `Flagged: 100× outlier — possibly mislabeled as "${unitWord(point.rawUnit!)}" instead of "${unitWord(point.suggestedUnit)}".`}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function FinancialsSection({
  story,
  view,
  displayUnit,
  onChangeUnit,
  correctedFy,
  onToggleCorrectedFy,
}: FinancialsSectionProps) {
  const [metricMode, setMetricMode] = useState<'amount' | 'margin'>('amount');
  const [showTable, setShowTable] = useState(true);

  const divisor = displayUnit === 'crores' ? 100 : 1;
  const chartData: ChartDatum[] = view.points.map((pt) => ({
    fy: pt.fy,
    label: pt.fy.slice(2),
    revenue: pt.revenueLakhs !== null ? Number((pt.revenueLakhs / divisor).toFixed(3)) : null,
    profit: pt.profitLakhs !== null ? Number((pt.profitLakhs / divisor).toFixed(3)) : null,
    margin: pt.marginPct !== null ? Number(pt.marginPct.toFixed(2)) : null,
    hasAccounts: pt.hasAccounts,
    hasSuspectUnit: pt.hasSuspectUnit,
    isRevised: pt.isRevised,
    isPartialFirstYear: pt.isPartialFirstYear,
    point: pt,
  }));

  const hasAnyAccounts = view.points.some((p) => p.hasAccounts);
  const suspectPoint = story.financialPoints.find((p) => p.hasSuspectUnit && p.suggestedUnit);
  const isSuspectAdjusted = Boolean(suspectPoint && correctedFy === suspectPoint.fy);
  const xTickInterval = chartData.length > 14 ? 'preserveStartEnd' : 0;

  return (
    <section
      id="financials"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6 lg:p-7"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
            Revenue &amp; profit over time
          </h2>
          <p className="mt-1 text-[13px] text-slate-600">
            All mixed units ({story.distinctRawUnits.map(unitWord).join(', ') || 'none'}) normalized to{' '}
            <strong className="font-semibold text-slate-800">
              {displayUnit === 'lakhs' ? '₹ Lakhs' : '₹ Crores'}
            </strong>
            . Gaps stay blank instead of being estimated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Chart metric"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => setMetricMode('amount')}
              className={`rounded-md px-2.5 py-1.5 transition-colors ${
                metricMode === 'amount'
                  ? 'bg-white text-[#0F2D4A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Revenue &amp; Profit
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('margin')}
              className={`rounded-md px-2.5 py-1.5 transition-colors ${
                metricMode === 'margin'
                  ? 'bg-white text-[#0F2D4A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Margin %
            </button>
          </div>

          <div
            role="group"
            aria-label="Display unit"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
          >
            <button
              type="button"
              onClick={() => onChangeUnit('lakhs')}
              className={`rounded-md px-2.5 py-1.5 transition-colors ${
                displayUnit === 'lakhs'
                  ? 'bg-white text-[#0F2D4A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ₹ Lakhs
            </button>
            <button
              type="button"
              onClick={() => onChangeUnit('crores')}
              className={`rounded-md px-2.5 py-1.5 transition-colors ${
                displayUnit === 'crores'
                  ? 'bg-white text-[#0F2D4A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ₹ Crores
            </button>
          </div>
        </div>
      </div>

      {suspectPoint && suspectPoint.suggestedUnit && suspectPoint.rawUnit ? (
        <div
          className={`mt-4 flex flex-col gap-3 rounded-xl border px-4 py-3 text-[13px] sm:flex-row sm:items-center sm:justify-between ${
            isSuspectAdjusted
              ? 'border-teal-200 bg-teal-50/70 text-teal-950'
              : 'border-amber-200 bg-amber-50/70 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5 leading-snug">
            <AlertTriangle
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                isSuspectAdjusted ? 'text-teal-700' : 'text-amber-700'
              }`}
              aria-hidden="true"
            />
            <p>
              {isSuspectAdjusted ? (
                <>
                  <strong>Comparison view active (unverified):</strong> FY {suspectPoint.fy} ({suspectPoint.accountsId}) is scaled as{' '}
                  <strong>{unitWord(suspectPoint.suggestedUnit)}</strong> (
                  {formatInrFromLakhs(suspectPoint.altRevenueLakhs, displayUnit)} rev). Source JSON still reads{' '}
                  <span className="font-mono text-xs">{suspectPoint.rawRevenue} {suspectPoint.rawUnit}</span>.
                </>
              ) : (
                <>
                  <strong>Suspected unit mislabel in FY {suspectPoint.fy} ({suspectPoint.accountsId}):</strong>{' '}
                  Reported as {formatRawAmount(suspectPoint.rawRevenue, suspectPoint.rawUnit)} — roughly 100× off from adjacent years. Flip to compare if the unit were <strong>{unitWord(suspectPoint.suggestedUnit)}</strong> ({formatInrFromLakhs(suspectPoint.altRevenueLakhs, displayUnit)}).
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onToggleCorrectedFy(isSuspectAdjusted ? null : suspectPoint.fy)
            }
            className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:self-center ${
              isSuspectAdjusted
                ? 'bg-white text-teal-900 ring-1 ring-teal-300 hover:bg-teal-100/50'
                : 'bg-[#0F2D4A] text-white hover:bg-[#173f66]'
            }`}
          >
            {isSuspectAdjusted ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show as reported</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>If FY {suspectPoint.fy.slice(2)} = {suspectPoint.suggestedUnit}</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      {!hasAnyAccounts ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
          No valid Accounts filings with revenue or profit figures were found in this dataset.
        </div>
      ) : (
        <>
          <div className="mt-5 h-[280px] w-full sm:h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              {metricMode === 'amount' ? (
                <BarChart
                  data={chartData}
                  margin={{ top: 14, right: 8, left: -6, bottom: 8 }}
                  barGap={2}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    interval={xTickInterval}
                  />
                  <YAxis
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={displayUnit === 'crores' ? 50 : 62}
                    tickFormatter={(v: number) =>
                      displayUnit === 'crores'
                        ? `₹${v}Cr`
                        : `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v)}L`
                    }
                  />
                  <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1.2} />
                  <Tooltip
                    cursor={{ fill: 'rgba(15, 45, 74, 0.05)' }}
                    content={
                      <CustomTooltip
                        displayUnit={displayUnit}
                        correctedFy={correctedFy}
                        metricMode={metricMode}
                      />
                    }
                  />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={`rev-${entry.fy}`}
                        fill={
                          entry.hasSuspectUnit
                            ? correctedFy === entry.fy
                              ? '#64748B'
                              : '#D97706'
                            : '#0F2D4A'
                        }
                        fillOpacity={entry.hasSuspectUnit && correctedFy === entry.fy ? 0.8 : 1}
                        stroke={entry.hasSuspectUnit ? '#92400E' : 'none'}
                        strokeWidth={entry.hasSuspectUnit ? 1.5 : 0}
                        strokeDasharray={entry.hasSuspectUnit ? '4 2' : undefined}
                      />
                    ))}
                  </Bar>
                  <Bar
                    dataKey="profit"
                    name="Profit / Loss"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  >
                    {chartData.map((entry) => (
                      <Cell
                        key={`prof-${entry.fy}`}
                        fill={
                          entry.profit !== null && entry.profit < 0
                            ? '#BE123C'
                            : '#0D9488'
                        }
                        fillOpacity={entry.hasSuspectUnit && correctedFy === entry.fy ? 0.72 : 1}
                      />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <LineChart
                  data={chartData}
                  margin={{ top: 14, right: 12, left: -6, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    interval={xTickInterval}
                  />
                  <YAxis
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                    tickFormatter={(v: number) => `${v}%`}
                  />
                  <ReferenceLine y={0} stroke="#BE123C" strokeDasharray="4 4" strokeOpacity={0.7} />
                  <Tooltip
                    content={
                      <CustomTooltip
                        displayUnit={displayUnit}
                        correctedFy={correctedFy}
                        metricMode={metricMode}
                      />
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="margin"
                    name="Net Margin %"
                    stroke="#0F2D4A"
                    strokeWidth={2.5}
                    connectNulls={false}
                    dot={(dotProps) => {
                      const cx = dotProps.cx;
                      const cy = dotProps.cy;
                      const payload = dotProps.payload as ChartDatum | undefined;
                      if (cx === undefined || cy === undefined || !payload || payload.margin === null) {
                        return <g key={`empty-${dotProps.index}`} />;
                      }
                      const fill = payload.margin < 0 ? '#BE123C' : '#0D9488';
                      return (
                        <circle
                          key={`dot-${payload.fy}`}
                          cx={cx}
                          cy={cy}
                          r={payload.hasSuspectUnit ? 6 : 4.5}
                          fill={fill}
                          stroke={payload.hasSuspectUnit ? '#D97706' : '#FFFFFF'}
                          strokeWidth={payload.hasSuspectUnit ? 2.5 : 2}
                        />
                      );
                    }}
                    activeDot={{ r: 7, fill: '#0F2D4A', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {metricMode === 'amount' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#0F2D4A]" />
                    Revenue
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#0D9488]" />
                    Profit
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-[#BE123C]" />
                    Loss
                  </span>
                  {suspectPoint ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-xs border border-dashed border-amber-800 bg-amber-500" />
                      {isSuspectAdjusted ? 'Unverified unit view' : 'Suspected unit error'}
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
                    Profitable margin
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#BE123C]" />
                    Negative margin (loss)
                  </span>
                  <span className="text-slate-500">Line breaks show missing FYs</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowTable((prev) => !prev)}
              className="font-semibold text-[#0F2D4A] hover:underline"
            >
              {showTable ? 'Hide year-by-year table' : 'Show year-by-year table'}
            </button>
          </div>

          {showTable ? (
            <div className="mt-4">
              {/* Desktop table */}
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2.5">FY</th>
                      <th className="px-3.5 py-2.5 text-right">Revenue</th>
                      <th className="px-3.5 py-2.5 text-right">Profit / Loss</th>
                      <th className="px-3.5 py-2.5 text-right">Margin</th>
                      <th className="px-3.5 py-2.5 text-right">Rev Change</th>
                      <th className="px-3.5 py-2.5">Source Unit &amp; Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {view.points.slice(0, 40).map((pt) => (
                      <tr
                        key={pt.fy}
                        className={
                          !pt.hasAccounts
                            ? 'bg-slate-50/70 text-slate-500'
                            : pt.hasSuspectUnit
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50/60'
                        }
                      >
                        <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-slate-900 tabular">
                          {pt.fy}
                        </td>
                        {!pt.hasAccounts ? (
                          <td colSpan={5} className="px-3.5 py-2.5 text-xs italic text-slate-500">
                            No Accounts filing in dataset (left blank)
                          </td>
                        ) : (
                          <>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-medium text-slate-900 tabular">
                              {formatInrFromLakhs(pt.revenueLakhs, displayUnit)}
                            </td>
                            <td
                              className={`whitespace-nowrap px-3.5 py-2.5 text-right font-medium tabular ${
                                (pt.profitLakhs ?? 0) < 0 ? 'text-rose-700' : 'text-teal-800'
                              }`}
                            >
                              {formatInrFromLakhs(pt.profitLakhs, displayUnit)}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right text-slate-700 tabular">
                              {formatPct(pt.marginPct)}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right text-slate-600 tabular">
                              {pt.yoyRevenuePct !== null ? (
                                <span>
                                  {formatPct(pt.yoyRevenuePct, { signed: true })}
                                  {pt.yoyGapYears > 1 ? (
                                    <span className="ml-1 text-[11px] text-slate-400">
                                      ({pt.yoyGapYears}yr)
                                    </span>
                                  ) : null}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-slate-600">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] text-slate-500">
                                  {pt.accountsId}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                                  {pt.rawUnit ? unitWord(pt.rawUnit) : '—'}
                                </span>
                                {pt.isPartialFirstYear ? (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                                    partial yr
                                  </span>
                                ) : null}
                                {pt.isRevised ? (
                                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">
                                    revised
                                  </span>
                                ) : null}
                                {pt.duplicateCount > 0 ? (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                                    dup merged
                                  </span>
                                ) : null}
                                {pt.hasSuspectUnit ? (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                                    {correctedFy === pt.fy ? `shown as ${pt.suggestedUnit}` : 'suspect unit'}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile compact cards */}
              <div className="grid grid-cols-1 gap-2.5 md:hidden">
                {view.points.slice(0, 40).map((pt) => (
                  <div
                    key={pt.fy}
                    className={`rounded-xl border px-3.5 py-3 text-xs ${
                      !pt.hasAccounts
                        ? 'border-dashed border-slate-300 bg-slate-50'
                        : pt.hasSuspectUnit
                          ? 'border-amber-200 bg-amber-50/40'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold text-slate-900 tabular">
                        FY {pt.fy}
                      </span>
                      {pt.hasAccounts ? (
                        <span className="font-mono text-[11px] text-slate-500">
                          {pt.accountsId} · {pt.rawUnit ? unitWord(pt.rawUnit) : '—'}
                        </span>
                      ) : (
                        <span className="text-[11px] italic text-slate-500">No filing</span>
                      )}
                    </div>
                    {pt.hasAccounts ? (
                      <div className="mt-2 grid grid-cols-3 gap-2 tabular">
                        <div>
                          <span className="block text-[10px] uppercase text-slate-500">Revenue</span>
                          <span className="font-semibold text-slate-900">
                            {formatInrFromLakhs(pt.revenueLakhs, displayUnit, { compact: true })}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase text-slate-500">Profit</span>
                          <span
                            className={`font-semibold ${
                              (pt.profitLakhs ?? 0) < 0 ? 'text-rose-700' : 'text-teal-800'
                            }`}
                          >
                            {formatInrFromLakhs(pt.profitLakhs, displayUnit, { compact: true })}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="block text-[10px] uppercase text-slate-500">Margin</span>
                          <span className="font-semibold text-slate-700">
                            {formatPct(pt.marginPct)}
                          </span>
                        </div>
                      </div>
                    ) : null}
                    {pt.hasAccounts &&
                    (pt.isRevised || pt.hasSuspectUnit || pt.duplicateCount > 0 || pt.isPartialFirstYear) ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {pt.isPartialFirstYear ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            partial year
                          </span>
                        ) : null}
                        {pt.isRevised ? (
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">
                            revised
                          </span>
                        ) : null}
                        {pt.duplicateCount > 0 ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700">
                            dup merged
                          </span>
                        ) : null}
                        {pt.hasSuspectUnit ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            {correctedFy === pt.fy ? `as ${pt.suggestedUnit}` : 'suspect unit'}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              {view.points.length > 40 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Showing first 40 of {view.points.length} financial years in table. All rows remain searchable in the Filing Ledger below.
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
