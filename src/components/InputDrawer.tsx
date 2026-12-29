import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Upload, X } from 'lucide-react';
import { EDGE_CASE_PRESETS } from '../data/samplePresets';

interface InputDrawerProps {
  open: boolean;
  currentRaw: string;
  onClose: () => void;
  onApply: (rawText: string, isCustom: boolean) => void;
  onResetSample: () => void;
}

export function InputDrawer({
  open,
  currentRaw,
  onClose,
  onApply,
  onResetSample,
}: InputDrawerProps) {
  const [draft, setDraft] = useState(currentRaw);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(currentRaw);
      setUploadError(null);
    }
  }, [open, currentRaw]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('File is larger than 15 MB. Please try a smaller JSON export.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setDraft(content);
      onApply(content, true);
      onClose();
    };
    reader.onerror = () => {
      setUploadError('Could not read that file. Please try pasting the JSON directly.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="input-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="input-drawer-title" className="text-base font-bold text-[#0F172A]">
              Load or test filings JSON
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Processed locally in your browser — nothing is uploaded to a server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close input panel"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2D4A] hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload .json file
            </button>
            <button
              type="button"
              onClick={() => {
                onResetSample();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to Tarangini sample
            </button>
          </div>

          {uploadError ? (
            <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {uploadError}
            </p>
          ) : null}

          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Test edge cases in one click
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {EDGE_CASE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => {
                    const payload = preset.getPayload();
                    setDraft(payload);
                    onApply(payload, true);
                    onClose();
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="raw-filings-textarea"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Paste JSON payload
            </label>
            <textarea
              id="raw-filings-textarea"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
              rows={16}
              placeholder='{ "company": "...", "filings": [ ... ] }'
              className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-teal-600 focus:bg-white"
            />
            <p className="mt-1.5 text-[11px] text-slate-500 tabular">
              Length: {draft.length.toLocaleString('en-IN')} characters
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft, true);
              onClose();
            }}
            className="rounded-lg bg-[#0F2D4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173f66]"
          >
            Analyze JSON
          </button>
        </div>
      </div>
    </div>
  );
}
