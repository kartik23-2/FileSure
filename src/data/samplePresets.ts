export interface SamplePreset {
  id: string;
  label: string;
  description: string;
  getPayload: () => string;
}

export function generateLongStressJson(count = 1200): string {
  const longCompany =
    'Sri Venkateshwara Precision Industrial Components & Advanced Packaging Solutions Private Limited (Consolidated Demo Stress Test Record)';
  const filings: Array<Record<string, unknown>> = [
    {
      id: 'L0001',
      form: 'Incorporation',
      filed: '2001-05-14',
      financial_year: null,
      directors: [
        'Dr. Padmanabhan Subramanian Krishnamurthy-Venkataraman',
        'Ananya Deshmukh-Chatterjee',
      ],
      capital_inr: 2500000,
    },
  ];

  let idSeq = 2;
  let revenueCr = 4.2;
  for (let startYear = 2001; startYear <= 2024; startYear += 1) {
    const endTwo = String((startYear + 1) % 100).padStart(2, '0');
    const fy = `${startYear}-${endTwo}`;
    if (startYear === 2012) {
      continue;
    }
    revenueCr = Number((revenueCr * (startYear === 2020 ? 0.91 : 1.13)).toFixed(2));
    const profitCr = Number((revenueCr * (startYear === 2020 ? -0.04 : 0.085)).toFixed(2));
    const useLakhs = startYear % 2 === 0;
    filings.push({
      id: `L${String(idSeq++).padStart(4, '0')}`,
      form: 'Accounts',
      filed: `${startYear + 1}-10-28`,
      financial_year: fy,
      unit: useLakhs ? 'lakhs' : 'crores',
      revenue: useLakhs ? Number((revenueCr * 100).toFixed(1)) : revenueCr,
      profit: useLakhs ? Number((profitCr * 100).toFixed(1)) : profitCr,
    });
    filings.push({
      id: `L${String(idSeq++).padStart(4, '0')}`,
      form: 'Annual return',
      filed: `${startYear + 1}-11-25`,
      financial_year: fy,
      shareholders: 2 + Math.floor((startYear - 2001) / 4),
    });
  }

  // Pad to requested count with valid & occasional edge filings
  const extraForms = [
    'Share allotment',
    'Loan registered',
    'Loan repaid',
    'Auditor appointment',
    'Registered office change',
  ];
  while (filings.length < count) {
    const idx = filings.length;
    const year = 2002 + (idx % 23);
    const month = String(1 + (idx % 12)).padStart(2, '0');
    const day = String(1 + (idx % 27)).padStart(2, '0');
    const form = extraForms[idx % extraForms.length]!;
    const base: Record<string, unknown> = {
      id: `L${String(idSeq++).padStart(4, '0')}`,
      form,
      filed: idx % 31 === 0 ? `${day}/${month}/${year}` : `${year}-${month}-${day}`,
      financial_year: null,
    };
    if (form === 'Share allotment') {
      base.shares = 500 + (idx % 5) * 250;
      base.raised_inr = 250000 + (idx % 5) * 100000;
    } else if (form === 'Loan registered' || form === 'Loan repaid') {
      base.lender = `National Industrial Development Bank Branch #${idx % 12} — Corporate Credit Desk Very Long Name`;
      base.amount_inr = 5000000;
    }
    filings.push(base);
  }

  return JSON.stringify(
    {
      note: `Synthetic stress test with ${filings.length} filings and very long text strings.`,
      company: longCompany,
      filings,
    },
    null,
    2,
  );
}

export const EDGE_CASE_PRESETS: SamplePreset[] = [
  {
    id: 'empty-string',
    label: 'Empty input',
    description: 'Blank text payload',
    getPayload: () => '',
  },
  {
    id: 'empty-array',
    label: 'Empty filings list',
    description: 'Valid JSON object with zero filings',
    getPayload: () =>
      JSON.stringify(
        {
          company: 'Empty Records Pvt Ltd',
          filings: [],
        },
        null,
        2,
      ),
  },
  {
    id: 'syntax-error',
    label: 'Malformed JSON',
    description: 'Broken syntax with trailing comma / truncation',
    getPayload: () => '{ "company": "Broken Corp", "filings": [ { "id": "A1", ] }',
  },
  {
    id: 'wrong-schema',
    label: 'Wrong schema',
    description: 'Valid JSON missing the "filings" array',
    getPayload: () =>
      JSON.stringify(
        {
          companyName: 'Different Schema Ltd',
          records: [{ ref: 'X1', type: 'Balance Sheet' }],
        },
        null,
        2,
      ),
  },
  {
    id: 'long-stress',
    label: 'Very long (1,200 filings)',
    description: '24 years, long names, mixed units, unknown forms',
    getPayload: () => generateLongStressJson(1200),
  },
];
