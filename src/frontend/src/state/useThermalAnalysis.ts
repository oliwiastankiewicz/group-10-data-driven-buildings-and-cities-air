import { useEffect, useState } from 'react';
import { fetchThermal } from '../api/analysis';
import type { AnalysisQuery, ThermalResponse } from '../api/contracts';

export function useThermalAnalysis(query: AnalysisQuery, enabled: boolean) {
  const key = enabled ? JSON.stringify(query) : '';
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: ThermalResponse; error?: string }>({ key: '' });
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let current = true;
    setResult({ key });
    fetchThermal(JSON.parse(key), controller.signal).then(
      (data) => { if (current) setResult({ key, data }); },
      () => { if (current) setResult({ key, error: 'Thermal analysis is unavailable. Please try again.' }); }
    );
    return () => { current = false; controller.abort(); };
  }, [key, attempt]);
  const matching = result.key === key && enabled;
  return {
    data: matching ? result.data : undefined,
    error: matching ? result.error : undefined,
    loading: enabled && (!matching || (!result.data && !result.error)),
    retry: () => setAttempt((value) => value + 1)
  };
}
