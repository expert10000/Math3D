import { describe, expect, it } from "vitest";
import {
  boardCellCentre, boardCellName, buildConstructionReferences, buildViewportSelection,
  DEFAULT_GEOMETRY_VIEWPORT_REFERENCES, geometryConstructionFrame, getBoardCell,
  normalizeViewportReferences, snapOnConstructionPlane, spherePlaneContact,
} from "./viewportReferences";

const board = { enabled: true, rows: 4, columns: 6, cellSize: 0.5, labels: true, snap: true };

describe("Geometry viewport mathematical references", () => {
  it("uses the chosen construction plane, including its nonzero offset, for snaps", () => {
    const frame = geometryConstructionFrame("yz", 3);
    const point = frame.point(-1.3, 0.4);
    const cell = getBoardCell(frame, board, point);
    expect(cell && boardCellName(cell)).toBe("A3");
    expect(cell && boardCellCentre(frame, board, cell)).toEqual({ x: 3, y: -1.25, z: 0.25 });
    expect(snapOnConstructionPlane(frame, board, point, frame.origin, 0.5, true, true)).toEqual({ x: 3, y: -1.5, z: 0 });
    expect(snapOnConstructionPlane(frame, board, point, frame.origin, 0.5, false, false)).toEqual(point);
    expect(getBoardCell(frame, board, frame.point(-1.51, 0))).toBeNull();
    expect(getBoardCell(frame, board, frame.point(1.5, 1))).toEqual({ column: 5, row: 3 });
  });

  it("distinguishes clearance, tangency, section radius, and a section outside the board", () => {
    const frame = geometryConstructionFrame("xz", 1);
    expect(spherePlaneContact({ x: 0, y: 3.1, z: 0 }, 2, frame).kind).toBe("separate");
    expect(spherePlaneContact({ x: 0, y: 3, z: 0 }, 2, frame, board)).toMatchObject({
      kind: "tangent", point: { x: 0, y: 1, z: 0 }, intersectsBoard: true,
    });
    const section = spherePlaneContact({ x: 0, y: 2, z: 0 }, 2, frame, board);
    expect(section.sectionRadius).toBeCloseTo(Math.sqrt(3));
    expect(section.intersectsBoard).toBe(true);
    expect(spherePlaneContact({ x: 8, y: 2, z: 0 }, 2, frame, board).intersectsBoard).toBe(false);
    expect(spherePlaneContact({ x: 0, y: 1, z: 0 }, 5, frame, board).intersectsBoard).toBe(false);
  });

  it("builds exactly one coplanar tile per cell, with separate outline, labels, and selection", () => {
    const frame = geometryConstructionFrame("xy", -2);
    const layers = buildConstructionReferences(frame, board, { column: 0, row: 1 }, true, 6);
    expect(layers.meshes.flatMap(mesh => Array.from(mesh.positions)).length).toBe(4 * 6 * 6 * 3);
    expect(layers.meshes.every(mesh => mesh.depthWrite && mesh.depthTest)).toBe(true);
    expect(layers.meshes.every(mesh => Array.from(mesh.positions).filter((_, i) => i % 3 === 2).every(z => z === -2))).toBe(true);
    expect(layers.points[0]?.points[0]).toEqual({ x: -1.25, y: -0.25, z: -2 });
    expect(layers.labels.flatMap(label => label.labels.map(item => item.text))).toContain("A2");
  });

  it("formats a translated sphere and avoids a spherical equation for nonuniform scale", () => {
    const settings = normalizeViewportReferences({ board });
    const frame = geometryConstructionFrame("xy", 1);
    const object = {
      name: "S₁", type: "sphere", params: { radius: 2 }, preview: true,
      transform: { position: { x: 2, y: 1, z: 3 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    };
    expect(buildViewportSelection(object, frame, settings).readout).toMatchObject({
      equation: "(x − 2)² + (y − 1)² + (z − 3)² = 4", preview: true,
      relation: "Tangent to plane at (2, 1, 1) · outside the board",
    });
    expect(buildViewportSelection({
      ...object, transform: { ...object.transform, scale: { x: 2, y: 1, z: 1 } },
    }, frame, DEFAULT_GEOMETRY_VIEWPORT_REFERENCES).readout.equation).toBeNull();
  });
});
