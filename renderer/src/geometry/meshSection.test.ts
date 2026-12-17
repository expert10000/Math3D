import { describe, expect, it } from "vitest";
import { BoxGeometry, ExtrudeGeometry, Shape, SphereGeometry, TorusGeometry } from "three";
import { createMath3DProject, createMixedWorkspaceDocument, parseMath3DProject, serializeMath3DProject } from "@math3d/core";
import { attachCurveWorkspace, CURVE_SCENE_SOURCE_LIMIT, curveFromSceneDefinition, emptyCurveScene, identifySceneDefinition, type CurveSceneState } from "../curveAnalysis/curveScene";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace } from "../curveAnalysis/persistence";
import { appendSectionToCurveScene, geometrySectionCurveVertices } from "../curveAnalysis/geometrySectionHandoff";
import { computeMeshSection, measureMeshSectionAreaProperties, sectionControlsForWorldPlane, sectionPlaneNormalFromPreset, type SectionPlane } from "./meshSection";
import { triangulateSectionCap } from "./meshSectionRegions";
import { measureSectionVolumes, qualifySectionSolid } from "./sectionVolumes";
import { findSectionVolumeOffset } from "./sectionVolumeTarget";
import { buildSectionSolidMesh, splitSolidAtPlane } from "./sectionSolidMesh";
import { buildSectionSlice } from "./sectionSlice";
import { cloneSectionCutProvenance } from "./sectionCutProvenance";
import { computeMeshTopologyInspector } from "../mesh/topologyInspector";
import { computeGeometryAnalysisBasicMetrics } from "./analysisBridge";
import { GEOMETRY_GALLERY_CARD_BY_ID } from "./objectGalleryCatalog";
import { GEOMETRY_OBJECT_REGISTRY } from "./proceduralObjects";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";

const mkMesh = (positions: number[], indices: number[]): Pick<SurfaceMeshData, "positions" | "indices"> => ({
  positions: new Float32Array(positions),
  indices: new Uint32Array(indices),
});

const centerCut = { origin: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 } };

function rectangularSolids(rectangles: [number, number, number][], holeRadius?: number, holeOffsetX = 0) {
  const positions: number[] = [], indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => indices.push(a,b,c,a,c,d);
  for (const [x, y, radius] of rectangles) {
    const base = positions.length / 3;
    for (const z of [-1, 1]) {
      const rings = holeRadius === undefined ? [radius] : [radius, holeRadius];
      for (const [ring, r] of rings.entries()) {
        const centerX = x + (ring === 0 ? 0 : holeOffsetX);
        for (const [sx, sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) positions.push(centerX + sx*r, y + sy*r, z);
      }
    }
    const step = holeRadius === undefined ? 4 : 8;
    for (let i = 0; i < 4; i++) {
      const a = i + base, b = (i + 1) % 4 + base;
      quad(a, b, b + step, a + step);
      if (holeRadius !== undefined) {
        quad(a + 4, a + 12, b + 12, b + 4);
        quad(a, a + 4, b + 4, b);
        quad(a + 8, b + 8, b + 12, a + 12);
      }
    }
    if (holeRadius === undefined) {
      quad(base, base + 3, base + 2, base + 1);
      quad(base + 4, base + 5, base + 6, base + 7);
    }
  }
  return mkMesh(positions, indices);
}

describe("Geometry body split", () => {
  const mesh: SurfaceMeshData = {
    ...rectangularSolids([[0.75, 0, 1]]), label: "Box", source: { kind: "proceduralObjects" },
  };

  it("creates closed positive and negative pieces with conserved volume for a displaced box", () => {
    const plane = { ...centerCut, origin: { x: 0, y: 0, z: 0.25 } };
    const result = splitSolidAtPlane(mesh, plane, 1e-6);
    if ("reason" in result) throw new Error(result.reason);
    for (const [side, expectedVolume] of [["positive", 3], ["negative", 5]] as const) {
      const piece = { ...mesh, ...result.pieces[side] };
      expect(qualifySectionSolid(piece)).not.toHaveProperty("reason");
      expect(computeGeometryAnalysisBasicMetrics(piece).volume).toBeCloseTo(expectedVolume, 6);
    }
  });

  it.each([1, 2])("rejects a plane at z=%s that does not cross the interior", z => {
    expect(splitSolidAtPlane(mesh, { ...centerCut, origin: { x: 0, y: 0, z } }, 1e-6))
      .toMatchObject({ reason: expect.stringContaining("must cross the interior") });
  });
});

describe("Geometry section slice", () => {
  const meshData = (buffers: Pick<SurfaceMeshData, "positions" | "indices">): SurfaceMeshData =>
    ({ ...buffers, label: "Slice fixture", source: { kind: "proceduralObjects" } });
  const input = {
    center: centerCut.origin, normal: centerCut.normal, preset: "xy" as const,
    lowerOffset: -0.5, upperOffset: 0.5, tolerance: 1e-6,
  };

  it.each([
    { label: "box", mesh: rectangularSolids([[0, 0, 1]]), volume: 4, holes: 0 },
    { label: "square tube", mesh: rectangularSolids([[0, 0, 2]], 1), volume: 12, holes: 1 },
  ])("creates a watertight $label slice with the expected volume and bore", ({ mesh, volume, holes }) => {
    const original = mesh.positions.slice();
    const slice = buildSectionSlice({ ...input, mesh: meshData(mesh) });
    if ("reason" in slice) throw new Error(slice.reason);
    expect(computeMeshTopologyInspector(slice.buffers)).toMatchObject({
      watertight: true, orientationConsistent: true, boundaryEdgeCount: 0,
    });
    expect(computeGeometryAnalysisBasicMetrics(slice.buffers).volume).toBeCloseTo(volume, 6);
    const section = computeMeshSection(slice.buffers, centerCut, input.tolerance);
    expect(section.regions).toHaveLength(1);
    expect(section.regions[0].holes).toHaveLength(holes);
    const heights = slice.buffers.positions.filter((_, index) => index % 3 === 2);
    expect(Math.min(...heights)).toBe(-0.5);
    expect(Math.max(...heights)).toBe(0.5);
    expect(mesh.positions).toEqual(original);
  });

  it("uses the original world-space frame for both translated, oblique cuts", () => {
    const box = new BoxGeometry(2, 2, 2).translate(3, -2, 5);
    const mesh = mkMesh(Array.from(box.attributes.position.array), Array.from(box.index!.array));
    box.dispose();
    const slice = buildSectionSlice({
      ...input, mesh: meshData(mesh), center: { x: 3, y: -2, z: 5 }, preset: "custom",
      normal: { x: Math.SQRT1_2, y: 0, z: Math.SQRT1_2 },
      lowerOffset: -Math.SQRT1_2, upperOffset: Math.SQRT1_2,
    });
    if ("reason" in slice) throw new Error(slice.reason);
    expect(computeGeometryAnalysisBasicMetrics(slice.buffers).volume).toBeCloseTo(6, 6);
    expect(slice.planes.lower.origin).toEqual({ x: 2.5, y: -2, z: 4.5 });
    expect(slice.planes.upper.origin).toEqual({ x: 3.5, y: -2, z: 5.5 });
    const recorded = JSON.parse(JSON.stringify({ sourceName: "Oblique", planes: slice.planes }));
    const restored = cloneSectionCutProvenance(recorded);
    expect(restored).toEqual(recorded);
    expect(restored && "planes" in restored && restored.planes.upper.origin).not.toBe(recorded.planes.upper.origin);
  });

  it("rejects coincident, unresolved and unqualified cuts", () => {
    const mesh = meshData(rectangularSolids([[0, 0, 1]]));
    expect(buildSectionSlice({ ...input, mesh, upperOffset: -0.5 })).toEqual({
      reason: "The upper offset must be greater than the lower offset.",
    });
    expect(buildSectionSlice({ ...input, mesh, upperOffset: -0.5 + 1e-7 })).toEqual({
      reason: "The offsets are too close for this mesh's section tolerance.",
    });
    expect(buildSectionSlice({ ...input, mesh, upperOffset: 1 })).toMatchObject({
      reason: expect.stringContaining("The upper cut failed."),
    });
    const open = meshData(mkMesh([-1,-1,-1, 1,-1,1, 0,1,1, 1,1,1], [0,1,2, 1,2,3]));
    expect(buildSectionSlice({ ...input, mesh: open })).toMatchObject({
      reason: expect.stringContaining("closed"),
    });
  });
});

describe("Geometry section handoff to Curves", () => {
  const source = { id: "tube-id", name: "Square tube", revision: 7 };
  const plane = { ...centerCut, preset: "xy" as const, offset: 0 };

  it("transfers both square-tube boundaries and round-trips the native Project", () => {
    const cut = computeMeshSection(rectangularSolids([[0, 0, 2]], 1), plane);
    const scene = appendSectionToCurveScene(emptyCurveScene(), cut, source, plane);
    const [outer, hole] = scene.entries;
    expect(scene.entries).toHaveLength(2);
    expect(scene.activeId).toBe(outer.id);
    expect(scene.selectedIds).toEqual([outer.id, hole.id]);
    expect(outer.name).toBe("Square tube section · Outer boundary 1");
    expect(hole.name).toBe("Square tube section · Hole boundary 1");
    for (const [index, entry] of scene.entries.entries()) {
      expect(entry.group).toBe("Square tube section");
      expect(geometrySectionCurveVertices(entry.definition)).toEqual(cut.polylines[index].points);
      expect(entry.definition).toMatchObject({
        identity: { sourceModule: "geometry" },
        representation: "polyline", domain: { closed: true },
        dependencies: [{ module: "geometry", objectId: "tube-id", revision: "7", relation: "section-boundary" }],
        source: { settings: { sectionSegmentCount: 8, sectionPlane: "xy", sectionPlaneOffset: 0 } },
      });
      const curve = curveFromSceneDefinition(entry.definition);
      expect(curve.eval(0)).toEqual(curve.eval(1));
    }
    expect(outer.definition.source.settings).toMatchObject({ sectionRole: "outer", sectionLength: 16 });
    expect(hole.definition.source.settings).toMatchObject({ sectionRole: "hole", sectionLength: 8 });

    const emptyWorkspace = createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [],
      artifacts: [], relations: [], committedSelection: null, constructions: [] });
    const project = createMath3DProject(attachCurveWorkspace(emptyWorkspace, createCurveAnalysisWorkspaceDocument({ scene })),
      { stableKey: "square-tube-section" });
    const reopened = parseMath3DProject(serializeMath3DProject(project));
    expect(reopened.workspace.entries).toHaveLength(2);
    const restored = parseCurveAnalysisWorkspace(JSON.stringify(reopened.workspace.curveWorkspace!.payload));
    expect(restored.scene).toEqual(scene);
  });

  it("keeps disconnected components separate and leaves open endpoints open", () => {
    const cut = computeMeshSection(rectangularSolids([[0, 0, 1], [4, 0, .5]]), plane);
    const disjoint = appendSectionToCurveScene(emptyCurveScene(), cut, source, plane);
    expect(disjoint.entries.map(entry => entry.definition.source.settings)).toEqual([
      expect.objectContaining({ sectionRole: "outer", sectionLength: 8 }),
      expect.objectContaining({ sectionRole: "outer", sectionLength: 4 }),
    ]);
    const open = computeMeshSection(mkMesh([-1,-1,-1, 1,-1,1, 0,1,1], [0,1,2]), plane);
    const after = appendSectionToCurveScene(disjoint, open, source, plane);
    expect(after.entries.slice(0, 2)).toEqual(disjoint.entries);
    const boundary = after.entries[2];
    expect(boundary.group).toBe("Square tube section (2)");
    expect(boundary.name).toContain("Open boundary 1");
    expect(boundary.definition.domain.closed).toBe(false);
    expect(boundary.definition.source.settings).toMatchObject({ sectionRole: "open", sectionSegmentCount: 1 });
    const curve = curveFromSceneDefinition(boundary.definition);
    expect(curve.eval(0)).toEqual(open.polylines[0].points[0]);
    expect(curve.eval(1)).toEqual(open.polylines[0].points.at(-1));
  });

  it("reports capacity before adding any boundary", () => {
    const cut = computeMeshSection(rectangularSolids([[0, 0, 2]], 1), plane);
    const initial = appendSectionToCurveScene(emptyCurveScene(), cut, source, plane);
    const candidate = initial.entries[0];
    const scene: CurveSceneState = {
      ...initial, activeId: candidate.id, selectedIds: [candidate.id],
      entries: Array.from({ length: CURVE_SCENE_SOURCE_LIMIT - 1 }, (_, index) => {
        if (index === 0) return candidate;
        const id = `existing-${index}`;
        return { ...candidate, id, definition: identifySceneDefinition(candidate.definition, id, candidate.name, 1) };
      }),
    };
    const before = structuredClone(scene);
    expect(() => appendSectionToCurveScene(scene, cut, source, plane)).toThrow("The section needs 2 slots. The Curves scene has 1 available.");
    expect(scene).toEqual(before);
    const withTwoSlots = { ...scene, entries: scene.entries.slice(0, -1) };
    const exactFit = appendSectionToCurveScene(withTwoSlots, cut, source, plane);
    expect(exactFit.entries).toHaveLength(CURVE_SCENE_SOURCE_LIMIT);
    expect(exactFit.entries.slice(0, -2)).toEqual(withTwoSlots.entries);
  });
});

describe("Geometry section from a world-space construction plane", () => {
  it.each([
    { z: 0, offset: Math.SQRT1_2, area: 2 * Math.SQRT2, positive: 1, negative: 7 },
    { z: 0.5, offset: Math.SQRT1_2 / 2, area: 3 * Math.SQRT2, positive: 2.25, negative: 5.75 },
  ])("cuts the box centered at z=$z along x + z = 1", ({ z, offset, area, positive, negative }) => {
    const center = { x: 0, y: 0, z };
    const constructedPlane = { origin: { x: 2, y: -1, z: -1 }, normal: { x: 2, y: 0, z: 2 } };
    const controls = sectionControlsForWorldPlane(constructedPlane, center);
    expect(controls?.offset).toBeCloseTo(offset, 12);
    if (!controls) throw new Error("Missing section controls");
    const { normal } = controls;
    const plane = { origin: { x: center.x + normal.x * controls.offset, y: center.y, z: center.z + normal.z * controls.offset }, normal };
    const box = new BoxGeometry(2, 2, 2).translate(0, 0, z);
    const mesh = mkMesh(Array.from(box.attributes.position.array), Array.from(box.index!.array));
    box.dispose();
    const section = computeMeshSection(mesh, plane, 1e-6);
    expect(section.area).toBeCloseTo(area, 10);
    const volumes = measureSectionVolumes(qualifySectionSolid(mesh), plane, section, 1e-6);
    if ("reason" in volumes) throw new Error(volumes.reason);
    expect(volumes.volume.positive).toBeCloseTo(positive, 10);
    expect(volumes.volume.negative).toBeCloseTo(negative, 10);
  });

  it("preserves normal orientation and rejects invalid planes and target centers", () => {
    const center = { x: 0, y: 0, z: 0 };
    const plane = { origin: { x: 2, y: 0, z: 0 }, normal: { x: -9, y: 0, z: 0 } };
    expect(sectionControlsForWorldPlane(plane, center)).toEqual({ normal: { x: -1, y: 0, z: 0 }, offset: -2 });
    expect(sectionControlsForWorldPlane({ ...plane, normal: center }, center)).toBeNull();
    expect(sectionControlsForWorldPlane({ ...plane, origin: { ...center, y: Infinity } }, center)).toBeNull();
    expect(sectionControlsForWorldPlane(plane, { ...center, z: NaN })).toBeNull();
  });
});

describe("Geometry section side volumes", () => {
  const boxAt = (offset: number, direction = 1): SectionPlane => ({
    origin: { x: 0, y: 0, z: offset }, normal: { x: 0, y: 0, z: direction },
  });
  const qualify = (mesh: Pick<SurfaceMeshData, "positions" | "indices">) =>
    qualifySectionSolid({ ...mesh, label: "Solid fixture", source: { kind: "proceduralObjects" } });
  const split = (mesh: Pick<SurfaceMeshData, "positions" | "indices">, plane: SectionPlane) => {
    const tolerance = 1e-6;
    const section = computeMeshSection(mesh, plane, tolerance);
    return { section, result: measureSectionVolumes(qualify(mesh), plane, section, tolerance) };
  };

  const galleryPyramid = (overrides: Record<string, number | boolean | string> = {}) => {
    const recipe = GEOMETRY_GALLERY_CARD_BY_ID.get("pyramid")?.presets.find(({ id }) => id === "pyramid:square")?.recipe;
    if (!recipe) throw new Error("Missing square pyramid gallery recipe.");
    const entry = GEOMETRY_OBJECT_REGISTRY[recipe.type];
    const geometry = entry.build({ ...entry.defaultParams, ...recipe.params, radius: Math.SQRT2, height: 2, ...overrides });
    const mesh = mkMesh(Array.from(geometry.getAttribute("position").array), Array.from(geometry.getIndex()!.array));
    geometry.dispose();
    return mesh;
  };

  it("qualifies the gallery square pyramid and builds both halves of a 25 percent cut", () => {
    const pyramid = galleryPyramid();
    expect(computeMeshTopologyInspector(pyramid)).toMatchObject({ watertight: true, orientationConsistent: true });
    expect(computeGeometryAnalysisBasicMetrics(pyramid).volume).toBeCloseTo(8 / 3, 6);
    const base = computeMeshSection(pyramid, boxAt(-1));
    expect(base.faceAligned).toBe(true);
    expect(base.area).toBeCloseTo(4, 6);

    const tolerance = 1e-6;
    const target = findSectionVolumeOffset({ solid: qualify(pyramid), displayMesh: pyramid,
      center: centerCut.origin, normal: centerCut.normal, tolerance, targetPercent: 25 });
    if ("reason" in target) throw new Error(target.reason);
    expect(target.offset).toBeCloseTo(1 - Math.cbrt(2), 8);
    expect(target.percent).toBeCloseTo(25, 7);
    const plane = boxAt(target.offset);
    const { result, section } = split(pyramid, plane);
    if ("reason" in result) throw new Error(result.reason);
    for (const [side, volume] of [["positive", 2 / 3], ["negative", 2]] as const) {
      expect(result.volume[side]).toBeCloseTo(volume, 6);
      const half = buildSectionSolidMesh(result, section, plane, side, tolerance);
      if ("reason" in half) throw new Error(half.reason);
      expect(computeMeshTopologyInspector(half.buffers)).toMatchObject({ watertight: true, orientationConsistent: true });
      expect(computeGeometryAnalysisBasicMetrics(half.buffers).volume).toBeCloseTo(volume, 6);
    }
  });

  it.each([
    { end: "top", radius: Math.SQRT2, topRadius: 0, capOffset: -1 },
    { end: "base", radius: 0, topRadius: Math.SQRT2, capOffset: 1 },
  ])("qualifies the frustum with a zero $end radius", ({ radius, topRadius, capOffset }) => {
    const frustum = galleryPyramid({ family: "frustum", radius, topRadius });
    expect(computeMeshTopologyInspector(frustum)).toMatchObject({ watertight: true, orientationConsistent: true });
    expect(computeGeometryAnalysisBasicMetrics(frustum).volume).toBeCloseTo(8 / 3, 6);
    const cap = computeMeshSection(frustum, boxAt(capOffset));
    expect(cap.faceAligned).toBe(true);
    expect(cap.area).toBeCloseTo(4, 6);
    const { result } = split(frustum, boxAt(0));
    if ("reason" in result) throw new Error(result.reason);
    const nearCap = capOffset < 0 ? result.volume.negative : result.volume.positive;
    const nearTip = capOffset < 0 ? result.volume.positive : result.volume.negative;
    expect(nearCap).toBeCloseTo(7 / 3, 6);
    expect(nearTip).toBeCloseTo(1 / 3, 6);
  });

  it("keeps the uncapped gallery pyramid ineligible for enclosed volume", () => {
    const pyramid = galleryPyramid({ cap: false });
    expect(computeMeshTopologyInspector(pyramid).boundaryEdgeCount).toBe(4);
    expect(computeGeometryAnalysisBasicMetrics(pyramid).volume).toBeNull();
    const target = findSectionVolumeOffset({ solid: qualify(pyramid), displayMesh: pyramid,
      center: centerCut.origin, normal: centerCut.normal, tolerance: 1e-6, targetPercent: 25 });
    expect(target).toMatchObject({ reason: expect.stringContaining("closed") });
  });

  it.each([1, -1])("finds the 6 and 18 split of a hollow tube with normal %s", direction => {
    const tube = rectangularSolids([[0, 0, 2]], 1);
    const tolerance = 1e-6;
    const normal = { x: 0, y: 0, z: direction };
    const target = findSectionVolumeOffset({ solid: qualify(tube), displayMesh: tube,
      center: centerCut.origin, normal, tolerance, targetPercent: 25 });
    if ("reason" in target) throw new Error(target.reason);
    expect(target.offset).toBeCloseTo(.5, 10);
    expect(target.percent).toBeCloseTo(25, 8);
    const plane = boxAt(target.offset * direction, direction);
    const { section, result } = split(tube, plane);
    expect(section.area).toBe(12);
    expect(section.regions[0].holes).toHaveLength(1);
    if ("reason" in result) throw new Error(result.reason);
    expect(result.volume.positive).toBeCloseTo(6, 8);
    expect(result.volume.negative).toBeCloseTo(18, 8);
    const created = buildSectionSolidMesh(result, section, plane, "positive", tolerance);
    if ("reason" in created) throw new Error(created.reason);
    expect(computeMeshTopologyInspector(created.buffers)).toMatchObject({
      boundaryEdgeCount: 0, watertight: true, connectedComponentCount: 1, eulerCharacteristic: 0,
    });
  });

  it("rejects endpoint and nonfinite targets", () => {
    const mesh = rectangularSolids([[0, 0, 1]]);
    for (const targetPercent of [NaN, Infinity, -1, 0, 100, 101]) {
      expect(findSectionVolumeOffset({ solid: qualify(mesh), displayMesh: mesh, center: centerCut.origin,
        normal: centerCut.normal, tolerance: 1e-6, targetPercent })).toEqual({
        reason: expect.stringMatching(/greater than 0% and less than 100%/),
      });
    }
  });

  it("measures 2 and 6 on an offset box, swapping the volumes when the normal reverses", () => {
    const geometry = new BoxGeometry(2, 2, 2);
    const mesh = mkMesh(Array.from(geometry.attributes.position.array), Array.from(geometry.index!.array));
    geometry.dispose();
    for (const direction of [1, -1]) {
      const { section, result } = split(mesh, boxAt(.5, direction));
      expect(section.area).toBe(4);
      if ("reason" in result) throw new Error(result.reason);
      expect(result.volume.positive).toBeCloseTo(direction === 1 ? 2 : 6, 12);
      expect(result.volume.negative).toBeCloseTo(direction === 1 ? 6 : 2, 12);
      for (let i = 2; i < result.shell.positive.length; i += 3)
        expect(direction * (result.shell.positive[i] - .5)).toBeGreaterThanOrEqual(0);
      for (let i = 2; i < result.shell.negative.length; i += 3)
        expect(direction * (result.shell.negative[i] - .5)).toBeLessThanOrEqual(0);
    }
  });

  it("preserves the square tube bore and measures the 6 and 18 cubic-unit pieces", () => {
    const { section, result } = split(rectangularSolids([[0, 0, 2]], 1), boxAt(.5));
    expect(section.area).toBe(12);
    if ("reason" in result) throw new Error(result.reason);
    expect(result.volume.positive).toBeCloseTo(6, 12);
    expect(result.volume.negative).toBeCloseTo(18, 12);

    let capArea = 0;
    for (let i = 0; i < result.cap.indices.length; i += 3) {
      const [a, b, c] = result.cap.indices.slice(i, i + 3).map(index => result.cap.positions.slice(index * 3, index * 3 + 3));
      const cross = (x: number[], y: number[], p: number[]) =>
        (y[0] - x[0]) * (p[1] - x[1]) - (y[1] - x[1]) * (p[0] - x[0]);
      capArea += Math.abs(cross(a, b, c)) / 2;
      for (const x of [-.75, 0, .75]) for (const y of [-.75, 0, .75]) {
        const signs = [cross(a, b, [x, y]), cross(b, c, [x, y]), cross(c, a, [x, y])];
        expect(signs.some(s => s < 0) && signs.some(s => s > 0)).toBe(true);
      }
    }
    expect(capArea).toBeCloseTo(12, 12);
  });

  it.each([1, -1])("builds watertight box and square tube halves with plane normal %s", direction => {
    const geometry = new BoxGeometry(2, 2, 2);
    const box = mkMesh(Array.from(geometry.attributes.position.array), Array.from(geometry.index!.array));
    geometry.dispose();
    const tube = rectangularSolids([[0, 0, 2]], 1);
    const plane = boxAt(.5, direction);
    for (const [mesh, above, below, capArea] of [[box, 2, 6, 4], [tube, 6, 18, 12]] as const) {
      const { result, section } = split(mesh, plane);
      for (const side of ["positive", "negative"] as const) {
        const created = buildSectionSolidMesh(result, section, plane, side, 1e-6);
        if ("reason" in created) throw new Error(created.reason);
        expect(computeMeshTopologyInspector(created.buffers)).toMatchObject({
          boundaryEdgeCount: 0, nonManifoldEdgeCount: 0, watertight: true, orientationConsistent: true,
        });
        expect(computeGeometryAnalysisBasicMetrics(created.buffers).volume)
          .toBeCloseTo((side === "positive") === (direction === 1) ? above : below, 10);
        const { positions, indices } = created.buffers;
        const outward = side === "positive" ? -direction : direction;
        let area = 0;
        for (let i = 0; i < indices.length; i += 3) {
          const [a, b, c] = Array.from(indices.slice(i, i + 3), index => positions.slice(index * 3, index * 3 + 3));
          if (![a, b, c].every(point => point[2] === .5)) continue;
          const twiceArea = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          expect(outward * twiceArea).toBeGreaterThan(0);
          area += Math.abs(twiceArea) / 2;
          if (mesh !== tube) continue;
          const sideOf = (p: Float32Array, q: Float32Array) => p[0] * q[1] - p[1] * q[0];
          const originSides = [sideOf(a, b), sideOf(b, c), sideOf(c, a)];
          expect(originSides.some(s => s < 0) && originSides.some(s => s > 0)).toBe(true);
        }
        expect(area).toBeCloseTo(capArea, 10);
      }
    }
  });

  it("uses the qualified boundary identities at sphere poles and periodic torus seams", () => {
    const plane = boxAt(.1);
    for (const geometry of [new SphereGeometry(2, 32, 16), new TorusGeometry(2, .5, 12, 48)]) {
      const mesh = mkMesh(Array.from(geometry.attributes.position.array), Array.from(geometry.index!.array));
      geometry.dispose();
      const { result, section } = split(mesh, plane);
      if ("reason" in result) throw new Error(result.reason);
      let combined = 0;
      for (const side of ["positive", "negative"] as const) {
        const created = buildSectionSolidMesh(result, section, plane, side, 1e-6);
        if ("reason" in created) throw new Error(created.reason);
        const metrics = computeGeometryAnalysisBasicMetrics(created.buffers);
        expect(metrics.volume).toBeCloseTo(result.volume[side], 6);
        combined += metrics.volume!;
      }
      expect(combined).toBeCloseTo(result.volume.positive + result.volume.negative, 6);
    }
  });

  it("rejects a cap with an unmatched rim position before returning any mesh", () => {
    const plane = boxAt(.5);
    const { result, section } = split(rectangularSolids([[0, 0, 2]], 1), plane);
    if ("reason" in result) throw new Error(result.reason);
    const positions = result.cap.positions.slice();
    positions[2] += .125;
    const mismatched = { ...result, cap: { ...result.cap, positions } };
    expect(buildSectionSolidMesh(mismatched, section, plane, "negative", 1e-6)).toEqual({
      reason: expect.stringMatching(/match the cap to every edge/),
    });
  });

  it("measures a translated, scaled solid on an oblique plane", () => {
    const origin = { x: 10_000, y: -7, z: 42 };
    const geometry = new BoxGeometry(2, 3, 4).translate(origin.x, origin.y, origin.z);
    const mesh = mkMesh(Array.from(geometry.attributes.position.array), Array.from(geometry.index!.array));
    geometry.dispose();
    const plane = { origin, normal: { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 } };
    const { result, section } = split(mesh, plane);
    if ("reason" in result) throw new Error(result.reason);
    for (const side of ["positive", "negative"] as const) {
      expect(result.volume[side]).toBeCloseTo(12, 10);
      const created = buildSectionSolidMesh(result, section, plane, side, 1e-6);
      if ("reason" in created) throw new Error(created.reason);
      expect(computeGeometryAnalysisBasicMetrics(created.buffers).volume).toBeCloseTo(12, 7);
    }
  });

  it("withholds volumes for open, overlapping-face, and disconnected boundaries", () => {
    const open = mkMesh([-1,-1,-1, 1,-1,1, 0,1,1], [0,1,2]);
    expect(split(open, centerCut).result).toEqual({ reason: expect.stringMatching(/closed/) });

    const shape = new Shape();
    shape.moveTo(-1, -1);
    shape.lineTo(1, -1).lineTo(1, 1).lineTo(0, 1).lineTo(0, 0).lineTo(-1, 0).closePath();
    const geometry = new ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false }).rotateX(Math.PI / 2);
    const stepped = { positions: Float32Array.from(geometry.attributes.position.array), indices: null };
    geometry.dispose();
    expect("mesh" in qualify(stepped)).toBe(true);
    expect(split(stepped, centerCut).result).toEqual({ reason: expect.stringMatching(/overlaps a face/) });
    expect(findSectionVolumeOffset({ solid: qualify(stepped), displayMesh: stepped, center: centerCut.origin,
      normal: centerCut.normal, tolerance: 1e-6, targetPercent: 100 / 3 })).toEqual({
      reason: expect.stringMatching(/target cut is unavailable.*overlaps a face/i),
    });

    const disconnected = rectangularSolids([[0, 0, 1], [4, 0, 1]]);
    expect(split(disconnected, centerCut).result).toEqual({ reason: expect.stringMatching(/one connected/) });
  });
});

describe("meshSection", () => {
  it.each([1, -1])("measures a translated rectangle with plane direction %s", direction => {
    const origin = { x: 100_000, y: -200_000, z: 300_000 };
    // Rotate out of XY so recovering the centroid exercises the 3D plane basis.
    const box = new BoxGeometry(4, 2, 2).rotateY(Math.PI / 2).translate(origin.x, origin.y, origin.z);
    const mesh = mkMesh(Array.from(box.attributes.position.array), Array.from(box.index!.array));
    box.dispose();
    const plane = { origin, normal: { x: direction, y: 0, z: 0 } };
    const cut = computeMeshSection(mesh, plane);
    const properties = measureMeshSectionAreaProperties(cut, plane);
    expect(cut.area).toBeCloseTo(8, 12);
    expect(properties?.centroid).toEqual(origin);
    expect(properties?.principalMoments[0]).toBeCloseTo(8 / 3, 12);
    expect(properties?.principalMoments[1]).toBeCloseTo(32 / 3, 12);
  });

  it("reports the principal moments of an in-plane rotated rectangle", () => {
    const box = new BoxGeometry(4, 2, 2).rotateZ(Math.PI / 4);
    const mesh = mkMesh(Array.from(box.attributes.position.array), Array.from(box.index!.array));
    box.dispose();
    const properties = measureMeshSectionAreaProperties(computeMeshSection(mesh, centerCut), centerCut);
    expect(properties?.principalMoments[0]).toBeCloseTo(8 / 3, 5);
    expect(properties?.principalMoments[1]).toBeCloseTo(32 / 3, 5);
  });

  it.each([
    { offset: 0, centroidX: 0, minimum: 20 },
    { offset: 0.5, centroidX: -1 / 6, minimum: 56 / 3 },
  ])("subtracts the second moments of a bore offset by $offset", ({ offset, centroidX, minimum }) => {
    const mesh = rectangularSolids([[0, 0, 2]], 1, offset);
    for (const direction of [1, -1]) {
      const plane = { ...centerCut, normal: { x: 0, y: 0, z: direction } };
      const cut = computeMeshSection(mesh, plane);
      const properties = measureMeshSectionAreaProperties(cut, plane);
      expect(cut.area).toBeCloseTo(12, 12);
      expect(properties?.centroid.x).toBeCloseTo(centroidX, 12);
      expect(properties?.centroid.y).toBeCloseTo(0, 12);
      expect(properties?.centroid.z).toBeCloseTo(0, 12);
      expect(properties?.principalMoments[0]).toBeCloseTo(minimum, 12);
      expect(properties?.principalMoments[1]).toBeCloseTo(20, 12);
    }
  });

  it("subtracts the hole in a square tube and triangulates only material with either plane normal", () => {
    const mesh = rectangularSolids([[0, 0, 2]], 1);
    for (const z of [-1, 1]) {
      const cut = computeMeshSection(mesh, { ...centerCut, normal: { x: 0, y: 0, z } });
      expect(cut).toMatchObject({ area: 12, areaUnavailableReason: null, curveLength: 24, closed: true });
      expect(cut.equivalentRadius).toBeCloseTo(Math.sqrt(12 / Math.PI), 12);
      expect(cut.regions.map(region => region.holes.length)).toEqual([1]);
      const cap = triangulateSectionCap(cut.regions)!;
      const samples = [-.75, 0, .75].flatMap(x => [-.75, 0, .75].map(y => [x, y]));
      let area = 0, fillsMaterial = false;
      for (let i = 0; i < cap.indices.length; i += 3) {
        const [a, b, c] = cap.indices.slice(i, i + 3).map(index => cap.positions.slice(index * 3, index * 3 + 3));
        const side = (p: number[], q: number[], x: number, y: number) =>
          (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
        const inside = (x: number, y: number) => {
          const signs = [side(a,b,x,y), side(b,c,x,y), side(c,a,x,y)];
          return signs.every(v => v >= 0) || signs.every(v => v <= 0);
        };
        area += Math.abs(side(a, b, c[0], c[1])) / 2;
        fillsMaterial ||= inside(1.5, 0);
        for (const [x, y] of samples) expect(inside(x, y)).toBe(false);
      }
      expect(area).toBeCloseTo(12, 12);
      expect(fillsMaterial).toBe(true);
    }
  });

  it("adds disconnected material and islands inside a hole", () => {
    const disjoint = computeMeshSection(rectangularSolids([[0, 0, 1], [4, 0, .5]]), centerCut);
    expect(disjoint.area).toBe(5);
    expect(disjoint.regions.map(region => region.holes.length)).toEqual([0, 0]);
    const tube = rectangularSolids([[0, 0, 2]], 1);
    const island = rectangularSolids([[0, 0, .5]]);
    const nested = computeMeshSection(mkMesh([...tube.positions, ...island.positions],
      [...tube.indices!, ...Array.from(island.indices!, i => i + tube.positions.length / 3)]), centerCut);
    expect(nested.area).toBe(13);
    expect(nested.regions.map(region => region.holes.length)).toEqual([1, 0]);
  });

  it("keeps section curves but withholds area and fill for open, touching and crossing boundaries", () => {
    const open = mkMesh([-1,-1,-1, 1,-1,1, 0,1,1], [0,1,2]);
    for (const [mesh, reason] of [
      [open, /open/],
      [rectangularSolids([[0, 0, 1], [2, 2, 1]]), /touch/],
      [rectangularSolids([[0, 0, 1], [.75, .3, 1]]), /cross/],
    ] as const) {
      const cut = computeMeshSection(mesh, centerCut);
      expect(cut.curveLength).toBeGreaterThan(0);
      expect(cut.area).toBeNull();
      expect(cut.areaUnavailableReason).toMatch(reason);
      expect(cut.equivalentRadius).toBeNull();
      expect(measureMeshSectionAreaProperties(cut, centerCut)).toBeNull();
      expect(triangulateSectionCap(cut.regions)).toBeNull();
    }
  });

  it("measures a box at its face with either normal and omits the diagonal across the face", () => {
    // The box stores duplicate position vertices along its face seams.
    const box = new BoxGeometry(2, 2, 2);
    const mesh = mkMesh(Array.from(box.attributes.position.array), Array.from(box.index!.array));
    box.dispose();
    const origin = { x: 0, y: 0, z: 1 };
    for (const z of [-1, 1]) {
      const cut = computeMeshSection(mesh, { origin, normal: { x: 0, y: 0, z } });
      expect(cut).toMatchObject({ faceAligned: true, area: 4, areaUnavailableReason: null, curveLength: 8, segmentCount: 4 });
      expect(cut.closedPolygons).toHaveLength(1);
      expect(triangulateSectionCap(cut.regions)?.indices).toHaveLength(6);
    }
    expect(computeMeshSection(mesh, { ...centerCut, origin: { ...origin, z: .99 } }))
      .toMatchObject({ faceAligned: false, area: 4, curveLength: 8 });
    expect(computeMeshSection(mesh, { ...centerCut, origin: { ...origin, z: 1.01 } }))
      .toMatchObject({ faceAligned: false, area: 0, curveLength: 0, regions: [] });
  });

  it("preserves the hole and both Curves boundaries at the end of a hollow tube", () => {
    const plane = { ...centerCut, origin: { x: 0, y: 0, z: 1 }, preset: "xy" as const, offset: 1 };
    const tube = rectangularSolids([[0, 0, 2]], 1);
    const cut = computeMeshSection(tube, plane);
    expect(cut).toMatchObject({ faceAligned: true, area: 12, curveLength: 24, segmentCount: 8 });
    expect(cut.regions.map(region => region.holes.length)).toEqual([1]);
    const cap = triangulateSectionCap(cut.regions)!;
    let capArea = 0;
    for (let i = 0; i < cap.indices.length; i += 3) {
      const [a, b, c] = cap.indices.slice(i, i + 3).map(index => cap.positions.slice(index * 3, index * 3 + 3));
      const side = (p: number[], q: number[], x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
      const originSides = [side(a,b,0,0), side(b,c,0,0), side(c,a,0,0)];
      expect(originSides.some(s => s < 0) && originSides.some(s => s > 0)).toBe(true);
      capArea += Math.abs(side(a, b, c[0], c[1])) / 2;
    }
    expect(capArea).toBe(12);
    const scene = appendSectionToCurveScene(emptyCurveScene(), cut, { id: "tube", name: "Tube", revision: 3 }, plane);
    expect(scene.entries.map(entry => entry.definition.domain.closed)).toEqual([true, true]);
    expect(scene.entries.map(entry => entry.definition.source.settings)).toEqual([
      expect.objectContaining({ sectionFaceAligned: true, sectionRole: "outer", sectionSegmentCount: 4, sectionLength: 16 }),
      expect.objectContaining({ sectionFaceAligned: true, sectionRole: "hole", sectionSegmentCount: 4, sectionLength: 8 }),
    ]);
  });

  it("keeps ambiguous mixed, overlapping, and open-mesh contact areas unavailable", () => {
    const plane = { ...centerCut, origin: { x: 0, y: 0, z: 1 } };
    const mixed = rectangularSolids([[0, 0, 1], [4, 0, 1]]);
    for (let i = 8 * 3 + 2; i < mixed.positions.length; i += 3) mixed.positions[i] += 1;
    const overlapping = rectangularSolids([[0, 0, 2], [0, 0, 1]]);
    const sheet = mkMesh([-1,-1,1, 1,-1,1, 0,1,1], [0,1,2]);
    for (const [mesh, reason] of [[mixed, /crosses the mesh and overlaps a face/],
      [overlapping, /coplanar faces do not match/], [sheet, /requires a closed/]] as const) {
      const cut = computeMeshSection(mesh, plane);
      expect(cut).toMatchObject({ faceAligned: false, area: null, regions: [] });
      expect(cut.areaUnavailableReason).toMatch(reason);
    }
    expect(computeMeshSection(mixed, plane).curveLength).toBe(16);
  });

  it("builds a circular section for an octahedron sphere proxy", () => {
    const mesh = mkMesh(
      [
        1, 0, 0, // 0
        -1, 0, 0, // 1
        0, 1, 0, // 2
        0, -1, 0, // 3
        0, 0, 1, // 4
        0, 0, -1, // 5
      ],
      [
        0, 2, 4,
        2, 1, 4,
        1, 3, 4,
        3, 0, 4,
        2, 0, 5,
        1, 2, 5,
        3, 1, 5,
        0, 3, 5,
      ]
    );
    const section = computeMeshSection(
      mesh,
      {
        origin: { x: 0, y: 0, z: 0.2 },
        normal: { x: 0, y: 0, z: 1 },
      },
      1e-6
    );
    expect(section.segmentCount).toBeGreaterThan(0);
    expect(section.curveLength).toBeGreaterThan(0);
    expect(section.area).toBeGreaterThan(0);
    expect(section.closedPolygons.length).toBeGreaterThan(0);
  });

  it("returns zero result when plane misses mesh", () => {
    const mesh = mkMesh(
      [
        0, 0, 0,
        1, 0, 0,
        0, 1, 0,
      ],
      [0, 1, 2]
    );
    const section = computeMeshSection(
      mesh,
      {
        origin: { x: 0, y: 0, z: 3 },
        normal: { x: 0, y: 0, z: 1 },
      },
      1e-6
    );
    expect(section.segmentCount).toBe(0);
    expect(section.polylines.length).toBe(0);
    expect(section.area).toBe(0);
  });

  it("maps plane presets and normalizes custom", () => {
    expect(sectionPlaneNormalFromPreset("xy", { x: 9, y: 9, z: 9 })).toEqual({ x: 0, y: 0, z: 1 });
    expect(sectionPlaneNormalFromPreset("yz", { x: 9, y: 9, z: 9 })).toEqual({ x: 1, y: 0, z: 0 });
    expect(sectionPlaneNormalFromPreset("xz", { x: 9, y: 9, z: 9 })).toEqual({ x: 0, y: 1, z: 0 });
    const custom = sectionPlaneNormalFromPreset("custom", { x: 0, y: 4, z: 0 });
    expect(custom.x).toBe(0);
    expect(custom.y).toBe(1);
    expect(custom.z).toBe(0);
  });
});
