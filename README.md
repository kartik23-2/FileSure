# FileSure — A Company's Story

Turns raw Indian company filings (`filings.json`) into a clear, audit-safe, mobile-friendly story that a business owner understands in a minute — while letting CAs and lawyers inspect every underlying record, unit conversion, gap, and anomaly.

- **Live site:** https://kartik23-2.github.io/FileSure/
- **Repository:** https://github.com/kartik23-2/FileSure
- **Dataset:** Fictional sample record for **Tarangini Packaging Private Limited** (`filings.json`, 19 raw rows)

---

## What It Shows

1. **One-minute executive story** — Plain-English summary generated dynamically from the parsed dataset, 4 key KPI tiles, and a top alert strip pointing to data issues before anyone relies on headline numbers.
2. **Revenue, profit & net margin charts** — Toggle between **Revenue & Profit** bars and **Profit Margin %** line, switch display units (**₹ Lakhs** / **₹ Crores**), and compare FY 2023-24 **As reported** vs. **If unit = crores (unverified)**. Gaps stay blank (`connectNulls={false}`).
3. **Company snapshot** — Current board of directors with movement history, initial capital + share allotment details (with implied ₹/share price), shareholder counts, and loan/charge status.
4. **Year-by-year story timeline** — Chronologically sorted by parsed filing date (not raw JSON order), filterable (`All`, `Financials`, `Board & Equity`, `Loans`, `With issues`), with expandable source evidence per year and an explicit gap card for missing FY `2020-21`.
5. **Data audit report** — Every problem detected, grouped by severity (`High`, `Medium`, `Low`, `Info`), showing what the raw data says and how it was handled, with clickable filing ID chips that jump straight into the ledger.
6. **Paginated source filing ledger** — Searchable, status-filterable (`Active`, `Flagged`, `Superseded`, `Duplicate`, `Invalid`), responsive desktop table / mobile card view with expandable raw JSON peek per row (25 rows/page to handle 1,000+ filings smoothly).
7. **Empty, malformed & very-long input handling** — Click **Load JSON** in the header to paste or upload any `.json` file, or test one-click presets: `Empty input`, `Empty filings list`, `Malformed JSON`, `Wrong schema`, and `Very long (1,200 filings)`.

---

## Problems Found in `filings.json` & How Each Is Handled

| Severity | Issue | What We Found | How We Handled It |
| :--- | :--- | :--- | :--- |
| **High** | Suspected unit mislabel (`S1239`, FY 2023-24) | Labeled `lakhs` (`8.91` rev / `0.77` profit) — an implausible -98.6% crash then +12,522% rebound. Reading it as `crores` (`₹891.0 L` / `₹77.0 L`) gives smooth +39.7% then +26.2% growth with consistent margins (8.46% → 8.64% → 9.10%). | Never silently rewritten. Default view shows the raw reported value flagged clearly, with a one-click comparison toggle (`If FY 23-24 = crores`). |
| **High** | Impossible loan repayment date (`S1190` vs `S1102`) | Sample Bank loan of ₹1,20,00,000 registered on `20 Jan 2020` (`S1102`), yet `Loan repaid` (`S1190`) is dated `30 Jun 2019` — **204 days earlier** — even though its ID sits between Dec 2022 and Oct 2023 filings. | Raw date preserved; we do **not** guess a corrected year. Loan status is marked **Date conflict (unverified)**. |
| **Medium** | Missing financial year (`FY 2020-21`) | No `Accounts` or `Annual return` filing between FY `2019-20` and FY `2021-22`. | Rendered explicitly as a blank gap in charts and timeline — never interpolated or drawn as ₹0. |
| **Medium** | Revised Accounts (`S1171` vs `S1166`, FY 2021-22) | `S1171` (`"note": "Revised"`, filed `15 Dec 2022`) updates `S1166` (`27 Oct 2022`): revenue +₹10.0 L (`402.9 → 412.9 L`), profit -₹1.7 L (`31.5 → 29.8 L`). | `S1171` drives headline charts & KPIs; `S1166` stays visible as **Superseded** with exact deltas. |
| **Medium** | Exact duplicate filing (`S1081`, FY 2018-19) | Appears twice with identical FY, date (`29/10/2019` vs `2019-10-29`), revenue (`214.7 L`), and profit (`18.2 L`). | Deduplicated into 1 canonical ISO record to prevent double-counting; duplicate kept in the ledger. |
| **Medium** | Mixed monetary units | `S1014` uses `rupees`, `S1204` uses `crores`, others use `lakhs` (switching back in `2024-25`). | Normalized internally to ₹ Lakhs (`rupees ÷ 1,00,000`, `crores × 100`) with a live `₹ Lakhs` / `₹ Crores` switcher. |
| **Low** | Inconsistent date format (`S1081`) | `"29/10/2019"` (`DD/MM/YYYY`) instead of ISO `"2019-10-29"`. | Parsed strictly with calendar validation (never locale-dependent `new Date("29/10/2019")`) and formatted consistently without timezone drift. |
| **Info** | Missing Annual Returns (6 of 9 FYs) | Present only for `2016-17` (2 shareholders), `2017-18` (2), and `2022-23` (5). | Noted as a dataset completeness gap rather than assuming unchanged shareholder counts or claiming non-compliance. |
| **Info** | Context & ordering notes | Partial first year (`2016-17`, ~8.7 mo from `11 Jul 2016`); `S1129` (FY `2019-20`) filed late on `12 Jan 2021` after Dec 2020 board changes; `S1077` share allotment (implied ₹300/share) omits face value / premium split. | Contextualized inline; timeline sorts by parsed date with deterministic tie-breakers (`Incorporation` first, `Director left` before `Director joined`). |

---

## Architecture

Everything runs purely client-side (React + TypeScript + Vite + Tailwind CSS + Recharts), with the **data pipeline cleanly separated from UI components** so any single filing can be traced end-to-end and unit-tested independently:

```text
Raw JSON (bundled filings.json, paste, or file upload)
  └─▶ src/lib/parsers.ts      (strict ISO/DMY date, number, unit & FY parsing)
  └─▶ src/lib/pipeline.ts     (validation, exact dedup, revised/superseded resolution)
  └─▶ src/lib/anomalies.ts    (dynamic detectors — zero hardcoded IDs or years)
  └─▶ src/lib/storyBuilder.ts (adjusted view, YoY %, executive narrative & timeline)
  └─▶ src/components/*        (responsive React UI)
```

### Key Design Decisions
- **Audit-safe by default:** We never silently modify `S1239` or guess `2023-06-30` for `S1190`. Toggling `If FY 23-24 = crores` recomputes derived chart series and YoY deltas without mutating the underlying source object.
- **No hardcoded IDs:** Every anomaly detector operates generically across any uploaded or pasted JSON following the same shape.
- **Client-side & static hosting:** Zero backend, zero auth, deploys directly to GitHub Pages via `.github/workflows/deploy.yml`.

---

## Local Development & Tests

```bash
npm install
npm run dev      # local dev server
npm test         # runs Vitest suite (12 tests covering all anomalies + edge/stress cases)
npm run build    # strict TypeScript check + production Vite build
```

---

## Submission Checklist (`ai-chats/` & Video)

- **AI chat exports:** Place your **unedited** Markdown (`.md`) exports of every AI conversation used for this project in `ai-chats/` before submitting (do not commit rewritten summaries).
- **Walkthrough video:** Record a 5–10 min unscripted screen-share + camera walkthrough covering what you built, tracing one filing end-to-end, key decisions, how you steered the AI, a real mistake AI made, and how you fixed it.
