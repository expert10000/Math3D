import { describe, expect, it } from "vitest";
import {
  exampleBox,
  combineIndexedMeshes,
  closedMeshVolume,
  diagnoseMeshGeometryAdvanced,
  sha256Checksum,
  graph2DPointDomain,
} from "@math3d/core";
import {
  candidateDistribution,
  diagnosticCsv,
  insideSnapshot,
  predicateStatus,
  retainedPairs,
} from "./geometryEvidence";
import { saveMeshGeometryArchive, replayMeshGeometryArchive } from "./meshGeometryArchive";

const box = exampleBox();
const mesh = combineIndexedMeshes(
  box,
  { ...box, positions: box.positions.map((x) => x / 2) },
  [0.5, 0.75, 1],
);
mesh.positions[0] = -0;
const report = diagnoseMeshGeometryAdvanced(mesh);
const view = { mesh, report: closedMeshVolume(mesh, [0, 0, 1], 16), index: 0, metric: "area" as const };
const state = {
  report,
  selected: "",
  plane: "xz" as const,
  component: 1,
  filter: "all" as const,
  pair: report.pairs[1].id,
  relation: "1>0",
};

describe("GC-133–138 strategy distributions, signs, selections and source IDs", () => {
  it("uses the same source IDs and component counts for both searches", () => {
    const sweep = diagnoseMeshGeometryAdvanced(mesh, { strategy: "sweep" });
    expect(candidateDistribution(sweep)).toEqual(candidateDistribution(report));
    const pairs = retainedPairs(report);
    expect(report.predicates.length).toBeGreaterThan(0);
    for (const p of report.predicates) expect(pairs.has(p.pairId)).toBe(true);
    const p = report.predicates[0];
    expect(predicateStatus({ ...p, filtered: null })).toBe("unresolved");
    expect(predicateStatus({ ...p, filtered: 1, exact: -1 })).toBe("disagrees");
    expect(predicateStatus({ ...p, filtered: 0, exact: 0 })).toBe("agrees");
  });
  it("records the strategy, probe, units of tolerance and mesh identity on each CSV row", () => {
    const lines = diagnosticCsv(report).trim().split("\r\n");
    expect(lines).toHaveLength(2 + report.relations.length + report.predicates.length);
    for (const row of lines.slice(1)) {
      expect(row).toContain(
        [report.method, report.meshChecksum, "bvh", report.budget, report.tolerance].join(","),
      );
      expect(row.split(",")).toHaveLength(lines[0].split(",").length);
    }
    expect(lines[3]).toContain("1>0,1,0,inside");
  });
  it("only publishes complete inside relations as unconnected points", () => {
    expect(insideSnapshot(report)).toEqual([{ id: "row_1", x: 1, y: 0 }]);
    expect(graph2DPointDomain(insideSnapshot(report))).toMatchObject({ min: 0, max: 2 });
    for (const r of [
      { ...report, relationsTruncated: true },
      { ...report, relations: report.relations.slice(1) },
      diagnoseMeshGeometryAdvanced(mesh, { budget: 1 }),
      diagnoseMeshGeometryAdvanced(mesh, { containment: false }),
      diagnoseMeshGeometryAdvanced(combineIndexedMeshes(box, box, [2, 0, 0])),
    ])
      expect(() => insideSnapshot(r)).toThrow(/incomplete|ambiguous/i);
  });
});

describe("GUX-79–84 versioned geometric evidence", () => {
  const raw = saveMeshGeometryArchive(view, state);
  it("retains mesh bytes, chosen candidate, direction and strategy through recomputation", () => {
    const restored = replayMeshGeometryArchive(raw);
    expect(Object.is(restored.mesh.positions[0], -0)).toBe(true);
    expect(restored.geometry).toEqual(state);
    expect(saveMeshGeometryArchive(restored, restored.geometry)).toBe(raw);
    expect(() => replayMeshGeometryArchive(raw, box)).toThrow("live mesh");
  });
  it("rejects forged evidence even after recalculating the checksum", () => {
    for (const change of [
      (p: any) => (p.method = "unsupported"),
      (p: any) => (p.geometry.report.strategy = "sweep"),
      (p: any) => (p.geometry.report.predicateMethod = "unsupported"),
      (p: any) => (p.geometry.report.relations[1].status = "outside"),
      (p: any) => (p.geometry.report.predicates[0].exact = 42),
      (p: any) => (p.geometry.pair = "1/99999"),
      (p: any) => (p.geometry.relation = "0>0"),
      (p: any) => (p.evidence.independentReproduction = "passed"),
    ]) {
      const a = JSON.parse(raw);
      change(a.payload);
      a.checksum = sha256Checksum(new TextEncoder().encode(JSON.stringify(a.payload)));
      expect(() => replayMeshGeometryArchive(JSON.stringify(a))).toThrow();
    }
  });
  it("does not turn a disabled probe or interrupted search into evidence", () => {
    for (const recipe of [{ containment: false }, { strategy: "sweep" as const, budget: 1 }]) {
      const r = diagnoseMeshGeometryAdvanced(mesh, recipe);
      const s = { ...state, report: r, pair: r.pairs[0]?.id ?? "", relation: r.relations[0]?.id ?? "" };
      expect(replayMeshGeometryArchive(saveMeshGeometryArchive(view, s)).geometry).toEqual(s);
    }
  });
});
