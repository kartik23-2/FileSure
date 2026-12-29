export type UnitKey = 'rupees' | 'lakhs' | 'crores';
export type DisplayUnit = 'lakhs' | 'crores';

export type FilingStatus = 'canonical' | 'superseded' | 'duplicate' | 'invalid';

export type FormKind =
  | 'incorporation'
  | 'accounts'
  | 'annual_return'
  | 'share_allotment'
  | 'loan_registered'
  | 'loan_repaid'
  | 'director_left'
  | 'director_joined'
  | 'unknown';

export type AnomalySeverity = 'high' | 'medium' | 'low' | 'info';

export type AnomalyCategory =
  | 'unit_anomaly'
  | 'date_conflict'
  | 'duplicate_conflict'
  | 'missing_fy'
  | 'revised_filing'
  | 'duplicate_filing'
  | 'mixed_units'
  | 'date_format'
  | 'missing_annual_return'
  | 'malformed_record'
  | 'unknown_form'
  | 'context_note';

export type DateFormatKind = 'iso' | 'dmy' | 'invalid' | 'missing';

export interface RawFiling {
  [key: string]: unknown;
}

export interface NormalizedFiling {
  uid: string;
  sourceIndex: number;
  id: string;
  form: string;
  formKind: FormKind;
  rawFiled: string | null;
  filedIso: string | null;
  dateFormat: DateFormatKind;
  financialYear: string | null;
  resolvedFy: string | null;
  resolvedFyStartYear: number | null;
  note: string | null;
  status: FilingStatus;
  statusReason: string | null;
  supersededByUid: string | null;
  duplicateOfUid: string | null;
  rawUnit: string | null;
  unit: UnitKey | null;
  rawRevenue: number | null;
  rawProfit: number | null;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  shareholders: number | null;
  capitalInr: number | null;
  directors: string[];
  shares: number | null;
  raisedInr: number | null;
  lender: string | null;
  amountInr: number | null;
  personName: string | null;
  flagIds: string[];
  issues: string[];
  raw: RawFiling;
}

export interface AnomalyItem {
  id: string;
  severity: AnomalySeverity;
  category: AnomalyCategory;
  title: string;
  summary: string;
  sourceEvidence: string;
  handling: string;
  financialYear: string | null;
  affectedUids: string[];
  affectedIds: string[];
  suspectedUnitMeta?: {
    fy: string;
    reportedUnit: UnitKey;
    suggestedUnit: UnitKey;
    reportedRevenueLakhs: number;
    suggestedRevenueLakhs: number;
    reportedProfitLakhs: number;
    suggestedProfitLakhs: number;
  };
}

export interface SupersededSnapshot {
  uid: string;
  id: string;
  filedIso: string | null;
  rawUnit: string | null;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  revenueDeltaLakhs: number | null;
  profitDeltaLakhs: number | null;
  note: string | null;
}

export interface FinancialYearPoint {
  fy: string;
  startYear: number;
  hasAccounts: boolean;
  accountsUid: string | null;
  accountsId: string | null;
  filedIso: string | null;
  dateFormat: DateFormatKind | null;
  rawUnit: UnitKey | null;
  rawUnitLabel: string | null;
  rawRevenue: number | null;
  rawProfit: number | null;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  marginPct: number | null;
  isPartialFirstYear: boolean;
  activeMonthsApprox: number | null;
  isRevised: boolean;
  filingNote: string | null;
  superseded: SupersededSnapshot[];
  duplicateCount: number;
  hasSuspectUnit: boolean;
  suggestedUnit: UnitKey | null;
  altRevenueLakhs: number | null;
  altProfitLakhs: number | null;
  yoyRevenuePct: number | null;
  yoyProfitPct: number | null;
  yoyBaseFy: string | null;
  yoyGapYears: number;
  annualReturnShareholders: number | null;
  annualReturnId: string | null;
  flagIds: string[];
}

export interface DirectorHistoryEvent {
  uid: string;
  id: string;
  name: string;
  action: 'appointed' | 'joined' | 'left';
  filedIso: string | null;
}

export interface DirectorSummary {
  current: string[];
  hasUncertainState: boolean;
  history: DirectorHistoryEvent[];
}

export interface ShareAllotmentItem {
  uid: string;
  id: string;
  filedIso: string | null;
  shares: number | null;
  raisedInr: number | null;
  impliedPriceInr: number | null;
}

export interface ShareholderObservation {
  fy: string;
  filedIso: string | null;
  id: string;
  shareholders: number;
}

export interface EquitySummary {
  initialCapitalInr: number | null;
  incorporationId: string | null;
  incorporationDateIso: string | null;
  allotments: ShareAllotmentItem[];
  totalRaisedInr: number;
  totalTrackedCapitalInr: number | null;
  shareholderHistory: ShareholderObservation[];
  missingAnnualReturnFys: string[];
}

export interface LoanSummary {
  key: string;
  lender: string;
  amountInr: number | null;
  registered: NormalizedFiling | null;
  repaid: NormalizedFiling | null;
  status: 'active' | 'repaid' | 'conflict' | 'unmatched_repayment';
  daysDifference: number | null;
  explanation: string;
}

export interface TimelineYearGroup {
  key: string;
  fy: string;
  startYear: number;
  isGap: boolean;
  isUndated: boolean;
  headline: string;
  events: NormalizedFiling[];
  accountsPoint: FinancialYearPoint | null;
  anomalyIds: string[];
  hasHighIssue: boolean;
  hasAnyIssue: boolean;
}

export interface ExecutiveKpi {
  label: string;
  value: string;
  sublabel: string;
  tone: 'default' | 'positive' | 'negative' | 'warning';
}

export interface CompanyStory {
  company: string;
  sourceNote: string | null;
  isTruncatedCompanyName: boolean;
  rawRowCount: number;
  validRowCount: number;
  uniqueFilingCount: number;
  duplicateCount: number;
  supersededCount: number;
  invalidCount: number;
  spanLabel: string;
  earliestIso: string | null;
  latestIso: string | null;
  incorporationDateIso: string | null;
  financialPoints: FinancialYearPoint[];
  missingFys: string[];
  timelineGroups: TimelineYearGroup[];
  anomalies: AnomalyItem[];
  highAnomalyCount: number;
  mediumAnomalyCount: number;
  directors: DirectorSummary;
  equity: EquitySummary;
  loans: LoanSummary[];
  ledger: NormalizedFiling[];
  hasSuspectUnitAdjustment: boolean;
  suspectUnitSummary: string | null;
  distinctRawUnits: UnitKey[];
  isLargeDataset: boolean;
}

export type PipelineResult =
  | { ok: true; story: CompanyStory }
  | {
      ok: false;
      kind: 'empty' | 'syntax_error' | 'schema_error';
      title: string;
      message: string;
      details?: string;
    };

export interface AdjustedFinancialView {
  points: FinancialYearPoint[];
  latestRevenueLakhs: number | null;
  latestProfitLakhs: number | null;
  latestMarginPct: number | null;
  latestFy: string | null;
  earliestRevenueLakhs: number | null;
  earliestFy: string | null;
  growthMultiple: number | null;
  executiveParagraphs: string[];
  kpis: ExecutiveKpi[];
}
