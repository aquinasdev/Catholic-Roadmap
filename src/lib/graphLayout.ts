import * as dagreModule from '@dagrejs/dagre';

const dagre = (
  'default' in dagreModule
    ? (dagreModule as unknown as { default: typeof dagreModule }).default
    : dagreModule
) as typeof dagreModule;

export const NODE_WIDTH = 264;
export const NODE_HEIGHT = 118;
export const EXTERNAL_NODE_WIDTH = 264;
export const EXTERNAL_NODE_HEIGHT = 96;

export interface LayoutNodeInput {
  key: string;
  kind: 'local' | 'external';
  level: number;
}

export interface LayoutEdge {
  id: string;
  source: string;
  target: string;
  isExternal: boolean;
}

export interface DagreLayoutResult {
  positions: Record<string, { x: number; y: number }>;
  edges: LayoutEdge[];
}

export function computeDagreLayout(
  nodes: LayoutNodeInput[],
  inputEdges: LayoutEdge[],
): DagreLayoutResult {
  if (nodes.length === 0) {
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

  const nodeMap = new Map<string, LayoutNodeInput>();
  const nodeDims = new Map<string, { width: number; height: number }>();

  for (const node of nodes) {
    const width = node.kind === 'external' ? EXTERNAL_NODE_WIDTH : NODE_WIDTH;
    const height = node.kind === 'external' ? EXTERNAL_NODE_HEIGHT : NODE_HEIGHT;
    nodeMap.set(node.key, node);
    nodeDims.set(node.key, { width, height });
    graph.setNode(node.key, { width, height });
  }

  const edges: LayoutEdge[] = [];
  for (const edge of inputEdges) {
    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);
    if (!sourceNode || !targetNode) {
      continue;
    }

    const minlen = Math.max(1, targetNode.level - sourceNode.level);
    graph.setEdge(edge.source, edge.target, { minlen });
    edges.push(edge);
  }

  dagre.layout(graph);

  const positions: Record<string, { x: number; y: number }> = {};
  for (const node of nodes) {
    const pos = graph.node(node.key);
    const dims = nodeDims.get(node.key) ?? {
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    };
    if (!pos) {
      positions[node.key] = { x: 0, y: 0 };
      continue;
    }
    positions[node.key] = {
      x: Math.round(pos.x - dims.width / 2),
      y: Math.round(pos.y - dims.height / 2),
    };
  }

  return { positions, edges };
}
