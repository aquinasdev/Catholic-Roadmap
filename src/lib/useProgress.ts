import { useCallback, useEffect, useState } from 'react';
import {
  createEmptyProgressStore,
  downloadProgressJson,
  getTopicProgress,
  importProgressJson,
  loadProgress,
  setTopicNotes,
  setTopicStatus,
  subscribeProgress,
  type ImportResult,
  type ProgressStoreData,
  type TopicProgress,
  type TopicStatus,
} from './progress.ts';

export interface UseProgressResult {
  store: ProgressStoreData;
  hydrated: boolean;
  getProgress: (topicId: string) => TopicProgress;
  setStatus: (topicId: string, status: TopicStatus) => void;
  setNotes: (topicId: string, notes: string) => void;
  exportJson: (filename?: string) => void;
  importJson: (rawJson: string, mode?: 'replace' | 'merge') => ImportResult;
}

export function useProgress(): UseProgressResult {
  const [store, setStore] = useState<ProgressStoreData>(() =>
    createEmptyProgressStore(),
  );
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setStore(loadProgress());
    setHydrated(true);

    return subscribeProgress((nextStore) => {
      setStore(nextStore);
    });
  }, []);

  const getProgress = useCallback(
    (topicId: string): TopicProgress => getTopicProgress(topicId, store),
    [store],
  );

  const setStatus = useCallback((topicId: string, status: TopicStatus) => {
    const nextStore = setTopicStatus(topicId, status);
    setStore(nextStore);
  }, []);

  const setNotes = useCallback((topicId: string, notes: string) => {
    const nextStore = setTopicNotes(topicId, notes);
    setStore(nextStore);
  }, []);

  const exportJson = useCallback(
    (filename?: string) => {
      downloadProgressJson(store, filename);
    },
    [store],
  );

  const importJson = useCallback(
    (rawJson: string, mode: 'replace' | 'merge' = 'replace'): ImportResult => {
      const result = importProgressJson(rawJson, mode);
      if (result.ok) {
        setStore(result.data);
      }
      return result;
    },
    [],
  );

  return {
    store,
    hydrated,
    getProgress,
    setStatus,
    setNotes,
    exportJson,
    importJson,
  };
}
