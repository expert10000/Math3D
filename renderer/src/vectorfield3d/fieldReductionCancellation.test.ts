import { afterEach, expect, it, vi } from "vitest";
import { fieldStudies } from "./fieldStudies";
import { runScientificReduction } from "./runFieldTimeline";

const request = { differenceSurface: { a: fieldStudies[0].document, b: fieldStudies[1].document,
  clip: [[-1, 1], [-1, 1], [-1, 1]], level: 1, budget: 100, transfers: {} } } as const;

afterEach(() => vi.unstubAllGlobals());

it("allocates no worker for a cancelled source load", async () => {
  const create = vi.fn();
  vi.stubGlobal("Worker", create);
  const controller = new AbortController(); controller.abort();
  await expect(runScientificReduction(request, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(create).not.toHaveBeenCalled();
});

it("terminates old work while a new reduction can publish", async () => {
  const terminate = vi.fn();
  const workers: FakeWorker[] = [];
  class FakeWorker {
    onmessage?: (event: {data: {ok: boolean; result: string}}) => void;
    constructor() { workers.push(this); }
    postMessage() {}
    terminate = terminate;
  }
  vi.stubGlobal("Worker", FakeWorker);
  const old = new AbortController(), fresh = new AbortController();
  const stale = runScientificReduction<string>(request, old.signal);
  old.abort();
  const next = runScientificReduction<string>(request, fresh.signal);
  workers[1]!.onmessage!({ data: { ok: true, result: "current" } });
  await expect(stale).rejects.toMatchObject({ name: "AbortError" });
  await expect(next).resolves.toBe("current");
  expect(terminate).toHaveBeenCalledTimes(2);
  fresh.abort(); expect(terminate).toHaveBeenCalledTimes(2);
});
