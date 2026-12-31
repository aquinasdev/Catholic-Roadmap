import { useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { CurriculumTopic, CurriculumTrail } from '../lib/curriculum.ts';
import {
  computeDagreLayout,
  NODE_HEIGHT,
  NODE_WIDTH,
} from '../lib/graphLayout.ts';
import { TOPIC_STATUS_LABELS, type TopicStatus } from '../lib/progress.ts';
import { useProgress } from '../lib/useProgress.ts';

export interface GraphViewProps {
  topics: CurriculumTopic[];
  trails?: CurriculumTrail[];
}

interface TopicFlowNodeData extends Record<string, unknown> {
  topic: CurriculumTopic;
  status: TopicStatus;
  hasNotes: boolean;
}

type TopicFlowNodeType = Node<TopicFlowNodeData, 'topic'>;

const STATUS_ORDER: readonly TopicStatus[] = ['todo', 'reading', 'done'];

const STATUS_NODE_STYLES: Record<
  TopicStatus,
  { card: string; badge: string; dot: string; minimap: string }
> = {
  todo: {
    card: 'border-stone-300 bg-white text-stone-900',
    badge: 'bg-stone-100 text-stone-700',
    dot: 'bg-stone-400',
    minimap: '#a8a29e',
  },
  reading: {
    card: 'border-amber-400 bg-amber-50/70 text-stone-900',
    badge: 'bg-amber-100 text-amber-900',
    dot: 'bg-amber-500',
    minimap: '#f59e0b',
  },
  done: {
    card: 'border-emerald-500 bg-emerald-50/80 text-stone-900',
    badge: 'bg-emerald-100 text-emerald-900',
    dot: 'bg-emerald-600',
    minimap: '#10b981',
  },
};

function TopicFlowNode({ data, selected }: NodeProps<TopicFlowNodeType>) {
  const { topic, status, hasNotes } = data;
  const styles = STATUS_NODE_STYLES[status];

  return (
    <div
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
      className={`group flex flex-col justify-between rounded-xl border-2 px-3.5 py-2.5 text-left shadow-xs transition ${styles.card} ${
        selected
          ? 'ring-2 ring-stone-900/20 ring-offset-1 shadow-md'
          : 'hover:shadow-sm'
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-white !bg-stone-400"
      />

      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-stone-500">
          Nível {topic.level} · {topic.phaseTitle}
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${styles.badge}`}
        >
          {TOPIC_STATUS_LABELS[status]}
        </span>
      </div>

      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-stone-900">
        {topic.title}
      </h3>

      <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
        <span className="truncate">
          {hasNotes ? 'Com notas pessoais' : topic.trailTitle}
        </span>
        <a
          href={topic.href}
          onClick={(event) => event.stopPropagation()}
          className="shrink-0 font-medium text-stone-700 underline-offset-2 hover:text-stone-950 hover:underline"
        >
          Abrir →
        </a>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-white !bg-stone-400"
      />
    </div>
  );
}

const nodeTypes = {
  topic: TopicFlowNode,
};

export default function GraphView({ topics, trails = [] }: GraphViewProps) {
  const [mounted, setMounted] = useState(false);
  const [selectedTrailId, setSelectedTrailId] = useState<string>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const { getProgress, setStatus } = useProgress();

  useEffect(() => {
    setMounted(true);
  }, []);

  const visibleTopics = useMemo(() => {
    if (selectedTrailId === 'all') {
      return topics;
    }
    return topics.filter((topic) => topic.trailId === selectedTrailId);
  }, [topics, selectedTrailId]);

  const layout = useMemo(
    () => computeDagreLayout(visibleTopics),
    [visibleTopics],
  );

  const topicsById = useMemo(() => {
    const map = new Map<string, CurriculumTopic>();
    for (const topic of topics) {
      map.set(topic.id, topic);
    }
    return map;
  }, [topics]);

  const nodes: TopicFlowNodeType[] = useMemo(
    () =>
      visibleTopics.map((topic) => {
        const progress = getProgress(topic.id);
        return {
          id: topic.id,
          type: 'topic',
          position: layout.positions[topic.id] ?? { x: 0, y: 0 },
          data: {
            topic,
            status: progress.status,
            hasNotes: progress.notes.trim().length > 0,
          },
          draggable: false,
          selectable: true,
        };
      }),
    [visibleTopics, layout.positions, getProgress],
  );

  const edges: Edge[] = useMemo(
    () =>
      layout.edges.map((edge) => {
        const sourceDone = getProgress(edge.source).status === 'done';
        const strokeColor = sourceDone ? '#059669' : '#a8a29e';
        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'smoothstep',
          animated: false,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: strokeColor,
            width: 18,
            height: 18,
          },
          style: {
            stroke: strokeColor,
            strokeWidth: sourceDone ? 2 : 1.5,
          },
        };
      }),
    [layout.edges, getProgress],
  );

  const selectedTopic = selectedTopicId
    ? (topicsById.get(selectedTopicId) ?? null)
    : null;
  const selectedProgress = selectedTopic ? getProgress(selectedTopic.id) : null;

  if (topics.length === 0) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">
          Grafo de pré-requisitos (TB)
        </p>
        <h2 className="mt-3 text-xl font-semibold text-stone-900">
          Nenhum tópico validado em <code className="text-base">content/topics/</code>
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
          Assim que os tópicos Markdown forem adicionados e validados no grafo,
          este mapa renderizará automaticamente o fluxo de cima para baixo com{' '}
          <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">
            @xyflow/react
          </code>{' '}
          e{' '}
          <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">
            @dagrejs/dagre
          </code>
          .
        </p>
      </div>
    );
  }

  if (!mounted) {
    return (
      <div className="flex h-[72vh] min-h-[540px] w-full items-center justify-center rounded-2xl border border-stone-200 bg-stone-100/80 text-sm text-stone-500">
        Carregando mapa interativo de pré-requisitos…
      </div>
    );
  }

  return (
    <div className="relative h-[72vh] min-h-[540px] w-full overflow-hidden rounded-2xl border border-stone-200 bg-stone-50 shadow-xs">
      <ReactFlow
        key={selectedTrailId}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={1.6}
        onNodeClick={(_event, node) => setSelectedTopicId(node.id)}
        onNodeDoubleClick={(_event, node) => {
          const target = topicsById.get(node.id);
          if (target) {
            window.location.assign(target.href);
          }
        }}
        onPaneClick={() => setSelectedTopicId(null)}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="#d6d3d1"
        />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) => {
            const data = node.data as TopicFlowNodeData | undefined;
            const status: TopicStatus = data?.status ?? 'todo';
            return STATUS_NODE_STYLES[status].minimap;
          }}
          className="!rounded-lg !border !border-stone-200 !bg-white/95"
        />

        {trails.length > 1 && (
          <Panel
            position="top-left"
            className="flex flex-wrap gap-1.5 rounded-xl border border-stone-200 bg-white/95 p-1.5 shadow-xs backdrop-blur-xs"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedTrailId('all');
                setSelectedTopicId(null);
              }}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                selectedTrailId === 'all'
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              Todas as trilhas
            </button>
            {trails.map((trail) => (
              <button
                key={trail.id}
                type="button"
                onClick={() => {
                  setSelectedTrailId(trail.id);
                  setSelectedTopicId(null);
                }}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  selectedTrailId === trail.id
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                {trail.title}
              </button>
            ))}
          </Panel>
        )}

        <Panel
          position="bottom-left"
          className="flex items-center gap-3 rounded-lg border border-stone-200 bg-white/95 px-3 py-1.5 text-xs text-stone-600 shadow-xs backdrop-blur-xs"
        >
          {STATUS_ORDER.map((status) => (
            <span key={status} className="inline-flex items-center gap-1.5">
              <span
                className={`h-2.5 w-2.5 rounded-full ${STATUS_NODE_STYLES[status].dot}`}
                aria-hidden="true"
              />
              {TOPIC_STATUS_LABELS[status]}
            </span>
          ))}
        </Panel>
      </ReactFlow>

      {selectedTopic && selectedProgress && (
        <aside
          aria-label={`Detalhes rápidos de ${selectedTopic.title}`}
          className="absolute right-4 top-4 z-10 flex max-h-[calc(100%-2rem)] w-80 flex-col gap-3 overflow-y-auto rounded-xl border border-stone-200 bg-white/98 p-4 shadow-lg backdrop-blur-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Nível {selectedTopic.level} · {selectedTopic.trailTitle}
              </p>
              <h3 className="mt-1 text-base font-semibold leading-snug text-stone-900">
                {selectedTopic.title}
              </h3>
              <p className="mt-0.5 text-xs text-stone-500">
                {selectedTopic.phaseTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTopicId(null)}
              aria-label="Fechar painel do tópico"
              className="cursor-pointer rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              ✕
            </button>
          </div>

          <p className="text-sm leading-relaxed text-stone-600">
            {selectedTopic.summary}
          </p>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              Status de estudo
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {STATUS_ORDER.map((status) => {
                const active = selectedProgress.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatus(selectedTopic.id, status)}
                    className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                      active
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {TOPIC_STATUS_LABELS[status]}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedTopic.prerequisites.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Pré-requisitos
              </p>
              <ul className="space-y-1">
                {selectedTopic.prerequisites.map((prereqId) => {
                  const prereq = topicsById.get(prereqId);
                  const prereqDone = getProgress(prereqId).status === 'done';
                  return (
                    <li key={prereqId} className="text-xs">
                      <a
                        href={prereq?.href ?? `/topics/${prereqId}`}
                        className="inline-flex items-center gap-1.5 text-stone-700 hover:text-stone-950 hover:underline"
                      >
                        <span
                          className={
                            prereqDone ? 'text-emerald-600' : 'text-stone-400'
                          }
                          aria-hidden="true"
                        >
                          {prereqDone ? '✓' : '○'}
                        </span>
                        {prereq?.title ?? prereqId}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {selectedProgress.notes.trim().length > 0 && (
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                Notas pessoais
              </p>
              <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-stone-700">
                {selectedProgress.notes}
              </p>
            </div>
          )}

          <a
            href={selectedTopic.href}
            className="inline-flex items-center justify-center rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-stone-800"
          >
            Abrir página do tópico →
          </a>
        </aside>
      )}
    </div>
  );
}
