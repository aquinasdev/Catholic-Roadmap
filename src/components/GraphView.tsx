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
import type {
  TrailGraph,
  TrailGraphEdge,
  TrailGraphNode,
} from '../lib/graph.ts';
import {
  computeDagreLayout,
  EXTERNAL_NODE_HEIGHT,
  EXTERNAL_NODE_WIDTH,
  NODE_HEIGHT,
  NODE_WIDTH,
} from '../lib/graphLayout.ts';
import { TOPIC_STATUS_LABELS, type TopicStatus } from '../lib/progress.ts';
import { useProgress } from '../lib/useProgress.ts';

export interface GraphViewProps {
  topics: CurriculumTopic[];
  trails?: CurriculumTrail[];
  trailGraphs?: Record<string, TrailGraph>;
}

interface TopicFlowNodeData extends Record<string, unknown> {
  kind: 'local';
  topic: CurriculumTopic;
  level: number;
  status: TopicStatus;
  hasNotes: boolean;
}

interface ExternalTopicFlowNodeData extends Record<string, unknown> {
  kind: 'external';
  key: string;
  id: string;
  trailId: string;
  trailTitle: string;
  title: string;
  href: string;
  isDone: boolean;
}

type TopicFlowNodeType = Node<TopicFlowNodeData, 'topic'>;
type ExternalTopicFlowNodeType = Node<ExternalTopicFlowNodeData, 'external'>;
type AnyFlowNode = TopicFlowNodeType | ExternalTopicFlowNodeType;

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
  const { topic, level, status, hasNotes } = data;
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
          Nível {level} · {topic.phaseTitle}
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

function ExternalTopicFlowNode({
  data,
  selected,
}: NodeProps<ExternalTopicFlowNodeType>) {
  const { trailTitle, title, href, isDone } = data;

  return (
    <div
      style={{ width: EXTERNAL_NODE_WIDTH, height: EXTERNAL_NODE_HEIGHT }}
      className={`group flex flex-col justify-between rounded-xl border-2 border-dashed px-3.5 py-2.5 text-left transition ${
        isDone
          ? 'border-emerald-400/80 bg-emerald-50/50 text-stone-800'
          : 'border-stone-300 bg-stone-100/80 text-stone-800'
      } ${
        selected
          ? 'ring-2 ring-stone-900/15 ring-offset-1 shadow-sm'
          : 'hover:border-stone-400'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10px] font-medium uppercase tracking-wide text-stone-500">
          De: {trailTitle}
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            isDone
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-stone-200/80 text-stone-600'
          }`}
        >
          {isDone ? '✓ Concluído' : '○ De outra trilha'}
        </span>
      </div>

      <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-stone-800">
        {title}
      </h3>

      <div className="flex items-center justify-end text-[11px]">
        <a
          href={href}
          onClick={(event) => event.stopPropagation()}
          className="shrink-0 font-medium text-stone-600 underline-offset-2 hover:text-stone-950 hover:underline"
        >
          Ir ao tópico →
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
  external: ExternalTopicFlowNode,
};

function buildFallbackTrailSubgraph(
  trailId: string,
  topics: CurriculumTopic[],
  topicsByKey: Map<string, CurriculumTopic>,
): { nodes: TrailGraphNode[]; edges: TrailGraphEdge[] } {
  const localTopics = topics.filter((topic) => topic.trailId === trailId);
  const externalKeys = new Set<string>();
  const edges: TrailGraphEdge[] = [];

  for (const topic of localTopics) {
    for (const prereq of topic.normalizedPrerequisites) {
      if (!topicsByKey.has(prereq.key)) {
        continue;
      }
      if (prereq.isExternal) {
        externalKeys.add(prereq.key);
      }
      edges.push({
        id: `${prereq.key}->${topic.key}`,
        source: prereq.key,
        target: topic.key,
        isExternal: prereq.isExternal,
      });
    }
  }

  const dependents = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  const levels = new Map<string, number>();

  for (const extKey of externalKeys) {
    dependents.set(extKey, []);
    inDegree.set(extKey, 0);
    levels.set(extKey, 0);
  }
  for (const topic of localTopics) {
    dependents.set(topic.key, []);
    inDegree.set(topic.key, 0);
    levels.set(topic.key, 0);
  }
  for (const edge of edges) {
    dependents.get(edge.source)?.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue = Array.from(inDegree.entries())
    .filter(([, degree]) => degree === 0)
    .map(([key]) => key);

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const currentLevel = levels.get(current) ?? 0;
    for (const next of dependents.get(current) ?? []) {
      const candidate = currentLevel + 1;
      if (candidate > (levels.get(next) ?? 0)) {
        levels.set(next, candidate);
      }
      const nextDegree = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDegree);
      if (nextDegree === 0) {
        queue.push(next);
      }
    }
  }

  const externalNodes: TrailGraphNode[] = Array.from(externalKeys)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => {
      const topic = topicsByKey.get(key)!;
      return {
        key,
        id: topic.id,
        trailId: topic.trailId,
        title: topic.title,
        kind: 'external',
        level: 0,
      };
    });

  const localNodes: TrailGraphNode[] = localTopics.map((topic) => ({
    key: topic.key,
    id: topic.id,
    trailId: topic.trailId,
    title: topic.title,
    kind: 'local',
    level: levels.get(topic.key) ?? 0,
  }));

  return { nodes: [...externalNodes, ...localNodes], edges };
}

export default function GraphView({
  topics,
  trails = [],
  trailGraphs,
}: GraphViewProps) {
  const [mounted, setMounted] = useState(false);
  const [selectedTrailId, setSelectedTrailId] = useState<string>('all');
  const [selectedTopicKey, setSelectedTopicKey] = useState<string | null>(null);
  const { getProgress, setStatus } = useProgress();

  useEffect(() => {
    setMounted(true);
  }, []);

  const topicsByKey = useMemo(() => {
    const map = new Map<string, CurriculumTopic>();
    for (const topic of topics) {
      map.set(topic.key, topic);
    }
    return map;
  }, [topics]);

  const trailsById = useMemo(() => {
    const map = new Map<string, CurriculumTrail>();
    for (const trail of trails) {
      map.set(trail.id, trail);
    }
    return map;
  }, [trails]);

  const visibleGraph = useMemo<{
    nodes: TrailGraphNode[];
    edges: TrailGraphEdge[];
  }>(() => {
    if (selectedTrailId === 'all') {
      const allNodes: TrailGraphNode[] = topics.map((topic) => ({
        key: topic.key,
        id: topic.id,
        trailId: topic.trailId,
        title: topic.title,
        kind: 'local',
        level: topic.level,
      }));
      const allEdges: TrailGraphEdge[] = [];
      for (const topic of topics) {
        for (const prereq of topic.normalizedPrerequisites) {
          if (!topicsByKey.has(prereq.key)) {
            continue;
          }
          allEdges.push({
            id: `${prereq.key}->${topic.key}`,
            source: prereq.key,
            target: topic.key,
            isExternal: prereq.isExternal,
          });
        }
      }
      return { nodes: allNodes, edges: allEdges };
    }

    const precomputed = trailGraphs?.[selectedTrailId];
    if (precomputed) {
      return {
        nodes: precomputed.nodes,
        edges: precomputed.edges,
      };
    }

    return buildFallbackTrailSubgraph(selectedTrailId, topics, topicsByKey);
  }, [selectedTrailId, topics, topicsByKey, trailGraphs]);

  const hasExternalNodes = useMemo(
    () => visibleGraph.nodes.some((node) => node.kind === 'external'),
    [visibleGraph.nodes],
  );

  const layout = useMemo(
    () => computeDagreLayout(visibleGraph.nodes, visibleGraph.edges),
    [visibleGraph.nodes, visibleGraph.edges],
  );

  const nodes: AnyFlowNode[] = useMemo(() => {
    const result: AnyFlowNode[] = [];

    for (const graphNode of visibleGraph.nodes) {
      const position = layout.positions[graphNode.key] ?? { x: 0, y: 0 };

      if (graphNode.kind === 'external') {
        const progress = getProgress(graphNode.key);
        const trailTitle =
          trailsById.get(graphNode.trailId)?.title ??
          topicsByKey.get(graphNode.key)?.trailTitle ??
          graphNode.trailId;

        result.push({
          id: graphNode.key,
          type: 'external',
          position,
          data: {
            kind: 'external',
            key: graphNode.key,
            id: graphNode.id,
            trailId: graphNode.trailId,
            trailTitle,
            title: graphNode.title,
            href: `/topics/${graphNode.id}`,
            isDone: progress.status === 'done',
          },
          draggable: false,
          selectable: true,
        });
        continue;
      }

      const topic = topicsByKey.get(graphNode.key);
      if (!topic) {
        continue;
      }
      const progress = getProgress(topic.key);
      result.push({
        id: topic.key,
        type: 'topic',
        position,
        data: {
          kind: 'local',
          topic,
          level: graphNode.level,
          status: progress.status,
          hasNotes: progress.notes.trim().length > 0,
        },
        draggable: false,
        selectable: true,
      });
    }

    return result;
  }, [
    visibleGraph.nodes,
    layout.positions,
    getProgress,
    topicsByKey,
    trailsById,
  ]);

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
            ...(edge.isExternal ? { strokeDasharray: '6 4' } : {}),
          },
        };
      }),
    [layout.edges, getProgress],
  );

  const selectedTopic = selectedTopicKey
    ? (topicsByKey.get(selectedTopicKey) ?? null)
    : null;
  const selectedProgress = selectedTopic ? getProgress(selectedTopic.key) : null;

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
        onNodeClick={(_event, node) => setSelectedTopicKey(node.id)}
        onNodeDoubleClick={(_event, node) => {
          const target = topicsByKey.get(node.id);
          if (target) {
            window.location.assign(target.href);
          }
        }}
        onPaneClick={() => setSelectedTopicKey(null)}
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
            const data = node.data as
              | TopicFlowNodeData
              | ExternalTopicFlowNodeData
              | undefined;
            if (data?.kind === 'external') {
              return data.isDone ? '#6ee7b7' : '#d6d3d1';
            }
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
                setSelectedTopicKey(null);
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
                  setSelectedTopicKey(null);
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
          className="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 bg-white/95 px-3 py-1.5 text-xs text-stone-600 shadow-xs backdrop-blur-xs"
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
          {hasExternalNodes && (
            <span className="inline-flex items-center gap-1.5 border-l border-stone-200 pl-3 text-stone-500">
              <span
                className="h-2.5 w-2.5 rounded-sm border border-dashed border-stone-400 bg-stone-100"
                aria-hidden="true"
              />
              Pré-requisito externo
            </span>
          )}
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
              onClick={() => setSelectedTopicKey(null)}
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
                    onClick={() => setStatus(selectedTopic.key, status)}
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

          {selectedTopic.normalizedPrerequisites.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Pré-requisitos
              </p>
              <ul className="space-y-1">
                {selectedTopic.normalizedPrerequisites.map((prereq) => {
                  const prereqTopic = topicsByKey.get(prereq.key);
                  const prereqDone = getProgress(prereq.key).status === 'done';
                  const originTrail = prereq.isExternal
                    ? (trailsById.get(prereq.trailId)?.title ??
                      prereqTopic?.trailTitle ??
                      prereq.trailId)
                    : null;
                  return (
                    <li key={prereq.key} className="text-xs">
                      <a
                        href={prereqTopic?.href ?? `/topics/${prereq.topicId}`}
                        className="inline-flex flex-wrap items-center gap-1.5 text-stone-700 hover:text-stone-950 hover:underline"
                      >
                        <span
                          className={
                            prereqDone ? 'text-emerald-600' : 'text-stone-400'
                          }
                          aria-hidden="true"
                        >
                          {prereqDone ? '✓' : '○'}
                        </span>
                        <span>{prereqTopic?.title ?? prereq.topicId}</span>
                        {originTrail && (
                          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
                            {originTrail}
                          </span>
                        )}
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
