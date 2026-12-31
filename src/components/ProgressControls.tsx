import { useRef, useState, type ChangeEvent } from 'react';
import { useProgress } from '../lib/useProgress.ts';

export interface ProgressControlsProps {
  topicIds?: string[];
  compact?: boolean;
}

interface FeedbackState {
  kind: 'success' | 'error';
  message: string;
}

export default function ProgressControls({
  topicIds = [],
  compact = false,
}: ProgressControlsProps) {
  const { hydrated, getProgress, exportJson, importJson } = useProgress();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const totalTopics = topicIds.length;
  let doneCount = 0;
  let readingCount = 0;

  if (hydrated && totalTopics > 0) {
    for (const id of topicIds) {
      const status = getProgress(id).status;
      if (status === 'done') {
        doneCount += 1;
      } else if (status === 'reading') {
        readingCount += 1;
      }
    }
  }

  const completionPercent =
    totalTopics > 0 ? Math.round((doneCount / totalTopics) * 100) : 0;

  const handleExport = () => {
    exportJson();
    setFeedback({
      kind: 'success',
      message: 'Progresso exportado em JSON.',
    });
  };

  const handleTriggerImport = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    try {
      const rawText = await file.text();
      const result = importJson(rawText, 'replace');
      if (!result.ok) {
        setFeedback({ kind: 'error', message: result.error });
        return;
      }

      const label =
        result.importedCount === 1
          ? '1 tópico importado com sucesso.'
          : `${result.importedCount} tópicos importados com sucesso.`;
      setFeedback({ kind: 'success', message: label });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Não foi possível ler o arquivo selecionado.',
      });
    }
  };

  return (
    <div
      className={
        compact
          ? 'flex flex-col gap-2'
          : 'flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between'
      }
    >
      {!compact && totalTopics > 0 && (
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
            <span className="font-semibold text-stone-900">
              Seu progresso local
            </span>
            <span className="text-stone-600">
              <strong className="font-semibold text-emerald-700">
                {doneCount}
              </strong>{' '}
              de {totalTopics} concluídos ({completionPercent}%)
            </span>
            {readingCount > 0 && (
              <span className="text-amber-700">
                {readingCount}{' '}
                {readingCount === 1 ? 'estudando' : 'em estudo'}
              </span>
            )}
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-stone-100"
            role="progressbar"
            aria-valuenow={completionPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Percentual de tópicos concluídos"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </div>
      )}

      {!compact && totalTopics === 0 && (
        <p className="text-sm text-stone-600">
          Seu progresso e notas ficam salvos apenas neste navegador (
          <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-700">
            localStorage
          </code>
          ).
        </p>
      )}

      <div className="flex flex-col gap-2 sm:items-end">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-800 shadow-xs transition hover:border-stone-400 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700"
          >
            Exportar JSON
          </button>
          <button
            type="button"
            onClick={handleTriggerImport}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-stone-900 bg-stone-900 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
          >
            Importar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Selecionar arquivo JSON de progresso"
          />
        </div>

        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className={
              feedback.kind === 'error'
                ? 'rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs text-red-800'
                : 'rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800'
            }
          >
            {feedback.message}
          </p>
        )}
      </div>
    </div>
  );
}
