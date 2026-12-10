import { afterEach, describe, expect, it, vi } from 'vitest';
import { complexMapAnalysisKey, complexMapAnalysisSource, computeComplexMapAnalysisData } from './complexMapAnalysis';
import { ComplexMapAnalysisWorkerClient, type ComplexMapAnalysisWorkerPort } from './complexMapAnalysisWorkerClient';
import type { ComplexMapSweepSpec } from './complexMapSweep';
import type { ComplexMapAnalysisRequest } from '../workers/complexMapAnalysisProtocol';

const spec: ComplexMapSweepSpec = {
  inputMode: 'fz', fExpr: 'z^2', reExpr: 'u', imExpr: 'v', uMin: -2, uMax: 2, vMin: -2, vMax: 2, nu: 25, nv: 25,
  sweepAxis: 'u', outputMode: 'sweep', wScale: 1, clampAbs: null, showIsolines: false, isolinesCountU: 7, isolinesCountV: 7,
  mapMode: 'standard', sheetCount: 2, sheetMode: 'all', sheetIndex: 0, branchCutAngle: 0,
};
class Port {
  onmessage: Worker['onmessage'] = null;
  onerror: Worker['onerror'] = null;
  onmessageerror: Worker['onmessageerror'] = null;
  request: ComplexMapAnalysisRequest | undefined;
  terminate = vi.fn();
  postMessage = vi.fn((request: ComplexMapAnalysisRequest) => { this.request = request; });
  response() {
    const request = this.request!;
    return { type: 'source-result', requestId: request.requestId, sourceKey: request.sourceKey, version: request.version, result: structuredClone(computeComplexMapAnalysisData(request.source)) };
  }
  send(message: unknown = this.response()) { this.onmessage?.call(this as unknown as Worker, new MessageEvent('message', { data: message })); }
}
const clients: ComplexMapAnalysisWorkerClient[] = [];
const fixture = (timeoutMs = 30000) => {
  const ports: Port[] = [];
  const client = new ComplexMapAnalysisWorkerClient({ timeoutMs, createWorker: () => { const port = new Port(); ports.push(port); return port as unknown as ComplexMapAnalysisWorkerPort; } });
  clients.push(client);
  return { client, ports };
};
afterEach(() => { clients.splice(0).forEach(client => client.dispose()); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Complex source analysis worker lifecycle', () => {
  it('posts only a neutral source, accepts cloneable numerical data and rebuilds the evaluator', async () => {
    const { client, ports } = fixture();
    const source = { ...spec, algebraicEquation: 'w^3-w-z=0', mapMode: 'riemann' as const, sheetCount: 3, wScale: 7, clampAbs: .1 };
    const pending = client.run(source);
    expect(ports[0].request!.source.wScale).toBe(1);
    expect(ports[0].request!.source.clampAbs).toBeNull();
    const wire = ports[0].response();
    expect('algebraic' in wire.result).toBe(false);
    expect(() => structuredClone(wire)).not.toThrow();
    ports[0].send(wire);
    const result = await pending;
    expect(result.discriminant).toHaveLength(2);
    expect(result.algebraic!.degree).toBe(3);
    expect(result.algebraic!.rootsAt({ re: 1, im: 0 }).qualified).toBe(true);
    expect(result.generation).toBe(1);
    expect(ports[0].terminate).toHaveBeenCalledTimes(1);
    expect(ports[0].onmessage).toBeNull();
  });

  it('reuses display-only edits and invalidates active algebraic roots, including legacy specs', async () => {
    const { client, ports } = fixture();
    const source = { ...spec, algebraicEquation: 'w^2-z=0' };
    const initial = client.run(source); ports[0].send(); const result = await initial;
    expect(await client.run({ ...source, wScale: 3, outputMode: 'both', nu: 120, clampAbs: .2 })).toBe(result);
    expect(ports).toHaveLength(1);
    const changed = client.run({ ...source, sheetIndex: 1 }); ports[1].send();
    expect((await changed).generation).toBeGreaterThan(result.generation);
    expect(ports).toHaveLength(2);
  });

  it.each(['log(z)', 'sqrt(z-1)', 'exp(z)', '1/z', 'abs(z)'])('preserves numerical diagnostics through the wire for %s', async fExpr => {
    const { client, ports } = fixture();
    const pending = client.run({ ...spec, fExpr });
    const response = ports[0].response(); ports[0].send(response);
    const result = await pending;
    expect(result.features).toEqual(response.result.features);
    expect(result.critical).toEqual(response.result.critical);
    expect(result.source.fExpr).toBe(fExpr);
  });

  it('terminates obsolete work and rejects even already-queued late callbacks', async () => {
    const { client, ports } = fixture();
    const old = client.run({ ...spec, fExpr: '(z-1)^2' }).catch(error => error.name);
    const handler = ports[0].onmessage!, response = ports[0].response();
    const latest = client.run(spec);
    expect(await old).toBe('AbortError');
    expect(ports[0].terminate).toHaveBeenCalledTimes(1);
    handler.call(ports[0] as unknown as Worker, new MessageEvent('message', { data: response }));
    ports[1].send(); const result = await latest;
    expect(Math.abs(result.critical[0].z.re)).toBeLessThan(1e-6);
    expect(await client.run(spec)).toBe(result);
    expect(ports).toHaveLength(2);
  });

  it('cancels, retries and releases the completed cache when cleared or disposed', async () => {
    const { client, ports } = fixture();
    const first = client.run(spec).catch(error => error.name); client.cancel();
    expect(await first).toBe('AbortError');
    const retry = client.run(spec); ports[1].send(); const result = await retry;
    client.clear();
    const reopened = client.run(spec); ports[2].send();
    expect(await reopened).not.toBe(result);
    const other = client.run({ ...spec, fExpr: 'z^3' }).catch(error => error.name); client.dispose();
    expect(await other).toBe('AbortError');
    expect(ports.every(port => port.terminate.mock.calls.length === 1)).toBe(true);
  });

  it('ignores mismatched identities until its own response arrives', async () => {
    const { client, ports } = fixture(); let settled = false;
    const result = client.run(spec).then(value => { settled = true; return value; });
    const message = ports[0].response();
    ports[0].send({ ...message, requestId: message.requestId + 1 });
    ports[0].send({ ...message, sourceKey: 'other-source' });
    await Promise.resolve(); expect(settled).toBe(false);
    ports[0].send(message); await result; expect(settled).toBe(true);
  });

  it.each(['version', 'shape', 'source', 'nonfinite'] as const)('fails closed for an invalid %s response', async kind => {
    const { client, ports } = fixture();
    const pending = expect(client.run(spec)).rejects.toThrow(/version|invalid result/);
    const message = ports[0].response();
    if (kind === 'version') ports[0].send({ ...message, version: 'old' });
    if (kind === 'shape') ports[0].send({ ...message, result: {} });
    if (kind === 'source') ports[0].send({ ...message, result: { ...message.result, source: { ...spec, fExpr: 'z^3' } } });
    if (kind === 'nonfinite') ports[0].send({ ...message, result: { ...message.result, critical: [{ z: { re: NaN, im: 0 }, w: { re: 0, im: 0 } }] } });
    await pending; expect(ports[0].terminate).toHaveBeenCalledTimes(1);
  });

  it.each(['error', 'decode', 'computation'] as const)('cleans up after %s failure and allows retry', async kind => {
    vi.useFakeTimers(); const { client, ports } = fixture();
    const pending = expect(client.run(spec)).rejects.toThrow();
    if (kind === 'error') ports[0].onerror!.call(ports[0] as unknown as Worker, { message: 'failed to load' } as ErrorEvent);
    if (kind === 'decode') ports[0].onmessageerror!.call(ports[0] as unknown as Worker, new MessageEvent('messageerror'));
    if (kind === 'computation') ports[0].send({ ...ports[0].response(), type: 'source-error', error: 'root search failed' });
    await pending; expect(vi.getTimerCount()).toBe(0);
    expect(ports[0].onerror).toBeNull(); expect(ports[0].onmessageerror).toBeNull();
    const retry = client.run(spec); ports[1].send(); expect((await retry).features.points).toHaveLength(1);
  });

  it('bounds a stalled worker and removes its deadline on completion', async () => {
    vi.useFakeTimers(); const { client, ports } = fixture(25);
    const pending = expect(client.run(spec)).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(25); await pending;
    expect(ports[0].terminate).toHaveBeenCalledTimes(1); expect(vi.getTimerCount()).toBe(0);
    const retry = client.run(spec); ports[1].send(); await retry;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up constructor and postMessage failures without a synchronous fallback', async () => {
    let failFactory = true; const port = new Port();
    const client = new ComplexMapAnalysisWorkerClient({ createWorker: () => { if (failFactory) throw new Error('unavailable'); return port as unknown as ComplexMapAnalysisWorkerPort; } });
    clients.push(client);
    await expect(client.run(spec)).rejects.toThrow('unavailable');
    failFactory = false; port.postMessage.mockImplementationOnce(() => { throw new Error('cannot clone'); });
    await expect(client.run(spec)).rejects.toThrow('cannot clone');
    expect(port.terminate).toHaveBeenCalledTimes(1);
    const retry = client.run(spec); port.send(); await retry;
  });

  it('handles cancellation reentrantly during worker creation', async () => {
    const port = new Port(); let client: ComplexMapAnalysisWorkerClient;
    client = new ComplexMapAnalysisWorkerClient({ createWorker: () => { client.cancel(); return port as unknown as ComplexMapAnalysisWorkerPort; } }); clients.push(client);
    await expect(client.run(spec)).rejects.toMatchObject({ name: 'AbortError' });
    expect(port.terminate).toHaveBeenCalledTimes(1); expect(port.postMessage).not.toHaveBeenCalled();
  });

  it('executes the worker entry point with data-only replies and explicit source errors', async () => {
    const scope = { onmessage: null as ((event: MessageEvent) => void) | null, postMessage: vi.fn() };
    vi.stubGlobal('self', scope); vi.resetModules();
    await import('../workers/complexMapAnalysisWorker');
    const source = complexMapAnalysisSource({ ...spec, algebraicEquation: 'w^3-w-z=0' });
    const request = { type: 'analyze-source', requestId: 17, sourceKey: complexMapAnalysisKey(source), version: 'complex-map-source-analysis/1', source };
    scope.onmessage!(new MessageEvent('message', { data: request }));
    const reply = scope.postMessage.mock.calls[0][0];
    expect(reply.type).toBe('source-result'); expect(reply.result.discriminant).toHaveLength(2);
    expect(() => structuredClone(reply)).not.toThrow(); expect(reply.result.algebraic).toBeUndefined();
    const invalid = { ...source, fExpr: '(', algebraicEquation: undefined };
    scope.onmessage!(new MessageEvent('message', { data: { ...request, source: invalid, sourceKey: complexMapAnalysisKey(invalid) } }));
    expect(scope.postMessage.mock.calls[1][0].type).toBe('source-error');
  });
});
