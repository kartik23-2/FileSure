import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeFilings } from '../pipeline';
import {
  deriveIndianFy,
  parseFinancialYear,
  parseFlexibleDate,
  parseUnit,
  toLakhs,
} from '../parsers';
import { formatInrFromLakhs, formatPct } from '../formatters';
import { buildAdjustedFinancialView } from '../storyBuilder';
import { generateLongStressJson } from '../../data/samplePresets';

const realFilingsPath = path.resolve(process.cwd(), 'filings.json');
const realFilingsRaw = fs.readFileSync(realFilingsPath, 'utf8');

describe('parsers and formatters', () => {
  it('parses ISO and DD/MM/YYYY strictly and rejects invalid calendar dates', () => {
    expect(parseFlexibleDate('2019-10-29')).toEqual({
      iso: '2019-10-29',
      format: 'iso',
      raw: '2019-10-29',
    });
    expect(parseFlexibleDate('29/10/2019')).toEqual({
      iso: '2019-10-29',
      format: 'dmy',
      raw: '29/10/2019',
    });
    expect(parseFlexibleDate('31/02/2020').format).toBe('invalid');
    expect(parseFlexibleDate('2019-02-29').format).toBe('invalid');
    expect(parseFlexibleDate('').format).toBe('missing');
    expect(parseFlexibleDate(null).format).toBe('missing');
  });

  it('normalizes units and financial years accurately', () => {
    expect(parseUnit('rupees')).toBe('rupees');
    expect(parseUnit('Lakhs')).toBe('lakhs');
    expect(parseUnit('cr')).toBe('crores');
    expect(parseUnit('millions')).toBeNull();
    expect(toLakhs(1_840_000, 'rupees')).toBeCloseTo(18.4, 5);
    expect(toLakhs(6.38, 'crores')).toBeCloseTo(638, 5);
    expect(parseFinancialYear('2016-2017')).toEqual({ fy: '2016-17', startYear: 2016 });
    expect(parseFinancialYear('2016-19')).toEqual({ fy: null, startYear: null });
    expect(deriveIndianFy('2021-01-12')).toEqual({ fy: '2020-21', startYear: 2020 });
    expect(deriveIndianFy('2021-04-01')).toEqual({ fy: '2021-22', startYear: 2021 });
  });

  it('formats Indian numbers with minus sign before rupee symbol', () => {
    expect(formatInrFromLakhs(-3.1, 'lakhs')).toBe('-₹3.10 L');
    expect(formatInrFromLakhs(1124.6, 'lakhs')).toBe('₹1,124.6 L');
    expect(formatInrFromLakhs(1124.6, 'crores')).toBe('₹11.25 Cr');
    expect(formatPct(null)).toBe('—');
    expect(formatPct(Number.POSITIVE_INFINITY)).toBe('—');
  });
});

describe('analyzeFilings on real Tarangini filings.json', () => {
  const result = analyzeFilings(realFilingsRaw);

  it('parses cleanly and deduplicates S1081 while retaining all raw rows', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { story } = result;
    expect(story.company).toBe('Tarangini Packaging Private Limited');
    expect(story.rawRowCount).toBe(19);
    expect(story.duplicateCount).toBe(1);
    expect(story.supersededCount).toBe(1);
    expect(story.uniqueFilingCount).toBe(17);
    expect(story.invalidCount).toBe(0);
  });

  it('detects every key anomaly hidden in filings.json', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { story } = result;
    const categories = new Set(story.anomalies.map((a) => a.category));
    expect(categories.has('unit_anomaly')).toBe(true);
    expect(categories.has('date_conflict')).toBe(true);
    expect(categories.has('missing_fy')).toBe(true);
    expect(categories.has('revised_filing')).toBe(true);
    expect(categories.has('duplicate_filing')).toBe(true);
    expect(categories.has('mixed_units')).toBe(true);
    expect(categories.has('date_format')).toBe(true);
    expect(categories.has('missing_annual_return')).toBe(true);

    expect(story.missingFys).toEqual(['2020-21']);
    expect(story.equity.missingAnnualReturnFys).toEqual([
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2023-24',
      '2024-25',
    ]);
  });

  it('uses revised S1171 for FY 2021-22 and keeps S1166 delta', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const fy21 = result.story.financialPoints.find((p) => p.fy === '2021-22');
    expect(fy21).toBeDefined();
    expect(fy21?.accountsId).toBe('S1171');
    expect(fy21?.revenueLakhs).toBeCloseTo(412.9, 5);
    expect(fy21?.profitLakhs).toBeCloseTo(29.8, 5);
    expect(fy21?.superseded).toHaveLength(1);
    expect(fy21?.superseded[0]?.id).toBe('S1166');
    expect(fy21?.superseded[0]?.revenueDeltaLakhs).toBeCloseTo(10.0, 5);
    expect(fy21?.superseded[0]?.profitDeltaLakhs).toBeCloseTo(-1.7, 5);
  });

  it('flags S1239 unit anomaly without mutating raw reported figures', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const fy23 = result.story.financialPoints.find((p) => p.fy === '2023-24');
    expect(fy23?.hasSuspectUnit).toBe(true);
    expect(fy23?.suggestedUnit).toBe('crores');
    expect(fy23?.revenueLakhs).toBeCloseTo(8.91, 5);
    expect(fy23?.altRevenueLakhs).toBeCloseTo(891.0, 5);
    expect(fy23?.altProfitLakhs).toBeCloseTo(77.0, 5);

    const rawView = buildAdjustedFinancialView(result.story, 'lakhs', false);
    const adjView = buildAdjustedFinancialView(result.story, 'lakhs', true);
    const rawFy24 = rawView.points.find((p) => p.fy === '2024-25');
    const adjFy24 = adjView.points.find((p) => p.fy === '2024-25');
    expect(rawView.kpis[0]?.sublabel).toContain('FY 2023-24');
    expect(rawFy24?.yoyRevenuePct).toBeGreaterThan(10000);
    expect(adjFy24?.yoyRevenuePct).toBeCloseTo(26.2177, 2);
  });

  it('flags S1190 loan repayment conflict (204 days before S1102)', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.story.loans).toHaveLength(1);
    const loan = result.story.loans[0]!;
    expect(loan.status).toBe('conflict');
    expect(loan.daysDifference).toBe(-204);
    expect(loan.registered?.id).toBe('S1102');
    expect(loan.repaid?.id).toBe('S1190');
  });

  it('tracks board composition and equity accurately', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.story.directors.current).toEqual(['Meera Joshi', 'Farah Khan']);
    expect(result.story.equity.initialCapitalInr).toBe(100000);
    expect(result.story.equity.totalRaisedInr).toBe(4500000);
    expect(result.story.equity.allotments[0]?.impliedPriceInr).toBe(300);
  });
});

describe('empty, wrong, conflicting, and very long inputs', () => {
  it('handles empty string, empty array, bad JSON, and schema mismatch', () => {
    expect(analyzeFilings('   ')).toMatchObject({ ok: false, kind: 'empty' });
    expect(analyzeFilings('{"company":"X","filings":[]}')).toMatchObject({
      ok: false,
      kind: 'empty',
    });
    expect(analyzeFilings('{ bad json')).toMatchObject({
      ok: false,
      kind: 'syntax_error',
    });
    expect(analyzeFilings('{"other": 123}')).toMatchObject({
      ok: false,
      kind: 'schema_error',
    });
  });

  it('quarantines malformed rows, conflicting duplicate IDs, and unknown forms', () => {
    const payload = JSON.stringify({
      company: 'Edge Case Co',
      filings: [
        null,
        { id: 'E1', form: 'Accounts', filed: '31/02/2022', financial_year: '2021-22', unit: 'millions', revenue: 'abc', profit: 10 },
        { id: 'E2', form: 'Accounts', filed: '2022-10-10', financial_year: '2021-22', unit: 'lakhs', revenue: 50, profit: 5 },
        { id: 'E2', form: 'Accounts', filed: '2022-10-10', financial_year: '2021-22', unit: 'lakhs', revenue: 90, profit: 9 },
        { id: 'E3', form: 'Auditor appointment', filed: '2023-05-01', financial_year: null },
        { id: 'E4', form: 'Accounts', filed: '2023-10-10', financial_year: '2022-23', unit: 'lakhs', revenue: 0, profit: -2 },
      ],
    });
    const res = analyzeFilings(payload);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.story.invalidCount).toBe(2);
    expect(res.story.anomalies.some((a) => a.category === 'duplicate_conflict')).toBe(true);
    expect(res.story.anomalies.some((a) => a.category === 'unknown_form')).toBe(true);
    expect(res.story.anomalies.some((a) => a.category === 'malformed_record')).toBe(true);
    const fy22 = res.story.financialPoints.find((p) => p.fy === '2022-23');
    expect(fy22?.marginPct).toBeNull(); // division by zero safe
  });

  it('handles 1,200 filings with long names quickly without crashing', () => {
    const start = Date.now();
    const res = analyzeFilings(generateLongStressJson(1200));
    const elapsedMs = Date.now() - start;
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.story.rawRowCount).toBe(1200);
    expect(res.story.isLargeDataset).toBe(true);
    expect(res.story.isTruncatedCompanyName).toBe(true);
    expect(res.story.missingFys).toContain('2012-13');
    expect(elapsedMs).toBeLessThan(2000);
  });
});
