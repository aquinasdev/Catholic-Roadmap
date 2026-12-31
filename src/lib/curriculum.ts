import { getCollection, type CollectionEntry } from 'astro:content';
import {
  validateGraph,
  type GraphNodeInput,
  type GraphValidationResult,
} from './graph.ts';
import type { TopicFrontmatter, Trail, TrailPhase } from '../schemas/content.ts';

export interface CurriculumTopic {
  id: string;
  trailId: string;
  trailTitle: string;
  phaseId: string;
  phaseTitle: string;
  order: number;
  title: string;
  summary: string;
  prerequisites: string[];
  dependents: string[];
  level: number;
  reviewStatus: TopicFrontmatter['review']['status'];
  href: string;
}

export interface CurriculumTrail {
  id: string;
  title: string;
  description: string;
  order: number;
  phases: TrailPhase[];
}

export interface ValidatedCurriculum {
  topics: CurriculumTopic[];
  trails: CurriculumTrail[];
  topicsById: Record<string, CurriculumTopic>;
  entriesById: Record<string, CollectionEntry<'topics'>>;
  validation: GraphValidationResult;
}

export async function loadValidatedCurriculum(): Promise<ValidatedCurriculum> {
  const [topicEntries, trailEntries] = await Promise.all([
    getCollection('topics'),
    getCollection('trails'),
  ]);

  const trails: CurriculumTrail[] = trailEntries
    .map((entry): Trail => entry.data)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((trail) => ({
      id: trail.id,
      title: trail.title,
      description: trail.description,
      order: trail.order,
      phases: [...trail.phases].sort(
        (a, b) => a.order - b.order || a.id.localeCompare(b.id),
      ),
    }));

  const nodes: GraphNodeInput[] = topicEntries.map((entry) => ({
    id: entry.data.id,
    title: entry.data.title,
    trailId: entry.data.trailId,
    phaseId: entry.data.phaseId,
    prerequisites: entry.data.prerequisites,
    filePath: entry.filePath,
  }));

  const validation = validateGraph(nodes, trails);
  if (!validation.valid) {
    throw new Error(`Grafo de tópicos inválido:\n${validation.errors.join('\n')}`);
  }

  const trailMetaMap = new Map<string, CurriculumTrail>();
  const phaseMetaMap = new Map<string, TrailPhase>();
  for (const trail of trails) {
    trailMetaMap.set(trail.id, trail);
    for (const phase of trail.phases) {
      phaseMetaMap.set(`${trail.id}::${phase.id}`, phase);
    }
  }

  const dependentsMap = new Map<string, string[]>();
  for (const entry of topicEntries) {
    dependentsMap.set(entry.data.id, []);
  }
  for (const entry of topicEntries) {
    for (const prereqId of entry.data.prerequisites) {
      const list = dependentsMap.get(prereqId);
      if (list) {
        list.push(entry.data.id);
      }
    }
  }
  for (const list of dependentsMap.values()) {
    list.sort((a, b) => a.localeCompare(b));
  }

  const entriesById: Record<string, CollectionEntry<'topics'>> = {};
  const topics: CurriculumTopic[] = topicEntries.map((entry) => {
    const data = entry.data;
    entriesById[data.id] = entry;

    const trailMeta = trailMetaMap.get(data.trailId);
    const phaseMeta = phaseMetaMap.get(`${data.trailId}::${data.phaseId}`);

    return {
      id: data.id,
      trailId: data.trailId,
      trailTitle: trailMeta?.title ?? data.trailId,
      phaseId: data.phaseId,
      phaseTitle: phaseMeta?.title ?? data.phaseId,
      order: data.order,
      title: data.title,
      summary: data.summary,
      prerequisites: [...data.prerequisites],
      dependents: dependentsMap.get(data.id) ?? [],
      level: validation.levels[data.id] ?? 0,
      reviewStatus: data.review.status,
      href: `/topics/${data.id}`,
    };
  });

  topics.sort((a, b) => {
    if (a.level !== b.level) {
      return a.level - b.level;
    }
    const trailOrderA = trailMetaMap.get(a.trailId)?.order ?? Number.MAX_SAFE_INTEGER;
    const trailOrderB = trailMetaMap.get(b.trailId)?.order ?? Number.MAX_SAFE_INTEGER;
    if (trailOrderA !== trailOrderB) {
      return trailOrderA - trailOrderB;
    }
    const phaseOrderA =
      phaseMetaMap.get(`${a.trailId}::${a.phaseId}`)?.order ?? Number.MAX_SAFE_INTEGER;
    const phaseOrderB =
      phaseMetaMap.get(`${b.trailId}::${b.phaseId}`)?.order ?? Number.MAX_SAFE_INTEGER;
    if (phaseOrderA !== phaseOrderB) {
      return phaseOrderA - phaseOrderB;
    }
    if (a.order !== b.order) {
      return a.order - b.order;
    }
    return a.id.localeCompare(b.id);
  });

  const topicsById: Record<string, CurriculumTopic> = {};
  for (const topic of topics) {
    topicsById[topic.id] = topic;
  }

  return {
    topics,
    trails,
    topicsById,
    entriesById,
    validation,
  };
}
