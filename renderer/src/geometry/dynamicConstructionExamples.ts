import { triangleOperations, type DynamicRecipe, type TriangleOperation } from "./dynamicConstructions";
import type { ConstructionNode } from "./problemGraph";

export const triangleLabels: Record<TriangleOperation, string> = {
  circumcenter: "Circumcenter",
  incenter: "Incenter",
  orthocenter: "Orthocenter",
  eulerLine: "Euler line",
  ninePointCircle: "Nine-point circle",
};

const triangleIds: Record<TriangleOperation, string> = {
  circumcenter: "O", incenter: "I", orthocenter: "H", eulerLine: "Euler", ninePointCircle: "NinePoint",
};

export const createDynamicConstruction = (usedIds: readonly string[]) => {
  const taken = new Set(usedIds);
  const nodes: ConstructionNode[] = [];
  const add = (base: string, create: (id: string) => ConstructionNode) => {
    let id = base;
    for (let suffix = 2; taken.has(id); suffix++) id = `${base}${suffix}`;
    taken.add(id);
    nodes.push(create(id));
    return id;
  };
  const point = (name: string, x: number, y: number) => add(name, (id) => ({
    id, type: "freePoint", point: { x, y, z: 0 }, style: { color: 0xe15241, size: 0.06 },
  }));
  const dynamic = (base: string, label: string | undefined, recipe: DynamicRecipe, color = 0x2563eb) =>
    add(base, (id) => ({ id, label, type: "dynamic", recipe, style: { color, size: 0.055, length: 10 } }));
  const segment = (a: string, b: string) => dynamic("Segment", undefined, { kind: "segment", a, b }, 0x64748b);
  const triangle = (a: string, b: string, c: string, operation?: TriangleOperation) =>
    (operation ? [operation] : triangleOperations).map((entry, index) =>
      dynamic(triangleIds[entry], entry === "eulerLine" || entry === "ninePointCircle" ? triangleLabels[entry] : undefined,
        { kind: "triangle", operation: entry, a, b, c }, [0x2563eb, 0x05806d, 0xb54708, 0x7c3aed, 0x0e7490][index]))[0];
  const line = (base: string, a: string, b: string) => add(base, (id) => ({
    id, type: "lineThroughPoints", a, b, style: { color: 0x64748b, length: 12 },
  }));
  const motion = (recipe: Extract<DynamicRecipe, { kind: "motion" }>) => dynamic("M", undefined, recipe, 0xc05416);
  const trace = (driver: string, target: string, operation: "locus" | "envelope") =>
    dynamic(operation === "locus" ? "Locus" : "Envelope", operation === "locus" ? "Locus" : "Envelope", { kind: "trace", operation, driver, target }, 0x087e8b);

  const triangleExample = () => {
    const a = point("A", -2.4, -1.5), b = point("B", 2.4, -1.5), c = point("C", -0.75, 2);
    segment(a, b); segment(b, c); segment(c, a);
    return triangle(a, b, c);
  };
  const conicExample = (eccentricity: number) => {
    const focus = point("F", -0.6, 0), a = point("D", 1, -2.2), b = point("E", 1, 2.2);
    const directrix = line("Directrix", a, b);
    return dynamic("Conic", undefined, { kind: "conic", focus, directrix, eccentricity });
  };
  const transformExample = () => {
    const pivot = point("Pivot", 0, 0), source = point("P", 2, 0.6);
    const image = dynamic("Image", undefined, { kind: "transform", operation: "rotation", point: source, pivot, amount: 65 });
    segment(pivot, source); segment(pivot, image);
    return image;
  };
  const curveExample = (operation: "cycloid" | "epicycloid") => {
    const [x, radius] = operation === "cycloid" ? [-3.8, 0.6] : [0, 2];
    const origin = point("Origin", x, 0), guide = point("Guide", x + radius, 0);
    const driver = motion({ kind: "motion", operation, origin, guide, phase: 0.28 });
    trace(driver, driver, "locus");
    return driver;
  };
  const envelopeExample = () => {
    const origin = point("Origin", -2, -2), guide = point("Guide", 2, -2);
    const driver = motion({ kind: "motion", operation: "segment", origin, guide, phase: 0.35 });
    const image = dynamic("Image", undefined, {
      kind: "transform", operation: "affine", point: driver, matrix: [0, -1, -4, -1, 0, 0, 0, 0, 1],
    });
    const movingLine = line("MovingLine", driver, image);
    trace(driver, movingLine, "envelope");
    return driver;
  };
  const linkageExample = () => {
    const origin = point("CrankPivot", -2, 0), guide = point("CrankRadius", -1, 0), anchor = point("RockerPivot", 1, 0);
    const driver = motion({ kind: "motion", operation: "orbit", origin, guide, phase: 0.15 });
    const circle = (base: string, center: string, radius: number) =>
      add(base, (id) => ({ id, type: "circleCenterRadius", center, radius, hidden: true }));
    const circleA = circle("Coupler", driver, 2.8), circleB = circle("Rocker", anchor, 2.2);
    const hinge = add("Hinge", (id) => ({
      id, type: "circleCircleIntersection", circleA, circleB, choice: { mode: "first" }, style: { color: 0x2563eb, size: 0.055 },
    }));
    segment(origin, driver); segment(driver, hinge); segment(hinge, anchor);
    trace(driver, hinge, "locus");
    return driver;
  };
  return { nodes, dynamic, triangle, motion, trace, triangleExample, conicExample, transformExample, curveExample, envelopeExample, linkageExample };
};
