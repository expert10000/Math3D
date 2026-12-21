import { it, expect, vi } from "vitest";
import {
  createNativeRuntime,
  resolvePackages,
  createLanguageSession,
  type NativePackage,
} from "@math3d/core";
import { runtimeClient } from "../kernel/runtimeClient";
import { stageProgram } from "../kernel/commandProgram";

const pkg: NativePackage = {
  namespace: "tools",
  version: "1.0.0",
  profile: "native/1",
  requires: [],
  exports: [{ name: "square", body: "x^2" }],
  views: [{ name: "square", min: -2, max: 2, initial: 0 }],
};
const request = (source: string) => ({ version: 1 as const, op: "evaluate" as const, source });
it("L45 compares notebook results, blocks unsupported host calls and isolates sessions", () => {
  const api = createNativeRuntime(),
    s = createLanguageSession(),
    text = "a=1/3;a+1/6";
  const notebook = stageProgram(s, text, undefined, "notebook").commit(s).record.result;
  expect(api.execute(request(text))).toMatchObject({ status: "exact", result: notebook });
  expect(api.execute(request("a=9;a"))).toMatchObject({ result: { value: { display: "9" } } });
  expect(api.execute(request(text))).toMatchObject({ result: notebook });
  expect(api.execute(request("NotebookPut[1]"))).toMatchObject({ code: "LANG007" });
  for (const source of ["M3DSceneClear[]", "Run[1]", 'M3DSceneAdd["box",M3DBox[{1,2,3}]]'])
    expect(api.execute(request(source)).evidence).toBeUndefined();
  expect(api.size()).toBe(0);
  expect(api.execute({ ...request("1"), apply: true }).status).toBe("error");
  expect(api.execute(request("1"), AbortSignal.abort()).status).toBe("cancelled");
});
it("L46 resolves pins, rejects cycles and never activates definitions outside the request", () => {
  const api = createNativeRuntime();
  const next = {
    ...pkg,
    namespace: "other",
    requires: ["tools@1.0.0"],
    exports: [{ name: "area", body: "2*square[x]" }],
    views: [],
  };
  const q = { ...request("area[3]"), packages: [next, pkg] };
  const a = api.execute(q);
  expect(a).toMatchObject({ status: "exact", result: { value: { display: "18" } } });
  expect(api.execute({ ...q, op: "replay", expected: a.evidence })).toEqual(a);
  expect(
    api.execute({
      ...q,
      op: "replay",
      expected: a.evidence,
      packages: [next, { ...pkg, exports: [{ name: "square", body: "x*x" }] }],
    }).status,
  ).toBe("mismatch");
  expect(api.execute(request("area[3]")).evidence).toBeUndefined();
  for (const data of [
    [next],
    [next, { ...pkg, requires: ["other@1.0.0"] }],
    [pkg, pkg],
    [{ ...pkg, version: "2.0.0" }],
    [{ ...pkg, exports: [{ name: "GCD", body: "x" }] }],
    [{ ...pkg, profile: "unknown" }],
  ])
    expect(() => resolvePackages(data)).toThrow();
  for (const body of ["x;Run[1]", "(x=3)", "x+M3DSceneClear[]", "x+Import[1]", "x^100", "x+y"])
    expect(() => resolvePackages([{ ...pkg, exports: [{ name: "square", body }] }])).toThrow();
});
it("L47 limits independent cached results and preserves precision, provenance and isolation", () => {
  const api = createNativeRuntime();
  for (const source of ["1/2", "0.5", "M3DTorusSweep[1,4,1,7]"]) {
    const first = api.execute(request(source)),
      copy = structuredClone(first);
    first.result = null;
    expect(api.execute(request(source))).toEqual(copy);
  }
  expect(api.size()).toBe(3);
  for (let i = 1; i <= 12; i++) expect(api.execute(request(String(i))).status).toBe("exact");
  expect(api.size()).toBe(8);
  api.clear();
  expect(api.size()).toBe(0);
});
it("I72 cancels a busy broker job and discards late results after a new command", async () => {
  const ports: Worker[] = [];
  const client = runtimeClient(() => {
    const port = { postMessage: vi.fn(), terminate: vi.fn() } as unknown as Worker;
    ports.push(port);
    return port;
  });
  const a = client.run(request("1"));
  await vi.waitFor(() => expect(ports).toHaveLength(1));
  client.cancel();
  expect(ports[0].terminate).toHaveBeenCalled();
  const b = client.run(request("2"));
  await vi.waitFor(() => expect(ports).toHaveLength(2));
  function reply(port: Worker, value: string) {
    const id = vi.mocked(port.postMessage).mock.calls[0][0].id;
    port.onmessage!(
      new MessageEvent("message", {
        data: { id, reply: JSON.stringify({ status: "exact", result: value }) },
      }),
    );
  }
  reply(ports[0], "1");
  reply(ports[1], "2");
  expect(await a).toBeUndefined();
  expect(await b).toMatchObject({ result: "2" });
  client.cancel();
});
