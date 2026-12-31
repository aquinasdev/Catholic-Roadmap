import {
  normalizePrereq,
  toTopicKey,
  type NormalizedPrereq,
  type Trail,
} from '../schemas/content.ts';

export interface GraphNodeInput {
  id: string;
  title: string;
  trailId: string;
  phaseId: string;
  prerequisites: string[];
  filePath?: string;
}

export interface GraphValidationResult {
  valid: boolean;
  errors: string[];
  nodeCount: number;
  edgeCount: number;
  topologicalOrder: string[];
  levels: Record<string, number>;
  maxLevel: number;
  nodesByLevel: Record<number, string[]>;
}

export interface TrailGraphNode {
  key: string;
  id: string;
  trailId: string;
  title: string;
  kind: 'local' | 'external';
  level: number;
}

export interface TrailGraphEdge {
  id: string;
  source: string;
  target: string;
  isExternal: boolean;
}

export interface TrailGraph {
  trailId: string;
  nodes: TrailGraphNode[];
  edges: TrailGraphEdge[];
}

export interface GeneratedGraphsData {
  trails: Record<string, TrailGraph>;
}

function formatLocation(key: string, filePath?: string): string {
  return filePath ? `"${key}" (${filePath})` : `"${key}"`;
}

function findCyclePath(
  remainingIds: string[],
  dependents: Map<string, string[]>,
): string[] | null {
  const remainingSet = new Set(remainingIds);
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;

  const color = new Map<string, number>();
  for (const id of remainingIds) {
    color.set(id, WHITE);
  }

  const stack: string[] = [];
  const stackIndex = new Map<string, number>();

  const dfs = (u: string): string[] | null => {
    color.set(u, GRAY);
    stackIndex.set(u, stack.length);
    stack.push(u);

    const neighbors = (dependents.get(u) ?? []).filter((v) => remainingSet.has(v));
    for (const v of neighbors) {
      const state = color.get(v) ?? WHITE;
      if (state === GRAY) {
        const startIdx = stackIndex.get(v) ?? 0;
        return [...stack.slice(startIdx), v];
      }
      if (state === WHITE) {
        const found = dfs(v);
        if (found) {
          return found;
        }
      }
    }

    stack.pop();
    stackIndex.delete(u);
    color.set(u, BLACK);
    return null;
  };

  for (const id of remainingIds) {
    if ((color.get(id) ?? WHITE) === WHITE) {
      const found = dfs(id);
      if (found) {
        return found;
      }
    }
  }

  return null;
}

export function validateGraph(
  nodes: GraphNodeInput[],
  trails: Trail[] = [],
): GraphValidationResult {
  const errors: string[] = [];
  const nodeMap = new Map<string, GraphNodeInput>();

  // 1. Detect duplicate canonical topic keys (trailId:id)
  for (const node of nodes) {
    const nodeKey = toTopicKey(node.trailId, node.id);
    const existing = nodeMap.get(nodeKey);
    if (existing) {
      errors.push(
        `Chave de tópico duplicada: ${formatLocation(nodeKey, node.filePath)} conflita com ${formatLocation(nodeKey, existing.filePath)}.`,
      );
      continue;
    }
    nodeMap.set(nodeKey, node);
  }

  // 2. Optional trail/phase cross-validation
  if (trails.length > 0) {
    const trailPhaseMap = new Map<string, Set<string>>();

    for (const trail of trails) {
      if (trailPhaseMap.has(trail.id)) {
        errors.push(`ID de trilha duplicado: "${trail.id}".`);
        continue;
      }

      const phaseIds = new Set<string>();
      for (const phase of trail.phases) {
        if (phaseIds.has(phase.id)) {
          errors.push(
            `ID de fase duplicado "${phase.id}" na trilha "${trail.id}".`,
          );
          continue;
        }
        phaseIds.add(phase.id);
      }

      trailPhaseMap.set(trail.id, phaseIds);
    }

    for (const node of nodes) {
      const nodeKey = toTopicKey(node.trailId, node.id);
      const phaseIds = trailPhaseMap.get(node.trailId);
      if (!phaseIds) {
        errors.push(
          `Trilha inexistente no tópico ${formatLocation(nodeKey, node.filePath)}: trailId "${node.trailId}" não encontrado em content/trails/.`,
        );
      } else if (!phaseIds.has(node.phaseId)) {
        errors.push(
          `Fase inexistente no tópico ${formatLocation(nodeKey, node.filePath)}: phaseId "${node.phaseId}" não pertence à trilha "${node.trailId}".`,
        );
      }
    }
  }

  // 3. Global prerequisite integrity checks
  const uniqueEntries = Array.from(nodeMap.entries());
  const normalizedPrereqsByKey = new Map<string, NormalizedPrereq[]>();
  let edgeCount = 0;

  for (const [nodeKey, node] of uniqueEntries) {
    const seenPrereqs = new Set<string>();
    const normalizedList: NormalizedPrereq[] = [];

    for (const prereqRef of node.prerequisites) {
      const prereq = normalizePrereq(prereqRef, node.trailId);

      if (prereq.key === nodeKey) {
        errors.push(
          `Auto-dependência detectada: o tópico ${formatLocation(nodeKey, node.filePath)} lista a si mesmo como pré-requisito ("${prereqRef}").`,
        );
        continue;
      }

      if (seenPrereqs.has(prereq.key)) {
        errors.push(
          `Pré-requisito duplicado no tópico ${formatLocation(nodeKey, node.filePath)}: "${prereqRef}" (resolvido como "${prereq.key}") aparece mais de uma vez.`,
        );
        continue;
      }
      seenPrereqs.add(prereq.key);

      if (!nodeMap.has(prereq.key)) {
        errors.push(
          `Referência quebrada no tópico ${formatLocation(nodeKey, node.filePath)}: pré-requisito "${prereqRef}" (resolvido como "${prereq.key}") não existe em content/topics/.`,
        );
        continue;
      }

      normalizedList.push(prereq);
      edgeCount += 1;
    }

    normalizedPrereqsByKey.set(nodeKey, normalizedList);
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      nodeCount: nodeMap.size,
      edgeCount,
      topologicalOrder: [],
      levels: {},
      maxLevel: -1,
      nodesByLevel: {},
    };
  }

  // 4. Global Kahn's algorithm + longest-path topological levels
  const dependents = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  const levels: Record<string, number> = {};

  for (const [nodeKey] of uniqueEntries) {
    dependents.set(nodeKey, []);
    inDegree.set(nodeKey, normalizedPrereqsByKey.get(nodeKey)?.length ?? 0);
    levels[nodeKey] = 0;
  }

  for (const [nodeKey] of uniqueEntries) {
    for (const prereq of normalizedPrereqsByKey.get(nodeKey) ?? []) {
      const list = dependents.get(prereq.key)!;
      list.push(nodeKey);
    }
  }

  for (const list of dependents.values()) {
    list.sort((a, b) => a.localeCompare(b));
  }

  const queue = uniqueEntries
    .map(([nodeKey]) => nodeKey)
    .filter((nodeKey) => (inDegree.get(nodeKey) ?? 0) === 0)
    .sort((a, b) => a.localeCompare(b));

  const topologicalOrder: string[] = [];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    topologicalOrder.push(current);

    const nextNodes = dependents.get(current) ?? [];
    for (const next of nextNodes) {
      const candidateLevel = levels[current] + 1;
      if (candidateLevel > levels[next]) {
        levels[next] = candidateLevel;
      }

      const updatedDegree = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, updatedDegree);
      if (updatedDegree === 0) {
        queue.push(next);
      }
    }
  }

  // 5. Global cycle detection (including cross-trail cycles)
  if (topologicalOrder.length < uniqueEntries.length) {
    const remainingIds = uniqueEntries
      .map(([nodeKey]) => nodeKey)
      .filter((nodeKey) => (inDegree.get(nodeKey) ?? 0) > 0)
      .sort((a, b) => a.localeCompare(b));

    const cyclePath = findCyclePath(remainingIds, dependents);
    const cycleDetail = cyclePath
      ? `Ciclo detectado (pré-requisito -> dependente): ${cyclePath.join(' -> ')}.`
      : 'Ciclo detectado no grafo de pré-requisitos.';

    errors.push(
      `${cycleDetail} Nós envolvidos ou bloqueados por ciclo: ${remainingIds.join(', ')}.`,
    );

    return {
      valid: false,
      errors,
      nodeCount: nodeMap.size,
      edgeCount,
      topologicalOrder,
      levels,
      maxLevel: -1,
      nodesByLevel: {},
    };
  }

  // 6. Group nodes by topological level
  const nodesByLevel: Record<number, string[]> = {};
  let maxLevel = uniqueEntries.length === 0 ? -1 : 0;

  for (const key of topologicalOrder) {
    const level = levels[key];
    if (level > maxLevel) {
      maxLevel = level;
    }
    if (!nodesByLevel[level]) {
      nodesByLevel[level] = [];
    }
    nodesByLevel[level].push(key);
  }

  for (const levelKey of Object.keys(nodesByLevel)) {
    nodesByLevel[Number(levelKey)].sort((a, b) => a.localeCompare(b));
  }

  return {
    valid: true,
    errors: [],
    nodeCount: uniqueEntries.length,
    edgeCount,
    topologicalOrder,
    levels,
    maxLevel,
    nodesByLevel,
  };
}

export function buildTrailGraphs(
  nodes: GraphNodeInput[],
  trails: Trail[] = [],
): GeneratedGraphsData {
  const nodeMap = new Map<string, GraphNodeInput>();
  const trailIdSet = new Set<string>();

  for (const trail of trails) {
    trailIdSet.add(trail.id);
  }

  for (const node of nodes) {
    const nodeKey = toTopicKey(node.trailId, node.id);
    nodeMap.set(nodeKey, node);
    trailIdSet.add(node.trailId);
  }

  const orderedTrailIds = Array.from(trailIdSet).sort((a, b) =>
    a.localeCompare(b),
  );
  const resultTrails: Record<string, TrailGraph> = {};

  for (const trailId of orderedTrailIds) {
    const localNodes = Array.from(nodeMap.entries())
      .filter(([, node]) => node.trailId === trailId)
      .sort(([a], [b]) => a.localeCompare(b));

    const externalKeys = new Set<string>();
    const edges: TrailGraphEdge[] = [];
    const seenEdgeIds = new Set<string>();

    for (const [localKey, localNode] of localNodes) {
      for (const prereqRef of localNode.prerequisites) {
        const prereq = normalizePrereq(prereqRef, trailId);
        if (!nodeMap.has(prereq.key)) {
          continue;
        }

        const edgeId = `${prereq.key}->${localKey}`;
        if (seenEdgeIds.has(edgeId)) {
          continue;
        }
        seenEdgeIds.add(edgeId);

        if (prereq.isExternal) {
          externalKeys.add(prereq.key);
        }

        edges.push({
          id: edgeId,
          source: prereq.key,
          target: localKey,
          isExternal: prereq.isExternal,
        });
      }
    }

    const sortedExternalKeys = Array.from(externalKeys).sort((a, b) =>
      a.localeCompare(b),
    );

    const externalGraphNodes: TrailGraphNode[] = sortedExternalKeys.map(
      (extKey) => {
        const extNode = nodeMap.get(extKey)!;
        return {
          key: extKey,
          id: extNode.id,
          trailId: extNode.trailId,
          title: extNode.title,
          kind: 'external',
          level: 0,
        };
      },
    );

    // Compute local node levels within the trail subgraph using Kahn's algorithm.
    // External nodes are fixed at level 0 so dependent local nodes start at level >= 1.
    const dependents = new Map<string, string[]>();
    const inDegree = new Map<string, number>();
    const levels = new Map<string, number>();

    for (const extKey of sortedExternalKeys) {
      dependents.set(extKey, []);
      inDegree.set(extKey, 0);
      levels.set(extKey, 0);
    }

    for (const [localKey] of localNodes) {
      dependents.set(localKey, []);
      inDegree.set(localKey, 0);
      levels.set(localKey, 0);
    }

    for (const edge of edges) {
      dependents.get(edge.source)?.push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
    }

    for (const list of dependents.values()) {
      list.sort((a, b) => a.localeCompare(b));
    }

    const queue = Array.from(inDegree.entries())
      .filter(([, degree]) => degree === 0)
      .map(([key]) => key)
      .sort((a, b) => a.localeCompare(b));

    let head = 0;
    while (head < queue.length) {
      const current = queue[head++];
      const currentLevel = levels.get(current) ?? 0;

      for (const next of dependents.get(current) ?? []) {
        const candidateLevel = currentLevel + 1;
        if (candidateLevel > (levels.get(next) ?? 0)) {
          levels.set(next, candidateLevel);
        }

        const updatedDegree = (inDegree.get(next) ?? 0) - 1;
        inDegree.set(next, updatedDegree);
        if (updatedDegree === 0) {
          queue.push(next);
        }
      }
    }

    const localGraphNodes: TrailGraphNode[] = localNodes
      .map(([localKey, localNode]) => ({
        key: localKey,
        id: localNode.id,
        trailId: localNode.trailId,
        title: localNode.title,
        kind: 'local' as const,
        level: levels.get(localKey) ?? 0,
      }))
      .sort((a, b) => a.level - b.level || a.key.localeCompare(b.key));

    edges.sort((a, b) => a.id.localeCompare(b.id));

    resultTrails[trailId] = {
      trailId,
      nodes: [...externalGraphNodes, ...localGraphNodes],
      edges,
    };
  }

  return { trails: resultTrails };
}
