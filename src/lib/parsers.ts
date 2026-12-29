import type { DateFormatKind, FormKind, UnitKey } from './types';

export interface ParsedDate {
  iso: string | null;
  format: DateFormatKind;
  raw: string | null;
}

export interface ParsedFy {
  fy: string | null;
  startYear: number | null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1850 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Strictly parses ISO (YYYY-MM-DD) or Indian DMY (DD/MM/YYYY) dates.
 * Avoids locale-dependent Date.parse / new Date("29/10/2019") bugs.
 */
export function parseFlexibleDate(value: unknown): ParsedDate {
  if (value === null || value === undefined) {
    return { iso: null, format: 'missing', raw: null };
  }
  if (typeof value !== 'string') {
    return { iso: null, format: 'invalid', raw: String(value) };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { iso: null, format: 'missing', raw: null };
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return {
        iso: `${year}-${pad2(month)}-${pad2(day)}`,
        format: 'iso',
        raw: trimmed,
      };
    }
    return { iso: null, format: 'invalid', raw: trimmed };
  }

  const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return {
        iso: `${year}-${pad2(month)}-${pad2(day)}`,
        format: 'dmy',
        raw: trimmed,
      };
    }
    return { iso: null, format: 'invalid', raw: trimmed };
  }

  return { iso: null, format: 'invalid', raw: trimmed };
}

export function parseUnit(value: unknown): UnitKey | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (['rupee', 'rupees', 'inr', 'rs', 'rs.'].includes(normalized)) {
    return 'rupees';
  }
  if (['lakh', 'lakhs', 'lac', 'lacs', 'l'].includes(normalized)) {
    return 'lakhs';
  }
  if (['crore', 'crores', 'cr', 'cr.'].includes(normalized)) {
    return 'crores';
  }
  return null;
}

export function toLakhs(value: number, unit: UnitKey): number {
  switch (unit) {
    case 'rupees':
      return value / 100_000;
    case 'lakhs':
      return value;
    case 'crores':
      return value * 100;
  }
}

export function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replaceAll(',', '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function parseFinancialYear(value: unknown): ParsedFy {
  if (typeof value !== 'string') {
    return { fy: null, startYear: null };
  }
  const trimmed = value.trim();
  const match = /^(\d{4})[-/](\d{2}|\d{4})$/.exec(trimmed);
  if (!match) {
    return { fy: null, startYear: null };
  }
  const startYear = Number(match[1]);
  const endPart = match[2] ?? '';
  const endTwo = endPart.length === 4 ? Number(endPart.slice(2)) : Number(endPart);
  const expectedEndTwo = (startYear + 1) % 100;
  if (endTwo !== expectedEndTwo) {
    return { fy: null, startYear: null };
  }
  return {
    fy: `${startYear}-${pad2(expectedEndTwo)}`,
    startYear,
  };
}

export function fyFromStartYear(startYear: number): string {
  return `${startYear}-${pad2((startYear + 1) % 100)}`;
}

/** Indian financial year runs 1 April to 31 March. */
export function deriveIndianFy(isoDate: string): ParsedFy {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return { fy: null, startYear: null };
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return { fy: null, startYear: null };
  }
  const startYear = month >= 4 ? year : year - 1;
  return { fy: fyFromStartYear(startYear), startYear };
}

export function classifyForm(formRaw: string): FormKind {
  const norm = formRaw.trim().toLowerCase();
  if (norm === 'incorporation') return 'incorporation';
  if (norm === 'accounts') return 'accounts';
  if (norm === 'annual return') return 'annual_return';
  if (norm === 'share allotment') return 'share_allotment';
  if (norm === 'loan registered') return 'loan_registered';
  if (norm === 'loan repaid') return 'loan_repaid';
  if (norm === 'director left') return 'director_left';
  if (norm === 'director joined') return 'director_joined';
  return 'unknown';
}

export function sanitizeString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => sanitizeString(entry))
    .filter((entry): entry is string => entry !== null);
}
