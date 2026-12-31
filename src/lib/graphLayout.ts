import * as dagreModule from '@dagrejs/dagre';
import type { CurriculumTopic } from './curriculum.ts';

const dagre = (
  'default' in dagreModule
    ? (dagreModule as unknown as { default: typeof dagreModule }).default
    : dagreModule
) as typeof dagreModule;

export const NODE_WIDTH = 264;
export const NODE_HEIGHT = 118;

export interface LayoutEdge {
  id: string;
  source: string;
  target: string;
}

export interface DagreLayoutResult {
  positions: Record<string, { x: number; y: number }>;
  edges: LayoutEdge[];
}

export function computeDagreLayout(topics: CurriculumTopic[]): DagreLayoutResult {
  if (topics.length === 0) {
    return { positions: {}, edges: [] };
  }

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: 'TB',
    nodesep: 48,
    ranksep: 88,
    marginx: 32,
    marginy: 32,
  });

  const topicIds = new Set(topics.map((topic) => topic.id));
  const edges: LayoutEdge[] = [];

  for (const topic of topics) {
    graph.setNode(topic.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }

  for (const topic of topics) {
    for (const prereqId of topic.prerequisites) {
      if (!topicIds.has(prereqId)) {
        continue;
      }
      graph.setEdge(prereqId, topic.id);
      edges.push({
        id: `${prereqId}->${topic.id}`,
        source: prereqId,
        target: topic.id,
      });
    }
  }

  dagre.layout(graph);

  const positions: Record<string, { x: number; y: number }> = {};
  for (const topic of topics) {
    const node = graph.node(topic.id);
    if (!node) {
      positions[topic.id] = { x: 0, y: 0 };
      continue;
    }
    positions[topic.id] = {
      x: Math.round(node.x - NODE_WIDTH / 2),
      y: Math.round(node.y - NODE_HEIGHT / 2),
    };
  }

  return { positions, edges };
}
