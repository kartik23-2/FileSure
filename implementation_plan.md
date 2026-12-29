# Implementation Plan — FileSure Take-Home: "A Company's Story"

> **Repository Linked:** `c:\Users\karti\OneDrive\Desktop\intern\FileSure` is now initialized and tracking [`origin/main`](https://github.com/kartik23-2/FileSure) (`PUBLIC`, commit `e4b2c90`). Existing [filings.json](file:///c:/Users/karti/OneDrive/Desktop/intern/FileSure/filings.json) matches the official download byte-for-byte (`SHA-256: BA2E47F2…DADFF1C`).

---

## 1. Requirement & Rubric Coverage Matrix

| Task Requirement / Rubric Criterion | Weight | How This Plan Covers It |
| :--- | :---: | :--- |
| **Tell a company's story in a minute** (business owner understands on first visit, no instructions) | Presentation (15%) | Narrative-first executive header: plain-English summary, 4 key KPI tiles, milestone callouts, and clear disclaimer that data is made up. |
| **Show what happened year by year** | Functionality (20%) | Interactive FY-grouped chronological timeline covering incorporation, accounts, annual returns, share allotment, loan events, director changes, and the missing FY gap — sorted by parsed date, never raw filing order. |
| **Show how revenue and profit changed** | Functionality (20%) | Responsive charts (Revenue & Profit bars + Net Margin view + YoY table), Indian number formatting (`en-IN`), unit switcher (`₹ Lakhs` / `₹ Crores`), loss highlighting, and explicit toggle for the FY 2023-24 unit anomaly. |
| **Find hidden data problems & explain how you handled them** | Functionality (20%) | Dedicated **Data Quality & Audit Report** section + inline badges on affected years/rows. Every issue shows *Severity*, *What we found*, *How we handled it*, and *Raw vs. Used value* — nothing silently mutated or deleted. |
| **Work as well on a phone as on a laptop** | Design (10%) | Mobile-first responsive design verified at 360px, 390px, 768px, and 1280px+; zero horizontal overflow; card layout on mobile vs. ledger table on desktop; touch-friendly controls and readable mobile charts. |
| **Handle empty, wrong, or very long input** | Functionality + Architecture | Built-in **"Load / Inspect JSON"** panel (paste text, upload `.json`, or pick one-click stress presets) wired to the *exact same* pipeline, with dedicated states for empty, malformed JSON, invalid schema, unknown fields/units, and 1,000+ filings (pagination/windowing + text wrapping). |
| **System Architecture** (clean, traceable, easy to modify live) | Architecture (20%) | Pure TypeScript pipeline (`parse → validate → normalize & detect → build story model`) strictly separated from React UI, plus Vitest unit tests. Easy to trace one filing end-to-end during the video and live round. |
| **Design** (ready for `filesure.in` tomorrow — CAs, lawyers, owners) | Design (10%) | Trustworthy editorial registry aesthetic: crisp slate/warm-white canvas, deep ink typography, restrained navy/teal accents, semantic status tones, `tabular-nums`, accessible WCAG AA contrast, `prefers-reduced-motion`. |
| **AI Steering** (clear prompts, verification, unedited chats) | AI Steering (35%) | Transparent workflow keeping genuine, unedited Markdown chat exports inside `ai-chats/`, verifying every numeric calculation against raw JSON, and documenting concrete AI catches/corrections in README & video prep notes. |
| **Free public live host** (no sign-in required) | Deliverable | Automated GitHub Pages deployment via GitHub Actions (`.github/workflows/deploy.yml`) with zero extra accounts, plus optional Vercel fallback. |
| **Required submission artifacts** | Mandatory Gate | Public repo + live URL + `ai-chats/*.md` (verified unedited) + 5–10 min unscripted video + submission on `careers.filesure.in/project/send` before **Friday, 1 Jan, 11:59 pm IST**. |

---

## 2. Forensic Audit of `filings.json` (Every Hidden Problem Found)

Company: **Tarangini Packaging Private Limited** (19 raw records, fictional sample data). Every calculation below was verified directly against the JSON.

### Financial Trajectory (normalized to `₹ Lakhs`)

| FY | Filing ID(s) | Raw Unit | Revenue (Raw → Normalized) | Profit (Raw → Normalized) | Net Margin | YoY Rev Change | Status / Flag |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| 2016-17 | `S1014` | `rupees` | `1840000` → **₹18.40 L** | `-310000` → **-₹3.10 L** | -16.85% | — | Partial year (~8.7 mo, inc. 11 Jul 2016); mixed unit (`rupees`) |
| 2017-18 | `S1042` | `lakhs` | `96.4` → **₹96.40 L** | `4.1` → **₹4.10 L** | 4.25% | +423.9%* | First full FY |
| 2018-19 | `S1081` (×2) | `lakhs` | `214.7` → **₹214.70 L** | `18.2` → **₹18.20 L** | 8.48% | +122.7% | Duplicate ID + `DD/MM/YYYY` date format (`29/10/2019`) |
| 2019-20 | `S1129` | `lakhs` | `198.3` → **₹198.30 L** | `-22.6` → **-₹22.60 L** | -11.40% | -7.6% | Loss year; filed late (`2021-01-12`, after Dec 2020 board filings) |
| **2020-21** | *(none)* | — | **Missing** | **Missing** | — | — | **Missing full financial year** (no Accounts or Annual return) |
| 2021-22 | `S1166`, `S1171` | `lakhs` | `402.9` → **`412.9` (₹412.90 L)** | `31.5` → **`29.8` (₹29.80 L)** | 7.22% | +108.2% (2-yr) | **Revised filing** (`S1171` supersedes `S1166`: rev +₹10.0 L, profit -₹1.7 L) |
| 2022-23 | `S1204` | `crores` | `6.38` → **₹638.00 L** | `0.54` → **₹54.00 L** | 8.46% | +54.5% | Mixed unit (switched to `crores`) |
| **2023-24** | `S1239` | `lakhs` ⚠️ | `8.91` → **₹8.91 L** *(if Cr: ₹891.00 L)* | `0.77` → **₹0.77 L** *(if Cr: ₹77.00 L)* | 8.64% | -98.6% *(if Cr: +39.7%)* | **Suspected unit mislabel (100× outlier)** |
| 2024-25 | `S1266` | `lakhs` | `1124.6` → **₹1,124.60 L** | `102.3` → **₹102.30 L** | 9.10% | +12,521.8% *(if Cr: +26.2%)* | Switched back to `lakhs`; 61.1× FY 2016-17 revenue |

### Complete Catalog of Issues & How the App Handles Each

| # | Severity | Issue | Evidence in `filings.json` | Handling Policy (Audit-Safe, Never Silent) |
| :---: | :---: | :--- | :--- | :--- |
| 1 | **High** | **Suspected unit mislabel (100× drop & rebound)** | `S1239` (FY 2023-24) reports `unit: "lakhs"`, revenue `8.91`, profit `0.77` — implying a -98.6% crash then +12,521.8% rebound. Read as `"crores"` (₹891.0 L / ₹77.0 L), revenue grows smoothly (+39.7% → +26.2%) with consistent margins (8.46% → 8.64% → 9.10%). | **Never silently rewrite.** Default view preserves reported figure with a clear visual flag & broken/dashed warning marker. Offer a prominent **"As reported" vs "If FY 2023-24 = crores (unverified)"** toggle so owners see the likely reality while CAs see exact source numbers. |
| 2 | **High** | **Impossible loan repayment date** | `S1190` (`Loan repaid`, Sample Bank, ₹1.20 Cr) is dated `2019-06-30` — **204 days before** `S1102` (`Loan registered`, Sample Bank, ₹1.20 Cr) on `2020-01-20`. Yet ID `S1190` sits sequentially between `S1171` (Dec 2022) and `S1204` (Oct 2023), hinting at a likely mis-entered year (unverified). | Keep raw date `2019-06-30`; do **not** guess or rewrite it to `2023-06-30`. Mark loan status as **"Unverified — repayment date precedes registration"**, show the exact 204-day conflict, and link `S1102` ↔ `S1190` clearly in both the timeline and Loan summary card. |
| 3 | **Medium** | **Missing financial year (FY 2020-21)** | Zero `Accounts` or `Annual return` filings between FY `2019-20` and FY `2021-22`. | Render an explicit **"No filing in dataset"** gap card in the timeline and a break (`connectNulls={false}`) in charts — never interpolate or plot ₹0. Show the 2-year change label from `2019-20` to `2021-22` accurately. |
| 4 | **Medium** | **Revised Accounts filing** | FY `2021-22` has two distinct IDs: `S1166` (filed `2022-10-27`, ₹402.9 L / ₹31.5 L) and `S1171` (filed `2022-12-15`, `"note": "Revised"`, ₹412.9 L / ₹29.8 L). | Use `S1171` (Revised) for charts, KPIs, and growth math. Keep `S1166` visible with a **Superseded** badge and exact delta (`Rev +₹10.0 L, Profit -₹1.7 L`) in the FY detail, Audit Report, and Filing Ledger. |
| 5 | **Medium** | **Exact duplicate filing** | `S1081` appears twice for FY `2018-19` with identical form, date (`29/10/2019` vs `2019-10-29`), revenue (`214.7`), and profit (`18.2`). | Deduplicate to 1 canonical record (using ISO `2019-10-29`) so charts/counts aren't double-counted. Log the merged duplicate explicitly in the Audit Report and raw ledger (collapsible). |
| 6 | **Medium** | **Mixed monetary units** | `S1014` uses `rupees`, `S1204` uses `crores`, all other `Accounts` filings use `lakhs` (switching back and forth). | Normalize deterministically to `₹ Lakhs` internally via a shared unit map (`rupees / 1e5`, `lakhs * 1`, `crores * 100`). Let users toggle display between `₹ Lakhs` and `₹ Crores` while keeping original reported unit visible on hover/detail. |
| 7 | **Low** | **Inconsistent date format** | `S1081` uses `"29/10/2019"` (`DD/MM/YYYY`) instead of ISO `"2019-10-29"`. | Strict regex parser supporting `YYYY-MM-DD` and `DD/MM/YYYY` (avoiding browser-dependent `new Date("29/10/2019")` → `Invalid Date` bugs), plus calendar validity check (reject e.g. `31/02/2020`). Format cleanly as `29 Oct 2019`. |
| 8 | **Info** | **Missing Annual Returns (6 of 9 FYs)** | `Annual return` present only for `2016-17` (2 shareholders), `2017-18` (2), and `2022-23` (5). Absent for `2018-19`, `2019-20`, `2020-21`, `2021-22`, `2023-24`, `2024-25`. | Note calmly as a dataset completeness observation (without claiming statutory non-compliance for a fictional dataset). Explain why the jump from 2 → 5 shareholders isn't pinpointable to a single year. |
| 9 | **Info** | **Context & ordering nuances** | (a) `S1129` (FY 2019-20) filed `2021-01-12` — later than typical Oct filing window and after higher-ID Dec 2020 board filings (`S1130`/`S1131`). (b) FY `2016-17` is a partial year (~8.7 months). (c) `S1077` allotment: 15,000 shares for ₹45 L (implied ₹300/share; face value & premium split unknown). (d) `2020-12-02` has both `Director left` (Arvind Rao) and `Director joined` (Farah Khan). | Sort chronologically by parsed date with deterministic tie-breakers (`Incorporation` first, `Director left` before `Director joined`, then ID). Add concise contextual notes on partial first year, filing timing, and unstated face value. |

> Note: Every detector runs dynamically on **any** uploaded/pasted JSON — nothing is hardcoded to `S1081`, `S1190`, `S1239`, or `2020-21`.

---

## 3. Technical Stack & Architecture

**Stack (kept lean for a 3-hour scope & easy live-round edits):**
- **Vite + React 19 + TypeScript** — fast static build, zero backend required, ideal for free static hosting.
- **Tailwind CSS** (v4) + custom design tokens (`src/index.css`) — responsive precision, clean typography, consistent spacing.
- **Recharts** — responsive combo/bar/line charts with `connectNulls={false}` gaps, negative values, custom rich tooltips, and reference annotations.
- **Lucide React** — crisp monochrome outline icons (minimal, restrained).
- **Vitest** — unit tests for the entire data pipeline and anomaly detectors.
- **Fonts**: `Plus Jakarta Sans` (or `Inter`) for UI/prose + `IBM Plex Mono` for filing IDs, ISO dates, and raw audit diffs.

### Pipeline Flow

```mermaid
flowchart LR
  A["Raw JSON Input\n(bundled filings.json,\npaste, or file upload)"] --> B["parseFilingsInput()\nJSON syntax, root shape,\nstrict date & number parsing"]
  B --> C["normalizeAndResolve()\nUnit conversion (rupees/lakhs/crores),\ndedup identical ID+payload,\nmark Revised vs Superseded"]
  C --> D["detectAnomalies()\nOutlier unit check, loan date conflicts,\nmissing FYs, missing Annual Returns,\nunknown forms, malformed rows"]
  D --> E["buildCompanyStory()\nKPIs, executive summary text,\nFY timeline, chart series,\ndirectors/capital/loan snapshots"]
  E --> F["Responsive React UI\nStory, Charts, Timeline,\nAudit Report, Ledger, Input Drawer"]
```

### Planned Project Structure

```text
FileSure/
├── .github/workflows/deploy.yml   # GitHub Pages CI/CD (builds & deploys public site)
├── public/
│   └── filings.json               # Bundled sample (copied/synced from root filings.json)
├── filings.json                   # Original untouched source file
├── ai-chats/                      # Unedited Markdown (.md) AI chat exports (mandatory!)
├── src/
│   ├── data/
│   │   └── samplePresets.ts       # Quick test presets: Default, Empty, Malformed, Huge (1,000+)
│   ├── lib/
│   │   ├── types.ts               # Strict domain types for raw, normalized, anomalies & story
│   │   ├── parsers.ts             # Date parser (ISO + DD/MM/YYYY + validity), number & unit helpers
│   │   ├── formatters.ts          # en-IN currency, Lakhs/Crores converter, human dates, safe % math
│   │   ├── pipeline.ts            # Main parse → deduplicate → supersede → detect → story orchestrator
│   │   ├── anomalies.ts           # Modular detectors (unit outlier, loan conflict, FY gaps, etc.)
│   │   ├── storyBuilder.ts        # Plain-English narrative & headline KPI generator (no hardcoded IDs)
│   │   └── __tests__/
│   │       └── pipeline.test.ts   # Exhaustive tests for all 9 anomalies + edge/stress cases
│   ├── components/
│   │   ├── Header.tsx             # Wordmark, company identity, sample disclaimer, Input JSON trigger
│   │   ├── ExecutiveStory.tsx     # 1-minute summary paragraph + 4 KPI cards + quick anomaly banner
│   │   ├── FinancialsSection.tsx  # Rev/Profit bar chart, Margin toggle, unit & FY23-24 assumption toggle
│   │   ├── TimelineSection.tsx    # Year-by-year story cards (expandable raw evidence + gap indicators)
│   │   ├── CompanySnapshot.tsx    # Directors timeline, Equity/Allotment summary, Loan status card
│   │   ├── DataAuditSection.tsx   # Grouped issues (High / Medium / Low / Info) with Raw vs Used diff
│   │   ├── FilingLedger.tsx       # Searchable, filterable, paginated table (desktop) / cards (mobile)
│   │   ├── InputDrawer.tsx        # Paste/upload custom JSON, reset to sample, presets, live validation errors
│   │   └── EmptyOrErrorState.tsx  # Friendly states for empty input, bad JSON, missing schema, 0 accounts
│   ├── App.tsx                    # Top-level state (rawInput, unit, assumeS1239Crores, selectedTab/filter)
│   ├── index.css                  # Design tokens, typography, print/accessibility rules
│   └── main.tsx
├── README.md                      # Clear overview, architecture, data findings, assumptions, AI usage notes
└── package.json
```

---

## 4. UI / UX & Visual Design Direction

**Target audience:** First-time visitor — CA, corporate lawyer, or Indian business owner reading this on `filesure.in`.

1. **Aesthetic & Palette**
   - Light, calm editorial canvas (`#F7F8FA` background, `#FFFFFF` elevated flat surfaces, `#E2E8F0` hairline borders).
   - Ink primary text (`#0F172A`), muted slate secondary (`#475569`).
   - Primary brand accent: Deep Registry Navy (`#0F2D4A`) paired with calm Teal/Emerald (`#0D9488` / `#059669`) for positive metrics & active states.
   - Semantic status colors (used sparingly, high contrast): Loss/Conflict Crimson (`#BE123C` / `#FFE4E6`), Warning/Suspect Amber (`#B45309` / `#FEF3C7`), Info/Superseded Slate-Blue (`#334155` / `#F1F5F9`).
   - Strict `font-variant-numeric: tabular-nums` on every financial number, percentage, and date column.
   - Zero flashy gradients, zero neon, zero fake login chrome, zero clutter.

2. **Page Reading Order ("Understand in 60 seconds, verify in 5 minutes")**
   1. **Compact Sticky Header**: FileSure-inspired clean badge (`Company Story · Demo Record`), company name on scroll, subtle `Load JSON` button to test custom/edge inputs without cluttering the story.
   2. **Hero / 1-Minute Executive Story**:
      - Company name (`Tarangini Packaging Private Limited`), active span (`2016 – 2025`), filing count (`18 unique filings from 19 rows`), subtle pill: *Sample fictional data*.
      - 3–4 sentence plain-English narrative dynamically generated from the parsed data (e.g., *"Incorporated in Jul 2016 with ₹1 L capital… grew steadily from ₹18.4 L to ₹11.25 Cr… hit a loss in FY 2019-20… 2 major data anomalies flagged before relying on FY 2023-24 and loan closure status."*).
      - **4 Scannable KPI Tiles**: Latest Revenue (`₹1,124.6 L` / `₹11.25 Cr`), Latest Profit & Margin (`₹102.3 L · 9.1%`), Board & Capital (`2 directors · ₹46 L tracked equity`), Data Health (`2 high-priority alerts · 1 missing FY`).
      - Clean horizontal alert strip summarizing the top flagged issues with a smooth jump link to **Data Quality & Audit**.
   3. **Financial Performance (Revenue, Profit & Margin)**:
      - Clean segmented controls: **Metric** (`Revenue & Profit` | `Profit Margin %`) · **Unit** (`₹ Lakhs` | `₹ Crores`) · **FY 2023-24** (`As reported` | `If unit = crores*`).
      - Clear amber callout when `FY 2023-24` is rendered as reported, explaining why the bar looks tiny and letting users flip instantly to compare the smooth hypothesis curve.
      - Responsive chart (`height: 300px` mobile / `360px` desktop) with `connectNulls={false}` so FY 2020-21 displays honestly as a gap, distinct crimson bars for losses (`FY 2016-17`, `FY 2019-20`), dashed/striped emphasis on suspect `FY 2023-24`, and rich hover/tap tooltip showing filing ID, raw value + unit, normalized value, YoY %, and notes.
      - Compact YoY Breakdown strip/table directly below (collapsible on tiny screens or neatly stacked cards on mobile).
   4. **Snapshot Strip (3 balanced cards on desktop, stacked on mobile)**:
      - **Board of Directors**: Current directors (`Meera Joshi`, `Farah Khan`) + change history (`Arvind Rao` exited `2 Dec 2020`, `Farah Khan` joined same day).
      - **Equity & Shareholders**: Initial capital `₹1.0 L` (`S1001`) + allotment `₹45.0 L` for 15,000 shares (`S1077`, implied ₹300/share) + shareholders `2 → 5` (last reported FY `2022-23`, gap noted).
      - **Debt / Charges**: `Sample Bank` — `₹1.20 Cr` registered `20 Jan 2020` (`S1102`); **Conflict badge**: repayment `S1190` dated `30 Jun 2019` (204 days earlier) — status *Unverified*.
   5. **Year-by-Year Story Timeline**:
      - Filter pills (`All` | `Financials` | `Board & Equity` | `Loans` | `Issues only`).
      - Grouped cleanly by Financial Year (`2016-17` through `2024-25`, newest-first or oldest-first toggle — default **oldest-first** so it reads like a *story*!).
      - Each FY block gives a one-line headline, plain-English bullets for every event, inline badges (`Revised`, `Duplicate merged`, `Unit converted`, `Missing FY`, `Date conflict`), and an expandable **"View source filings"** toggle showing raw IDs & values.
   6. **Data Quality & How We Handled It**:
      - Clear table/card view grouped by severity (`High Priority`, `Cleaned / Resolved`, `Completeness Notes`).
      - For every issue: plain-English explanation + **Source value** vs **How we display it** + clickable jump to the filing.
      - Explicit editorial promise: *"We never silently alter or hide official filings. Duplicate and superseded records remain inspectable below."*
   7. **Inspect All Filings (Raw Ledger)**:
      - Search by ID/form/director/lender/FY, filter by status (`All`, `Canonical`, `Superseded`, `Duplicate`, `Flagged`), **pagination (25 rows/page)** so even 5,000+ filings render instantaneously with zero lag.
      - Desktop table → Mobile stacked cards automatically.
   8. **Input Handling ("Empty, Wrong, or Very Long")**:
      - Accessible via `Load / Test JSON` button in header (plus empty-state actions if opened with invalid state).
      - Supports: **File upload (`.json`)**, **Paste JSON textarea**, **Reset to Tarangini sample**, and **One-click edge-case presets** (`Empty`, `Malformed JSON`, `Schema mismatch`, `Long input: 1,200 filings + long names`).
      - Defensive layout rules: `overflow-wrap: anywhere` / `line-clamp` for huge company/director/lender strings, strict number/date sanity guards, `Infinity`/`NaN` prevention, safe display of unknown `form` types, and chunked pagination on ledger & timeline for very long datasets!
      - Bonus: Show **summary-first virtualization/pagination** when a dataset has > 25 financial years or > 200 filings so the browser stays buttery smooth.

---

## 5. Implementation Steps (With Granular Commits)

1. **Scaffold project & tooling** (`package.json`, Vite, React, TS, Tailwind CSS, Recharts, Lucide, Vitest; sync `public/filings.json`; set `base` for GitHub Pages via env or `/FileSure/`). Verify `npm run build`.
2. **Build pure data pipeline (`src/lib/`)**:
   - `types.ts` — domain models
   - `parsers.ts` — strict JSON validation, ISO & `DD/MM/YYYY` calendar-validated date parser, unit normalizer
   - `formatters.ts` — `en-IN` currency, Lakhs/Crores formatting, percentage/date helpers
   - `anomalies.ts` — dynamic detectors for all 9 issue classes + unknown forms/bad rows
   - `storyBuilder.ts` — narrative generator, KPIs, FY grouping, director/equity/loan extractors
   - `pipeline.ts` — unified entry point returning typed discriminated union (`ok` | `empty` | `error`)
3. **Write & run Vitest suite (`src/lib/__tests__/pipeline.test.ts`)**:
   - Assert exact parsed values, counts, and flags on real `filings.json`
   - Test empty string, `[]`, `{}` , broken JSON syntax, missing fields, invalid dates (`31/02/2020`), unknown units, negative/zero revenue (division-by-zero margin safety), multiple revisions, duplicate conflict (same ID, *different* payload!), unknown form types, and a **1,500-record long-input benchmark** with extra-long names.
4. **Build responsive UI components (`src/components/`)**:
   - Design tokens (`index.css`), `Header`, `ExecutiveStory`, `FinancialsSection`, `CompanySnapshot`, `TimelineSection`, `DataAuditSection`, `FilingLedger`, `InputDrawer`, `EmptyOrErrorState`, and `App.tsx`.
5. **Visual, Responsive & Edge-Case Verification**:
   - Run `npm run build` + `npm run test` + TypeScript check (`tsc --noEmit`).
   - Run local dev/preview server and inspect via browser subagent at desktop (`1280×800`) and mobile (`390×844`) viewports: check first-load clarity, zero console errors, no horizontal overflow, toggles (`Lakhs`/`Crores`, `As reported`/`If Cr`, `Margin %`, Timeline filters), drawer edge cases (empty, invalid JSON, 1,200-row preset).
6. **Deploy publicly & verify live URL**:
   - Add `.github/workflows/deploy.yml` for GitHub Pages, push all granular commits to `kartik23-2/FileSure`, enable GitHub Pages via `gh api` (GitHub Actions source), confirm workflow succeeds, and verify the live public URL opens cleanly without sign-in.
7. **Documentation & Submission Readiness**:
   - Write a crisp `README.md` (what it does, live link, architecture diagram, every anomaly found & how handled, key decisions & alternatives rejected, local run/test commands, how to handle `ai-chats/`).
   - Provide clear instructions to export this **unedited** AI conversation as Markdown into `ai-chats/` (we will *not* fabricate or rewrite chat logs — prompt explicitly forbids AI-written transcripts!).
   - Share short bullet talking points (not a script!) covering the 6 video prompts so you can record naturally in your own words.

---

## 6. Verification Checklist Before Finishing

- [ ] `npx tsc --noEmit` passes with 0 errors
- [ ] `npm test` passes (all unit + anomaly + edge-case tests green)
- [ ] `npm run build` succeeds cleanly (including subpath base check for GitHub Pages)
- [ ] Zero console errors or React hydration/key warnings on load & across every toggle
- [ ] Desktop (1280px+) and Mobile (390px) verified — zero horizontal overflow, clean spacing, readable chart labels
- [ ] Empty, malformed JSON, wrong schema, and 1,200+ record presets all render gracefully
- [ ] Live GitHub Pages URL verified publicly (HTTP 200, loads full UI without sign-in)
- [ ] `ai-chats/` folder reminder & export check completed by user before submission
- [ ] Unscripted 5–10 min video recorded by user & submitted on `careers.filesure.in/project/send` before **Fri 1 Jan, 11:59 pm IST**

---

## 7. Open Decisions for You (Defaults Suggested)

1. **Hosting:** **GitHub Pages (Recommended)** via GitHub Actions directly from `kartik23-2/FileSure` (`https://kartik23-2.github.io/FileSure/`) — zero extra login needed since `gh` CLI is already authenticated. Alternative: Vercel/Netlify if you prefer connecting a root domain.
2. **Default unit display:** **₹ Lakhs (Recommended)** to match 7 of 8 `Accounts` rows, with a one-click `₹ Crores` toggle right above the chart.
3. **Default FY 2023-24 (`S1239`) view:** **As reported (`₹8.91 L`), clearly flagged (Recommended)** so we never hide or alter source data, with a prominent one-click toggle to compare *"If unit = crores (`₹8.91 Cr`)"* and explain the 100× anomaly right on the chart.
4. **Git commit cadence:** I'll make clean, granular Conventional Commits per module/feature (without bundling everything into one giant commit) and push to `origin/main`.
