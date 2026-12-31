import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { topicSchema, trailSchema } from './schemas/content';

const trails = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './content/trails' }),
  schema: trailSchema,
});

const topics = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/topics' }),
  schema: topicSchema,
});

export const collections = { trails, topics };

export {
  normalizePrereq,
  prerequisiteRefSchema,
  toTopicKey,
  type NormalizedPrereq,
} from './schemas/content';
