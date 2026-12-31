import {
  formatCompactInrFromRupees,
  formatHumanDate,
  formatInrFromLakhs,
  formatPct,
  unitWord,
} from './formatters';
import type {
  AdjustedFinancialView,
  CompanyStory,
  DisplayUnit,
  ExecutiveKpi,
  FinancialYearPoint,
  NormalizedFiling,
  TimelineYearGroup,
} from './types';

function computeYoySeries(
  points: FinancialYearPoint[],
  useSuspectAlt: boolean,
  targetFy?: string | null,
): FinancialYearPoint[] {
  const result = points.map((pt) => {
    const shouldAdjust =
      useSuspectAlt &&
      pt.hasSuspectUnit &&
      pt.altRevenueLakhs !== null &&
      (targetFy === undefined || targetFy === null || pt.fy === targetFy);
    const rev = shouldAdjust ? pt.altRevenueLakhs : pt.revenueLakhs;
    const prof = shouldAdjust && pt.altProfitLakhs !== null ? pt.altProfitLakhs : pt.profitLakhs;
    const marginPct = rev !== null && rev !== 0 && prof !== null ? (prof / rev) * 100 : null;
    return {
      ...pt,
      revenueLakhs: rev,
      profitLakhs: prof,
      marginPct,
      yoyRevenuePct: null as number | null,
      yoyProfitPct: null as number | null,
      yoyBaseFy: null as string | null,
      yoyGapYears: 0,
    };
  });

  let prevAccounts: FinancialYearPoint | null = null;
  for (const pt of result) {
    if (!pt.hasAccounts || pt.revenueLakhs === null) continue;
    if (prevAccounts && prevAccounts.revenueLakhs !== null) {
      const gap = pt.startYear - prevAccounts.startYear;
      pt.yoyBaseFy = prevAccounts.fy;
      pt.yoyGapYears = gap;
      if (prevAccounts.revenueLakhs > 0) {
        pt.yoyRevenuePct = ((pt.revenueLakhs - prevAccounts.revenueLakhs) / prevAccounts.revenueLakhs) * 100;
      }
      if (prevAccounts.profitLakhs !== null && prevAccounts.profitLakhs !== 0 && pt.profitLakhs !== null) {
        pt.yoyProfitPct = ((pt.profitLakhs - prevAccounts.profitLakhs) / Math.abs(prevAccounts.profitLakhs)) * 100;
      }
    }
    prevAccounts = pt;
  }

  return result;
}

export function buildAdjustedFinancialView(
  story: CompanyStory,
  displayUnit: DisplayUnit,
  assumeUnitCorrection: boolean,
  targetFy?: string | null,
): AdjustedFinancialView {
  const points = computeYoySeries(story.financialPoints, assumeUnitCorrection, targetFy);
  const accountsPts = points.filter((p) => p.hasAccounts && p.revenueLakhs !== null);
  const earliest = accountsPts[0] ?? null;
  const latest = accountsPts[accountsPts.length - 1] ?? null;
  const lossYears = accountsPts.filter((p) => (p.profitLakhs ?? 0) < 0);

  const growthMultiple =
    earliest && latest && earliest.revenueLakhs && earliest.revenueLakhs > 0 && latest.revenueLakhs !== null
      ? latest.revenueLakhs / earliest.revenueLakhs
      : null;

  const paragraphs: string[] = [];

  if (story.incorporationDateIso) {
    const capText =
      story.equity.initialCapitalInr !== null
        ? ` with ${formatCompactInrFromRupees(story.equity.initialCapitalInr, displayUnit)} initial capital`
        : '';
    const founders = story.directors.history
      .filter((d) => d.action === 'appointed')
      .map((d) => d.name);
    const founderText = founders.length > 0 ? ` founded by ${founders.join(' and ')}` : '';
    paragraphs.push(
      `${story.company} was incorporated on ${formatHumanDate(story.incorporationDateIso)}${capText}${founderText}.`,
    );
  } else {
    paragraphs.push(
      `This summary covers ${story.uniqueFilingCount} unique filings (${story.rawRowCount} raw rows) recorded for ${story.company}.`,
    );
  }

  if (earliest && latest && earliest.fy !== latest.fy) {
    const lossClause =
      lossYears.length > 0
        ? ` It posted losses in ${lossYears.map((l) => `FY ${l.fy}`).join(', ')}.`
        : ' It remained profitable in every reported year.';
    const partialClause = earliest.isPartialFirstYear ? ' (partial first year)' : '';
    paragraphs.push(
      `Between FY ${earliest.fy}${partialClause} and FY ${latest.fy}, reported revenue moved from ${formatInrFromLakhs(earliest.revenueLakhs, displayUnit)} to ${formatInrFromLakhs(latest.revenueLakhs, displayUnit)}${growthMultiple !== null ? ` (${growthMultiple.toFixed(1)}×)` : ''}, finishing with ${formatInrFromLakhs(latest.profitLakhs, displayUnit)} profit (${formatPct(latest.marginPct)} margin).${lossClause}`,
    );
  } else if (latest) {
    paragraphs.push(
      `The latest available accounts (FY ${latest.fy}) report ${formatInrFromLakhs(latest.revenueLakhs, displayUnit)} in revenue and ${formatInrFromLakhs(latest.profitLakhs, displayUnit)} in profit (${formatPct(latest.marginPct)} margin).`,
    );
  }

  const cautions: string[] = [];
  if (story.missingFys.length > 0) {
    cautions.push(
      `FY ${story.missingFys.join(', ')} ${story.missingFys.length === 1 ? 'is' : 'are'} missing`,
    );
  }
  const suspectPts = points.filter((p) => p.hasSuspectUnit && p.suggestedUnit && p.rawUnit);
  if (suspectPts.length > 0) {
    const activeTarget =
      assumeUnitCorrection && targetFy
        ? suspectPts.find((p) => p.fy === targetFy) ?? null
        : assumeUnitCorrection
          ? suspectPts[0]!
          : null;
    const first = activeTarget ?? suspectPts[0]!;
    cautions.push(
      activeTarget
        ? `FY ${first.fy} is currently displayed using the unverified "${unitWord(first.suggestedUnit!)}" reading`
        : `FY ${first.fy} has a suspected unit mislabel ("${unitWord(first.rawUnit!)}" vs likely "${unitWord(first.suggestedUnit!)}")`,
    );
  }
  const loanConflicts = story.loans.filter((l) => l.status === 'conflict');
  if (loanConflicts.length > 0) {
    cautions.push('a loan repayment is dated before registration');
  }

  if (cautions.length > 0) {
    paragraphs.push(
      `Data check before relying on headline numbers: ${cautions.join('; ')}. We also cleaned ${story.duplicateCount} duplicate, ${story.supersededCount} superseded, and mixed-unit filings without hiding any source record.`,
    );
  }

  const latestProfitTone: ExecutiveKpi['tone'] =
    latest?.profitLakhs === null || latest?.profitLakhs === undefined
      ? 'default'
      : latest.profitLakhs < 0
        ? 'negative'
        : 'positive';

  const prevBeforeLatest =
    latest && latest.yoyBaseFy
      ? points.find((p) => p.fy === latest.yoyBaseFy) ?? null
      : null;

  const isCorrectedFy = (fy: string) =>
    assumeUnitCorrection && (targetFy === undefined || targetFy === null || fy === targetFy);

  const latestYoY =
    prevBeforeLatest?.hasSuspectUnit && !isCorrectedFy(prevBeforeLatest.fy)
      ? `Distorted by FY ${prevBeforeLatest.fy} unit flag`
      : latest?.yoyRevenuePct !== null && latest?.yoyRevenuePct !== undefined
        ? `${formatPct(latest.yoyRevenuePct, { signed: true })} vs FY ${latest.yoyBaseFy}${latest.yoyGapYears > 1 ? ` (${latest.yoyGapYears}-yr)` : ''}`
        : latest?.hasSuspectUnit && !isCorrectedFy(latest.fy)
          ? 'Flagged — suspected unit error'
          : latest
            ? `Filed ${formatHumanDate(latest.filedIso)}`
            : 'No accounts in dataset';

  const dataHealthTone: ExecutiveKpi['tone'] =
    story.highAnomalyCount > 0 ? 'warning' : story.mediumAnomalyCount > 0 ? 'default' : 'positive';

  const kpis: ExecutiveKpi[] = [
    {
      label: latest ? `Revenue · FY ${latest.fy}` : 'Latest Revenue',
      value: latest ? formatInrFromLakhs(latest.revenueLakhs, displayUnit) : '—',
      sublabel: latestYoY,
      tone: 'default',
    },
    {
      label: latest ? `Profit · FY ${latest.fy}` : 'Latest Profit',
      value: latest ? formatInrFromLakhs(latest.profitLakhs, displayUnit) : '—',
      sublabel: latest?.marginPct !== null && latest?.marginPct !== undefined ? `${formatPct(latest.marginPct)} net margin` : 'No margin data',
      tone: latestProfitTone,
    },
    {
      label: 'Board & Tracked Equity',
      value: `${story.directors.current.length} ${story.directors.current.length === 1 ? 'director' : 'directors'}`,
      sublabel:
        story.equity.totalTrackedCapitalInr !== null
          ? `${formatCompactInrFromRupees(story.equity.totalTrackedCapitalInr, displayUnit)} capital + allotments`
          : 'Capital not reported',
      tone: 'default',
    },
    {
      label: 'Data Quality Alerts',
      value: `${story.highAnomalyCount} high · ${story.mediumAnomalyCount} cleaned`,
      sublabel:
        story.missingFys.length > 0
          ? `${story.missingFys.length} missing FY (${story.missingFys.slice(0, 2).join(', ')}${story.missingFys.length > 2 ? '…' : ''})`
          : `${story.uniqueFilingCount} unique filings audited`,
      tone: dataHealthTone,
    },
  ];

  return {
    points,
    latestRevenueLakhs: latest?.revenueLakhs ?? null,
    latestProfitLakhs: latest?.profitLakhs ?? null,
    latestMarginPct: latest?.marginPct ?? null,
    latestFy: latest?.fy ?? null,
    earliestRevenueLakhs: earliest?.revenueLakhs ?? null,
    earliestFy: earliest?.fy ?? null,
    growthMultiple,
    executiveParagraphs: paragraphs,
    kpis,
  };
}

export function buildYearHeadline(
  events: NormalizedFiling[],
  point: FinancialYearPoint | null,
  isGap: boolean,
  fy: string,
): string {
  if (isGap) {
    return `No accounts or annual return filed in dataset for FY ${fy}.`;
  }
  const canonical = events.filter((e) => e.status === 'canonical');
  const highlights: string[] = [];

  const inc = canonical.find((e) => e.formKind === 'incorporation');
  if (inc) highlights.push(`Company incorporated${inc.capitalInr ? ` with ${formatCompactInrFromRupees(inc.capitalInr, 'lakhs')} capital` : ''}`);

  const allotment = canonical.find((e) => e.formKind === 'share_allotment');
  if (allotment) highlights.push(`Raised ${formatCompactInrFromRupees(allotment.raisedInr, 'lakhs')} via share allotment`);

  const loanReg = canonical.find((e) => e.formKind === 'loan_registered');
  if (loanReg) highlights.push(`Loan registered (${loanReg.lender ?? 'lender'})`);

  const loanRep = canonical.find((e) => e.formKind === 'loan_repaid');
  if (loanRep) highlights.push(`Loan repayment dated here (check conflict)`);

  const left = canonical.filter((e) => e.formKind === 'director_left');
  const joined = canonical.filter((e) => e.formKind === 'director_joined');
  if (left.length > 0 && joined.length > 0) {
    highlights.push(`Board change (${left.map((d) => d.personName).join(', ')} out, ${joined.map((d) => d.personName).join(', ')} in)`);
  } else if (left.length > 0) {
    highlights.push(`${left.map((d) => d.personName).join(', ')} left the board`);
  } else if (joined.length > 0) {
    highlights.push(`${joined.map((d) => d.personName).join(', ')} joined the board`);
  }

  if (point && point.hasAccounts) {
    const revStr = formatInrFromLakhs(point.revenueLakhs, 'lakhs');
    const profStr = formatInrFromLakhs(point.profitLakhs, 'lakhs');
    if (point.hasSuspectUnit) {
      highlights.push(`Accounts reported ${revStr} rev — suspected unit error`);
    } else if (point.profitLakhs !== null && point.profitLakhs < 0) {
      highlights.push(`Revenue ${revStr}, loss of ${formatInrFromLakhs(Math.abs(point.profitLakhs), 'lakhs')}`);
    } else {
      highlights.push(`Revenue ${revStr}, profit ${profStr}${point.isRevised ? ' (revised)' : ''}`);
    }
  }

  if (highlights.length === 0) {
    const count = canonical.length || events.length;
    return `${count} ${count === 1 ? 'filing' : 'filings'} recorded in FY ${fy}.`;
  }
  return highlights.join(' · ');
}

export function buildTimelineGroups(
  allRows: NormalizedFiling[],
  points: FinancialYearPoint[],
  missingFys: string[],
  anomaliesById: Map<string, { severity: string }>,
): TimelineYearGroup[] {
  const byFy = new Map<string, NormalizedFiling[]>();
  const undated: NormalizedFiling[] = [];

  for (const row of allRows) {
    if (row.resolvedFy && row.resolvedFyStartYear !== null) {
      const list = byFy.get(row.resolvedFy) ?? [];
      list.push(row);
      byFy.set(row.resolvedFy, list);
    } else {
      undated.push(row);
    }
  }

  const pointByFy = new Map(points.map((p) => [p.fy, p]));
  const gapSet = new Set(missingFys);
  const allFyEntries = new Map<string, number>();

  for (const pt of points) {
    allFyEntries.set(pt.fy, pt.startYear);
  }
  for (const [fy, rows] of byFy.entries()) {
    const startYear = rows[0]?.resolvedFyStartYear;
    if (startYear !== null && startYear !== undefined) {
      allFyEntries.set(fy, startYear);
    }
  }

  const groups: TimelineYearGroup[] = [];
  const sortedFys = Array.from(allFyEntries.entries()).sort((a, b) => a[1] - b[1]);

  const formTieRank: Record<string, number> = {
    incorporation: 0,
    director_left: 1,
    director_joined: 2,
    share_allotment: 3,
    loan_registered: 4,
    loan_repaid: 5,
    accounts: 6,
    annual_return: 7,
    unknown: 8,
  };

  for (const [fy, startYear] of sortedFys) {
    const events = (byFy.get(fy) ?? []).slice().sort((a, b) => {
      if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) {
        return a.filedIso.localeCompare(b.filedIso);
      }
      if (a.filedIso && !b.filedIso) return -1;
      if (!a.filedIso && b.filedIso) return 1;
      const rankDiff = (formTieRank[a.formKind] ?? 9) - (formTieRank[b.formKind] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      return a.id.localeCompare(b.id);
    });

    const accountsPoint = pointByFy.get(fy) ?? null;
    const isGap = gapSet.has(fy) && events.filter((e) => e.status === 'canonical').length === 0;
    const anomalyIds = Array.from(
      new Set([
        ...(accountsPoint?.flagIds ?? []),
        ...events.flatMap((e) => e.flagIds),
      ]),
    );
    const hasHighIssue = anomalyIds.some((id) => anomaliesById.get(id)?.severity === 'high');
    const hasAnyIssue = isGap || anomalyIds.some((id) => {
      const sev = anomaliesById.get(id)?.severity;
      return sev === 'high' || sev === 'medium' || sev === 'low';
    });

    groups.push({
      key: `fy-${fy}`,
      fy,
      startYear,
      isGap,
      isUndated: false,
      headline: buildYearHeadline(events, accountsPoint, isGap, fy),
      events,
      accountsPoint,
      anomalyIds,
      hasHighIssue,
      hasAnyIssue,
    });
  }

  if (undated.length > 0) {
    const anomalyIds = Array.from(new Set(undated.flatMap((e) => e.flagIds)));
    groups.push({
      key: 'undated',
      fy: 'Undated',
      startYear: 9999,
      isGap: false,
      isUndated: true,
      headline: `${undated.length} ${undated.length === 1 ? 'record has' : 'records have'} no valid date or financial year.`,
      events: undated,
      accountsPoint: null,
      anomalyIds,
      hasHighIssue: anomalyIds.some((id) => anomaliesById.get(id)?.severity === 'high'),
      hasAnyIssue: true,
    });
  }

  return groups;
}
