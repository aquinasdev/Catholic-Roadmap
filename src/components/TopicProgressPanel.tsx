import { TOPIC_STATUS_LABELS, type TopicStatus } from '../lib/progress.ts';
import { useProgress } from '../lib/useProgress.ts';
import ProgressControls from './ProgressControls.tsx';

export interface TopicProgressPanelProps {
  topicId: string;
  topicTitle: string;
}

const STATUS_ORDER: readonly TopicStatus[] = ['todo', 'reading', 'done'];

const STATUS_ACTIVE_STYLE: Record<TopicStatus, string> = {
  todo: 'border-stone-900 bg-stone-900 text-white',
  reading: 'border-amber-600 bg-amber-600 text-white',
  done: 'border-emerald-700 bg-emerald-700 text-white',
};

function formatUpdatedAt(iso: string): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export default function TopicProgressPanel({
  topicId,
  topicTitle,
}: TopicProgressPanelProps) {
  const { hydrated, getProgress, setStatus, setNotes } = useProgress();
  const progress = getProgress(topicId);
  const formattedTime = hydrated ? formatUpdatedAt(progress.updatedAt) : '';

  return (
    <section
      aria-labelledby="progresso-topico-heading"
      className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="progresso-topico-heading"
            className="text-sm font-semibold uppercase tracking-wide text-stone-700"
          >
            Progresso e notas pessoais
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Salvo localmente neste navegador.
            {formattedTime && ` Última atualização: ${formattedTime}.`}
          </p>
        </div>

        <ProgressControls compact />
      </div>

      <div
        className="grid grid-cols-3 gap-2 sm:max-w-md"
        role="group"
        aria-label={`Status de estudo para ${topicTitle}`}
      >
        {STATUS_ORDER.map((status) => {
          const active = progress.status === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setStatus(topicId, status)}
              aria-pressed={active}
              className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700 ${
                active
                  ? STATUS_ACTIVE_STYLE[status]
                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {TOPIC_STATUS_LABELS[status]}
            </button>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor={`notes-${topicId}`}
          className="block text-xs font-medium text-stone-700"
        >
          Anotações de estudo
        </label>
        <textarea
          id={`notes-${topicId}`}
          rows={4}
          value={progress.notes}
          onChange={(event) => setNotes(topicId, event.target.value)}
          placeholder="Registre sínteses, dúvidas para aprofundar ou referências que você consultou…"
          className="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3.5 py-2.5 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-stone-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-stone-900/10"
        />
      </div>
    </section>
  );
}
