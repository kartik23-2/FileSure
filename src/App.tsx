import { useEffect, useMemo, useState } from 'react';
import { analyzeFilings } from './lib/pipeline';
import { buildAdjustedFinancialView } from './lib/storyBuilder';
import type { DisplayUnit } from './lib/types';
import { CompanySnapshot } from './components/CompanySnapshot';
import { DataAuditSection } from './components/DataAuditSection';
import { EmptyOrErrorState } from './components/EmptyOrErrorState';
import { ExecutiveStory } from './components/ExecutiveStory';
import { FilingLedger } from './components/FilingLedger';
import { FinancialsSection } from './components/FinancialsSection';
import { Header } from './components/Header';
import { InputDrawer } from './components/InputDrawer';
import { TimelineSection } from './components/TimelineSection';

export function App() {
  const [defaultRaw, setDefaultRaw] = useState<string>('');
  const [rawInput, setRawInput] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasCustomInput, setHasCustomInput] = useState(false);

  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>('lakhs');
  const [assumeUnitCorrection, setAssumeUnitCorrection] = useState(false);
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerJumpNonce, setLedgerJumpNonce] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const url = `${import.meta.env.BASE_URL}filings.json`;
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} while loading filings.json`);
        return res.text();
      })
      .then((text) => {
        if (!active) return;
        setDefaultRaw(text);
        setRawInput(text);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to fetch filings.json');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const result = useMemo(() => {
    if (loading || loadError) return null;
    return analyzeFilings(rawInput);
  }, [rawInput, loading, loadError]);

  const adjustedView = useMemo(() => {
    if (!result || !result.ok) return null;
    return buildAdjustedFinancialView(result.story, displayUnit, assumeUnitCorrection);
  }, [result, displayUnit, assumeUnitCorrection]);

  const handleApplyInput = (text: string, isCustom: boolean) => {
    setRawInput(text);
    setHasCustomInput(isCustom);
    setAssumeUnitCorrection(false);
    setLedgerSearch('');
  };

  const handleResetSample = () => {
    setLoadError(null);
    setRawInput(defaultRaw);
    setHasCustomInput(false);
    setAssumeUnitCorrection(false);
    setLedgerSearch('');
  };

  const handleJumpToFiling = (id: string) => {
    setLedgerSearch(id);
    setLedgerJumpNonce((n) => n + 1);
    const el = document.getElementById('ledger');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      <Header
        hasCustomInput={hasCustomInput}
        onOpenInput={() => setDrawerOpen(true)}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:space-y-6 sm:px-6 sm:py-8 lg:px-8">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            Loading filings and building story…
          </div>
        ) : loadError ? (
          <EmptyOrErrorState
            kind="schema_error"
            title="Could not load sample filings.json"
            message="The default dataset could not be fetched. You can paste or upload a filings JSON file directly."
            details={loadError}
            onOpenInput={() => setDrawerOpen(true)}
            onResetSample={() => window.location.reload()}
          />
        ) : result && !result.ok ? (
          <EmptyOrErrorState
            kind={result.kind}
            title={result.title}
            message={result.message}
            details={result.details}
            onOpenInput={() => setDrawerOpen(true)}
            onResetSample={handleResetSample}
          />
        ) : result && result.ok && adjustedView ? (
          <>
            <ExecutiveStory
              story={result.story}
              view={adjustedView}
              hasCustomInput={hasCustomInput}
            />

            <FinancialsSection
              story={result.story}
              view={adjustedView}
              displayUnit={displayUnit}
              onChangeUnit={setDisplayUnit}
              assumeUnitCorrection={assumeUnitCorrection}
              onToggleUnitCorrection={setAssumeUnitCorrection}
            />

            <CompanySnapshot story={result.story} displayUnit={displayUnit} />

            <TimelineSection
              story={result.story}
              displayUnit={displayUnit}
              assumeUnitCorrection={assumeUnitCorrection}
              onJumpToFiling={handleJumpToFiling}
            />

            <DataAuditSection
              story={result.story}
              onJumpToFiling={handleJumpToFiling}
            />

            <FilingLedger
              story={result.story}
              displayUnit={displayUnit}
              searchQuery={ledgerSearch}
              onChangeSearch={setLedgerSearch}
              jumpNonce={ledgerJumpNonce}
            />
          </>
        ) : null}
      </main>

      <footer className="mt-8 border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            <strong className="font-semibold text-slate-700">FileSure · Company Story Demo.</strong>{' '}
            Sample figures are fictional and provided for evaluation.
          </p>
          <p>All parsing &amp; anomaly checks run client-side in your browser.</p>
        </div>
      </footer>

      <InputDrawer
        open={drawerOpen}
        currentRaw={rawInput}
        onClose={() => setDrawerOpen(false)}
        onApply={handleApplyInput}
        onResetSample={handleResetSample}
      />
    </div>
  );
}
