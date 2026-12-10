import { useEffect, useState } from 'react';
import type { AnalysisQuery } from '../api/contracts';

export function useAnalysis<T>(query: AnalysisQuery, enabled: boolean, fetcher: (query: AnalysisQuery, signal?: AbortSignal) => Promise<T>, label: string) {
  const key = enabled ? JSON.stringify(query) : '';
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>({ key: '' });
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let current = true;
    setResult({ key });
    fetcher(JSON.parse(key), controller.signal).then(
      (data) => { if (current) setResult({ key, data }); },
      () => { if (current) setResult({ key, error: `${label} analysis is unavailable. Please try again.` }); }
    );
    return () => { current = false; controller.abort(); };
  }, [key, attempt, fetcher, label]);
  const matching = result.key === key && enabled;
  return {
    data: matching ? result.data : undefined,
    error: matching ? result.error : undefined,
    loading: enabled && (!matching || (!result.data && !result.error)),
    retry: () => setAttempt((value) => value + 1)
  };
}
