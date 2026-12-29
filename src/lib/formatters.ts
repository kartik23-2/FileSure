import type { DisplayUnit, UnitKey } from './types';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const inrIntegerFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

function decimalFormatter(fractionDigits: number): Intl.NumberFormat {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/**
 * Formats a value stored internally in INR Lakhs into either Lakhs or Crores,
 * using Indian digit grouping and placing the minus sign before the rupee symbol.
 */
export function formatInrFromLakhs(
  lakhs: number | null | undefined,
  displayUnit: DisplayUnit,
  options?: { signed?: boolean; compact?: boolean; decimals?: number },
): string {
  if (lakhs === null || lakhs === undefined || !Number.isFinite(lakhs)) {
    return '—';
  }
  const value = displayUnit === 'crores' ? lakhs / 100 : lakhs;
  const absVal = Math.abs(value);
  const decimals =
    options?.decimals ??
    (displayUnit === 'crores'
      ? absVal > 0 && absVal < 0.1
        ? 3
        : 2
      : absVal >= 1000
        ? 1
        : 2);
  const suffix = displayUnit === 'crores' ? (options?.compact ? 'Cr' : ' Cr') : options?.compact ? 'L' : ' L';
  const sign = value < 0 ? '-' : options?.signed && value > 0 ? '+' : '';
  return `${sign}₹${decimalFormatter(decimals).format(absVal)}${suffix}`;
}

export function formatExactInr(rupees: number | null | undefined): string {
  if (rupees === null || rupees === undefined || !Number.isFinite(rupees)) {
    return '—';
  }
  const sign = rupees < 0 ? '-' : '';
  return `${sign}₹${inrIntegerFormatter.format(Math.abs(rupees))}`;
}

export function formatCompactInrFromRupees(
  rupees: number | null | undefined,
  displayUnit: DisplayUnit,
): string {
  if (rupees === null || rupees === undefined || !Number.isFinite(rupees)) {
    return '—';
  }
  return formatInrFromLakhs(rupees / 100_000, displayUnit);
}

export function formatRawAmount(value: number | null, unit: UnitKey | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (unit === 'rupees') return `${formatExactInr(value)} (rupees)`;
  if (unit === 'crores') {
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${Math.abs(value)} ${Math.abs(value) === 1 ? 'crore' : 'crores'}`;
  }
  if (unit === 'lakhs') {
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${Math.abs(value)} ${Math.abs(value) === 1 ? 'lakh' : 'lakhs'}`;
  }
  return String(value);
}

/**
 * Formats an ISO YYYY-MM-DD date string without timezone shifts (e.g. "29 Oct 2019").
 */
export function formatHumanDate(iso: string | null, fallbackRaw?: string | null): string {
  if (!iso) return fallbackRaw ? `${fallbackRaw} (invalid date)` : 'Date missing';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return fallbackRaw ?? iso;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = MONTHS[monthIdx];
  if (!month) return iso;
  return `${day} ${month} ${year}`;
}

export function formatPct(
  pct: number | null | undefined,
  options?: { signed?: boolean; decimals?: number },
): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) {
    return '—';
  }
  const decimals = options?.decimals ?? (Math.abs(pct) >= 1000 ? 0 : 1);
  const sign = pct > 0 && options?.signed ? '+' : '';
  return `${sign}${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(pct)}%`;
}

export function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const [y1 = 0, m1 = 1, d1 = 1] = earlierIso.split('-').map(Number);
  const [y2 = 0, m2 = 1, d2 = 1] = laterIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function approxMonthsActiveInFy(incorporationIso: string, fyStartYear: number): number | null {
  const fyEndIso = `${fyStartYear + 1}-03-31`;
  const days = daysBetweenIso(incorporationIso, fyEndIso);
  if (days < 0 || days > 366) return null;
  return Math.max(0.5, Math.round((days / 30.44) * 10) / 10);
}

export function unitWord(unit: UnitKey): string {
  switch (unit) {
    case 'rupees':
      return 'rupees';
    case 'lakhs':
      return 'lakhs';
    case 'crores':
      return 'crores';
  }
}

export function shortenForBadge(text: string, max = 36): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}
