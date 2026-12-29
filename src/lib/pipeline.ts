import { buildAnomaliesAndLoans, detectSuspectUnitPoints } from './anomalies';
import { approxMonthsActiveInFy, formatHumanDate } from './formatters';
import {
  classifyForm,
  deriveIndianFy,
  fyFromStartYear,
  parseFinancialYear,
  parseFiniteNumber,
  parseFlexibleDate,
  parseStringArray,
  parseUnit,
  sanitizeString,
  toLakhs,
} from './parsers';
import { buildTimelineGroups } from './storyBuilder';
import type {
  CompanyStory,
  DirectorHistoryEvent,
  EquitySummary,
  FinancialYearPoint,
  NormalizedFiling,
  PipelineResult,
  RawFiling,
  ShareAllotmentItem,
  ShareholderObservation,
  SupersededSnapshot,
  UnitKey,
} from './types';

function canonicalPayloadKey(row: NormalizedFiling): string {
  return JSON.stringify([
    row.id,
    row.formKind,
    row.form.toLowerCase(),
    row.filedIso ?? row.rawFiled,
    row.financialYear,
    row.unit,
    row.rawRevenue,
    row.rawProfit,
    row.shareholders,
    row.capitalInr,
    row.directors,
    row.shares,
    row.raisedInr,
    row.lender?.toLowerCase() ?? null,
    row.amountInr,
    row.personName?.toLowerCase() ?? null,
    row.note?.toLowerCase() ?? null,
  ]);
}

function normalizeRawFiling(rawObj: RawFiling, index: number): NormalizedFiling {
  const id = sanitizeString(rawObj.id) ?? `ROW-${index + 1}`;
  const form = sanitizeString(rawObj.form) ?? '';
  const formKind = form ? classifyForm(form) : 'unknown';
  const parsedDate = parseFlexibleDate(rawObj.filed);
  const parsedFy = parseFinancialYear(rawObj.financial_year);
  const derivedFy = parsedDate.iso ? deriveIndianFy(parsedDate.iso) : { fy: null, startYear: null };
  const resolvedFy = parsedFy.fy ?? derivedFy.fy;
  const resolvedFyStartYear = parsedFy.startYear ?? derivedFy.startYear;
  const note = sanitizeString(rawObj.note);

  const rawUnit = sanitizeString(rawObj.unit);
  const unit = parseUnit(rawObj.unit);
  const rawRevenue = parseFiniteNumber(rawObj.revenue);
  const rawProfit = parseFiniteNumber(rawObj.profit);

  const issues: string[] = [];
  if (!form) issues.push('Missing form name');
  if (parsedDate.format === 'invalid') issues.push(`Invalid date "${parsedDate.raw}"`);
  if (parsedDate.format === 'missing') issues.push('Missing filing date');

  let revenueLakhs: number | null = null;
  let profitLakhs: number | null = null;

  if (formKind === 'accounts') {
    if (rawUnit && !unit) issues.push(`Unrecognized unit "${rawUnit}"`);
    if (!rawUnit) issues.push('Missing monetary unit');
    if (rawObj.revenue !== undefined && rawRevenue === null) issues.push('Invalid revenue value');
    if (rawObj.profit !== undefined && rawProfit === null) issues.push('Invalid profit value');
    if (unit && rawRevenue !== null) revenueLakhs = toLakhs(rawRevenue, unit);
    if (unit && rawProfit !== null) profitLakhs = toLakhs(rawProfit, unit);
    if (revenueLakhs === null && profitLakhs === null) {
      issues.push('No usable revenue or profit figures');
    }
  }

  const isInvalid =
    !form ||
    (formKind === 'accounts' && (revenueLakhs === null || unit === null));

  return {
    uid: `${id}__${index}`,
    sourceIndex: index,
    id,
    form: form || '(missing form)',
    formKind,
    rawFiled: parsedDate.raw,
    filedIso: parsedDate.iso,
    dateFormat: parsedDate.format,
    financialYear: parsedFy.fy,
    resolvedFy,
    resolvedFyStartYear,
    note,
    status: isInvalid ? 'invalid' : 'canonical',
    statusReason: isInvalid ? issues.join('; ') : null,
    supersededByUid: null,
    duplicateOfUid: null,
    rawUnit,
    unit,
    rawRevenue,
    rawProfit,
    revenueLakhs,
    profitLakhs,
    shareholders: parseFiniteNumber(rawObj.shareholders),
    capitalInr: parseFiniteNumber(rawObj.capital_inr),
    directors: parseStringArray(rawObj.directors),
    shares: parseFiniteNumber(rawObj.shares),
    raisedInr: parseFiniteNumber(rawObj.raised_inr),
    lender: sanitizeString(rawObj.lender),
    amountInr: parseFiniteNumber(rawObj.amount_inr),
    personName: sanitizeString(rawObj.name),
    flagIds: [],
    issues,
    raw: rawObj,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function analyzeFilings(rawText: string): PipelineResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      kind: 'empty',
      title: 'No filings loaded yet',
      message: 'Paste a filings JSON document or upload a .json file to generate a company story.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      ok: false,
      kind: 'syntax_error',
      title: 'Invalid JSON syntax',
      message: 'The input could not be parsed as JSON. Check for trailing commas, unquoted keys, or truncated text.',
      details: err instanceof Error ? err.message : String(err),
    };
  }

  let company = 'Unnamed Company';
  let sourceNote: string | null = null;
  let rawFilings: unknown[];

  if (Array.isArray(parsed)) {
    rawFilings = parsed;
  } else if (isPlainObject(parsed)) {
    company = sanitizeString(parsed.company) ?? 'Unnamed Company';
    sourceNote = sanitizeString(parsed.note);
    if (!Array.isArray(parsed.filings)) {
      return {
        ok: false,
        kind: 'schema_error',
        title: 'Missing "filings" array',
        message: 'Expected a JSON object with a "filings" array (e.g. { "company": "...", "filings": [...] }).',
        details: `Keys found: ${Object.keys(parsed).slice(0, 10).join(', ') || '(none)'}`,
      };
    }
    rawFilings = parsed.filings;
  } else {
    return {
      ok: false,
      kind: 'schema_error',
      title: 'Unexpected JSON format',
      message: 'Expected a JSON object containing a "filings" array, or a JSON array of filing objects.',
      details: `Received type: ${typeof parsed}`,
    };
  }

  if (rawFilings.length === 0) {
    return {
      ok: false,
      kind: 'empty',
      title: `${company} has no filings`,
      message: 'The "filings" array is empty. Add at least one filing record to build the timeline and financial story.',
    };
  }

  // Normalize rows while keeping non-object entries quarantined cleanly
  const allRows: NormalizedFiling[] = rawFilings.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      return {
        uid: `INVALID__${idx}`,
        sourceIndex: idx,
        id: `ROW-${idx + 1}`,
        form: '(not an object)',
        formKind: 'unknown',
        rawFiled: null,
        filedIso: null,
        dateFormat: 'missing',
        financialYear: null,
        resolvedFy: null,
        resolvedFyStartYear: null,
        note: null,
        status: 'invalid',
        statusReason: `Expected an object, received ${entry === null ? 'null' : typeof entry}`,
        supersededByUid: null,
        duplicateOfUid: null,
        rawUnit: null,
        unit: null,
        rawRevenue: null,
        rawProfit: null,
        revenueLakhs: null,
        profitLakhs: null,
        shareholders: null,
        capitalInr: null,
        directors: [],
        shares: null,
        raisedInr: null,
        lender: null,
        amountInr: null,
        personName: null,
        flagIds: [],
        issues: [`Expected object, got ${entry === null ? 'null' : typeof entry}`],
        raw: { value: entry },
      };
    }
    return normalizeRawFiling(entry, idx);
  });

  // Deduplicate exact matches (prefer ISO-formatted date row as canonical)
  const payloadBuckets = new Map<string, NormalizedFiling[]>();
  const idBuckets = new Map<string, NormalizedFiling[]>();

  for (const row of allRows) {
    if (row.status === 'invalid') continue;
    const pKey = canonicalPayloadKey(row);
    const list = payloadBuckets.get(pKey) ?? [];
    list.push(row);
    payloadBuckets.set(pKey, list);
  }

  const duplicateGroups: Array<{ canonical: NormalizedFiling; duplicates: NormalizedFiling[] }> = [];
  for (const bucket of payloadBuckets.values()) {
    if (bucket.length <= 1) continue;
    const sorted = bucket.slice().sort((a, b) => {
      if (a.dateFormat === 'iso' && b.dateFormat !== 'iso') return -1;
      if (b.dateFormat === 'iso' && a.dateFormat !== 'iso') return 1;
      return a.sourceIndex - b.sourceIndex;
    });
    const canonical = sorted[0]!;
    const duplicates = sorted.slice(1);
    for (const dup of duplicates) {
      dup.status = 'duplicate';
      dup.duplicateOfUid = canonical.uid;
      dup.statusReason = `Duplicate of ${canonical.id} (merged to avoid double counting)`;
    }
    duplicateGroups.push({ canonical, duplicates });
  }

  // Detect conflicting rows sharing the exact same explicit ID after exact dedup
  for (const row of allRows) {
    if (row.status !== 'canonical' || row.id.startsWith('ROW-')) continue;
    const list = idBuckets.get(row.id) ?? [];
    list.push(row);
    idBuckets.set(row.id, list);
  }
  const duplicateConflicts: Array<{ id: string; rows: NormalizedFiling[] }> = [];
  for (const [id, rows] of idBuckets.entries()) {
    if (rows.length > 1) {
      duplicateConflicts.push({ id, rows });
    }
  }

  // Resolve revised Accounts filings per financial year
  const accountsByFy = new Map<string, NormalizedFiling[]>();
  for (const row of allRows) {
    if (row.status === 'canonical' && row.formKind === 'accounts' && row.resolvedFy && row.resolvedFyStartYear !== null) {
      const list = accountsByFy.get(row.resolvedFy) ?? [];
      list.push(row);
      accountsByFy.set(row.resolvedFy, list);
    }
  }

  const supersededByCanonicalUid = new Map<string, SupersededSnapshot[]>();
  const duplicateCountByCanonicalId = new Map<string, number>();
  for (const grp of duplicateGroups) {
    duplicateCountByCanonicalId.set(
      grp.canonical.id,
      (duplicateCountByCanonicalId.get(grp.canonical.id) ?? 0) + grp.duplicates.length,
    );
  }

  for (const rows of accountsByFy.values()) {
    if (rows.length <= 1) continue;
    rows.sort((a, b) => {
      const aRev = (a.note ?? '').toLowerCase().includes('revised') ? 1 : 0;
      const bRev = (b.note ?? '').toLowerCase().includes('revised') ? 1 : 0;
      if (aRev !== bRev) return bRev - aRev;
      if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) {
        return b.filedIso.localeCompare(a.filedIso);
      }
      return b.sourceIndex - a.sourceIndex;
    });

    const winner = rows[0]!;
    const losers = rows.slice(1);
    const snapshots: SupersededSnapshot[] = [];
    for (const loser of losers) {
      loser.status = 'superseded';
      loser.supersededByUid = winner.uid;
      loser.statusReason = `Superseded by ${winner.id}${winner.note ? ` (${winner.note})` : ''}`;
      snapshots.push({
        uid: loser.uid,
        id: loser.id,
        filedIso: loser.filedIso,
        rawUnit: loser.rawUnit,
        revenueLakhs: loser.revenueLakhs,
        profitLakhs: loser.profitLakhs,
        revenueDeltaLakhs:
          winner.revenueLakhs !== null && loser.revenueLakhs !== null
            ? winner.revenueLakhs - loser.revenueLakhs
            : null,
        profitDeltaLakhs:
          winner.profitLakhs !== null && loser.profitLakhs !== null
            ? winner.profitLakhs - loser.profitLakhs
            : null,
        note: loser.note,
      });
    }
    supersededByCanonicalUid.set(winner.uid, snapshots);
  }

  // Extract incorporation & annual returns
  const incorporation = allRows.find((r) => r.status === 'canonical' && r.formKind === 'incorporation') ?? null;
  const incorporationDateIso = incorporation?.filedIso ?? null;
  const incorporationFyStart = incorporation?.resolvedFyStartYear ?? null;

  const annualReturnsByFy = new Map<string, NormalizedFiling>();
  for (const row of allRows) {
    if (row.status === 'canonical' && row.formKind === 'annual_return' && row.resolvedFy) {
      const prev = annualReturnsByFy.get(row.resolvedFy);
      if (!prev || (row.filedIso ?? '') > (prev.filedIso ?? '')) {
        annualReturnsByFy.set(row.resolvedFy, row);
      }
    }
  }

  // Determine FY span (min to max)
  const startYears: number[] = [];
  for (const row of allRows) {
    if (row.status === 'canonical' && (row.formKind === 'accounts' || row.formKind === 'annual_return') && row.resolvedFyStartYear !== null) {
      startYears.push(row.resolvedFyStartYear);
    }
  }
  if (incorporationFyStart !== null) {
    startYears.push(incorporationFyStart);
  }

  const financialPoints: FinancialYearPoint[] = [];
  const missingFys: string[] = [];
  const missingAnnualReturnFys: string[] = [];

  if (startYears.length > 0) {
    const minYear = Math.min(...startYears);
    const maxYear = Math.max(...startYears);
    const spanGuard = Math.min(maxYear - minYear, 120);

    for (let y = minYear; y <= minYear + spanGuard; y += 1) {
      const fy = fyFromStartYear(y);
      const acctRows = (accountsByFy.get(fy) ?? []).filter((r) => r.status === 'canonical');
      const acct = acctRows[0] ?? null;
      const ar = annualReturnsByFy.get(fy) ?? null;

      if (!acct && !ar && y > minYear && y < maxYear) {
        missingFys.push(fy);
      }
      if (!ar) {
        missingAnnualReturnFys.push(fy);
      }

      const isPartialFirstYear =
        incorporationDateIso !== null &&
        incorporationFyStart === y &&
        !incorporationDateIso.endsWith('-04-01');

      const marginPct =
        acct && acct.revenueLakhs !== null && acct.revenueLakhs !== 0 && acct.profitLakhs !== null
          ? (acct.profitLakhs / acct.revenueLakhs) * 100
          : null;

      const superseded = acct ? supersededByCanonicalUid.get(acct.uid) ?? [] : [];

      financialPoints.push({
        fy,
        startYear: y,
        hasAccounts: acct !== null,
        accountsUid: acct?.uid ?? null,
        accountsId: acct?.id ?? null,
        filedIso: acct?.filedIso ?? null,
        dateFormat: acct?.dateFormat ?? null,
        rawUnit: acct?.unit ?? null,
        rawUnitLabel: acct?.rawUnit ?? null,
        rawRevenue: acct?.rawRevenue ?? null,
        rawProfit: acct?.rawProfit ?? null,
        revenueLakhs: acct?.revenueLakhs ?? null,
        profitLakhs: acct?.profitLakhs ?? null,
        marginPct,
        isPartialFirstYear,
        activeMonthsApprox:
          isPartialFirstYear && incorporationDateIso
            ? approxMonthsActiveInFy(incorporationDateIso, y)
            : null,
        isRevised: superseded.length > 0 || (acct?.note ?? '').toLowerCase().includes('revised'),
        filingNote: acct?.note ?? null,
        superseded,
        duplicateCount: acct ? duplicateCountByCanonicalId.get(acct.id) ?? 0 : 0,
        hasSuspectUnit: false,
        suggestedUnit: null,
        altRevenueLakhs: null,
        altProfitLakhs: null,
        yoyRevenuePct: null,
        yoyProfitPct: null,
        yoyBaseFy: null,
        yoyGapYears: 0,
        annualReturnShareholders: ar?.shareholders ?? null,
        annualReturnId: ar?.id ?? null,
        flagIds: [],
      });
    }
  }

  // Distinct units across canonical Accounts
  const unitSet = new Set<UnitKey>();
  for (const pt of financialPoints) {
    if (pt.rawUnit) unitSet.add(pt.rawUnit);
  }
  const distinctRawUnits = Array.from(unitSet);

  // Detect suspected 100x unit errors dynamically
  detectSuspectUnitPoints(financialPoints);

  // Build anomalies & loan summaries
  const { anomalies, loans } = buildAnomaliesAndLoans({
    allRows,
    points: financialPoints,
    missingFys,
    missingAnnualReturnFys,
    distinctRawUnits,
    incorporationDateIso,
    duplicateGroups,
    duplicateConflicts,
  });

  // Sync anomaly IDs onto financialPoints
  for (const pt of financialPoints) {
    pt.flagIds = anomalies
      .filter(
        (a) =>
          a.financialYear === pt.fy ||
          (pt.accountsUid !== null && a.affectedUids.includes(pt.accountsUid)),
      )
      .map((a) => a.id);
  }

  // Build Directors history & active board
  const activeBoard = new Set<string>();
  const directorHistory: DirectorHistoryEvent[] = [];
  const directorRows = allRows
    .filter(
      (r) =>
        r.status === 'canonical' &&
        (r.formKind === 'incorporation' || r.formKind === 'director_left' || r.formKind === 'director_joined'),
    )
    .sort((a, b) => {
      if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) {
        return a.filedIso.localeCompare(b.filedIso);
      }
      const rank = { incorporation: 0, director_left: 1, director_joined: 2 } as Record<string, number>;
      return (rank[a.formKind] ?? 9) - (rank[b.formKind] ?? 9);
    });

  let hasUncertainDirectorState = false;
  for (const row of directorRows) {
    if (row.formKind === 'incorporation') {
      for (const name of row.directors) {
        activeBoard.add(name);
        directorHistory.push({
          uid: row.uid,
          id: row.id,
          name,
          action: 'appointed',
          filedIso: row.filedIso,
        });
      }
    } else if (row.formKind === 'director_left' && row.personName) {
      if (!activeBoard.has(row.personName)) hasUncertainDirectorState = true;
      activeBoard.delete(row.personName);
      directorHistory.push({
        uid: row.uid,
        id: row.id,
        name: row.personName,
        action: 'left',
        filedIso: row.filedIso,
      });
    } else if (row.formKind === 'director_joined' && row.personName) {
      activeBoard.add(row.personName);
      directorHistory.push({
        uid: row.uid,
        id: row.id,
        name: row.personName,
        action: 'joined',
        filedIso: row.filedIso,
      });
    }
  }

  // Build Equity & Shareholders summary
  const allotments: ShareAllotmentItem[] = allRows
    .filter((r) => r.status === 'canonical' && r.formKind === 'share_allotment')
    .sort((a, b) => (a.filedIso ?? '').localeCompare(b.filedIso ?? ''))
    .map((r) => ({
      uid: r.uid,
      id: r.id,
      filedIso: r.filedIso,
      shares: r.shares,
      raisedInr: r.raisedInr,
      impliedPriceInr: r.shares && r.shares > 0 && r.raisedInr !== null ? r.raisedInr / r.shares : null,
    }));

  const totalRaisedInr = allotments.reduce((sum, a) => sum + (a.raisedInr ?? 0), 0);
  const initialCapitalInr = incorporation?.capitalInr ?? null;
  const totalTrackedCapitalInr =
    initialCapitalInr !== null || totalRaisedInr > 0
      ? (initialCapitalInr ?? 0) + totalRaisedInr
      : null;

  const shareholderHistory: ShareholderObservation[] = Array.from(annualReturnsByFy.entries())
    .filter(([, r]) => r.shareholders !== null)
    .sort((a, b) => (a[1].resolvedFyStartYear ?? 0) - (b[1].resolvedFyStartYear ?? 0))
    .map(([fy, r]) => ({
      fy,
      filedIso: r.filedIso,
      id: r.id,
      shareholders: r.shareholders!,
    }));

  const equity: EquitySummary = {
    initialCapitalInr,
    incorporationId: incorporation?.id ?? null,
    incorporationDateIso,
    allotments,
    totalRaisedInr,
    totalTrackedCapitalInr,
    shareholderHistory,
    missingAnnualReturnFys,
  };

  // Build Timeline groups
  const anomaliesById = new Map(anomalies.map((a) => [a.id, a]));
  const timelineGroups = buildTimelineGroups(allRows, financialPoints, missingFys, anomaliesById);

  // Date span
  const validDates = allRows
    .map((r) => r.filedIso)
    .filter((d): d is string => d !== null)
    .sort();
  const earliestIso = validDates[0] ?? null;
  const latestIso = validDates[validDates.length - 1] ?? null;
  const spanLabel =
    earliestIso && latestIso
      ? `${earliestIso.slice(0, 4)} – ${latestIso.slice(0, 4)}`
      : earliestIso
        ? formatHumanDate(earliestIso)
        : 'Dates unavailable';

  // Ledger sorted chronologically (newest-first default handled in UI, or oldest-first here)
  const ledger = allRows.slice().sort((a, b) => {
    if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) {
      return a.filedIso.localeCompare(b.filedIso);
    }
    if (a.filedIso && !b.filedIso) return -1;
    if (!a.filedIso && b.filedIso) return 1;
    return a.sourceIndex - b.sourceIndex;
  });

  const suspectPoints = financialPoints.filter((p) => p.hasSuspectUnit && p.suggestedUnit);
  const suspectUnitSummary =
    suspectPoints.length > 0
      ? `FY ${suspectPoints[0]!.fy} (${suspectPoints[0]!.accountsId}) appears mislabeled as ${suspectPoints[0]!.rawUnitLabel} instead of ${suspectPoints[0]!.suggestedUnit}.`
      : null;

  const duplicateCount = allRows.filter((r) => r.status === 'duplicate').length;
  const supersededCount = allRows.filter((r) => r.status === 'superseded').length;
  const invalidCount = allRows.filter((r) => r.status === 'invalid').length;
  const uniqueFilingCount = allRows.filter((r) => r.status === 'canonical').length;

  const story: CompanyStory = {
    company,
    sourceNote,
    isTruncatedCompanyName: company.length > 90,
    rawRowCount: allRows.length,
    validRowCount: allRows.length - invalidCount,
    uniqueFilingCount,
    duplicateCount,
    supersededCount,
    invalidCount,
    spanLabel,
    earliestIso,
    latestIso,
    incorporationDateIso,
    financialPoints,
    missingFys,
    timelineGroups,
    anomalies,
    highAnomalyCount: anomalies.filter((a) => a.severity === 'high').length,
    mediumAnomalyCount: anomalies.filter((a) => a.severity === 'medium').length,
    directors: {
      current: Array.from(activeBoard),
      hasUncertainState: hasUncertainDirectorState,
      history: directorHistory,
    },
    equity,
    loans,
    ledger,
    hasSuspectUnitAdjustment: suspectPoints.length > 0,
    suspectUnitSummary,
    distinctRawUnits,
    isLargeDataset: allRows.length > 100 || financialPoints.length > 20,
  };

  return { ok: true, story };
}
