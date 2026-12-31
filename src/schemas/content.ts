import { z } from 'astro/zod';

export const slugSchema = z
  .string()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Use formato kebab-case (apenas letras minúsculas, números e hífens)',
  );

export const prerequisiteRefSchema = z
  .string()
  .regex(
    /^[a-z0-9-]+(?::[a-z0-9-]+)?$/,
    'Use "topico-id" ou "trilha-id:topico-id" (apenas letras minúsculas, números e hífens)',
  );

export interface NormalizedPrereq {
  key: string;
  trailId: string;
  topicId: string;
  isExternal: boolean;
}

export function toTopicKey(trailId: string, topicId: string): string {
  return `${trailId}:${topicId}`;
}

export function normalizePrereq(
  ref: string,
  currentTrailId: string,
): NormalizedPrereq {
  const colonIndex = ref.indexOf(':');
  if (colonIndex === -1) {
    return {
      key: toTopicKey(currentTrailId, ref),
      trailId: currentTrailId,
      topicId: ref,
      isExternal: false,
    };
  }

  const trailId = ref.slice(0, colonIndex);
  const topicId = ref.slice(colonIndex + 1);
  return {
    key: toTopicKey(trailId, topicId),
    trailId,
    topicId,
    isExternal: trailId !== currentTrailId,
  };
}

export const trailPhaseSchema = z.object({
  id: slugSchema,
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  order: z.number().int().nonnegative(),
});

export const trailSchema = z.object({
  id: slugSchema,
  title: z.string().min(1),
  description: z.string().min(1),
  order: z.number().int().nonnegative(),
  phases: z.array(trailPhaseSchema).min(1),
});

export const canonicalRefSchema = z.object({
  type: z.enum([
    'cic',
    'scripture',
    'council',
    'encyclical',
    'apostolic-document',
    'church-father',
    'canon-law',
    'other',
  ]),
  label: z.string().min(1),
  ref: z.string().min(1),
  url: z.url().optional(),
});

export const sourceSchema = z.object({
  title: z.string().min(1),
  author: z.string().min(1).optional(),
  url: z.url().optional(),
  accessType: z.enum([
    'official-free',
    'public-domain',
    'external-free',
    'paid-book',
    'reference-only',
  ]),
  notes: z.string().min(1).optional(),
});

export const authorityMapSchema = z.object({
  doctrine: z.array(z.string().min(1)),
  theologicalSchools: z.array(z.string().min(1)),
  devotion: z.array(z.string().min(1)),
});

export const selfCheckSchema = z.object({
  question: z.string().min(1),
  guidance: z.string().min(1).optional(),
});

export const reviewSchema = z.object({
  status: z.enum(['draft', 'in-review', 'approved', 'needs-revision']),
  reviewer: z.string().min(1).optional(),
  reviewedAt: z.coerce.date().optional(),
  notes: z.string().min(1).optional(),
});

export const topicSchema = z.object({
  id: slugSchema,
  trailId: slugSchema,
  phaseId: slugSchema,
  order: z.number().int().nonnegative(),
  title: z.string().min(1),
  summary: z.string().min(1),
  prerequisites: z.array(prerequisiteRefSchema).default([]),
  canonicalRefs: z.array(canonicalRefSchema).default([]),
  sources: z.array(sourceSchema).default([]),
  authorityMap: authorityMapSchema,
  selfCheck: z.array(selfCheckSchema).default([]),
  review: reviewSchema,
});

export type TrailPhase = z.infer<typeof trailPhaseSchema>;
export type Trail = z.infer<typeof trailSchema>;
export type CanonicalRef = z.infer<typeof canonicalRefSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type AuthorityMap = z.infer<typeof authorityMapSchema>;
export type SelfCheckItem = z.infer<typeof selfCheckSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type TopicFrontmatter = z.infer<typeof topicSchema>;
