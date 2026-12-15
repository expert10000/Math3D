import { lineFromPointDir, triangleIncenter } from "./construct";
import type { Circle3 } from "./problemGraph";
import type { Line3, Point3 } from "./types";
import { EPS, addVec3, dotVec3, lengthVec3, scaleVec3, subVec3 } from "./vec";

export const triangleOperations = ["circumcenter", "incenter", "orthocenter", "eulerLine", "ninePointCircle"] as const;
export const motionOperations = ["segment", "orbit", "cycloid", "epicycloid"] as const;
export type TriangleOperation = typeof triangleOperations[number];
export type MotionOperation = typeof motionOperations[number];
type Matrix = [number, number, number, number, number, number, number, number, number];

export type DynamicRecipe =
  | { kind: "triangle"; operation: TriangleOperation; a: string; b: string; c: string }
  | { kind: "conic"; focus: string; directrix: string; eccentricity: number }
  | { kind: "transform"; operation: "rotation" | "scaling"; point: string; pivot: string; amount: number }
  | { kind: "transform"; operation: "reflection"; point: string; axis: string }
  | { kind: "transform"; operation: "affine" | "projective"; point: string; matrix: Matrix }
  | { kind: "motion"; operation: MotionOperation; origin: string; guide: string; phase: number; ratio?: number }
  | { kind: "trace"; operation: "locus" | "envelope"; driver: string; target: string }
  | { kind: "segment"; a: string; b: string };

export type DynamicValue =
  | { kind: "point"; value: Point3 }
  | { kind: "line"; value: Line3 }
  | { kind: "circle"; value: Circle3 }
  | { kind: "path"; value: (Point3 | null)[]; summary: string };

export const dynamicResultKind = (recipe: DynamicRecipe): DynamicValue["kind"] => {
  if (recipe.kind === "conic" || recipe.kind === "trace" || recipe.kind === "segment") return "path";
  if (recipe.kind === "triangle") {
    if (recipe.operation === "eulerLine") return "line";
    if (recipe.operation === "ninePointCircle") return "circle";
  }
  return "point";
};

export const dynamicDependencies = (recipe: DynamicRecipe): string[] => {
  switch (recipe.kind) {
    case "triangle": return [recipe.a, recipe.b, recipe.c];
    case "segment": return [recipe.a, recipe.b];
    case "conic": return [recipe.focus, recipe.directrix];
    case "motion": return [recipe.origin, recipe.guide];
    case "trace": return [recipe.driver, recipe.target];
    case "transform": {
      if ("pivot" in recipe) return [recipe.point, recipe.pivot];
      if ("axis" in recipe) return [recipe.point, recipe.axis];
      return [recipe.point];
    }
  }
};

export const validDynamicRecipe = (value: unknown): value is DynamicRecipe => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const recipe = value as Record<string, unknown>;
  const ids = (...keys: string[]) => keys.every((key) => typeof recipe[key] === "string" && /^[A-Za-z0-9_]+$/.test(recipe[key] as string));
  const { operation, kind, eccentricity, phase, ratio, amount, matrix } = recipe;
  switch (kind) {
    case "triangle": return triangleOperations.some((entry) => entry === operation) && ids("a", "b", "c");
    case "segment": return ids("a", "b");
    case "conic": return ids("focus", "directrix") && typeof eccentricity === "number" && Number.isFinite(eccentricity) && eccentricity > 0;
    case "motion": return motionOperations.some((entry) => entry === operation) && ids("origin", "guide")
      && typeof phase === "number" && Number.isFinite(phase) && phase >= 0 && phase <= 1
      && (ratio === undefined || (typeof ratio === "number" && Number.isFinite(ratio) && ratio >= 1 && ratio <= 32));
    case "trace": return (operation === "locus" || operation === "envelope") && ids("driver", "target");
    case "transform": {
      if (!ids("point")) return false;
      if (operation === "reflection") return ids("axis");
      if (operation === "rotation" || operation === "scaling") return ids("pivot") && typeof amount === "number" && Number.isFinite(amount);
      return (operation === "projective" || operation === "affine")
        && Array.isArray(matrix) && matrix.length === 9 && matrix.every((entry) => Number.isFinite(entry))
        && (operation !== "affine" || (matrix[6] === 0 && matrix[7] === 0 && matrix[8] === 1));
    }
    default: return false;
  }
};

export const finitePoint = (point: Point3 | undefined): Point3 | null =>
  point && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z) ? point : null;

const pointResult = (point: Point3): DynamicValue | null => finitePoint(point) && { kind: "point", value: point };
const lerp = (a: Point3, b: Point3, phase: number) => addVec3(a, scaleVec3(subVec3(b, a), phase));

export const conicName = (eccentricity: number) =>
  eccentricity < 1 ? "Ellipse" : eccentricity === 1 ? "Parabola" : "Hyperbola";

export const evaluateDynamicRecipe = (
  recipe: Exclude<DynamicRecipe, { kind: "trace" }>,
  getPoint: (id: string) => Point3 | null,
  getLine: (id: string) => Line3 | null,
  circumcircle: (a: Point3, b: Point3, c: Point3) => Circle3 | null,
): DynamicValue | string => {
  if (recipe.kind === "segment") {
    const a = getPoint(recipe.a), b = getPoint(recipe.b);
    if (!a || !b) return "Choose two valid endpoints.";
    return { kind: "path", value: [a, b], summary: `Segment · length ${lengthVec3(subVec3(b, a)).toPrecision(5)}` };
  }
  if (recipe.kind === "triangle") {
    const a = getPoint(recipe.a), b = getPoint(recipe.b), c = getPoint(recipe.c);
    if (!a || !b || !c) return "Choose three valid vertices.";
    const circle = circumcircle(a, b, c);
    if (!circle) return "The triangle vertices coincide or are collinear.";
    if (recipe.operation === "circumcenter") return { kind: "point", value: circle.center };
    if (recipe.operation === "incenter") {
      const incenter = triangleIncenter(a, b, c);
      return incenter ? { kind: "point", value: incenter.center } : "The incenter is undefined.";
    }
    const center = circle.center;
    const direction = addVec3(addVec3(subVec3(a, center), subVec3(b, center)), subVec3(c, center));
    const orthocenter = addVec3(center, direction);
    if (recipe.operation === "orthocenter") return { kind: "point", value: orthocenter };
    if (recipe.operation === "ninePointCircle") {
      return { kind: "circle", value: { ...circle, center: lerp(center, orthocenter, 0.5), radius: circle.radius / 2 } };
    }
    const line = lengthVec3(direction) > EPS * circle.radius ? lineFromPointDir(center, direction) : null;
    return line ? { kind: "line", value: line } : "An equilateral triangle has no unique Euler line.";
  }

  if (recipe.kind === "conic") {
    const focus = getPoint(recipe.focus), directrix = getLine(recipe.directrix);
    if (!focus || !directrix) return "Choose a valid focus and directrix.";
    const tangent = directrix.direction;
    const foot = addVec3(directrix.origin, scaleVec3(tangent, dotVec3(subVec3(focus, directrix.origin), tangent)));
    const offset = subVec3(focus, foot);
    const d = lengthVec3(offset);
    if (d <= EPS) return "The focus lies on the directrix.";
    const normal = scaleVec3(offset, 1 / d);
    const e = recipe.eccentricity;
    const sample = (x: number, y: number) => finitePoint(addVec3(foot, addVec3(scaleVec3(normal, x), scaleVec3(tangent, y))));
    const path = Array.from({ length: 129 }, (_, index) => {
      const t = index / 128;
      if (e < 1) {
        const q = (1 - e) * (1 + e);
        const theta = t * 2 * Math.PI;
        return sample(d * (1 + e * Math.cos(theta)) / q, d * e * Math.sin(theta) / Math.sqrt(q));
      }
      if (e === 1) {
        const u = d * (6 * t - 3);
        return sample(d / 2 + u * u / (2 * d), u);
      }
      if (index === 64) return null;
      const inverse = 1 / e;
      const q = (1 - inverse) * (1 + inverse);
      const sign = index < 64 ? 1 : -1;
      const u = ((index < 64 ? index : index - 65) / 63 - 0.5) * 4;
      return sample(d * inverse * (-inverse + sign * Math.cosh(u)) / q, d * Math.sinh(u) / Math.sqrt(q));
    });
    if (!path.some((point, index) => point && path[index + 1])) return "The conic is outside the finite coordinate range.";
    return { kind: "path", value: path, summary: `${conicName(e)} · e = ${e}` };
  }

  if (recipe.kind === "motion") {
    const a = getPoint(recipe.origin), b = getPoint(recipe.guide);
    if (!a || !b) return "Choose a valid origin and guide point.";
    if (recipe.operation === "segment") return { kind: "point", value: lerp(a, b, recipe.phase) };
    const dx = b.x - a.x, dy = b.y - a.y;
    const radius = Math.hypot(dx, dy);
    if (radius <= EPS) return "The origin and guide need distinct XY coordinates.";
    const theta = recipe.phase * 2 * Math.PI * (recipe.operation === "cycloid" ? 2 : 1);
    const ratio = recipe.ratio ?? 3;
    const rolling = radius / ratio;
    let u = radius * Math.cos(theta), v = radius * Math.sin(theta);
    if (recipe.operation === "cycloid") {
      u = radius * (theta - Math.sin(theta));
      v = radius * (1 - Math.cos(theta));
    } else if (recipe.operation === "epicycloid") {
      u = (radius + rolling) * Math.cos(theta) - rolling * Math.cos((ratio + 1) * theta);
      v = (radius + rolling) * Math.sin(theta) - rolling * Math.sin((ratio + 1) * theta);
    }
    return pointResult({ x: a.x + (dx * u - dy * v) / radius, y: a.y + (dy * u + dx * v) / radius, z: a.z })
      ?? "The motion is outside the finite coordinate range.";
  }

  const point = getPoint(recipe.point);
  if (!point) return "Choose a valid source point.";
  let transformed: Point3;
  if ("axis" in recipe) {
    const axis = getLine(recipe.axis);
    if (!axis) return "Choose a valid reflection axis.";
    const { x, y } = axis.direction;
    const lengthSq = x * x + y * y;
    if (lengthSq <= EPS) return "The reflection axis has no direction in XY.";
    const projection = ((point.x - axis.origin.x) * x + (point.y - axis.origin.y) * y) / lengthSq;
    transformed = { x: 2 * (axis.origin.x + projection * x) - point.x, y: 2 * (axis.origin.y + projection * y) - point.y, z: point.z };
  } else if ("pivot" in recipe) {
    const pivot = getPoint(recipe.pivot);
    if (!pivot) return "Choose a valid pivot.";
    const x = point.x - pivot.x, y = point.y - pivot.y;
    const angle = recipe.operation === "rotation" ? recipe.amount * Math.PI / 180 : 0;
    const scale = recipe.operation === "scaling" ? recipe.amount : 1;
    transformed = { x: pivot.x + scale * (x * Math.cos(angle) - y * Math.sin(angle)), y: pivot.y + scale * (x * Math.sin(angle) + y * Math.cos(angle)), z: point.z };
  } else if ("matrix" in recipe) {
    const [a, b, c, d, e, f, g, h, i] = recipe.matrix;
    const u = g * point.x, v = h * point.y, w = u + v + i;
    if (Math.abs(w) <= Number.EPSILON * 16 * (Math.abs(u) + Math.abs(v) + Math.abs(i))) return "The projective image lies at infinity.";
    transformed = { x: (a * point.x + b * point.y + c) / w, y: (d * point.x + e * point.y + f) / w, z: point.z };
  } else {
    return "Invalid transformation.";
  }
  return pointResult(transformed) ?? "The transformed point is outside the finite coordinate range.";
};
