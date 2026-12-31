import { useMemo, useState } from 'react';
import type { CurriculumTopic, CurriculumTrail } from '../lib/curriculum.ts';
import { TOPIC_STATUS_LABELS, type TopicStatus } from '../lib/progress.ts';
import { useProgress } from '../lib/useProgress.ts';

export interface TrailListMobileProps {
  topics: CurriculumTopic[];
  trails?: CurriculumTrail[];
}

type StatusFilter = 'all' | TopicStatus;

const STATUS_ORDER: readonly TopicStatus[] = ['todo', 'reading', 'done'];

const REVIEW_STATUS_LABELS: Record<CurriculumTopic['reviewStatus'], string> = {
  draft: 'Rascunho',
  'in-review': 'Em revisão',
  approved: 'Aprovado',
  'needs-revision': 'Revisar',
};

const STATUS_BUTTON_ACTIVE: Record<TopicStatus, string> = {
  todo: 'border-stone-900 bg-stone-900 text-white',
  reading: 'border-amber-600 bg-amber-600 text-white',
  done: 'border-emerald-700 bg-emerald-700 text-white',
};

export default function TrailListMobile({
  topics,
  trails = [],
}: TrailListMobileProps) {
  const { getProgress, setStatus } = useProgress();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedTrailId, setSelectedTrailId] = useState<string>('all');

  const topicsById = useMemo(() => {
    const map = new Map<string, CurriculumTopic>();
    for (const topic of topics) {
      map.set(topic.id, topic);
    }
    return map;
  }, [topics]);

  const levelGroups = useMemo(() => {
    const byLevel = new Map<number, CurriculumTopic[]>();

    for (const topic of topics) {
      if (selectedTrailId !== 'all' && topic.trailId !== selectedTrailId) {
        continue;
      }
      if (statusFilter !== 'all' && getProgress(topic.id).status !== statusFilter) {
        continue;
      }

      const list = byLevel.get(topic.level) ?? [];
      list.push(topic);
      byLevel.set(topic.level, list);
    }

    return Array.from(byLevel.entries()).sort((a, b) => a[0] - b[0]);
  }, [topics, selectedTrailId, statusFilter, getProgress]);

  if (topics.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-5 py-12 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
          Trilha por nível topológico
        </p>
        <h2 className="mt-2 text-lg font-semibold text-stone-900">
          Nenhum tópico validado em <code className="text-sm">content/topics/</code>
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Adicione arquivos Markdown validados para visualizar a lista ordenada
          por pré-requisitos em telas móveis.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-3.5 shadow-xs">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filtrar tópicos por status"
        >
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
              statusFilter === 'all'
                ? 'bg-stone-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Todos
          </button>
          {STATUS_ORDER.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === status
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {TOPIC_STATUS_LABELS[status]}
            </button>
          ))}
        </div>

        {trails.length > 1 && (
          <div
            className="flex flex-wrap gap-1.5 border-t border-stone-100 pt-3"
            role="group"
            aria-label="Filtrar tópicos por trilha"
          >
            <button
              type="button"
              onClick={() => setSelectedTrailId('all')}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                selectedTrailId === 'all'
                  ? 'bg-stone-800 text-white'
                  : 'border border-stone-200 bg-white text-stone-700'
              }`}
            >
              Todas as trilhas
            </button>
            {trails.map((trail) => (
              <button
                key={trail.id}
                type="button"
                onClick={() => setSelectedTrailId(trail.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  selectedTrailId === trail.id
                    ? 'bg-stone-800 text-white'
                    : 'border border-stone-200 bg-white text-stone-700'
                }`}
              >
                {trail.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {levelGroups.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-10 text-center text-sm text-stone-600">
          Nenhum tópico encontrado para os filtros selecionados.
        </div>
      ) : (
        levelGroups.map(([level, levelTopics]) => {
          const allTopicsInLevel = topics.filter(
            (topic) =>
              topic.level === level &&
              (selectedTrailId === 'all' || topic.trailId === selectedTrailId),
          );
          const doneInLevel = allTopicsInLevel.filter(
            (topic) => getProgress(topic.id).status === 'done',
          ).length;

          return (
            <section
              key={level}
              aria-labelledby={`nivel-${level}-heading`}
              className="space-y-3"
            >
              <header className="flex items-end justify-between gap-2 border-b border-stone-200 pb-2">
                <div>
                  <h2
                    id={`nivel-${level}-heading`}
                    className="text-base font-semibold text-stone-900"
                  >
                    Nível {level}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {level === 0
                      ? 'Fundamentos sem pré-requisitos anteriores'
                      : `Depende de tópicos de níveis anteriores`}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                  {doneInLevel}/{allTopicsInLevel.length} concluídos
                </span>
              </header>

              <ul className="space-y-3">
                {levelTopics.map((topic) => {
                  const progress = getProgress(topic.id);
                  const hasNotes = progress.notes.trim().length > 0;

                  return (
                    <li
                      key={topic.id}
                      className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                        <span className="font-medium">
                          {topic.trailTitle} · {topic.phaseTitle}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {hasNotes && (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-700">
                              Com notas
                            </span>
                          )}
                          {topic.reviewStatus !== 'approved' && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                              {REVIEW_STATUS_LABELS[topic.reviewStatus]}
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="mt-1.5 text-base font-semibold leading-snug text-stone-900">
                        <a href={topic.href} className="hover:underline">
                          {topic.title}
                        </a>
                      </h3>

                      <p className="mt-1 text-sm leading-relaxed text-stone-600">
                        {topic.summary}
                      </p>

                      {topic.prerequisites.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-stone-500">
                            Pré-requisitos:
                          </span>
                          {topic.prerequisites.map((prereqId) => {
                            const prereq = topicsById.get(prereqId);
                            const prereqDone =
                              getProgress(prereqId).status === 'done';
                            return (
                              <a
                                key={prereqId}
                                href={prereq?.href ?? `/topics/${prereqId}`}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                                  prereqDone
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-stone-200 bg-stone-50 text-stone-700'
                                }`}
                              >
                                <span aria-hidden="true">
                                  {prereqDone ? '✓' : '○'}
                                </span>
                                {prereq?.title ?? prereqId}
                              </a>
                            );
                          })}
                        </div>
                      )}

                      <div
                        className="mt-4 grid grid-cols-3 gap-1.5"
                        role="group"
                        aria-label={`Status de ${topic.title}`}
                      >
                        {STATUS_ORDER.map((status) => {
                          const active = progress.status === status;
                          return (
                            <button
                              key={status}
                              type="button"
                              onClick={() => setStatus(topic.id, status)}
                              aria-pressed={active}
                              className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-medium transition ${
                                active
                                  ? STATUS_BUTTON_ACTIVE[status]
                                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                              }`}
                            >
                              {TOPIC_STATUS_LABELS[status]}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex justify-end">
                        <a
                          href={topic.href}
                          className="text-xs font-semibold text-stone-800 underline-offset-2 hover:underline"
                        >
                          Abrir tópico →
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
