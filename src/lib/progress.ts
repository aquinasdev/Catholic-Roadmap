export type TopicStatus = 'todo' | 'reading' | 'done';

export interface TopicProgress {
  status: TopicStatus;
  notes: string;
  updatedAt: string;
}

export interface ProgressStoreData {
  version: 1;
  updatedAt: string;
  topics: Record<string, TopicProgress>;
}

export type ImportResult =
  | { ok: true; data: ProgressStoreData; importedCount: number }
  | { ok: false; error: string };

export const STORAGE_KEY = 'curriculo-catolico:progress:v1';
export const PROGRESS_CHANGE_EVENT = 'curriculo-catolico:progress-change';

export const TOPIC_STATUS_LABELS: Record<TopicStatus, string> = {
  todo: 'A estudar',
  reading: 'Estudando',
  done: 'Concluído',
};

const VALID_STATUSES: readonly TopicStatus[] = ['todo', 'reading', 'done'];

function nowIso(): string {
  return new Date().toISOString();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getDefaultStorage(): Storage | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function isTopicStatus(value: unknown): value is TopicStatus {
  return typeof value === 'string' && (VALID_STATUSES as readonly string[]).includes(value);
}

export function createEmptyProgressStore(): ProgressStoreData {
  return {
    version: 1,
    updatedAt: '',
    topics: {},
  };
}

export function getDefaultTopicProgress(): TopicProgress {
  return {
    status: 'todo',
    notes: '',
    updatedAt: '',
  };
}

export function parseProgressJson(
  rawJson: string,
): { ok: true; data: ProgressStoreData } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'O arquivo não contém um JSON válido.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: 'Formato inválido: o JSON precisa ser um objeto.',
    };
  }

  if (parsed.version !== undefined && parsed.version !== 1) {
    return {
      ok: false,
      error: `Versão de progresso não suportada (${String(parsed.version)}). Esperado: 1.`,
    };
  }

  if (!isPlainObject(parsed.topics)) {
    return {
      ok: false,
      error: 'Formato inválido: o campo "topics" deve ser um objeto mapeando IDs de tópicos.',
    };
  }

  const sanitizedTopics: Record<string, TopicProgress> = {};
  for (const [topicId, rawEntry] of Object.entries(parsed.topics)) {
    if (!topicId.trim()) {
      return {
        ok: false,
        error: 'Formato inválido: encontrado ID de tópico vazio em "topics".',
      };
    }

    if (!isPlainObject(rawEntry)) {
      return {
        ok: false,
        error: `Formato inválido no tópico "${topicId}": esperado um objeto de progresso.`,
      };
    }

    if (!isTopicStatus(rawEntry.status)) {
      return {
        ok: false,
        error: `Status inválido no tópico "${topicId}": use "todo", "reading" ou "done".`,
      };
    }

    if (rawEntry.notes !== undefined && typeof rawEntry.notes !== 'string') {
      return {
        ok: false,
        error: `Notas inválidas no tópico "${topicId}": o campo "notes" deve ser texto.`,
      };
    }

    const updatedAt =
      typeof rawEntry.updatedAt === 'string' ? rawEntry.updatedAt : nowIso();

    sanitizedTopics[topicId] = {
      status: rawEntry.status,
      notes: rawEntry.notes ?? '',
      updatedAt,
    };
  }

  return {
    ok: true,
    data: {
      version: 1,
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso(),
      topics: sanitizedTopics,
    },
  };
}

export function loadProgress(storage: Storage | undefined = getDefaultStorage()): ProgressStoreData {
  if (!storage) {
    return createEmptyProgressStore();
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return createEmptyProgressStore();
    }

    const parsed = parseProgressJson(raw);
    if (!parsed.ok) {
      return createEmptyProgressStore();
    }

    return parsed.data;
  } catch {
    return createEmptyProgressStore();
  }
}

export function saveProgress(
  data: ProgressStoreData,
  storage: Storage | undefined = getDefaultStorage(),
): void {
  if (!storage) {
    return;
  }

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota/availability errors gracefully
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PROGRESS_CHANGE_EVENT));
  }
}

function extractLegacyTopicId(topicKey: string): string | null {
  const colonIndex = topicKey.indexOf(':');
  if (colonIndex === -1) {
    return null;
  }
  const topicId = topicKey.slice(colonIndex + 1);
  return topicId.length > 0 ? topicId : null;
}

export function getTopicProgress(
  topicId: string,
  data?: ProgressStoreData,
): TopicProgress {
  const store = data ?? loadProgress();
  if (store.topics[topicId]) {
    return store.topics[topicId];
  }
  const legacyId = extractLegacyTopicId(topicId);
  if (legacyId && store.topics[legacyId]) {
    return store.topics[legacyId];
  }
  return getDefaultTopicProgress();
}

export function updateTopicProgress(
  topicId: string,
  patch: Partial<Pick<TopicProgress, 'status' | 'notes'>>,
  storage: Storage | undefined = getDefaultStorage(),
): ProgressStoreData {
  const currentStore = loadProgress(storage);
  const legacyId = extractLegacyTopicId(topicId);
  const existing =
    currentStore.topics[topicId] ??
    (legacyId ? currentStore.topics[legacyId] : undefined) ??
    getDefaultTopicProgress();
  const timestamp = nowIso();

  const updatedTopic: TopicProgress = {
    status: patch.status ?? existing.status,
    notes: patch.notes ?? existing.notes,
    updatedAt: timestamp,
  };

  const nextTopics: Record<string, TopicProgress> = {
    ...currentStore.topics,
    [topicId]: updatedTopic,
  };
  if (legacyId && legacyId !== topicId && legacyId in nextTopics) {
    delete nextTopics[legacyId];
  }

  const nextStore: ProgressStoreData = {
    version: 1,
    updatedAt: timestamp,
    topics: nextTopics,
  };

  saveProgress(nextStore, storage);
  return nextStore;
}

export function setTopicStatus(
  topicId: string,
  status: TopicStatus,
  storage: Storage | undefined = getDefaultStorage(),
): ProgressStoreData {
  return updateTopicProgress(topicId, { status }, storage);
}

export function setTopicNotes(
  topicId: string,
  notes: string,
  storage: Storage | undefined = getDefaultStorage(),
): ProgressStoreData {
  return updateTopicProgress(topicId, { notes }, storage);
}

export function serializeProgress(data?: ProgressStoreData): string {
  const store = data ?? loadProgress();
  return JSON.stringify(
    {
      version: 1,
      updatedAt: store.updatedAt || nowIso(),
      topics: store.topics,
    },
    null,
    2,
  );
}

export function importProgressJson(
  rawJson: string,
  mode: 'replace' | 'merge' = 'replace',
  storage: Storage | undefined = getDefaultStorage(),
): ImportResult {
  const parsed = parseProgressJson(rawJson);
  if (!parsed.ok) {
    return parsed;
  }

  const importedCount = Object.keys(parsed.data.topics).length;
  const timestamp = nowIso();

  let nextStore: ProgressStoreData;
  if (mode === 'merge') {
    const existing = loadProgress(storage);
    nextStore = {
      version: 1,
      updatedAt: timestamp,
      topics: {
        ...existing.topics,
        ...parsed.data.topics,
      },
    };
  } else {
    nextStore = {
      version: 1,
      updatedAt: timestamp,
      topics: parsed.data.topics,
    };
  }

  saveProgress(nextStore, storage);
  return {
    ok: true,
    data: nextStore,
    importedCount,
  };
}

export function downloadProgressJson(
  data?: ProgressStoreData,
  filename?: string,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const datePart = new Date().toISOString().slice(0, 10);
  const resolvedFilename =
    filename ?? `curriculo-catolico-progresso-${datePart}.json`;
  const json = serializeProgress(data);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = resolvedFilename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function subscribeProgress(
  callback: (data: ProgressStoreData) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleLocalChange = () => {
    callback(loadProgress());
  };

  const handleStorageEvent = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      callback(loadProgress());
    }
  };

  window.addEventListener(PROGRESS_CHANGE_EVENT, handleLocalChange);
  window.addEventListener('storage', handleStorageEvent);

  return () => {
    window.removeEventListener(PROGRESS_CHANGE_EVENT, handleLocalChange);
    window.removeEventListener('storage', handleStorageEvent);
  };
}
