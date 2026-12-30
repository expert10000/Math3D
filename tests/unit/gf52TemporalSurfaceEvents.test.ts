import { timelineRows, frameWorkspace, pathPoint } from "../../renderer/src/vectorfield3d/fieldTimelineModel";
import { computeTemporalPathline, upsertProjectTemporalPathline, reviseVectorField3DWorkspace } from "@math3d/core";
import { describe, expect, it } from "vitest";
import { classifyTemporalSurfaceEvent, computeTemporalSurfaceEvents,
  createMath3DProject, createMixedWorkspaceDocument,
  createTemporalFieldSourceDocument, createVectorField3DDocument,
  parseMath3DProject, projectTemporalSurfaceEventsStatus,
  replaceMath3DProjectWorkspace, reviseVectorField3DDocument,
  serializeMath3DProject, upsertProjectTemporalFieldSource,
  upsertProjectTemporalSurfaceEvents, vectorField3DExpression,
  type VectorField3DDocument, type VectorField3DIsosurface } from "@math3d/core";
import { createGf23Project } from "../fixtures/graph-field/gf23Bundle";
import { buildMobileProjectExplorer } from
  "../../apps/mobile/src/models/mobileProjectExplorer";

const fixture = () => {
  const source = createGf23Project().workspace.entries[0]!.checkpoint as
    VectorField3DDocument;
  const make = (key: string) => createVectorField3DDocument({ ...source.source,
    field: { kind: "expressions", components: [
      vectorField3DExpression("x", "m/s"),
      vectorField3DExpression("y", "m/s"),
      vectorField3DExpression("z", "m/s") ] } }, { stableKey: key });
  const first = make("gf52-first"), second = make("gf52-second");
  let project = createMath3DProject(createMixedWorkspaceDocument({
    entries: [first, second].map(checkpoint => ({ module: "vector3d" as const,
      checkpoint, expected: checkpoint.identity, replay: null })),
    activeDocumentIds: [first.identity.id], constructions: [], results: [],
    artifacts: [], relations: [], committedSelection: null }),
  { stableKey: "gf52-project" });
  const temporal = createTemporalFieldSourceDocument(project,
    [{ time: 0, documentId: first.identity.id },
      { time: 1, documentId: second.identity.id }],
    { stableKey: "gf52-time", timeUnit: "s", interpolation: "linear" });
  project = upsertProjectTemporalFieldSource(project, temporal);
  const surface = (document: VectorField3DDocument,
    centers: readonly number[], radius: number): VectorField3DIsosurface => {
    const positions = new Float32Array(centers.flatMap(center => [
      center - radius, 0, 0, center + radius, 0, 0,
      center, radius, 0, center, 0, radius]));
    const indices = new Uint32Array(centers.flatMap((_, i) => {
      const n = i * 4;
      return [n, n + 2, n + 1, n, n + 1, n + 3,
        n, n + 3, n + 2, n + 1, n + 2, n + 3];
    }));
    return { source: { documentId: document.identity.id,
      revision: document.identity.revision,
      structuralHash: document.identity.structuralHash },
      sourceHash: null, sourceReferences: null, level: 1, unit: "m/s",
      clipBounds: [[-4, 4], [-4, 4], [-4, 4]],
      coordinateAxes: document.source.axes, gridShape: [3, 3, 3],
      sampledPoints: 27, triangleBudget: 20_000,
      triangleCount: indices.length / 3, vertexCount: positions.length / 3,
      complete: true, clipped: false, limitReason: null,
      topology: { connectedComponents: centers.length, boundaryEdgeCount: 0,
        clipBoundaryEdgeCount: 0, nonManifoldEdgeCount: 0,
        watertight: true }, bounds: null,
      positions, indices, normals: new Float32Array(positions.length) };
  };
  return { project, temporal, first, second, surface };
};

describe("GF-52 exact-frame topology event evidence", () => {
  it("follows exact frame time on the RK4 curve and withholds a missing pair", async () => {
    const {project,temporal,first,second}=fixture();
    const curve=await computeTemporalPathline(project,temporal,{seed:[.25,0,0],startTime:0,endTime:1,
      method:"fixed-rk4",maxSteps:64});
    const saved=parseMath3DProject(serializeMath3DProject(upsertProjectTemporalPathline(project,curve)));
    const rows=timelineRows(saved,temporal,first,0,new Map(),curve);
    expect(rows[1]!.summary?.exceed).toBe(0);
    expect(rows[1]!.point?.[0]).toBeCloseTo(Math.E/4,7);
    const cameraState = { position: [2, 1, 3], target: [0.125, 0, 0], zoom: 1 } as const;
    const view = reviseVectorField3DWorkspace(first, { ...first.workspace!, layout: "quad", cameraState });
    const target=frameWorkspace(view,second,first,rows[1]!.point);
    expect(target.workspace?.linkedProbe?.point).toEqual(rows[1]!.point);
    expect(target.workspace?.explorer?.comparisonSource?.id).toBe(first.identity.id);
    expect(target.workspace).toMatchObject({ layout: "quad", cameraState });
    const partial=parseMath3DProject(serializeMath3DProject(replaceMath3DProjectWorkspace(project,
      createMixedWorkspaceDocument({...project.workspace,entries:project.workspace.entries.filter(e=>
        e.expected.id!==second.identity.id)}))));
    expect(timelineRows(partial,temporal,first,0,new Map()).map(r=>!!r.summary)).toEqual([true,false]);
    expect(timelineRows(partial,temporal,first,1,new Map()).every(r=>!r.summary)).toBe(true);
  });

  it("uses the original RK4 knot after a decimal-time round trip", async () => {
    const { project, temporal } = fixture();
    const startTime = .1, endTime = .93, maxSteps = 13;
    const curve = await computeTemporalPathline(project, temporal, { seed: [.25, -.25, 0],
      startTime, endTime, maxSteps, method: "fixed-rk4" });
    const points = curve.source.definition.points!;
    const h = (endTime - startTime) / maxSteps;
    points.forEach((point, index) => expect(pathPoint(curve, startTime + index * h)).toEqual(point));
    expect(pathPoint(curve, Number.NaN)).toBeNull();
    expect(pathPoint(curve, .05)).toBeNull();
  });

  it("keeps irregular times and the reference direction across a missing middle frame",()=>{
    const {project,first,second}=fixture();
    const last=createVectorField3DDocument({...first.source,field:{kind:"expressions",
      components:[vectorField3DExpression("x+2","m/s"),vectorField3DExpression("y","m/s"),
        vectorField3DExpression("z","m/s")]}},{stableKey:"fex28-final"});
    const full=replaceMath3DProjectWorkspace(project,createMixedWorkspaceDocument({...project.workspace,
      entries:[...project.workspace.entries,{module:"vector3d",checkpoint:last,expected:last.identity,replay:null}]}));
    const time=createTemporalFieldSourceDocument(full,[{time:0,documentId:first.identity.id},
      {time:.125,documentId:second.identity.id},{time:2,documentId:last.identity.id}],
      {stableKey:"irregular-series",timeUnit:"s",interpolation:"linear"});
    const source=upsertProjectTemporalFieldSource(full,time);
    const reopened=parseMath3DProject(serializeMath3DProject(replaceMath3DProjectWorkspace(source,
      createMixedWorkspaceDocument({...source.workspace,entries:source.workspace.entries.filter(e=>
        e.expected.id!==second.identity.id)}))));
    const rows=timelineRows(reopened,time,first,0,new Map());
    expect(rows.map(r=>r.time)).toEqual([0,.125,2]);
    expect(rows.map(r=>r.summary && r.summary.exceed/r.summary.count)).toEqual([0,null,1]);
    expect(rows[2]?.summary?.rms).toBeCloseTo(2,12);
    expect(timelineRows(reopened,time,first,2,new Map())[2]?.summary?.exceed).toBe(0);
  });

  it("marks merges, splits and disappearance without inventing correspondence", () => {
    const { first, second, surface } = fixture();
    const separated = surface(first, [-2, 2], .2);
    const joined = surface(second, [0], 2.5);
    expect(classifyTemporalSurfaceEvent(separated, joined, 0, 1))
      .toMatchObject({ kind: "possible-merge", interpolation: "unavailable",
        fromEuler: [2, 2], toEuler: [2] });
    expect(classifyTemporalSurfaceEvent(joined, separated, 0, 1).kind)
      .toBe("possible-split");
    expect(classifyTemporalSurfaceEvent(separated, surface(second, [-2], .2),
      0, 1).kind).toBe("disappearance");
    expect(classifyTemporalSurfaceEvent(separated, surface(second, [], .2),
      0, 1).kind).toBe("disappearance");
    expect(classifyTemporalSurfaceEvent({ ...separated,
      topology: { ...separated.topology, watertight: false,
        boundaryEdgeCount: 3 } }, joined, 0, 1).kind).toBe("inconclusive");
  });

  it("saves compact source-linked events, reopens, and withholds a changed frame", () => {
    const { project, temporal, first, second, surface } = fixture();
    const study = computeTemporalSurfaceEvents(project, temporal, [
      { time: 0, surface: surface(first, [-2, 2], .2) },
      { time: 1, surface: surface(second, [0], 2.5) }]);
    expect(study.status).toBe("ready");
    const reopened = parseMath3DProject(serializeMath3DProject(
      upsertProjectTemporalSurfaceEvents(project, study)));
    const result = reopened.workspace.results.find(item => item.resultId ===
      study.publication!.resultId)!;
    expect(timelineRows(reopened,temporal,first,0,new Map())[1]?.event?.kind).toBe("possible-merge");
    expect(result.summary.interpolation).toBe("unavailable");
    expect(projectTemporalSurfaceEventsStatus(reopened, result).status).toBe("current");
    const changed = reviseVectorField3DDocument(second, { ...second.source,
      display: { ...second.source.display, magnitudeScale: 2 } });
    const stale = replaceMath3DProjectWorkspace(reopened,
      createMixedWorkspaceDocument({ ...reopened.workspace,
        entries: reopened.workspace.entries.map(entry =>
          entry.expected.id === second.identity.id ? { ...entry,
            checkpoint: changed, expected: changed.identity } : entry) }));
    expect(timelineRows(stale,temporal,first,0,new Map())[1]).toMatchObject({summary:null,event:undefined});
    expect(projectTemporalSurfaceEventsStatus(stale, result).reason).toBe("frame-2-changed");
    expect(buildMobileProjectExplorer(serializeMath3DProject(stale)).scientificContracts
      .find(item => item.id === result.resultId)?.spoken).toMatch(/frame-2-changed/);
  });
});
