import { combineGrid, type Combination } from "./regionBoolean";
import { boundImplicitArea } from "./implicitArea";
import { curveTerms } from "./planeCurveEvidence";

type Bounds = ReturnType<typeof boundImplicitArea>;
type Sign = "negative" | "positive";
type Point = [number, number];
type Edge = { a: Point; b: Point; clipped: boolean };

function ellipse(terms: ReturnType<typeof curveTerms>, box: Bounds["summary"]["window"], sign: Sign) {
  if (terms.some(([i, j]) => i + j > 2 || i * j)) return null;
  const coeff = (i: number, j: number) =>
    (terms.find(([x, y]) => x === i && y === j)?.[2] ?? 0) * (sign === "negative" ? 1 : -1);
  const a = coeff(2, 0),
    b = coeff(0, 2);
  if (a <= 0 || b <= 0) return null;
  const x = -coeff(1, 0) / (2 * a),
    y = -coeff(0, 1) / (2 * b),
    r = a * x * x + b * y * y - coeff(0, 0);
  if (!(r > 0)) return null;
  const rx = Math.sqrt(r / a),
    ry = Math.sqrt(r / b);
  if (x - rx < box.xmin || x + rx > box.xmax || y - ry < box.ymin || y + ry > box.ymax) return null;
  const area = Math.PI * rx * ry;
  return {
    area,
    x,
    y,
    Ixx: area * (y * y + (ry * ry) / 4),
    Iyy: area * (x * x + (rx * rx) / 4),
    Ixy: area * x * y,
  };
}

export function integrateRegion(bounds: Bounds, sign: Sign, combination?: Combination) {
  if (!combination) return measure(bounds, sign);
  if (typeof combination.source !== "string" || combination.source.length > 1024)
    throw Error("Invalid second polynomial");
  const other = boundImplicitArea(combination.source, bounds.summary.window);
  const a = measure(bounds, sign),
    b = measure(other, combination.sign);
  const combined = combineGrid(bounds, sign, a.mask, other, b.mask, combination);
  return measure(bounds, sign, { ...combined, combination, probes: a.measures.probes + b.measures.probes });
}
function measure(
  bounds: Bounds,
  sign: Sign,
  combined?: ReturnType<typeof combineGrid> & { combination: Combination; probes: number },
) {
  if (sign !== "negative" && sign !== "positive") throw Error("Invalid region sign");
  const { grid, summary, leaves } = bounds,
    { source, window: box } = summary;
  const terms = curveTerms(source);
  const dx = (box.xmax - box.xmin) / grid,
    dy = (box.ymax - box.ymin) / grid;
  const mask = new Uint8Array(grid * grid);
  let area = 0,
    intX = 0,
    intY = 0,
    Ixx = 0,
    Iyy = 0,
    Ixy = 0,
    probes = 0;
  // Integrate confirmed rectangles analytically. Only uncertain leaves need
  // midpoint classification, including any coarse leaves left by the budget.
  function add(i: number, j: number, n: number) {
    const w = n * dx,
      h = n * dy,
      x = box.xmin + i * dx + w / 2,
      y = box.ymin + j * dy + h / 2,
      dA = w * h;
    area += dA;
    intX += x * dA;
    intY += y * dA;
    Ixx += dA * (y * y + (h * h) / 12);
    Iyy += dA * (x * x + (w * w) / 12);
    Ixy += dA * x * y;
    for (let row = j; row < j + n; row++) mask.fill(1, row * grid + i, row * grid + i + n);
  }
  const den = BigInt(2 * grid);
  const factors = terms.map(([i, j, c]) => [i, j, BigInt(c) * den ** BigInt(8 - i - j)] as const);
  function powers(lo: number, hi: number) {
    return Array.from({ length: grid }, (_, k) => {
      const x = BigInt(2 * grid * lo + (hi - lo) * (2 * k + 1));
      return Array.from({ length: 9 }, (_, i) => x ** BigInt(i));
    });
  }
  const px = powers(box.xmin, box.xmax),
    py = powers(box.ymin, box.ymax);
  if (combined) {
    probes = combined.probes;
    combined.mask.forEach((v, k) => {
      if (v) add(k % grid, Math.floor(k / grid), 1);
    });
  } else
    for (const { x, y, size, region } of leaves) {
      if (region === sign) add(x, y, size);
      if (region !== "unresolved") continue;
      for (let j = y; j < y + size; j++)
        for (let i = x; i < x + size; i++) {
          probes++;
          const value = factors.reduce((s, [u, v, c]) => s + c * px[i][u] * py[j][v], 0n);
          if (sign === "negative" ? value < 0n : value > 0n) add(i, j, 1);
        }
    }
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < grid && y < grid && !!mask[y * grid + x];
  const edges: Edge[] = [];
  let pinch = false;
  for (let j = 0; j < grid; j++)
    for (let i = 0; i < grid; i++) {
      if (!inside(i, j)) continue;
      if (!inside(i, j - 1)) edges.push({ a: [i, j], b: [i + 1, j], clipped: j === 0 });
      if (!inside(i + 1, j)) edges.push({ a: [i + 1, j], b: [i + 1, j + 1], clipped: i === grid - 1 });
      if (!inside(i, j + 1)) edges.push({ a: [i + 1, j + 1], b: [i, j + 1], clipped: j === grid - 1 });
      if (!inside(i - 1, j)) edges.push({ a: [i, j + 1], b: [i, j], clipped: i === 0 });
      for (const d of [-1, 1])
        if (inside(i + d, j + 1) && !inside(i + d, j) && !inside(i, j + 1)) pinch = true;
    }
  const world = ([i, j]: Point): Point => [box.xmin + i * dx, box.ymin + j * dy];
  const length = edges.reduce((s, e) => s + (e.a[0] === e.b[0] ? dy : dx), 0);
  const centroid: Point | null = area ? [intX / area, intY / area] : null;
  const measures = { area, centroid, intX, intY, Ixx, Iyy, Ixy, length, probes, pinch };
  return {
    summary,
    sign,
    grid,
    mask,
    edges,
    world,
    measures,
    combination: combined?.combination,
    areaBounds: combined ? { min: combined.min, max: combined.max } : summary[sign],
    limited: combined?.limited ?? summary.limited,
    reference: combined ? null : ellipse(terms, box, sign),
  };
}
export type Region = ReturnType<typeof integrateRegion>;

export function extrudeRegion(region: Region, height: number) {
  if (!Number.isFinite(height) || height < 0.001 || height > 1000)
    throw Error("Use a height from 0.001 to 1000.");
  const { grid, world, mask, edges, measures, reference } = region;
  if (!measures.area) throw Error("No sampled interior. Check the sign, window or depth.");
  if (measures.pinch) throw Error("Cells touch at a corner. Refine or change the window before meshing.");
  const vertices = new Map<number, number>(),
    points: number[] = [],
    faces: number[] = [];
  // A bottom vertex and its top copy are adjacent in the index buffer.
  function id(i: number, j: number) {
    const key = i + j * (grid + 1);
    if (!vertices.has(key)) {
      vertices.set(key, points.length / 3);
      const [x, y] = world([i, j]);
      points.push(x, y, 0, x, y, height);
    }
    return vertices.get(key)!;
  }
  for (let j = 0; j < grid; j++)
    for (let i = 0; i < grid; i++)
      if (mask[j * grid + i]) {
        const a = id(i, j),
          b = id(i + 1, j),
          c = id(i + 1, j + 1),
          d = id(i, j + 1);
        faces.push(a, c, b, a, d, c, a + 1, b + 1, c + 1, a + 1, c + 1, d + 1);
      }
  for (const edge of edges) {
    const a = id(...edge.a),
      b = id(...edge.b);
    faces.push(a, b, b + 1, a, b + 1, a + 1);
  }
  const positions = new Float32Array(points),
    indices = new Uint32Array(faces);
  // Integrate the actual oriented triangles independently of the cell sum.
  let sixVolume = 0;
  const [cx, cy] = measures.centroid!;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i],
      b = 3 * indices[i + 1],
      c = 3 * indices[i + 2];
    const x = positions[a] - cx,
      y = positions[a + 1] - cy,
      z = positions[a + 2];
    const u = positions[b] - cx,
      v = positions[b + 1] - cy,
      w = positions[b + 2];
    const r = positions[c] - cx,
      s = positions[c + 1] - cy,
      t = positions[c + 2];
    sixVolume += x * (v * t - w * s) + y * (w * r - u * t) + z * (u * s - v * r);
  }
  return {
    positions,
    indices,
    report: {
      height,
      vertices: positions.length / 3,
      triangles: indices.length / 3,
      volume: sixVolume / 6,
      prismVolume: height * measures.area,
      analyticVolume: reference ? height * reference.area : null,
    },
  };
}
export type Extrusion = ReturnType<typeof extrudeRegion>;

// Persist a deterministic construction recipe and the occupancy of every
// cell. A file cannot supply triangle indices or executable expressions.
export function saveRegion(region: Region, mesh: Extrusion, edge: number) {
  if (!Number.isInteger(edge) || !region.edges[edge]) throw Error("Invalid boundary edge");
  return JSON.stringify({
    format: region.combination ? "Math3D/region-study/2" : "Math3D/region-study/1",
    combination: region.combination,
    bounds: region.summary,
    sign: region.sign,
    edge,
    measures: region.measures,
    mask: region.mask.join(""),
    mesh: mesh.report,
  });
}
export function reopenRegion(raw: string) {
  if (raw.length > 100000) throw Error("Region study too large");
  const file = JSON.parse(raw);
  if (
    !["Math3D/region-study/1", "Math3D/region-study/2"].includes(file?.format) ||
    typeof file.bounds?.source !== "string" ||
    file.bounds.source.length > 4096
  )
    throw Error("Invalid region study");
  const region = integrateRegion(
    boundImplicitArea(file.bounds.source, file.bounds.window),
    file.sign,
    file.combination,
  );
  const mesh = extrudeRegion(region, file.mesh?.height);
  if (saveRegion(region, mesh, file.edge) !== raw.trim())
    throw Error("Region evidence differs from the recomputed study");
  return { region, mesh, edge: file.edge as number };
}
