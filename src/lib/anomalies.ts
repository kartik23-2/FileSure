import {
  approxMonthsActiveInFy,
  daysBetweenIso,
  formatExactInr,
  formatHumanDate,
  formatInrFromLakhs,
  formatPct,
  formatRawAmount,
  unitWord,
} from './formatters';
import { fyFromStartYear, toLakhs } from './parsers';
import type {
  AnomalyItem,
  FinancialYearPoint,
  LoanSummary,
  NormalizedFiling,
  UnitKey,
} from './types';

function linkAnomaly(
  anomaly: AnomalyItem,
  byUid: Map<string, NormalizedFiling>,
): AnomalyItem {
  for (const uid of anomaly.affectedUids) {
    const filing = byUid.get(uid);
    if (filing && !filing.flagIds.includes(anomaly.id)) {
      filing.flagIds.push(anomaly.id);
    }
  }
  return anomaly;
}

function isCloseRatio(a: number, b: number, minRatio = 0.35, maxRatio = 3.2): boolean {
  if (a <= 0 || b <= 0) return false;
  const ratio = a / b;
  return ratio >= minRatio && ratio <= maxRatio;
}

export function detectSuspectUnitPoints(points: FinancialYearPoint[]): void {
  const accountsPts = points.filter((p) => p.hasAccounts && p.revenueLakhs !== null);
  for (let i = 0; i < accountsPts.length; i += 1) {
    const curr = accountsPts[i];
    if (!curr || curr.revenueLakhs === null || curr.revenueLakhs <= 0 || !curr.rawUnit) continue;

    const prev = i > 0 ? accountsPts[i - 1] : undefined;
    const next = i < accountsPts.length - 1 ? accountsPts[i + 1] : undefined;

    const prevRev = prev?.revenueLakhs ?? null;
    const nextRev = next?.revenueLakhs ?? null;

    // Case 1: Reported as "lakhs" when it looks like "crores" (100x too low)
    if (curr.rawUnit === 'lakhs') {
      const scaledRev = curr.revenueLakhs * 100;
      const matchesPrev = prevRev !== null && curr.revenueLakhs < prevRev * 0.15 && isCloseRatio(scaledRev, prevRev, 0.4, 3.0);
      const matchesNext = nextRev !== null && curr.revenueLakhs < nextRev * 0.15 && isCloseRatio(scaledRev, nextRev, 0.4, 3.0);
      const matchesBetween =
        prevRev !== null &&
        nextRev !== null &&
        scaledRev >= Math.min(prevRev, nextRev) * 0.7 &&
        scaledRev <= Math.max(prevRev, nextRev) * 1.4;

      if ((matchesPrev && matchesNext) || matchesBetween || (matchesPrev && nextRev === null)) {
        curr.hasSuspectUnit = true;
        curr.suggestedUnit = 'crores';
        curr.altRevenueLakhs = toLakhs(curr.rawRevenue ?? curr.revenueLakhs, 'crores');
        curr.altProfitLakhs =
          curr.rawProfit !== null ? toLakhs(curr.rawProfit, 'crores') : null;
      }
    }

    // Case 2: Reported as "crores" when it looks like "lakhs" (100x too high)
    if (!curr.hasSuspectUnit && curr.rawUnit === 'crores') {
      const scaledRev = curr.revenueLakhs / 100;
      const matchesPrev = prevRev !== null && curr.revenueLakhs > prevRev * 25 && isCloseRatio(scaledRev, prevRev, 0.4, 3.0);
      const matchesNext = nextRev !== null && curr.revenueLakhs > nextRev * 25 && isCloseRatio(scaledRev, nextRev, 0.4, 3.0);
      const matchesBetween =
        prevRev !== null &&
        nextRev !== null &&
        scaledRev >= Math.min(prevRev, nextRev) * 0.7 &&
        scaledRev <= Math.max(prevRev, nextRev) * 1.4;

      if ((matchesPrev && matchesNext) || matchesBetween || (matchesPrev && nextRev === null)) {
        curr.hasSuspectUnit = true;
        curr.suggestedUnit = 'lakhs';
        curr.altRevenueLakhs = toLakhs(curr.rawRevenue ?? curr.revenueLakhs, 'lakhs');
        curr.altProfitLakhs =
          curr.rawProfit !== null ? toLakhs(curr.rawProfit, 'lakhs') : null;
      }
    }
  }
}

export function buildAnomaliesAndLoans(args: {
  allRows: NormalizedFiling[];
  points: FinancialYearPoint[];
  missingFys: string[];
  missingAnnualReturnFys: string[];
  distinctRawUnits: UnitKey[];
  incorporationDateIso: string | null;
  duplicateGroups: Array<{ canonical: NormalizedFiling; duplicates: NormalizedFiling[] }>;
  duplicateConflicts: Array<{ id: string; rows: NormalizedFiling[] }>;
}): { anomalies: AnomalyItem[]; loans: LoanSummary[] } {
  const {
    allRows,
    points,
    missingFys,
    missingAnnualReturnFys,
    distinctRawUnits,
    incorporationDateIso,
    duplicateGroups,
    duplicateConflicts,
  } = args;

  const byUid = new Map<string, NormalizedFiling>();
  for (const row of allRows) {
    byUid.set(row.uid, row);
  }

  const anomalies: AnomalyItem[] = [];
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  // 1. Suspected unit mislabel (High)
  for (const pt of points) {
    if (!pt.hasSuspectUnit || !pt.suggestedUnit || !pt.rawUnit || pt.revenueLakhs === null || pt.altRevenueLakhs === null) {
      continue;
    }
    const idx = points.findIndex((p) => p.fy === pt.fy);
    const prev = [...points.slice(0, idx)].reverse().find((p) => p.hasAccounts && p.revenueLakhs !== null);
    const next = points.slice(idx + 1).find((p) => p.hasAccounts && p.revenueLakhs !== null);

    const dropPct = prev?.revenueLakhs ? ((pt.revenueLakhs - prev.revenueLakhs) / prev.revenueLakhs) * 100 : null;
    const reboundPct = next?.revenueLakhs ? ((next.revenueLakhs - pt.revenueLakhs) / pt.revenueLakhs) * 100 : null;
    const altGrowthPrev = prev?.revenueLakhs ? ((pt.altRevenueLakhs - prev.revenueLakhs) / prev.revenueLakhs) * 100 : null;
    const altGrowthNext = next?.revenueLakhs ? ((next.revenueLakhs - pt.altRevenueLakhs) / pt.altRevenueLakhs) * 100 : null;

    const evidenceParts = [
      `${pt.accountsId ?? 'Accounts'} (FY ${pt.fy}) reports ${formatRawAmount(pt.rawRevenue, pt.rawUnit)} revenue and ${formatRawAmount(pt.rawProfit, pt.rawUnit)} profit.`,
    ];
    if (prev && dropPct !== null) {
      evidenceParts.push(`That reads as ${formatPct(dropPct, { signed: true })} vs FY ${prev.fy} (${formatInrFromLakhs(prev.revenueLakhs, 'lakhs')}).`);
    }
    if (next && reboundPct !== null) {
      evidenceParts.push(`Followed by ${formatPct(reboundPct, { signed: true })} into FY ${next.fy} (${formatInrFromLakhs(next.revenueLakhs, 'lakhs')}).`);
    }

    const hypothesisParts = [
      `If the unit were "${unitWord(pt.suggestedUnit)}" instead of "${unitWord(pt.rawUnit)}", revenue becomes ${formatInrFromLakhs(pt.altRevenueLakhs, 'lakhs')} (${formatInrFromLakhs(pt.altRevenueLakhs, 'crores')})`,
    ];
    if (pt.altProfitLakhs !== null) {
      hypothesisParts.push(`and profit becomes ${formatInrFromLakhs(pt.altProfitLakhs, 'lakhs')}`);
    }
    if (altGrowthPrev !== null && altGrowthNext !== null) {
      hypothesisParts.push(`— a smooth ${formatPct(altGrowthPrev, { signed: true })} then ${formatPct(altGrowthNext, { signed: true })} trajectory with margin ${formatPct(pt.marginPct)}.`);
    } else if (altGrowthPrev !== null) {
      hypothesisParts.push(`— a smooth ${formatPct(altGrowthPrev, { signed: true })} change vs FY ${prev?.fy}.`);
    }

    anomalies.push(
      linkAnomaly(
        {
          id: nextId('unit-suspect'),
          severity: 'high',
          category: 'unit_anomaly',
          title: `Suspected unit error in FY ${pt.fy} (${pt.accountsId ?? 'Accounts'})`,
          summary: `Revenue drops by roughly 100× when read in reported "${unitWord(pt.rawUnit)}". Most likely labeled "${unitWord(pt.rawUnit)}" instead of "${unitWord(pt.suggestedUnit)}".`,
          sourceEvidence: `${evidenceParts.join(' ')} ${hypothesisParts.join(' ')}`,
          handling: `Never silently rewritten. Shown as reported (${formatInrFromLakhs(pt.revenueLakhs, 'lakhs')}) by default with a warning flag, plus a one-click toggle to compare the unverified "${unitWord(pt.suggestedUnit)}" reading.`,
          financialYear: pt.fy,
          affectedUids: pt.accountsUid ? [pt.accountsUid] : [],
          affectedIds: pt.accountsId ? [pt.accountsId] : [],
          suspectedUnitMeta: {
            fy: pt.fy,
            reportedUnit: pt.rawUnit,
            suggestedUnit: pt.suggestedUnit,
            reportedRevenueLakhs: pt.revenueLakhs,
            suggestedRevenueLakhs: pt.altRevenueLakhs,
            reportedProfitLakhs: pt.profitLakhs ?? 0,
            suggestedProfitLakhs: pt.altProfitLakhs ?? 0,
          },
        },
        byUid,
      ),
    );
  }

  // 2. Loan lifecycle matching & impossible date conflict detection (High)
  const loans: LoanSummary[] = [];
  const registeredLoans = allRows.filter(
    (r) => r.formKind === 'loan_registered' && r.status === 'canonical',
  );
  const repaidLoans = allRows.filter(
    (r) => r.formKind === 'loan_repaid' && r.status === 'canonical',
  );
  const matchedRepaidUids = new Set<string>();

  for (const reg of registeredLoans) {
    const lender = reg.lender ?? 'Unspecified lender';
    const matchKey = `${lender.toLowerCase()}::${reg.amountInr ?? 'unknown'}`;
    let matchedRepaid = repaidLoans.find(
      (rep) =>
        !matchedRepaidUids.has(rep.uid) &&
        (rep.lender ?? '').toLowerCase() === lender.toLowerCase() &&
        rep.amountInr === reg.amountInr,
    );
    if (!matchedRepaid) {
      matchedRepaid = repaidLoans.find(
        (rep) =>
          !matchedRepaidUids.has(rep.uid) &&
          (rep.lender ?? '').toLowerCase() === lender.toLowerCase() &&
          reg.amountInr === null,
      );
    }

    if (!matchedRepaid) {
      loans.push({
        key: `${matchKey}::${reg.uid}`,
        lender,
        amountInr: reg.amountInr,
        registered: reg,
        repaid: null,
        status: 'active',
        daysDifference: null,
        explanation: 'No matching repayment filing appears in this dataset.',
      });
      continue;
    }

    matchedRepaidUids.add(matchedRepaid.uid);
    if (reg.filedIso && matchedRepaid.filedIso) {
      const diff = daysBetweenIso(reg.filedIso, matchedRepaid.filedIso);
      if (diff < 0) {
        const daysEarly = Math.abs(diff);
        const idHint =
          matchedRepaid.sourceIndex > reg.sourceIndex
            ? ` Notice its filing ID (${matchedRepaid.id}) and position in the file come much later than ${reg.id} — suggesting the year may be mis-entered, though we do not guess the true date.`
            : '';

        loans.push({
          key: `${matchKey}::${reg.uid}`,
          lender,
          amountInr: reg.amountInr,
          registered: reg,
          repaid: matchedRepaid,
          status: 'conflict',
          daysDifference: diff,
          explanation: `Repayment (${matchedRepaid.id}) is dated ${formatHumanDate(matchedRepaid.filedIso)} — ${daysEarly} days before registration (${reg.id}) on ${formatHumanDate(reg.filedIso)}.`,
        });

        anomalies.push(
          linkAnomaly(
            {
              id: nextId('loan-conflict'),
              severity: 'high',
              category: 'date_conflict',
              title: `Loan repayment dated before registration (${matchedRepaid.id} vs ${reg.id})`,
              summary: `${lender} loan of ${formatExactInr(reg.amountInr)} shows repayment ${daysEarly} days before the loan was registered.`,
              sourceEvidence: `${reg.id} ("Loan registered") is filed ${formatHumanDate(reg.filedIso)}, while ${matchedRepaid.id} ("Loan repaid") for the same lender and amount is filed ${formatHumanDate(matchedRepaid.filedIso)}.${idHint}`,
              handling: `Raw date (${matchedRepaid.filedIso}) is preserved without guessing a corrected year. Loan status is marked "Unverified — date conflict" until original charge documents are checked.`,
              financialYear: matchedRepaid.resolvedFy,
              affectedUids: [reg.uid, matchedRepaid.uid],
              affectedIds: [reg.id, matchedRepaid.id],
            },
            byUid,
          ),
        );
      } else {
        loans.push({
          key: `${matchKey}::${reg.uid}`,
          lender,
          amountInr: reg.amountInr,
          registered: reg,
          repaid: matchedRepaid,
          status: 'repaid',
          daysDifference: diff,
          explanation: `Registered ${formatHumanDate(reg.filedIso)} and repaid ${formatHumanDate(matchedRepaid.filedIso)} (${diff} days later).`,
        });
      }
    } else {
      loans.push({
        key: `${matchKey}::${reg.uid}`,
        lender,
        amountInr: reg.amountInr,
        registered: reg,
        repaid: matchedRepaid,
        status: 'conflict',
        daysDifference: null,
        explanation: 'One or both loan dates could not be parsed cleanly.',
      });
    }
  }

  for (const orphan of repaidLoans) {
    if (matchedRepaidUids.has(orphan.uid)) continue;
    const lender = orphan.lender ?? 'Unspecified lender';
    loans.push({
      key: `orphan::${orphan.uid}`,
      lender,
      amountInr: orphan.amountInr,
      registered: null,
      repaid: orphan,
      status: 'unmatched_repayment',
      daysDifference: null,
      explanation: `Repayment filing (${orphan.id}) has no matching loan registration in this dataset.`,
    });
    anomalies.push(
      linkAnomaly(
        {
          id: nextId('loan-orphan'),
          severity: 'medium',
          category: 'date_conflict',
          title: `Loan repayment with no matching registration (${orphan.id})`,
          summary: `${lender} repayment of ${formatExactInr(orphan.amountInr)} appears without a corresponding registration filing.`,
          sourceEvidence: `${orphan.id} filed ${formatHumanDate(orphan.filedIso, orphan.rawFiled)}.`,
          handling: 'Kept visible in the Loan card and ledger with an "Unmatched repayment" status.',
          financialYear: orphan.resolvedFy,
          affectedUids: [orphan.uid],
          affectedIds: [orphan.id],
        },
        byUid,
      ),
    );
  }

  // 3. Conflicting duplicate IDs (High)
  for (const conflict of duplicateConflicts) {
    anomalies.push(
      linkAnomaly(
        {
          id: nextId('dup-conflict'),
          severity: 'high',
          category: 'duplicate_conflict',
          title: `Conflicting records share filing ID ${conflict.id}`,
          summary: `${conflict.rows.length} rows reuse ID ${conflict.id} with different figures or metadata.`,
          sourceEvidence: conflict.rows
            .map((r) => `${r.form} (${formatHumanDate(r.filedIso, r.rawFiled)}, FY ${r.financialYear ?? 'n/a'})`)
            .join(' vs. '),
          handling: 'None silently dropped — all conflicting rows stay visible and flagged for manual verification.',
          financialYear: conflict.rows[0]?.financialYear ?? null,
          affectedUids: conflict.rows.map((r) => r.uid),
          affectedIds: [conflict.id],
        },
        byUid,
      ),
    );
  }

  // 4. Missing financial years (Medium)
  for (const missingFy of missingFys) {
    anomalies.push({
      id: nextId('missing-fy'),
      severity: 'medium',
      category: 'missing_fy',
      title: `Missing financial year: FY ${missingFy}`,
      summary: `No Accounts or Annual return filing is present for FY ${missingFy}.`,
      sourceEvidence: `Dataset jumps across FY ${missingFy} between surrounding Accounts filings.`,
      handling: 'Left explicitly blank as a gap in both the chart (line break) and timeline — never interpolated or plotted as ₹0.',
      financialYear: missingFy,
      affectedUids: [],
      affectedIds: [],
    });
  }

  // 5. Revised / superseded filings (Medium)
  for (const pt of points) {
    for (const sup of pt.superseded) {
      const revDelta =
        sup.revenueDeltaLakhs !== null
          ? `revenue ${sup.revenueDeltaLakhs >= 0 ? '+' : ''}${formatInrFromLakhs(sup.revenueDeltaLakhs, 'lakhs')}`
          : '';
      const profDelta =
        sup.profitDeltaLakhs !== null
          ? `profit ${sup.profitDeltaLakhs >= 0 ? '+' : ''}${formatInrFromLakhs(sup.profitDeltaLakhs, 'lakhs')}`
          : '';
      const deltaSummary = [revDelta, profDelta].filter(Boolean).join(', ');
      anomalies.push(
        linkAnomaly(
          {
            id: nextId('revised'),
            severity: 'medium',
            category: 'revised_filing',
            title: `Revised accounts for FY ${pt.fy} (${pt.accountsId ?? ''} supersedes ${sup.id})`,
            summary: `Updated filing replaced earlier figures (${deltaSummary || 'values updated'}).`,
            sourceEvidence: `Original ${sup.id} (${formatHumanDate(sup.filedIso)}): rev ${formatInrFromLakhs(sup.revenueLakhs, 'lakhs')}, profit ${formatInrFromLakhs(sup.profitLakhs, 'lakhs')}. Revised ${pt.accountsId ?? ''} (${formatHumanDate(pt.filedIso)}${pt.filingNote ? `, note: "${pt.filingNote}"` : ''}): rev ${formatInrFromLakhs(pt.revenueLakhs, 'lakhs')}, profit ${formatInrFromLakhs(pt.profitLakhs, 'lakhs')}.`,
            handling: `Latest revised filing (${pt.accountsId ?? ''}) drives charts and KPIs. Original (${sup.id}) is retained as "Superseded" with exact deltas.`,
            financialYear: pt.fy,
            affectedUids: [sup.uid, ...(pt.accountsUid ? [pt.accountsUid] : [])],
            affectedIds: [sup.id, ...(pt.accountsId ? [pt.accountsId] : [])],
          },
          byUid,
        ),
      );
    }
  }

  // 6. Exact duplicate filings (Medium)
  for (const grp of duplicateGroups) {
    const rawDates = Array.from(
      new Set([grp.canonical.rawFiled, ...grp.duplicates.map((d) => d.rawFiled)].filter(Boolean)),
    );
    const hasFormatDiff = rawDates.length > 1;
    anomalies.push(
      linkAnomaly(
        {
          id: nextId('duplicate'),
          severity: 'medium',
          category: 'duplicate_filing',
          title: `Exact duplicate filing merged (${grp.canonical.id})`,
          summary: `${grp.duplicates.length + 1} identical rows share ID ${grp.canonical.id} for FY ${grp.canonical.financialYear ?? grp.canonical.resolvedFy ?? 'n/a'}${hasFormatDiff ? ', differing only in date format' : ''}.`,
          sourceEvidence: `Dates seen: ${rawDates.join(' and ')}. Same form (${grp.canonical.form}), FY, and financial figures (${formatRawAmount(grp.canonical.rawRevenue, grp.canonical.unit)} rev / ${formatRawAmount(grp.canonical.rawProfit, grp.canonical.unit)} profit).`,
          handling: `Deduplicated to 1 canonical record (${grp.canonical.filedIso ?? grp.canonical.rawFiled}) so counts and totals are never double-counted. Extra row remains visible in the ledger.`,
          financialYear: grp.canonical.financialYear ?? grp.canonical.resolvedFy,
          affectedUids: [grp.canonical.uid, ...grp.duplicates.map((d) => d.uid)],
          affectedIds: [grp.canonical.id],
        },
        byUid,
      ),
    );
  }

  // 7. Mixed units across Accounts filings (Medium)
  if (distinctRawUnits.length > 1) {
    const breakdown = points
      .filter((p) => p.hasAccounts && p.rawUnit)
      .map((p) => `${p.fy}: ${unitWord(p.rawUnit!)}`)
      .join(', ');
    anomalies.push({
      id: nextId('mixed-units'),
      severity: 'medium',
      category: 'mixed_units',
      title: `Mixed monetary units (${distinctRawUnits.map(unitWord).join(', ')})`,
      summary: `Accounts filings switch between ${distinctRawUnits.length} different units across years, making raw numbers incomparable side by side.`,
      sourceEvidence: `Units by FY — ${breakdown}.`,
      handling: 'Normalized internally to ₹ Lakhs (rupees ÷ 1,00,000; crores × 100) with a live toggle to view everything in ₹ Lakhs or ₹ Crores.',
      financialYear: null,
      affectedUids: points
        .filter((p) => p.hasAccounts && p.accountsUid)
        .map((p) => p.accountsUid!),
      affectedIds: points
        .filter((p) => p.hasAccounts && p.accountsId)
        .map((p) => p.accountsId!),
    });
  }

  // 8. Non-ISO date formats (Low)
  const dmyRows = allRows.filter((r) => r.dateFormat === 'dmy');
  if (dmyRows.length > 0) {
    const sample = dmyRows
      .slice(0, 5)
      .map((r) => `${r.id}: "${r.rawFiled}" → ${r.filedIso}`)
      .join('; ');
    anomalies.push(
      linkAnomaly(
        {
          id: nextId('date-format'),
          severity: 'low',
          category: 'date_format',
          title: `Inconsistent date format (${dmyRows.length} ${dmyRows.length === 1 ? 'record' : 'records'})`,
          summary: 'At least one filing uses DD/MM/YYYY instead of ISO YYYY-MM-DD, which breaks naive browser date parsing.',
          sourceEvidence: sample,
          handling: 'Parsed strictly as day/month/year with calendar validation, normalized to ISO internally, and displayed consistently (e.g. 29 Oct 2019).',
          financialYear: dmyRows[0]?.resolvedFy ?? null,
          affectedUids: dmyRows.map((r) => r.uid),
          affectedIds: Array.from(new Set(dmyRows.map((r) => r.id))),
        },
        byUid,
      ),
    );
  }

  // 9. Malformed / invalid rows (Medium)
  const invalidRows = allRows.filter((r) => r.status === 'invalid');
  if (invalidRows.length > 0) {
    anomalies.push(
      linkAnomaly(
        {
          id: nextId('malformed'),
          severity: 'medium',
          category: 'malformed_record',
          title: `${invalidRows.length} malformed ${invalidRows.length === 1 ? 'record' : 'records'} quarantined`,
          summary: 'Some rows had missing forms, unparseable dates, invalid numbers, or unrecognized units.',
          sourceEvidence: invalidRows
            .slice(0, 5)
            .map((r) => `${r.id}: ${r.issues.join(', ')}`)
            .join(' | '),
          handling: 'Excluded from financial calculations to prevent NaN/errors, while kept inspectable in the raw filing ledger.',
          financialYear: null,
          affectedUids: invalidRows.map((r) => r.uid),
          affectedIds: invalidRows.slice(0, 10).map((r) => r.id),
        },
        byUid,
      ),
    );
  }

  // 10. Unknown form types (Low)
  const unknownForms = allRows.filter((r) => r.formKind === 'unknown' && r.status !== 'invalid');
  if (unknownForms.length > 0) {
    const uniqueNames = Array.from(new Set(unknownForms.map((r) => r.form))).slice(0, 6);
    anomalies.push(
      linkAnomaly(
        {
          id: nextId('unknown-form'),
          severity: 'low',
          category: 'unknown_form',
          title: `Unrecognized form ${uniqueNames.length === 1 ? 'type' : 'types'} (${uniqueNames.join(', ')})`,
          summary: `${unknownForms.length} ${unknownForms.length === 1 ? 'filing uses' : 'filings use'} a form label outside the standard set.`,
          sourceEvidence: `Labels: ${uniqueNames.join(', ')}.`,
          handling: 'Displayed cleanly in the timeline and ledger using the original form label without crashing or dropping data.',
          financialYear: null,
          affectedUids: unknownForms.map((r) => r.uid),
          affectedIds: unknownForms.slice(0, 10).map((r) => r.id),
        },
        byUid,
      ),
    );
  }

  // 11. Missing Annual Returns completeness note (Info)
  if (missingAnnualReturnFys.length > 0) {
    anomalies.push({
      id: nextId('missing-ar'),
      severity: 'info',
      category: 'missing_annual_return',
      title: `Annual returns absent for ${missingAnnualReturnFys.length} financial ${missingAnnualReturnFys.length === 1 ? 'year' : 'years'}`,
      summary: `Only some FYs include an Annual return filing, so shareholder count changes cannot be tracked year by year.`,
      sourceEvidence: `No Annual return in dataset for: ${missingAnnualReturnFys.map((fy) => `FY ${fy}`).join(', ')}.`,
      handling: 'Noted as a dataset completeness gap rather than assuming unchanged shareholder counts or claiming statutory non-compliance.',
      financialYear: null,
      affectedUids: [],
      affectedIds: [],
    });
  }

  // 12. Subtle context notes (Info)
  if (incorporationDateIso) {
    const firstPt = points.find((p) => p.hasAccounts);
    if (firstPt && firstPt.isPartialFirstYear && firstPt.activeMonthsApprox !== null) {
      anomalies.push(
        linkAnomaly(
          {
            id: nextId('partial-fy'),
            severity: 'info',
            category: 'context_note',
            title: `Partial first year (FY ${firstPt.fy})`,
            summary: `Company was incorporated on ${formatHumanDate(incorporationDateIso)}, covering roughly ${firstPt.activeMonthsApprox} months of FY ${firstPt.fy}.`,
            sourceEvidence: `First-to-second year growth compares a partial operating year to a full 12-month year.`,
            handling: 'Labeled clearly on the timeline and chart tooltip so early growth percentages are not misread as apples-to-apples.',
            financialYear: firstPt.fy,
            affectedUids: firstPt.accountsUid ? [firstPt.accountsUid] : [],
            affectedIds: firstPt.accountsId ? [firstPt.accountsId] : [],
          },
          byUid,
        ),
      );
    }
  }

  // Out-of-order filing date vs sequential position / late accounts filing
  const lateAccounts = points.filter((p) => {
    if (!p.hasAccounts || !p.filedIso) return false;
    const expectedLateCutoff = `${p.startYear + 1}-12-15`;
    return p.filedIso > expectedLateCutoff && !p.isRevised;
  });
  for (const late of lateAccounts) {
    const filingRow = late.accountsUid ? byUid.get(late.accountsUid) : undefined;
    const nextFyStart = late.startYear + 1;
    const earlierFiledHigherPos = allRows.find(
      (r) =>
        filingRow &&
        r.sourceIndex > filingRow.sourceIndex &&
        r.filedIso !== null &&
        late.filedIso !== null &&
        r.filedIso < late.filedIso &&
        r.formKind !== 'loan_repaid',
    );
    const extra = earlierFiledHigherPos
      ? ` Also note ${late.accountsId} appears before ${earlierFiledHigherPos.id} (${formatHumanDate(earlierFiledHigherPos.filedIso)}) in the raw file despite being filed later.`
      : '';
    anomalies.push(
      linkAnomaly(
        {
          id: nextId('late-filing'),
          severity: 'info',
          category: 'context_note',
          title: `FY ${late.fy} accounts filed later than typical window (${late.accountsId})`,
          summary: `Filed on ${formatHumanDate(late.filedIso)} (after mid-Dec ${nextFyStart}).`,
          sourceEvidence: `FY ${late.fy} (${late.accountsId}) was filed on ${formatHumanDate(late.filedIso)}.${extra}`,
          handling: `Timeline sorts strictly by parsed filing date so events stay in real chronological order.`,
          financialYear: late.fy,
          affectedUids: late.accountsUid ? [late.accountsUid] : [],
          affectedIds: late.accountsId ? [late.accountsId] : [],
        },
        byUid,
      ),
    );
  }

  // Note on share allotment face value
  const allotments = allRows.filter(
    (r) => r.formKind === 'share_allotment' && r.status === 'canonical' && r.shares && r.raisedInr,
  );
  for (const alt of allotments) {
    if (alt.shares && alt.raisedInr) {
      const implied = alt.raisedInr / alt.shares;
      anomalies.push(
        linkAnomaly(
          {
            id: nextId('allotment-note'),
            severity: 'info',
            category: 'context_note',
            title: `Share allotment face value not stated (${alt.id})`,
            summary: `${alt.shares.toLocaleString('en-IN')} shares raised ${formatExactInr(alt.raisedInr)} (implied ${formatExactInr(implied)}/share).`,
            sourceEvidence: `Filing ${alt.id} omits share face value and securities premium split.`,
            handling: 'We report total funds raised and implied issue price without guessing face value vs. premium.',
            financialYear: alt.resolvedFy,
            affectedUids: [alt.uid],
            affectedIds: [alt.id],
          },
          byUid,
        ),
      );
    }
  }

  const severityRank = { high: 0, medium: 1, low: 2, info: 3 } as const;
  anomalies.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  // Helper check for FY formatting sanity
  void fyFromStartYear;
  void approxMonthsActiveInFy;

  return { anomalies, loans };
}
