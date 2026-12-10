/// <reference lib="webworker" />
import { computeComplexMapTask, complexMapTaskTransferBuffers } from '../math/complexMapTasks';
import { COMPLEX_MAP_TASK_VERSION, type ComplexMapTaskRequest } from './complexMapTaskProtocol';
const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (event: MessageEvent<ComplexMapTaskRequest>) => {
  const { version, requestId, key, task } = event.data;
  const identity = { version: COMPLEX_MAP_TASK_VERSION, requestId, key, kind: task.kind };
  try {
    if (version !== COMPLEX_MAP_TASK_VERSION || key !== `${task.kind}:${requestId}`) throw new Error('Invalid Complex calculation request.');
    const result = computeComplexMapTask(task);
    scope.postMessage({ ...identity, type: 'result', result }, complexMapTaskTransferBuffers(result));
  } catch (error) {
    scope.postMessage({ ...identity, type: 'error', error: error instanceof Error ? error.message : String(error) });
  }
};
