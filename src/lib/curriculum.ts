import { getCollection, type CollectionEntry } from 'astro:content';
import {
  buildTrailGraphs,
  validateGraph,
  type GraphNodeInput,
  type GraphValidationResult,
  type TrailGraph,
} from './graph.ts';
import {
  normalizePrereq,
  toTopicKey,
  type NormalizedPrereq,
  type TopicFrontmatter,
  type Trail,
  type TrailPhase,
} from '../schemas/content.ts';

export interface CurriculumTopic {
  key: string;
  id: string;
  trailId: string;
  trailTitle: string;
  phaseId: string;
  phaseTitle: string;
  order: number;
  title: string;
  summary: string;
  prerequisites: string[];
  normalizedPrerequisites: NormalizedPrereq[];
  dependents: string[];
  dependentKeys: string[];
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
  topicsByKey: Record<string, CurriculumTopic>;
  entriesById: Record<string, CollectionEntry<'topics'>>;
  trailGraphs: Record<string, TrailGraph>;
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

  const generatedGraphs = buildTrailGraphs(nodes, trails);

  const trailMetaMap = new Map<string, CurriculumTrail>();
  const phaseMetaMap = new Map<string, TrailPhase>();
  for (const trail of trails) {
    trailMetaMap.set(trail.id, trail);
    for (const phase of trail.phases) {
      phaseMetaMap.set(`${trail.id}::${phase.id}`, phase);
    }
  }

  const dependentKeysMap = new Map<string, string[]>();
  const dependentIdsMap = new Map<string, string[]>();
  const normalizedPrereqsMap = new Map<string, NormalizedPrereq[]>();

  for (const entry of topicEntries) {
    const key = toTopicKey(entry.data.trailId, entry.data.id);
    dependentKeysMap.set(key, []);
    dependentIdsMap.set(key, []);
    normalizedPrereqsMap.set(
      key,
      entry.data.prerequisites.map((ref) =>
        normalizePrereq(ref, entry.data.trailId),
      ),
    );
  }

  for (const entry of topicEntries) {
    const key = toTopicKey(entry.data.trailId, entry.data.id);
    for (const prereq of normalizedPrereqsMap.get(key) ?? []) {
      const keyList = dependentKeysMap.get(prereq.key);
      if (keyList) {
        keyList.push(key);
      }
      const idList = dependentIdsMap.get(prereq.key);
      if (idList) {
        idList.push(entry.data.id);
      }
    }
  }

  for (const list of dependentKeysMap.values()) {
    list.sort((a, b) => a.localeCompare(b));
  }
  for (const list of dependentIdsMap.values()) {
    list.sort((a, b) => a.localeCompare(b));
  }

  const entriesById: Record<string, CollectionEntry<'topics'>> = {};
  const topics: CurriculumTopic[] = topicEntries.map((entry) => {
    const data = entry.data;
    const key = toTopicKey(data.trailId, data.id);
    entriesById[data.id] = entry;

    const trailMeta = trailMetaMap.get(data.trailId);
    const phaseMeta = phaseMetaMap.get(`${data.trailId}::${data.phaseId}`);

    return {
      key,
      id: data.id,
      trailId: data.trailId,
      trailTitle: trailMeta?.title ?? data.trailId,
      phaseId: data.phaseId,
      phaseTitle: phaseMeta?.title ?? data.phaseId,
      order: data.order,
      title: data.title,
      summary: data.summary,
      prerequisites: [...data.prerequisites],
      normalizedPrerequisites: normalizedPrereqsMap.get(key) ?? [],
      dependents: dependentIdsMap.get(key) ?? [],
      dependentKeys: dependentKeysMap.get(key) ?? [],
      level: validation.levels[key] ?? 0,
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
    return a.key.localeCompare(b.key);
  });

  const topicsById: Record<string, CurriculumTopic> = {};
  const topicsByKey: Record<string, CurriculumTopic> = {};
  for (const topic of topics) {
    topicsById[topic.id] = topic;
    topicsByKey[topic.key] = topic;
  }

  return {
    topics,
    trails,
    topicsById,
    topicsByKey,
    entriesById,
    trailGraphs: generatedGraphs.trails,
    validation,
  };
}
