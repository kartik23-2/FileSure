import { AlertTriangle, FileJson2, FileQuestion, RotateCcw } from 'lucide-react';

interface EmptyOrErrorStateProps {
  kind: 'empty' | 'syntax_error' | 'schema_error';
  title: string;
  message: string;
  details?: string;
  onOpenInput: () => void;
  onResetSample: () => void;
}

export function EmptyOrErrorState({
  kind,
  title,
  message,
  details,
  onOpenInput,
  onResetSample,
}: EmptyOrErrorStateProps) {
  const Icon = kind === 'empty' ? FileQuestion : AlertTriangle;
  const tone =
    kind === 'empty'
      ? 'border-slate-300 bg-white text-slate-800'
      : 'border-rose-200 bg-rose-50/40 text-rose-950';
  const iconTone =
    kind === 'empty'
      ? 'bg-slate-100 text-slate-600'
      : 'bg-rose-100 text-rose-700';

  return (
    <section className={`mx-auto max-w-2xl rounded-2xl border border-dashed p-8 text-center sm:p-10 ${tone}`}>
      <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-xl ${iconTone}`}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-bold tracking-tight">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">{message}</p>
      {details ? (
        <pre className="wrap-anywhere mx-auto mt-4 max-w-lg overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 text-left font-mono text-xs text-slate-700">
          {details}
        </pre>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onResetSample}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2D4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173f66]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Load Tarangini sample
        </button>
        <button
          type="button"
          onClick={onOpenInput}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F2D4A] hover:bg-slate-50"
        >
          <FileJson2 className="h-3.5 w-3.5" aria-hidden="true" />
          Edit or upload JSON
        </button>
      </div>
    </section>
  );
}
