import type { ComplexMapSweepSpec } from "./complexMapSweep";
import { createComplexMapInspector, type MapValue, type MapPoint3 } from "./complexMapInspection";
import { getComplexMapBranches, complexMapAstSource, complexMapTriangleTouchesCut } from "./complexMapBranches";
import { formatRoot, inspectRationalFunction } from "./rationalInspector";
import { findComplexMapPreimages } from "./complexMapInverse";
import { marchingSquares } from "./marchingSquares";
import type { ComplexMapPresentation } from "./complexMapPresentation";
import { compileAlgebraicEquation, findAlgebraicDiscriminant } from './complexAlgebraic';

export type ComplexMapFeature = { kind: "zero" | "pole" | "branch"; z: MapValue; order?: number; evidence: string };
export type ComplexMapFeatures = { points: ComplexMapFeature[]; cuts: MapValue[][]; notes: string[] };
const inside = (spec: ComplexMapSweepSpec, z: MapValue) => z.re >= Math.min(spec.uMin, spec.uMax) && z.re <= Math.max(spec.uMin, spec.uMax) && z.im >= Math.min(spec.vMin, spec.vMax) && z.im <= Math.max(spec.vMin, spec.vMax);

export function algebraicComplexMapFeatures(collisions: ReturnType<typeof findAlgebraicDiscriminant>): ComplexMapFeatures {
  return {
    points: collisions.map(p => ({ kind: 'branch', z: p.z, evidence: `P=Pw=0 numerical candidate · residual ${p.residual.toExponential(1)}` })),
    cuts: [], notes: ['Algebraic branch collisions are numerical candidates. Local root patches omit label seams.'],
  };
}

export function analyzeComplexMapFeatures(spec: ComplexMapSweepSpec): ComplexMapFeatures {
  if(spec.algebraicEquation){const model=compileAlgebraicEquation(spec.algebraicEquation).model;return algebraicComplexMapFeatures(model?findAlgebraicDiscriminant(model,spec):[]);}
  const points: ComplexMapFeature[] = [], cuts: MapValue[][] = [], notes: string[] = [];
  const add = (point: ComplexMapFeature) => {
    if (inside(spec, point.z) && !points.some(p => p.kind === point.kind && Math.hypot(p.z.re - point.z.re, p.z.im - point.z.im) < 1e-5)) points.push(point);
  };
  const rational = spec.inputMode === "fz" ? inspectRationalFunction(spec.fExpr) : null;
  if (rational && !rational.error) {
    for (const root of rational.zeros) add({ kind: "zero", z: root.point, order: spec.mapMode === "standard" ? root.order : undefined, evidence: "rational root estimate" });
    for (const root of rational.poles) {
      const degree = spec.mapMode === "riemann" ? Math.max(2, Math.round(spec.sheetCount)) : 1;
      if (root.order % degree === 0 && inside(spec, root.point)) {
        points.push({ kind: "pole", z: root.point, order: root.order / degree, evidence: "rational pole estimate" });
      }
    }
    notes.push("Rational zeros and poles are numerical root estimates.");
    if (spec.mapMode === "standard") {
      for (const root of rational.removable) {
        if (inside(spec, root.point)) notes.push(`Rational removable point at ${formatRoot(root.point)} · order ${root.order}.`);
      }
    }
  } else {
    const zeros = findComplexMapPreimages(spec, { re: 0, im: 0 }, { maximumEvaluations: 12_000, maximumSeeds: 24, allVisibleSheets: false });
    for (const root of zeros.solutions) add({ kind: "zero", z: { re: root.u, im: root.v }, evidence: `numerical zero · residual ${root.inverse!.residual.toExponential(1)}` });
    notes.push("Zero search is numerical and may be incomplete. General pole classification is unavailable.");
    if ((rational?.unresolvedCancellation || rational?.unresolvedPoleMultiplicity) && rational.error) notes.push(rational.error);
  }
  const inspector = createComplexMapInspector(spec);
  const baseInspector = createComplexMapInspector({ ...spec, mapMode: "standard" });
  const branches = getComplexMapBranches(spec, (u, v) => {
    // Riemann component input is p(u,v), not its selected root.
    const base = spec.mapMode === "riemann" ? baseInspector : inspector;
    return base.evaluate(u, v)?.value ?? null;
  });
  for (const branch of branches) {
    const argument = branch.argument ? inspectRationalFunction(complexMapAstSource(branch.argument)) : null;
    if (argument && !argument.error) {
      for (const root of [...argument.zeros, ...argument.poles]) {
        if (branch.kind === "log" || branch.degree == null || root.order % branch.degree !== 0) {
          add({ kind: "branch", z: root.point, evidence: "branch argument rational root estimate" });
        }
      }
    } else {
      const argumentSpec = branch.argument
        ? { ...spec, inputMode: "fz" as const, fExpr: complexMapAstSource(branch.argument), mapMode: "standard" as const }
        : { ...spec, mapMode: "standard" as const };
      const candidates = findComplexMapPreimages(argumentSpec, { re: 0, im: 0 }, { maximumEvaluations: 6_000, maximumSeeds: 16, allVisibleSheets: false });
      const radius = Math.max(Math.abs(spec.uMax - spec.uMin), Math.abs(spec.vMax - spec.vMin)) * .008;
      for (const candidate of candidates.solutions) {
        const ring = Array.from({ length: 65 }, (_, i) => {
          const angle = i / 64 * 2 * Math.PI;
          const z = { re: candidate.u + radius * Math.cos(angle), im: candidate.v + radius * Math.sin(angle) };
          return inside(spec, z) ? branch.evaluate(z.re, z.im) : null;
        });
        if (ring.some(value => value == null || Math.hypot(value.re, value.im) === 0)) continue;
        let total = 0;
        for (let i = 1; i < ring.length; i++) {
          let delta = Math.atan2(ring[i]!.im, ring[i]!.re) - Math.atan2(ring[i - 1]!.im, ring[i - 1]!.re);
          if (delta > Math.PI) delta -= 2 * Math.PI;
          if (delta < -Math.PI) delta += 2 * Math.PI;
          total += delta;
        }
        const winding = Math.round(total / (2 * Math.PI));
        if (Math.abs(total / (2 * Math.PI) - winding) > 1e-4 || winding === 0) continue;
        if (branch.kind === "log" || branch.degree == null || winding % branch.degree !== 0) {
          add({ kind: "branch", z: { re: candidate.u, im: candidate.v }, evidence: `numerical branch argument winding ${winding}` });
        }
      }
      notes.push("Non-rational branch points use numerical zero search and local winding; this list may be incomplete.");
    }
    const nx = 66, ny = 66;
    const xMin = Math.min(spec.uMin, spec.uMax), xMax = Math.max(spec.uMin, spec.uMax);
    const yMin = Math.min(spec.vMin, spec.vMax), yMax = Math.max(spec.vMin, spec.vMax);
    const values = Array.from({ length: nx * ny }, (_, index) => branch.evaluate(xMin + (xMax - xMin) * (index % nx) / (nx - 1), yMin + (yMax - yMin) * Math.floor(index / nx) / (ny - 1)));
    const c = Math.cos(branch.angle), s = Math.sin(branch.angle);
    const lines = marchingSquares({ nx, ny, xMin, xMax, yMin, yMax, level: 0,
      sample: (i, j) => { const p = values[j * nx + i]; return p ? p.im * c - p.re * s : NaN; } });
    for (const line of lines) for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      const middle = branch.evaluate((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (middle && middle.re * c + middle.im * s <= 0) cuts.push([{ re: a.x, im: a.y }, { re: b.x, im: b.y }]);
    }
  }
  if (branches.length) notes.push("Principal branch cuts are sampled in the displayed domain; seam faces are omitted.");
  return { points, cuts, notes: [...new Set(notes)] };
}

export function buildComplexMapFeatureGeometry(spec: ComplexMapSweepSpec, features: ComplexMapFeatures, view: ComplexMapPresentation) {
  const inspector = createComplexMapInspector(spec);
  const base = createComplexMapInspector({ ...spec, mapMode: "standard" });
  const branches = getComplexMapBranches(spec, (u, v) => base.evaluate(u, v)?.value ?? null);
  const sheets = spec.mapMode === "riemann" && spec.sheetMode === "all" ? Array.from({ length: inspector.count }, (_, i) => i) : [inspector.activeSheet];
  const pointSets: { points: MapPoint3[]; color: number; sizePixels: number }[] = [];
  const polylineGroups: { lines: MapPoint3[][]; color: number; widthPixels: number }[] = [];
  const span = Math.max(Math.abs(spec.uMax - spec.uMin), Math.abs(spec.vMax - spec.vMin));
  const enabled = (kind: ComplexMapFeature["kind"]) => kind === "zero" ? view.showZeros : kind === "pole" ? view.showPoles : view.showBranchPoints;
  for (const kind of ["zero", "pole", "branch"] as const) {
    const color = kind === "zero" ? 0x15803d : kind === "pole" ? 0xdc2626 : 0x9333ea;
    const positions: MapPoint3[] = [], rims: MapPoint3[][] = [];
    for (const feature of features.points.filter(p => p.kind === kind && enabled(p.kind))) for (const sheet of sheets) {
      const point = inspector.evaluate(feature.z.re, feature.z.im, sheet);
      if (point && kind !== "pole") positions.push(...point.points);
      // Undefined points and poles are represented by finite neighborhood rims, never fake finite values.
      if (!point || kind === "pole") {
        let lines: MapPoint3[][] = Array.from({ length: spec.outputMode === "both" ? 2 : 1 }, () => []);
        let previous: MapValue | null = null;
        const flush = () => { rims.push(...lines.filter(line => line.length > 1)); lines = lines.map(() => []); };
        for (let i = 0; i <= 48; i++) {
          const angle = i / 48 * 2 * Math.PI;
          const z = { re: feature.z.re + span * .018 * Math.cos(angle), im: feature.z.im + span * .018 * Math.sin(angle) };
          const p = inspector.evaluate(z.re, z.im, sheet);
          if (!p || (previous && branches.some(branch => complexMapTriangleTouchesCut([
            branch.evaluate(previous!.re, previous!.im), branch.evaluate(z.re, z.im), branch.evaluate(z.re, z.im)
          ], branch.angle)))) flush();
          if (p) p.points.forEach((value, component) => lines[component].push(value));
          previous = p ? z : null;
        }
        flush();
      }
    }
    if (positions.length) pointSets.push({ points: positions, color, sizePixels: 10 });
    if (rims.length) polylineGroups.push({ lines: rims, color, widthPixels: 2 });
  }
  const cutBanks: MapPoint3[][] = [], wCuts: MapValue[][] = [];
  if (view.showCuts) for (const segment of features.cuts.slice(0, 512)) {
    const [a, b] = segment, length = Math.hypot(b.re - a.re, b.im - a.im);
    if (!length) continue;
    const offsetU = -(b.im - a.im) / length * span * .001, offsetV = (b.re - a.re) / length * span * .001;
    for (const side of [-1, 1]) for (const sheet of sheets) {
      const values = [a, b].map(z => inspector.evaluate(z.re + side * offsetU, z.im + side * offsetV, sheet));
      if (values.every(p => p != null)) {
        for (let component = 0; component < values[0]!.points.length; component++) cutBanks.push(values.map(p => p!.points[component]));
        if (sheet === inspector.activeSheet) wCuts.push(values.map(p => p!.value));
      }
    }
  }
  if (cutBanks.length) polylineGroups.push({ lines: cutBanks, color: 0xb45309, widthPixels: 2 });
  return { pointSets, polylineGroups, wCuts };
}
