import { meshGaussBonnet } from "./meshGaussBonnet";
import {
  createAtlasReference,
  createAtlasSurfaceDocument,
} from "./mathematicalSurfaceAtlas";
import {
  prepareNativeSurface,
  runSurfaceCommand,
} from "./nativeSurfaceCommands";
import { computeMeshCurvatureWithAreas } from "./meshDifferentialGeometry";
import {
  parseSessionProgram,
  type SyntaxNode,
  LanguageError,
} from "./languageParser";
import { constant } from "./nativePlotSyntax";

export const surfaceMeshExamples = [
  "M3DSurfaceMeshStudy[Sphere[2],33]",
  "M3DSurfaceMeshStudy[Cylinder[1],33]",
  "M3DSurfaceMeshStudy[M3DSaddle[1/2],33]",
  "M3DSurfaceMeshStudy[ParametricPlot3D[{u,v,u*v},{u,-1,1},{v,-1,1}],33]",
];

function parseStudy(command: string) {
  const { root, tokens } = parseSessionProgram(command);
  const n = root.args[0];
  if (
    root.args.length !== 1 ||
    n?.text !== "M3DSurfaceMeshStudy" ||
    n.args.length !== 2 ||
    n.args[0].kind !== "call"
  )
    throw Error("Expected M3DSurfaceMeshStudy[surface,side]");
  const [body, size] = n.args;
  const number = (node: SyntaxNode) =>
    constant(
      tokens
        .filter((t) => t.start >= node.span.start && t.end <= node.span.end)
        .map((t) => t.text),
    );
  const maxSide = number(size);
  if (![9, 17, 33].includes(maxSide))
    throw Error("Use 9, 17 or 33 samples per side");
  const source = command.slice(body.span.start, body.span.end);
  const kind =
    body.text === "Sphere"
      ? "sphere"
      : body.text === "Cylinder"
        ? "cylinder"
        : body.text === "M3DSaddle"
          ? "saddle"
          : "chart";
  if (kind === "chart") {
    const plot = runSurfaceCommand(source);
    if (typeof plot === "number" || Array.isArray(plot))
      throw Error("Expected a parametric or explicit surface");
    return {
      kind,
      document: plot.document,
      maxSide,
      source,
      area: null,
      volume: null,
      span: n.span,
    } as const;
  }
  if (body.args.length !== 1)
    throw Error("Expected one radius or saddle coefficient");
  const a = number(body.args[0]);
  const document = createAtlasSurfaceDocument(
    createAtlasReference(kind, kind === "saddle" ? { a } : { R: a }),
  );
  const area =
    kind === "sphere"
      ? 4 * Math.PI * a * a
      : kind === "cylinder"
        ? 2 * Math.PI * a * 2.5
        : null;
  return {
    kind,
    document,
    maxSide,
    source,
    area,
    volume: kind === "sphere" ? (4 * Math.PI * a ** 3) / 3 : null,
    span: n.span,
  } as const;
}

export function surfaceMeshStudy(command: string, signal?: AbortSignal) {
  const spec = parseStudy(command);
  const { kind, document, source } = spec;
  const evaluator = prepareNativeSurface(document);
  const { axes, probe } = evaluator;
  const periodic = kind === "sphere" || kind === "cylinder";
  const closed = kind === "sphere";
  const levels = [9, 17, 33]
    .filter((side) => side <= spec.maxSide)
    .map((side) => {
      const last = side - 1;
      const xyz: number[] = [],
        triangles: number[] = [];
      const vertices = new Map<number, number>();
      function coordinate(axis: number, i: number) {
        const { min, max } = axes[axis];
        return i === last ? max : min + ((max - min) * i) / last;
      }
      // Preserve every UV address, including aliases at the seam and poles.
      // Only known atlas recipes are welded. Arbitrary charts stay open.
      const samples = Array.from({ length: side * side }, (_, k) => {
        if (signal?.aborted)
          throw new LanguageError("LANG010", "Study cancelled", spec.span);
        const i = Math.floor(k / side),
          j = k % side;
        const pole = closed && (j === 0 || j === last);
        const key = pole || (periodic && i === last) ? j : k;
        const p = probe([coordinate(0, i), coordinate(1, j)]);
        if (
          !p.position ||
          !p.position.every((v) => Number.isFinite(Math.fround(v)))
        )
          throw Error("Undefined surface position");
        if (!vertices.has(key)) {
          vertices.set(key, xyz.length / 3);
          xyz.push(...p.position);
        }
        const boundary =
          (!periodic && (i === 0 || i === last)) ||
          (!closed && (j === 0 || j === last));
        return { i, j, vertex: vertices.get(key)!, pole, boundary, p };
      });
      function face(i: number, j: number, k: number) {
        const a = samples[i].vertex,
          b = samples[j].vertex,
          c = samples[k].vertex;
        if (a !== b && b !== c && c !== a) triangles.push(a, b, c);
      }
      for (let i = 0; i < last; i++)
        for (let j = 0; j < last; j++) {
          const k = i * side + j;
          face(k, k + side, k + side + 1);
          face(k, k + side + 1, k + 1);
        }
      const positions = new Float32Array(xyz),
        indices = new Uint32Array(triangles);
      let area = 0,
        volume = 0;
      for (let k = 0; k < indices.length; k += 3) {
        const a = 3 * indices[k],
          b = 3 * indices[k + 1],
          c = 3 * indices[k + 2];
        const x = positions[a],
          y = positions[a + 1],
          z = positions[a + 2];
        const u = positions[b] - x,
          v = positions[b + 1] - y,
          w = positions[b + 2] - z;
        const r = positions[c] - x,
          s = positions[c + 1] - y,
          t = positions[c + 2] - z;
        const nx = v * t - w * s,
          ny = w * r - u * t,
          nz = u * s - v * r;
        const norm = Math.hypot(nx, ny, nz);
        if (!(norm > 0)) throw Error("Degenerate triangle in sampled surface");
        area += norm / 2;
        volume += (x * nx + y * ny + z * nz) / 6;
      }
      const field = computeMeshCurvatureWithAreas({
        positions,
        indices,
      })?.field;
      if (!field) throw Error("Mesh curvature unavailable");
      const cells = samples.map(({ vertex, p, pole, boundary }) => {
        const { point, normal } = p;
        const alignment = normal
          ? normal.reduce(
              (sum, v, i) => sum + v * field.normals[3 * vertex + i],
              0,
            )
          : 0;
        const status = pole
          ? "pole"
          : boundary
            ? "boundary"
            : !field.validMask[vertex] ||
                !(Math.abs(alignment) >= 0.5) ||
                p.K === null ||
                p.H === null ||
                ![p.K, p.H, field.K[vertex], field.H[vertex]].every(
                  Number.isFinite,
                )
              ? "unresolved"
              : "compared";
        const k = status === "compared" ? field.K[vertex] : null;
        // The discrete estimator uses the opposite mean-curvature convention.
        const h =
          status === "compared"
            ? -Math.sign(alignment) * field.H[vertex]
            : null;
        return {
          point,
          vertex,
          status,
          K: pole ? null : p.K,
          H: pole ? null : p.H,
          meshK: k,
          meshH: h,
          errorK: k === null ? null : k - p.K!,
          errorH: h === null ? null : h - p.H!,
        };
      });
      // Independent midpoint quadrature of K sqrt(det g) over the parameter domain.
      let integral: number | null = 0;
      quadrature: for (let i = 0; i < last; i++)
        for (let j = 0; j < last; j++) {
          if (signal?.aborted)
            throw new LanguageError("LANG010", "Study cancelled", spec.span);
          const { K, area: density } = probe([
            coordinate(0, i + 0.5),
            coordinate(1, j + 0.5),
          ]);
          if (K === null || density === null || !Number.isFinite(K * density)) {
            integral = null;
            break quadrature;
          }
          integral += K * density;
        }
      if (integral !== null) {
        integral *= axes.reduce((a, x) => (a * (x.max - x.min)) / last, 1);
        if (!Number.isFinite(integral)) integral = null;
      }
      const gaussBonnet = { ...meshGaussBonnet(positions, indices), integral };
      return {
        side,
        positions,
        indices,
        cells,
        area,
        volume: closed ? volume : null,
        gaussBonnet,
      };
    });
  // Compare the identical subset of the coarse interior at every level.
  const shared = levels[0].cells
    .map((_, i) => i)
    .filter((i) => i % 9 > 0 && i % 9 < 8 && i >= 9 && i < 72);
  const index = (k: number, side: number) =>
    ((Math.floor(k / 9) * side + (k % 9)) * (side - 1)) / 8;
  const common = shared.filter((k) =>
    levels.every((l) => l.cells[index(k, l.side)].status === "compared"),
  );
  if (!common.length) throw Error("No common regular samples");
  const errors = levels.map((l) => {
    const rmse = (field: "errorK" | "errorH") =>
      Math.hypot(...common.map((k) => l.cells[index(k, l.side)][field]!)) /
      Math.sqrt(common.length);
    return {
      side: l.side,
      vertices: l.positions.length / 3,
      faces: l.indices.length / 3,
      area: l.area,
      volume: l.volume,
      gaussBonnet: l.gaussBonnet,
      rmseK: rmse("errorK"),
      rmseH: rmse("errorH"),
    };
  });
  // Doubling the interval count halves chart spacing. Zero error has no logarithmic order.
  const summary = errors.map((row, i) => {
    const prev = errors[i - 1];
    const order = (x: number, y: number) =>
      x > 0 && y > 0 ? Math.log2(x) - Math.log2(y) : null;
    return {
      ...row,
      orderK: prev ? order(prev.rmseK, row.rmseK) : null,
      orderH: prev ? order(prev.rmseH, row.rmseH) : null,
      areaError: spec.area === null ? null : row.area - spec.area,
      volumeError:
        spec.volume === null || row.volume === null
          ? null
          : row.volume - spec.volume,
    };
  });
  return {
    document,
    differential: evaluator.differential,
    levels,
    report: {
      command,
      source,
      kind,
      closed,
      periodic,
      reference: { area: spec.area, volume: spec.volume },
      common: common.length,
      summary,
    },
  };
}
export type SurfaceMeshReport = ReturnType<typeof surfaceMeshStudy>["report"];
