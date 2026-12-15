import { Vector3 } from "three";
import { GEOMETRY_OBJECT_REGISTRY, type GeometryObject } from "./proceduralObjects";
import { isGeometryScenePoint, sceneExplorerTuple } from "./sceneExplorer";
import type { Vec3 } from "./types";

export type GeometryInvariant = { label: string; exact: string; value: number };

const variable = (axis: string, centre: number) => centre === 0
  ? axis : `(${axis} ${centre < 0 ? "+" : "−"} ${Math.abs(centre)})`;
const rationalPi = (numerator: number, denominator = 1) => {
  if (Number.isSafeInteger(numerator) && numerator % denominator === 0) {
    const coefficient = numerator / denominator;
    return coefficient === 1 ? "π" : `${coefficient}π`;
  }
  return `${numerator === 1 ? "" : numerator}π${denominator === 1 ? "" : `/${denominator}`}`;
};

/** Analytic values describe the definition in world units. Display triangles may change independently. */
export function inspectGeometryDefinition(object: GeometryObject | null) {
  const invariants: GeometryInvariant[] = [];
  const representation: { label: string; value: string }[] = [];
  const add = (label: string, exact: string, value: number) => {
    if (Number.isFinite(value)) invariants.push({ label, exact, value });
  };
  if (!object) return { invariants, representation, sphere: null, equation: null, derivatives: [], source: "Imported mesh" };
  const source = GEOMETRY_OBJECT_REGISTRY[object.type].label;
  const { position, rotation, scale } = object.transform;
  const parameter = (key: string) => Number(object.params[key] ?? GEOMETRY_OBJECT_REGISTRY[object.type].defaultParams[key]);
  const axes = ["x", "y", "z"] as const;
  const stretches = axes.map(axis => Math.abs(scale[axis]));
  const validFrame = [position, rotation, scale].every(vector => axes.every(axis => Number.isFinite(vector[axis])))
    && stretches.every(stretch => stretch > 0);
  const derivatives: { label: string; value: string }[] = [];
  let equation: string | null = null;
  let sphere: { centre: Vec3; radius: number; levelSet: string } | null = null;
  if (object.type === "sphere" && !isGeometryScenePoint(object)) {
    const radius = parameter("radius");
    const radii = stretches.map(stretch => radius * stretch);
    if (validFrame && radii.every(value => Number.isFinite(value) && value > 0)) {
      const [a, b, c] = radii;
      const translations = axes.map(axis => variable(axis, position[axis]));
      if (a === b && b === c) {
        const sum = translations.map(value => `${value}²`).join(" + ");
        const square = Number.isSafeInteger(a ** 2) ? String(a ** 2) : `(${a})²`;
        equation = `${sum} = ${square}`;
        sphere = { centre: position, radius: a, levelSet: `${translations.map(value => `${value.replaceAll("−", "-")}^2`).join(" + ")} - ${square.replace("²", "^2")}` };
        derivatives.push(
          { label: "Gradient of the level set", value: `∇F = 2(${translations.map(value => value.replace(/^\(|\)$/g, "")).join(", ")})` },
          { label: "Hessian of the level set", value: "∇²F = 2 I₃" },
          { label: "Outward unit normal at P", value: `(P − ${sceneExplorerTuple(position)}) / ${a}` },
        );
        const simpleRadius = Number.isSafeInteger(a);
        add("Surface area", simpleRadius ? rationalPi(4 * a ** 2) : `4π(${a})²`, 4 * Math.PI * a ** 2);
        add("Volume", simpleRadius ? rationalPi(4 * a ** 3, 3) : `4π(${a})³/3`, 4 * Math.PI * a ** 3 / 3);
        add("Gaussian curvature", a === 1 ? "1" : `1/(${a})²`, 1 / a ** 2);
        add("Mean curvature magnitude", a === 1 ? "1" : `1/${a}`, 1 / a);
      } else {
        equation = `(q₁/${a})² + (q₂/${b})² + (q₃/${c})² = 1`;
        derivatives.push(
          { label: "Principal coordinates", value: `q = Rᵀ(P − ${sceneExplorerTuple(position)}), with R from the object rotation` },
          { label: "Gradient in the principal frame", value: `∇qF = 2(q₁/(${a})², q₂/(${b})², q₃/(${c})²)` },
          { label: "Semi-axes", value: `${a}, ${b}, ${c}` },
        );
        add("Volume", `4π · ${a} · ${b} · ${c}/3`, 4 * Math.PI * a * b * c / 3);
      }
      add("Euler characteristic of boundary", "2", 2);
    }
    const longitude = Math.max(3, Math.round(parameter("widthSegments")));
    const latitude = Math.max(2, Math.round(parameter("heightSegments")));
    if (Number.isFinite(longitude) && Number.isFinite(latitude)) {
      representation.push({ label: "Longitude segments", value: String(longitude) }, { label: "Latitude segments", value: String(latitude) });
    }
    return { invariants, representation, sphere, equation, derivatives,
      source: sphere ? "Analytic sphere" : equation ? "Analytic ellipsoid" : "Sphere definition" };
  }
  if (object.type === "box" && validFrame) {
    const [a, b, c] = ["width", "height", "depth"].map((key, index) => parameter(key) * stretches[index]);
    if ([a, b, c].every(value => Number.isFinite(value) && value > 0)) {
      add("Surface area", `2(${a} · ${b} + ${b} · ${c} + ${c} · ${a})`, 2 * (a * b + b * c + c * a));
      add("Volume", `${a} · ${b} · ${c}`, a * b * c);
      add("Euler characteristic of boundary", "2", 2);
    }
  }
  return { invariants, representation, sphere, equation, derivatives, source: isGeometryScenePoint(object) ? "Point" : source };
}

export type InspectedSphere = NonNullable<ReturnType<typeof inspectGeometryDefinition>["sphere"]>;

export function sphereInspectorTangent(sphere: InspectedSphere, surfacePoint?: Vec3 | null) {
  const { centre, radius } = sphere;
  const normal = surfacePoint
    ? new Vector3(surfacePoint.x - centre.x, surfacePoint.y - centre.y, surfacePoint.z - centre.z)
    : new Vector3(0, 0, 1);
  if (!Number.isFinite(normal.lengthSq()) || normal.lengthSq() === 0) normal.set(0, 0, 1);
  normal.normalize();
  const point = normal.clone().multiplyScalar(radius).add(new Vector3(centre.x, centre.y, centre.z));
  const toDegrees = 180 / Math.PI;
  return {
    position: { x: point.x, y: point.y, z: point.z },
    rotation: {
      x: Math.atan2(-normal.y, normal.z) * toDegrees,
      y: Math.atan2(normal.x, Math.hypot(normal.y, normal.z)) * toDegrees,
      z: 0,
    },
    normal: { x: normal.x, y: normal.y, z: normal.z },
  };
}

export function sphereInspectorSurface(sphere: InspectedSphere) {
  const { centre, radius } = sphere;
  return {
    x: `${centre.x} + ${radius}*sin(v)*cos(u)`,
    y: `${centre.y} + ${radius}*sin(v)*sin(u)`,
    z: `${centre.z} + ${radius}*cos(v)`,
    domain: { uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: Math.PI },
  };
}
