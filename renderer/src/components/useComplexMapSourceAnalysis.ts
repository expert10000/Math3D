import { useCallback, useEffect, useRef, useState } from 'react';
import { complexMapAnalysisKey, type ComplexMapAnalysis } from '../math/complexMapAnalysis';
import { ComplexMapAnalysisWorkerClient } from '../math/complexMapAnalysisWorkerClient';
import type { ComplexMapSweepSpec } from '../math/complexMapSweep';

export type ComplexMapAnalysisState = 'idle' | 'running' | 'ready' | 'cancelled' | 'error';
type Packet = { key: string | null; state: ComplexMapAnalysisState; analysis: ComplexMapAnalysis | null; error?: string };

export function useComplexMapSourceAnalysis(spec: ComplexMapSweepSpec | null, active: boolean) {
  const client = useRef<ComplexMapAnalysisWorkerClient | null>(null);
  if (!client.current) client.current = new ComplexMapAnalysisWorkerClient();
  const key = spec ? complexMapAnalysisKey(spec) : null;
  const [retryCount, setRetryCount] = useState(0);
  const epoch = useRef(0);
  const [packet, setPacket] = useState<Packet>({ key: null, state: 'idle', analysis: null });
  useEffect(() => () => client.current?.dispose(), []);
  useEffect(() => {
    let current = true;
    const requestEpoch = ++epoch.current;
    if (!spec || !active) {
      if (!spec) client.current!.clear(); else client.current!.cancel();
      setPacket({ key, state: 'idle', analysis: null });
      return;
    }
    setPacket({ key, state: 'running', analysis: null });
    void client.current!.run(spec).then(analysis => {
      if (current && requestEpoch === epoch.current) setPacket({ key, state: 'ready', analysis });
    }).catch(error => {
      if (current && requestEpoch === epoch.current && error.name !== 'AbortError') setPacket({ key, state: 'error', analysis: null, error: error.message });
    });
    return () => { current = false; client.current!.cancel(); };
    // The mathematical key deliberately excludes display scale, clipping and mesh sampling.
  }, [key, active, retryCount]);
  const cancel = useCallback(() => {
    epoch.current++;
    client.current!.cancel();
    setPacket({ key, state: 'cancelled', analysis: null });
  }, [key]);
  const retry = useCallback(() => setRetryCount(n => n + 1), []);
  // Hide the previous source's result during the render before the effect starts its replacement.
  const matching = active && packet.key === key;
  const state: ComplexMapAnalysisState = !active || !key ? 'idle' : matching ? packet.state : 'running';
  return { state, analysis: matching && state === 'ready' ? packet.analysis : null, error: matching ? packet.error : undefined, cancel, retry };
}
export type ComplexMapSourceAnalysisJob = ReturnType<typeof useComplexMapSourceAnalysis>;
