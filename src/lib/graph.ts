import type { Trail } from '../schemas/content.ts';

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

function formatLocation(id: string, filePath?: string): string {
  return filePath ? `"${id}" (${filePath})` : `"${id}"`;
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

  // 1. Detect duplicate topic IDs
  for (const node of nodes) {
    const existing = nodeMap.get(node.id);
    if (existing) {
      errors.push(
        `ID de tópico duplicado: ${formatLocation(node.id, node.filePath)} conflita com ${formatLocation(existing.id, existing.filePath)}.`,
      );
      continue;
    }
    nodeMap.set(node.id, node);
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
      const phaseIds = trailPhaseMap.get(node.trailId);
      if (!phaseIds) {
        errors.push(
          `Trilha inexistente no tópico ${formatLocation(node.id, node.filePath)}: trailId "${node.trailId}" não encontrado em content/trails/.`,
        );
      } else if (!phaseIds.has(node.phaseId)) {
        errors.push(
          `Fase inexistente no tópico ${formatLocation(node.id, node.filePath)}: phaseId "${node.phaseId}" não pertence à trilha "${node.trailId}".`,
        );
      }
    }
  }

  // 3. Prerequisite integrity checks
  const uniqueNodeList = Array.from(nodeMap.values());
  let edgeCount = 0;

  for (const node of uniqueNodeList) {
    const seenPrereqs = new Set<string>();

    for (const prereq of node.prerequisites) {
      if (prereq === node.id) {
        errors.push(
          `Auto-dependência detectada: o tópico ${formatLocation(node.id, node.filePath)} lista a si mesmo como pré-requisito.`,
        );
        continue;
      }

      if (seenPrereqs.has(prereq)) {
        errors.push(
          `Pré-requisito duplicado no tópico ${formatLocation(node.id, node.filePath)}: "${prereq}" aparece mais de uma vez.`,
        );
        continue;
      }
      seenPrereqs.add(prereq);

      if (!nodeMap.has(prereq)) {
        errors.push(
          `Referência quebrada no tópico ${formatLocation(node.id, node.filePath)}: pré-requisito "${prereq}" não existe em content/topics/.`,
        );
        continue;
      }

      edgeCount += 1;
    }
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

  // 4. Kahn's algorithm + longest-path topological levels
  const dependents = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  const levels: Record<string, number> = {};

  for (const node of uniqueNodeList) {
    dependents.set(node.id, []);
    inDegree.set(node.id, node.prerequisites.length);
    levels[node.id] = 0;
  }

  for (const node of uniqueNodeList) {
    for (const prereq of node.prerequisites) {
      const list = dependents.get(prereq)!;
      list.push(node.id);
    }
  }

  for (const list of dependents.values()) {
    list.sort((a, b) => a.localeCompare(b));
  }

  const queue = uniqueNodeList
    .filter((node) => (inDegree.get(node.id) ?? 0) === 0)
    .map((node) => node.id)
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

  // 5. Cycle detection
  if (topologicalOrder.length < uniqueNodeList.length) {
    const remainingIds = uniqueNodeList
      .filter((node) => (inDegree.get(node.id) ?? 0) > 0)
      .map((node) => node.id)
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
  let maxLevel = uniqueNodeList.length === 0 ? -1 : 0;

  for (const id of topologicalOrder) {
    const level = levels[id];
    if (level > maxLevel) {
      maxLevel = level;
    }
    if (!nodesByLevel[level]) {
      nodesByLevel[level] = [];
    }
    nodesByLevel[level].push(id);
  }

  for (const levelKey of Object.keys(nodesByLevel)) {
    nodesByLevel[Number(levelKey)].sort((a, b) => a.localeCompare(b));
  }

  return {
    valid: true,
    errors: [],
    nodeCount: uniqueNodeList.length,
    edgeCount,
    topologicalOrder,
    levels,
    maxLevel,
    nodesByLevel,
  };
}
