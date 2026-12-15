import { Euler, MathUtils, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { primitiveSeatingHeight, seatPrimitiveOnPlane } from "./primitiveFacePlacement";
import { GEOMETRY_OBJECT_REGISTRY } from "./proceduralObjects";

describe("seating a primitive on a box face", () => {
  it("places a unit box on the face at y=1 without sinking its base", () => {
    const pose = seatPrimitiveOnPlane({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 0 }, 1);
    expect(pose?.position).toEqual({ x: 0, y: 1.5, z: 0 });
    const geometry = GEOMETRY_OBJECT_REGISTRY.box.build({ width: 1, height: 1, depth: 1 });
    geometry.translate(pose!.position.x, pose!.position.y, pose!.position.z);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.y).toBe(1);
    expect(geometry.boundingBox?.max.y).toBe(2);
    geometry.dispose();
  });

  it.each([1, -1])("seats a capped cylinder against a translated oblique face with direction %i", direction => {
    const referenceCenter = new Vector3(3, -2, 5);
    const referenceRotation = new Euler(0.61, -0.43, 0.21, "XYZ");
    const normal = new Vector3(0, direction, 0).applyEuler(referenceRotation);
    const hit = referenceCenter.clone().add(normal.clone().multiplyScalar(1.5));
    const height = 1.5;
    const pose = seatPrimitiveOnPlane(hit, normal, height);
    if (!pose?.rotation) throw new Error("Missing seating transform");
    const rotation = new Euler(
      MathUtils.degToRad(pose.rotation.x), MathUtils.degToRad(pose.rotation.y), MathUtils.degToRad(pose.rotation.z), "XYZ",
    );
    expect(new Vector3(0, 1, 0).applyEuler(rotation).distanceTo(normal)).toBeLessThan(1e-12);
    const cylinder = GEOMETRY_OBJECT_REGISTRY.cylinder.build({
      radiusTop: 0.3, radiusBottom: 0.4, height, radialSegments: 24, openEnded: false,
    });
    const vertices = cylinder.getAttribute("position");
    let baseVertexCount = 0;
    for (let i = 0; i < vertices.count; i++) {
      const vertex = new Vector3().fromBufferAttribute(vertices, i);
      const base = vertex.y === -height / 2;
      const distance = vertex.applyEuler(rotation).add(pose.position).sub(hit).dot(normal);
      if (base) {
        expect(distance).toBeCloseTo(0, 12);
        baseVertexCount++;
      } else {
        expect(distance).toBeGreaterThanOrEqual(0);
      }
    }
    cylinder.dispose();
    expect(baseVertexCount).toBeGreaterThan(24);
  });

  it.each([{ x: 0.00001, y: -1, z: 0.00001 }, { x: 1, y: 0, z: 0 }])(
    "aligns the base with the normal %j without snapping to a nearby axis", normal => {
      const pose = seatPrimitiveOnPlane({ x: 0, y: 0, z: 0 }, normal, 1);
      const rotation = pose!.rotation!;
      const euler = new Euler(
        MathUtils.degToRad(rotation.x), MathUtils.degToRad(rotation.y), MathUtils.degToRad(rotation.z), "XYZ",
      );
      const target = new Vector3(normal.x, normal.y, normal.z).normalize();
      expect(new Vector3(0, 1, 0).applyEuler(euler).distanceTo(target)).toBeLessThan(1e-12);
    },
  );

  it("withholds a seating pose when the normal, height or primitive has no support base", () => {
    const origin = { x: 0, y: 0, z: 0 };
    const up = { x: 0, y: 1, z: 0 };
    expect(seatPrimitiveOnPlane(origin, origin, 1)).toBeNull();
    expect(seatPrimitiveOnPlane(origin, up, 0)).toBeNull();
    expect(seatPrimitiveOnPlane(origin, { x: 0, y: Infinity, z: 0 }, 1)).toBeNull();
    expect(primitiveSeatingHeight({ type: "box", params: { height: 2 } })).toBe(2);
    expect(primitiveSeatingHeight({ type: "cylinder", params: { height: 2, openEnded: false } })).toBe(2);
    expect(primitiveSeatingHeight({ type: "cylinder", params: { height: 2, openEnded: true } })).toBeNull();
    expect(primitiveSeatingHeight({ type: "cylinder", params: { height: 2, radiusBottom: 0 } })).toBeNull();
    expect(primitiveSeatingHeight({ type: "sphere", params: { height: 2 } })).toBeNull();
  });
});
