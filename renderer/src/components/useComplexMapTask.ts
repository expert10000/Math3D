import { useCallback, useEffect, useRef, useState } from 'react';
import { ComplexMapTaskWorkerClient } from '../math/complexMapTaskWorkerClient';
import type { ComplexMapTask, ComplexMapTaskResult } from '../math/complexMapTasks';

export function useComplexMapTask<T extends ComplexMapTask>(task: T | null, inputKey?: string) {
  const client = useRef<ComplexMapTaskWorkerClient | null>(null);
  if (!client.current) client.current = new ComplexMapTaskWorkerClient();
  // Derived jobs key their numerical input by the producing job's complete input key.
  // This avoids repeatedly serializing potentially large continuation tracks on render.
  const key = task ? inputKey ?? JSON.stringify(task) : null;
  const epoch = useRef(0);
  const [retryCount, setRetryCount] = useState(0);
  type State = 'idle' | 'running' | 'ready' | 'cancelled' | 'error';
  const [packet, setPacket] = useState<{ key: string | null; state: State; value: ComplexMapTaskResult<T['kind']> | null; error?: string }>({ key: null, state: 'idle', value: null });
  useEffect(() => () => client.current!.dispose(), []);
  useEffect(() => {
    const generation = ++epoch.current;
    if (!task) { client.current!.cancel(); setPacket({ key, state: 'idle', value: null }); return; }
    setPacket({ key, state: 'running', value: null });
    void client.current!.run(task).then(value => {
      if (epoch.current === generation) setPacket({ key, state: 'ready', value, error: undefined });
    }).catch(error => {
      if (epoch.current === generation && error.name !== 'AbortError') setPacket({ key, state: 'error', value: null, error: error.message });
    });
    return () => { epoch.current++; client.current!.cancel(); };
    // Data keys include every input used by this calculation; render identity is irrelevant.
  }, [key, retryCount]);
  const cancel = useCallback(() => { epoch.current++; client.current!.cancel(); setPacket({ key, state: 'cancelled', value: null }); }, [key]);
  const retry = useCallback(() => setRetryCount(n => n + 1), []);
  const matching = key !== null && packet.key === key;
  return { key, state: !key ? 'idle' as const : matching ? packet.state : 'running' as const, value: matching && packet.state === 'ready' ? packet.value : null, error: matching ? packet.error : undefined, cancel, retry };
}
