import { describe, expect, it, vi } from "vitest";
import { fetchSageHttp } from "../../src/main/ipc/sageHttp";

const reset = () => Object.assign(new TypeError("fetch failed"), { cause: { code: "UND_ERR_SOCKET" } });
describe("Sage health transport recovery", () => {
  it("retries a stale connection once for an idempotent health read", async () => {
    const response = new Response("{}");
    const transport = vi.fn<typeof fetch>().mockRejectedValueOnce(reset()).mockResolvedValueOnce(response);
    expect(await fetchSageHttp("http://localhost/health", { method: "GET" }, true, transport)).toBe(response);
    expect(transport).toHaveBeenCalledTimes(2);
  });
  it("never replays a computation, an aborted health read, or a persistent failure", async () => {
    const transport = vi.fn<typeof fetch>().mockRejectedValue(reset());
    await expect(fetchSageHttp("http://localhost/run", { method: "POST" }, false, transport)).rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(1);
    transport.mockClear();
    await expect(fetchSageHttp("http://localhost/health", { method: "GET", signal: AbortSignal.abort() }, true, transport))
      .rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(1);
    transport.mockClear();
    await expect(fetchSageHttp("http://localhost/health", { method: "GET" }, true, transport)).rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(2);
    transport.mockClear().mockRejectedValue(Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } }));
    await expect(fetchSageHttp("http://localhost/health", { method: "GET" }, true, transport)).rejects.toThrow();
    expect(transport).toHaveBeenCalledTimes(1);
  });
});
