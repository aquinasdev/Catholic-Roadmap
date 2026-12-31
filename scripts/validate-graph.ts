import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import { topicSchema, trailSchema, type Trail } from '../src/schemas/content.ts';
import {
  buildTrailGraphs,
  validateGraph,
  type GeneratedGraphsData,
  type GraphNodeInput,
  type GraphValidationResult,
} from '../src/lib/graph.ts';

export {
  buildTrailGraphs,
  validateGraph,
  type GeneratedGraphsData,
  type GraphNodeInput,
  type GraphValidationResult,
};

function writeGeneratedGraphs(rootDir: string, data: GeneratedGraphsData): string {
  const outputPath = path.join(rootDir, 'src', 'generated', 'graphs.json');
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return path.relative(rootDir, outputPath).replaceAll('\\', '/');
}

function formatZodIssues(
  issues: Array<{ path: PropertyKey[]; message: string }>,
): string {
  return issues
    .map((issue) => {
      const fieldPath = issue.path.length > 0 ? issue.path.map(String).join('.') : '(raiz)';
      return `    - ${fieldPath}: ${issue.message}`;
    })
    .join('\n');
}

function collectFilesRecursively(dir: string, extension: string): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(fullPath, extension));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(extension)) {
      results.push(fullPath);
    }
  }

  return results.sort((a, b) => a.localeCompare(b));
}

export function validateWorkspaceGraph(
  rootDir = process.cwd(),
): GraphValidationResult {
  const trailsDir = path.join(rootDir, 'content', 'trails');
  const topicsDir = path.join(rootDir, 'content', 'topics');

  const trailFiles = collectFilesRecursively(trailsDir, '.json');
  const topicFiles = collectFilesRecursively(topicsDir, '.md');

  const schemaErrors: string[] = [];
  const trails: Trail[] = [];

  for (const filePath of trailFiles) {
    const relativePath = path.relative(rootDir, filePath).replaceAll('\\', '/');
    let rawJson: unknown;

    try {
      rawJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      schemaErrors.push(`JSON inválido em ${relativePath}: ${message}`);
      continue;
    }

    const parsed = trailSchema.safeParse(rawJson);
    if (!parsed.success) {
      schemaErrors.push(
        `Schema inválido na trilha ${relativePath}:\n${formatZodIssues(parsed.error.issues)}`,
      );
      continue;
    }

    trails.push(parsed.data);
  }

  const nodes: GraphNodeInput[] = [];

  for (const filePath of topicFiles) {
    const relativePath = path.relative(rootDir, filePath).replaceAll('\\', '/');
    let frontmatter: unknown;

    try {
      const content = fs.readFileSync(filePath, 'utf8');
      frontmatter = matter(content).data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      schemaErrors.push(`Frontmatter inválido em ${relativePath}: ${message}`);
      continue;
    }

    const parsed = topicSchema.safeParse(frontmatter);
    if (!parsed.success) {
      schemaErrors.push(
        `Schema inválido no tópico ${relativePath}:\n${formatZodIssues(parsed.error.issues)}`,
      );
      continue;
    }

    nodes.push({
      id: parsed.data.id,
      title: parsed.data.title,
      trailId: parsed.data.trailId,
      phaseId: parsed.data.phaseId,
      prerequisites: parsed.data.prerequisites,
      filePath: relativePath,
    });
  }

  if (schemaErrors.length > 0) {
    return {
      valid: false,
      errors: schemaErrors,
      nodeCount: nodes.length,
      edgeCount: 0,
      topologicalOrder: [],
      levels: {},
      maxLevel: -1,
      nodesByLevel: {},
    };
  }

  if (nodes.length === 0) {
    const outputPath = writeGeneratedGraphs(rootDir, { trails: {} });
    console.log('Nenhum tópico encontrado em content/topics/. Grafo vazio válido.');
    console.log(`- Grafos gerados em ${outputPath} (0 trilhas)`);
    return {
      valid: true,
      errors: [],
      nodeCount: 0,
      edgeCount: 0,
      topologicalOrder: [],
      levels: {},
      maxLevel: -1,
      nodesByLevel: {},
    };
  }

  const result = validateGraph(nodes, trails);

  if (result.valid) {
    const generatedGraphs = buildTrailGraphs(nodes, trails);
    const outputPath = writeGeneratedGraphs(rootDir, generatedGraphs);
    const trailCount = Object.keys(generatedGraphs.trails).length;

    console.log('Grafo de tópicos válido!');
    console.log(`- Tópicos: ${result.nodeCount}`);
    console.log(`- Arestas (pré-requisitos): ${result.edgeCount}`);
    console.log(`- Nível topológico máximo: ${result.maxLevel}`);
    console.log(`- Grafos gerados em ${outputPath} (${trailCount} ${trailCount === 1 ? 'trilha' : 'trilhas'})`);
    console.log('- Distribuição por nível topológico:');

    for (let level = 0; level <= result.maxLevel; level += 1) {
      const ids = result.nodesByLevel[level] ?? [];
      console.log(`  Nível ${level}: ${ids.join(', ')}`);
    }
  }

  return result;
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const result = validateWorkspaceGraph();
  if (!result.valid) {
    console.error('\nFalha na validação do grafo:');
    for (const error of result.errors) {
      console.error(`- ${error}`);
    }
    process.exit(1);
  }
}
