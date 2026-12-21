import { canonicalizeFinite2DTopologyDocument } from "./canonicalFinite2DComplex";
import { constructExactSparseBoundaryMatrices } from "./canonicalFinite2DBoundaryMatrices";
import { computeLocalZ2Homology } from "./localZ2Homology";
import { createStableDocumentId, createDocumentIdentity } from "./documentIdentity";
import { createTopologyDocument, type TopologyDocumentSource } from "./topologyDocument";
import type { SyntaxNode } from "./languageParser";

export function triangleHomology(list: SyntaxNode) {
  if (list.kind !== "list" || !list.args.length || list.args.length > 28) throw Error("Use 1–28 triangles");
  const vertices = new Set<number>(),
    edges = new Map<string, { id: string; endpoints: string[] }>(),
    seen = new Set<string>(),
    count = new Map<string, number>();
  const faces = list.args.map((f, i) => {
    if (
      f.kind !== "list" ||
      f.args.length !== 3 ||
      !f.args.every((v) => v.kind === "integer" && /^\d{1,4}$/.test(v.text))
    )
      throw Error("Expected three vertex indices");
    const t = f.args.map((v) => Number(v.text)),
      key = [...t].sort((a, b) => a - b).join("/");
    if (new Set(t).size !== 3 || seen.has(key)) throw Error("Degenerate or duplicate face");
    seen.add(key);
    return {
      id: "f" + i,
      attachment: t.map((a, j) => {
        vertices.add(a);
        const b = t[(j + 1) % 3],
          endpoints = [Math.min(a, b), Math.max(a, b)].map((k) => "v" + k),
          edgeId = endpoints.join("-");
        edges.set(edgeId, { id: edgeId, endpoints });
        count.set(edgeId, 1 + (count.get(edgeId) ?? 0));
        return { edgeId, direction: a < b ? 1 : -1 };
      }),
    };
  });
  if ([...count.values()].some((n) => n !== 2)) throw Error("Each edge must belong to exactly two triangles");
  const model = {
    id: "command",
    name: "Command triangles",
    vertices: [...vertices].map((v) => ({ id: "v" + v })),
    edges: [...edges.values()],
    faces,
  };
  const id = createStableDocumentId("topology", model),
    source: TopologyDocumentSource = { sourceId: id + "/source", kind: "cw-complex", model };
  const document = createTopologyDocument({
    identity: createDocumentIdentity(id, source),
    source,
    canonicalComplex: null,
    results: [],
    displayRealizations: [],
    provenance: { origin: "native", sourceFormat: "language-triangles", sourceVersion: 1, diagnostics: [] },
  });
  const canonical = canonicalizeFinite2DTopologyDocument(document);
  if (canonical.status !== "canonicalized") throw Error("Invalid complex");
  const b = constructExactSparseBoundaryMatrices(canonical, document);
  if (b.status !== "exact") throw Error("No exact chain complex");
  const h = computeLocalZ2Homology({
    boundaryMatrices: b.payload,
    boundaryMatrixHandle: b.handle,
    currentSource: canonical.source,
  });
  if (h.status !== "exact") throw Error("Unsupported mod-2 computation");
  return { source: canonical.source, value: h.value };
}
