import { parseLanguage, type SyntaxNode } from "./languageParser";
import { constant } from "./nativePlotSyntax";
import {
  runSurfaceCommand,
  prepareNativeSurface,
} from "./nativeSurfaceCommands";
import { obliqueSection, type SectionVector } from "./obliqueSection";
import type { SliceMesh } from "./planeSlice";

export function sectionSurface(
  source: string,
  side = 32,
  signal?: AbortSignal,
) {
  if (![16, 32, 64].includes(side) || source.length > 512)
    throw Error("Use a bounded surface and 16, 32 or 64 segments");
  const { root, tokens } = parseLanguage(source),
    body = root.args[0];
  if (root.args.length !== 1 || body.kind !== "call")
    throw Error("Use a single surface");
  const number = (a: SyntaxNode) =>
    constant(
      tokens
        .filter((t) => t.start >= a.span.start && t.end <= a.span.end)
        .map((t) => t.text),
    );
  const sphere = body.text === "Sphere",
    torus = body.text === "Torus",
    cylinder = body.text === "Cylinder";
  const periodic = sphere || torus || cylinder;
  let R = 0,
    r = 0;
  let at: (i: number, j: number) => SectionVector;
  if (periodic) {
    if (body.args.length !== (torus ? 2 : 1))
      throw Error("Expected Sphere[R], Torus[R,r] or Cylinder[R]");
    R = number(body.args[0]);
    r = torus ? number(body.args[1]) : 0;
    if (!(R >= 0.001 && R <= 1000 && (!torus || (r >= 0.001 && r < R))))
      throw Error("Use 0.001 ≤ radius ≤ 1000 and R > r");
    at = (i, j) => {
      const u = (i * 2 * Math.PI) / side,
        v = sphere ? Math.PI * (j / side - 0.5) : (j * 2 * Math.PI) / side;
      const rho = sphere ? R * Math.cos(v) : torus ? R + r * Math.cos(v) : R;
      return [
        rho * Math.cos(u),
        rho * Math.sin(u),
        cylinder ? 2.5 * (j / side - 0.5) : (sphere ? R : r) * Math.sin(v),
      ];
    };
  } else {
    if (!["ParametricPlot3D", "Plot3D"].includes(body.text))
      throw Error("Unsupported section surface");
    const plot = runSurfaceCommand(source);
    if (typeof plot === "number" || Array.isArray(plot))
      throw Error("Expected a surface");
    const { axes, probe } = prepareNativeSurface(plot.document);
    at = (i, j) => {
      const p = probe(
        axes.map(
          ({ min, max }, k) => min + ((max - min) * (k === 0 ? i : j)) / side,
        ) as [number, number],
      ).position;
      if (!p || !p.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6))
        throw Error("Undefined or oversized surface sample");
      return [p[0], p[1], p[2]];
    };
  }
  const positions: number[] = [],
    indices: number[] = [],
    keys = new Map<number, number>();
  const index = (i: number, j: number) => {
    if (periodic && i === side) i = 0;
    if (torus && j === side) j = 0;
    if (sphere && (j === 0 || j === side)) i = 0;
    const key = i * (side + 1) + j,
      prior = keys.get(key);
    if (prior !== undefined) return prior;
    const id = positions.length / 3;
    keys.set(key, id);
    positions.push(...at(i, j));
    return id;
  };
  for (let i = 0; i < side; i++) {
    signal?.throwIfAborted();
    for (let j = 0; j < side; j++) {
      const a = index(i, j),
        b = index(i + 1, j),
        c = index(i + 1, j + 1),
        d = index(i, j + 1);
      if (a !== b) indices.push(a, b, c);
      if (c !== d) indices.push(a, c, d);
    }
  }
  return {
    positions,
    indices,
    source,
    side,
    radius: sphere ? R : null,
    major: torus ? R : null,
    tube: torus ? r : null,
  };
}
export type SectionSurface = ReturnType<typeof sectionSurface>;
export function measurePlane(
  surface: SectionSurface,
  normal: SectionVector,
  distance: number,
  signal?: AbortSignal,
) {
  const cut = obliqueSection(surface, normal, distance, signal);
  const { radius, major, tube } = surface;
  const h = Math.abs(distance);
  let reference: { area: number; length: number } | null = null;
  if (radius !== null) {
    const rho = Math.sqrt(Math.max(0, (radius - h) * (radius + h)));
    reference = { area: Math.PI * rho * rho, length: 2 * Math.PI * rho };
  } else if (
    major !== null &&
    tube !== null &&
    cut.frame.n[0] === 0 &&
    cut.frame.n[1] === 0
  ) {
    const w = Math.sqrt(Math.max(0, (tube - h) * (tube + h)));
    reference = {
      area: 4 * Math.PI * major * w,
      length: h > tube ? 0 : (h === tube ? 2 : 4) * Math.PI * major,
    };
  }
  return { ...cut, reference };
}
export function sectionSweep(
  mesh: SliceMesh,
  normal: SectionVector,
  [from, to, step]: SectionVector,
  signal?: AbortSignal,
) {
  const count = (to - from) / step;
  if (
    ![from, to, step].every(Number.isFinite) ||
    !step ||
    !(count >= 0 && count <= 128) ||
    mesh.indices.length * (1 + Math.floor(count + 1e-10)) > 3200000
  )
    throw Error(
      "Use a directed sweep with at most 129 samples within the triangle budget",
    );
  let previous = "";
  return Array.from({ length: Math.floor(count + 1e-10) + 1 }, (_, i) => {
    const distance = Math.abs(i - count) < 1e-10 ? to : from + i * step;
    const { contours, status, area, length } = obliqueSection(
      mesh,
      normal,
      distance,
      signal,
    );
    const holes = contours.filter(
      (c) => c.depth !== null && c.depth % 2,
    ).length;
    const key = [status, contours.length, holes].join("/");
    const change = i > 0 && key !== previous;
    previous = key;
    return {
      distance,
      status,
      count: contours.length,
      holes,
      area,
      length,
      change,
    };
  });
}
