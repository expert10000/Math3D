import { afterEach, describe, expect, it, vi } from "vitest";
import type { SageRunRequest } from "./sageSchemas";

const json = (body: unknown) => new Response(JSON.stringify(body), {
  headers: { "content-type": "application/json" },
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => { resolve = res; });
  return { promise, resolve };
}

const input: SageRunRequest = { jobId: "docker-cancel-race", backend: "docker",
  operation: "sage.symbolic.expand", params: { expression: "(x+y)^2", variables: ["x", "y"] } };
const completed = { engine: "sagemath", operation: input.operation, success: true,
  result: { text: "x^2 + 2*x*y + y^2" } };
const cancelled = { engine: "sagemath", operation: input.operation, success: false,
  error: "Sage Docker job cancelled.", errorCode: "cancelled" };

describe("browser Docker Sage cancellation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([completed, cancelled])("rejects a run response arriving before the cancel acknowledgement ($success)", async payload => {
    vi.resetModules();
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    const runReply = deferred<Response>(), cancelReply = deferred<Response>();
    const fetchMock = vi.fn((url: string, _init?: RequestInit) =>
      url.endsWith("/run") ? runReply.promise : cancelReply.promise);
    vi.stubGlobal("fetch", fetchMock);
    const { runSageOperation } = await import("./sageClient");
    const running = runSageOperation(input);
    const rejected = expect(running).rejects.toThrow("Sage job cancelled.");
    const cancelling = window.sageService!.cancel(input.jobId!);
    expect(fetchMock.mock.calls.map(([url]) => url.slice(url.lastIndexOf("/")))).toEqual(["/run", "/cancel"]);
    const cancelInit = fetchMock.mock.calls[1][1]!;
    expect(JSON.parse(String(cancelInit.body))).toEqual({ jobId: input.jobId });
    try {
      runReply.resolve(json(payload));
      await rejected;
    } finally {
      cancelReply.resolve(json({ ok: true }));
      await expect(cancelling).resolves.toEqual({ ok: true });
    }
  });

  it("preserves successful results for jobs not cancelled", async () => {
    vi.resetModules();
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    vi.stubGlobal("fetch", vi.fn(async () => json(completed)));
    const { runSageOperation } = await import("./sageClient");
    await expect(runSageOperation(input)).resolves.toMatchObject(completed);
  });
});
