import { Euler, Vector3 } from "three";
import type { OverlayLabelSet, OverlayMeshGroup, OverlayPointSet, OverlayPolylineGroup } from "../components/SurfaceViewer";
import type { GeometryObjectTransform } from "./proceduralObjects";
import type { Vec3 } from "./types";

export type ConstructionPlaneAxis = "xy" | "xz" | "yz";
export type ViewportDisplay = "solid" | "wireframe" | "transparent" | "xray";
export type ViewportProjection = "perspective" | "orthographic";

export const VIEWPORT_REFERENCES = [
  ["axes", "XYZ axes"],
  ["grid", "Adaptive XY grid"],
  ["origin", "Origin marker"],
  ["ticks", "Axis tick labels"],
  ["axisNames", "Axis names"],
  ["localAxes", "Local axes"],
  ["constructionPlane", "Construction plane"],
  ["bounds", "Bounding box"],
  ["centre", "Centre marker"],
  ["scale", "Scale bar"],
  ["normals", "Normal vectors"],
  ["projections", "Coordinate projections"],
  ["label", "Selection label"],
] as const;
export type ViewportReference = typeof VIEWPORT_REFERENCES[number][0];
export type ViewportReferenceFlags = Record<ViewportReference, boolean>;
export type BoardSettings = { enabled: boolean; rows: number; columns: number; cellSize: number; labels: boolean; snap: boolean };
export type GeometryViewportReferences = {
  flags: ViewportReferenceFlags;
  axis: ConstructionPlaneAxis;
  offset: number;
  board: BoardSettings;
};

export const DEFAULT_GEOMETRY_VIEWPORT_REFERENCES: GeometryViewportReferences = {
  flags: {
    axes: true, grid: true, origin: true, ticks: false, axisNames: true, localAxes: false,
    constructionPlane: false, bounds: false, centre: true, scale: true, normals: false, projections: false, label: true,
  },
  axis: "xy", offset: 0,
  board: { enabled: false, rows: 8, columns: 8, cellSize: 1, labels: false, snap: true },
};

const VIEWPORT_REFERENCE_KEY = "math3d.geometry.scene-references.v1";
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const numeric = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
const tidy = (n: number) => Math.abs(n) < 1e-10 ? "0" : String(Number(n.toPrecision(5)));
export const viewportTuple = (v: Vec3) => `(${tidy(v.x)}, ${tidy(v.y)}, ${tidy(v.z)})`;

export function normalizeViewportReferences(raw: Partial<GeometryViewportReferences> | null | undefined): GeometryViewportReferences {
  const defaults = DEFAULT_GEOMETRY_VIEWPORT_REFERENCES;
  return {
    flags: Object.fromEntries(VIEWPORT_REFERENCES.map(([key]) => [
      key, typeof raw?.flags?.[key] === "boolean" ? raw.flags[key] : defaults.flags[key],
    ])) as ViewportReferenceFlags,
    axis: raw?.axis === "xz" || raw?.axis === "yz" ? raw.axis : "xy",
    offset: numeric(raw?.offset, 0),
    board: {
      enabled: raw?.board?.enabled === true,
      labels: raw?.board?.labels === true,
      snap: raw?.board?.snap !== false,
      rows: clamp(Math.round(numeric(raw?.board?.rows, defaults.board.rows)), 1, 24),
      columns: clamp(Math.round(numeric(raw?.board?.columns, defaults.board.columns)), 1, 24),
      cellSize: clamp(numeric(raw?.board?.cellSize, defaults.board.cellSize), 0.001, 100000),
    },
  };
}

export function readViewportReferences() {
  try {
    return normalizeViewportReferences(JSON.parse(localStorage.getItem(VIEWPORT_REFERENCE_KEY) ?? "null"));
  } catch {
    return DEFAULT_GEOMETRY_VIEWPORT_REFERENCES;
  }
}

export function saveViewportReferences(settings: GeometryViewportReferences) {
  try { localStorage.setItem(VIEWPORT_REFERENCE_KEY, JSON.stringify(settings)); } catch { /* Storage is optional. */ }
}

export function geometryConstructionFrame(axis: ConstructionPlaneAxis, offset: number) {
  const [uKey, vKey, heightKey] = axis === "xy" ? ["x", "y", "z"] as const
    : axis === "xz" ? ["x", "z", "y"] as const
    : ["y", "z", "x"] as const;
  const point = (u: number, v: number, height = offset): Vec3 => ({ x: 0, y: 0, z: 0, [uKey]: u, [vKey]: v, [heightKey]: height });
  return {
    uKey, vKey, heightKey, offset, point,
    origin: point(0, 0),
    normal: { x: 0, y: 0, z: 0, [heightKey]: 1 },
    equation: `${heightKey} = ${tidy(offset)}`,
    label: `${axis.toUpperCase()} plane · ${heightKey} = ${tidy(offset)}`,
  };
}

export type GeometryConstructionFrame = ReturnType<typeof geometryConstructionFrame>;
export type BoardCell = { row: number; column: number };
export const boardCellName = ({ row, column }: BoardCell) => `${String.fromCharCode(65 + column)}${row + 1}`;

export function getBoardCell(frame: GeometryConstructionFrame, board: BoardSettings, point: Vec3): BoardCell | null {
  const u = point[frame.uKey] / board.cellSize + board.columns / 2;
  const v = point[frame.vKey] / board.cellSize + board.rows / 2;
  if (u < 0 || v < 0 || u > board.columns || v > board.rows) return null;
  return { column: Math.min(board.columns - 1, Math.floor(u)), row: Math.min(board.rows - 1, Math.floor(v)) };
}

export function boardCellCentre(frame: GeometryConstructionFrame, board: BoardSettings, { column, row }: BoardCell) {
  return frame.point((column + 0.5 - board.columns / 2) * board.cellSize, (row + 0.5 - board.rows / 2) * board.cellSize);
}

export function snapOnConstructionPlane(
  frame: GeometryConstructionFrame, board: BoardSettings, point: Vec3, origin: Vec3, step: number, snap: boolean, constrain: boolean
) {
  let u = point[frame.uKey];
  let v = point[frame.vKey];
  const cell = snap && board.enabled && board.snap && !constrain ? getBoardCell(frame, board, point) : null;
  if (cell) return boardCellCentre(frame, board, cell);
  if (snap) {
    u = Math.round(u / step) * step;
    v = Math.round(v / step) * step;
  }
  if (constrain) {
    const du = Math.abs(u - origin[frame.uKey]);
    const dv = Math.abs(v - origin[frame.vKey]);
    if (du >= dv) v = origin[frame.vKey];
    else u = origin[frame.uKey];
  }
  return frame.point(u, v);
}

export function spherePlaneContact(centre: Vec3, radius: number, frame: GeometryConstructionFrame, board?: BoardSettings) {
  const signedDistance = centre[frame.heightKey] - frame.offset;
  const distance = Math.abs(signedDistance);
  const tolerance = 1e-9 * Math.max(radius, distance, 1);
  const kind = distance - radius > tolerance ? "separate" : radius - distance > tolerance ? "section" : "tangent";
  const point = frame.point(centre[frame.uKey], centre[frame.vKey]);
  const sectionRadius = kind === "section" ? Math.sqrt(Math.max(0, (radius - distance) * (radius + distance))) : 0;
  let intersectsBoard: boolean | undefined;
  if (board?.enabled && kind !== "separate") {
    const u = Math.abs(point[frame.uKey]);
    const v = Math.abs(point[frame.vKey]);
    const w = board.columns * board.cellSize / 2;
    const h = board.rows * board.cellSize / 2;
    const nearest = Math.hypot(Math.max(0, u - w), Math.max(0, v - h));
    const farthest = Math.hypot(u + w, v + h);
    intersectsBoard = nearest <= sectionRadius + tolerance && sectionRadius <= farthest + tolerance;
  }
  return { kind, point, sectionRadius, signedDistance, intersectsBoard } as const;
}

export type ReferenceLayers = { lines: OverlayPolylineGroup[]; meshes: OverlayMeshGroup[]; points: OverlayPointSet[]; labels: OverlayLabelSet[] };
const createLayers = (): ReferenceLayers => ({ lines: [], meshes: [], points: [], labels: [] });
const CAPTION = 0x243b53;
const CONSTRUCTION_PLANE = 0xa96025;
const SELECTED = 0x155a9d;
const CONTACT = 0xa32666;
const pushLabel = (layers: ReferenceLayers, text: string, position: Vec3, color = CAPTION) => {
  layers.labels.push({ labels: [{ text, position, color }], size: 0.75 });
};
const loop = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => [a, b, c, d, a];

// Render the board as two batches of adjacent triangles on a single plane. No texture or backing polygon is needed.
export function buildConstructionReferences(
  frame: GeometryConstructionFrame, board: BoardSettings, selected: BoardCell | null, showPlane: boolean, extent: number
): ReferenceLayers {
  const layers = createLayers();
  if (!board.enabled && !showPlane) return layers;
  const w = board.enabled ? board.columns * board.cellSize / 2 : extent;
  const h = board.enabled ? board.rows * board.cellSize / 2 : extent;
  const corners = loop(frame.point(-w, -h), frame.point(w, -h), frame.point(w, h), frame.point(-w, h));
  layers.lines.push({ lines: [corners], color: board.enabled ? 0x314a5b : CONSTRUCTION_PLANE, widthPixels: 2 });
  const tile = (positions: number[], x: number, y: number, width: number, height: number) => {
    const a = frame.point(x, y), b = frame.point(x + width, y), c = frame.point(x + width, y + height), d = frame.point(x, y + height);
    for (const point of [a, b, c, a, c, d]) positions.push(point.x, point.y, point.z);
  };
  if (board.enabled) {
    const positions = [[], [], []] as number[][];
    for (let row = 0; row < board.rows; row += 1) {
      for (let column = 0; column < board.columns; column += 1) {
        const color = selected?.row === row && selected.column === column ? 2 : (row + column) % 2;
        tile(positions[color], -w + column * board.cellSize, -h + row * board.cellSize, board.cellSize, board.cellSize);
      }
    }
    const colors = [0xe3e9ee, 0x627f71, 0xc48137];
    positions.forEach((vertices, i) => {
      if (vertices.length) layers.meshes.push({
        positions: vertices, color: colors[i], opacity: 1, depthTest: true, depthWrite: true, doubleSided: true, renderOrder: 80,
      });
    });
    if (board.labels) {
      for (let column = 0; column < board.columns; column += 1) {
        pushLabel(layers, String.fromCharCode(65 + column), frame.point(-w + (column + 0.5) * board.cellSize, -h - board.cellSize * 0.4));
      }
      for (let row = 0; row < board.rows; row += 1) {
        pushLabel(layers, String(row + 1), frame.point(-w - board.cellSize * 0.4, -h + (row + 0.5) * board.cellSize));
      }
    }
    if (selected) {
      const centre = boardCellCentre(frame, board, selected);
      layers.points.push({ points: [centre], color: 0x61360d, sizePixels: 7 });
      pushLabel(layers, boardCellName(selected), frame.point(centre[frame.uKey], centre[frame.vKey] + board.cellSize * 0.2));
    }
  } else {
    const vertices: number[] = [];
    tile(vertices, -w, -h, 2 * w, 2 * h);
    layers.meshes.push({ positions: vertices, color: CONSTRUCTION_PLANE, opacity: 0.12, depthTest: true, depthWrite: false, doubleSided: true });
    const steps = 8;
    for (let i = 1; i < steps; i += 1) {
      const offset = -w + i * w * 2 / steps;
      layers.lines.push({ lines: [
        [frame.point(offset, -h), frame.point(offset, h)],
        [frame.point(-w, offset), frame.point(w, offset)],
      ], color: CONSTRUCTION_PLANE, opacity: 0.27, widthPixels: 1 });
    }
  }
  if (showPlane) pushLabel(layers, frame.equation, frame.point(-w, h), CONSTRUCTION_PLANE);
  return layers;
}

type ViewportObject = {
  name: string;
  type: string;
  params: Record<string, number | boolean | string>;
  transform: GeometryObjectTransform;
  bounds?: { min: readonly number[]; max: readonly number[] } | null;
  preview: boolean;
  normalSamples?: { point: Vec3; normal: Vec3 }[];
};

const axisColours = [0xbd4444, 0x278253, 0x3265bd];
const term = (variable: string, value: number) => value === 0 ? variable : `(${variable} ${value < 0 ? "+" : "−"} ${tidy(Math.abs(value))})`;

export function buildViewportSelection(
  object: ViewportObject, frame: GeometryConstructionFrame, settings: GeometryViewportReferences,
  hit?: { point: Vec3; normal: Vec3 } | null
) {
  const layers = createLayers();
  const { flags, board } = settings;
  const centre = object.transform.position;
  const markerColor = object.preview ? CONSTRUCTION_PLANE : SELECTED;
  const angles = object.transform.rotation;
  const euler = new Euler(angles.x * Math.PI / 180, angles.y * Math.PI / 180, angles.z * Math.PI / 180);
  const scales = object.transform.scale;
  const radius = object.type === "sphere" && object.params.scenePoint !== true ? Number(object.params.radius ?? 1) : 0;
  const radii = [scales.x, scales.y, scales.z].map(scale => Math.max(1e-6, scale || 1) * radius);
  const sphereRadius = radius > 0 && radii.every(value => Math.abs(value - radii[0]) <= 1e-9 * radii[0]) ? radii[0] : null;
  const bounds = object.bounds;
  const size = bounds ? bounds.max.map((value, i) => value - bounds.min[i]) : [];
  const extent = Math.max(0.3, sphereRadius ?? 0, ...size.map(value => value / 2));
  if (flags.centre || object.preview) {
    layers.points.push({ points: [centre], color: markerColor, sizePixels: 9 });
  }
  const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  if (flags.localAxes) {
    axes.forEach((axis, i) => {
      const end = axis.clone().applyEuler(euler).multiplyScalar(extent * 1.15).add(centre);
      layers.lines.push({ lines: [[centre, end]], color: axisColours[i], widthPixels: 2 });
      pushLabel(layers, `${"XYZ"[i]} local`, end, axisColours[i]);
    });
  }
  if (flags.centre && sphereRadius !== null) {
    const end = { ...centre, x: centre.x + sphereRadius };
    layers.lines.push({ lines: [[centre, end]], color: markerColor, widthPixels: 2 });
    pushLabel(layers, `r = ${tidy(sphereRadius)}`, { ...end, x: centre.x + sphereRadius * 0.62, y: centre.y + extent * 0.12 }, markerColor);
  }
  if (flags.projections) {
    for (const key of ["x", "y", "z"] as const) {
      const projected = { ...centre, [key]: 0 };
      if (centre[key] === 0) continue;
      layers.lines.push({ lines: [[centre, projected]], color: SELECTED, opacity: 0.45, widthPixels: 1 });
      layers.points.push({ points: [projected], color: SELECTED, sizePixels: 5 });
      pushLabel(layers, key === "x" ? "YZ" : key === "y" ? "XZ" : "XY", projected);
    }
  }
  if (bounds && flags.bounds) {
    const [a, b, c] = bounds.min;
    const [d, e, f] = bounds.max;
    const lo = loop({ x: a, y: b, z: c }, { x: d, y: b, z: c }, { x: d, y: e, z: c }, { x: a, y: e, z: c });
    const hi = loop({ x: a, y: b, z: f }, { x: d, y: b, z: f }, { x: d, y: e, z: f }, { x: a, y: e, z: f });
    layers.lines.push({ lines: [lo, hi, ...lo.slice(0, 4).map((point, i) => [point, hi[i]])], color: CAPTION, widthPixels: 1 });
    pushLabel(layers, size.map(tidy).join(" × "), { x: d, y: e, z: f });
  }
  if (flags.normals) {
    const vector = (base: Vec3, normal: Vec3) => {
      const direction = new Vector3().copy(normal).normalize();
      if (!direction.lengthSq()) return;
      const end = new Vector3().copy(base).addScaledVector(direction, extent * 0.35);
      const side = new Vector3().crossVectors(direction, Math.abs(direction.z) > 0.9 ? axes[1] : axes[2]).normalize();
      const tail = end.clone().addScaledVector(direction, -extent * 0.11);
      layers.lines.push({ lines: [[base, end], [tail.clone().addScaledVector(side, extent * 0.05), end, tail.addScaledVector(side, -extent * 0.05)]], color: 0x723aa9, widthPixels: 2 });
    };
    if (hit) vector(hit.point, hit.normal);
    else if (sphereRadius !== null) axes.forEach(axis => vector(axis.clone().multiplyScalar(sphereRadius).add(centre), axis));
    else if (object.type === "plane") {
      const normal = object.params.axis === "xz" ? axes[1] : object.params.axis === "yz" ? axes[0] : axes[2];
      vector(centre, normal.clone().applyEuler(euler));
    } else object.normalSamples?.forEach(sample => vector(sample.point, sample.normal));
  }
  let relation: string | null = null;
  if (sphereRadius !== null && (flags.constructionPlane || flags.grid || board.enabled)) {
    const contact = spherePlaneContact(centre, sphereRadius, frame, board);
    const location = contact.intersectsBoard === false ? " · outside the board" : "";
    if (contact.kind === "tangent") {
      layers.points.push({ points: [contact.point], color: CONTACT, sizePixels: 10 });
      relation = `Tangent to plane at ${viewportTuple(contact.point)}${location}`;
    } else if (contact.kind === "section") {
      const u = contact.point[frame.uKey];
      const v = contact.point[frame.vKey];
      const ring = Array.from({ length: 65 }, (_, i) => frame.point(
        u + Math.cos(i * Math.PI / 32) * contact.sectionRadius,
        v + Math.sin(i * Math.PI / 32) * contact.sectionRadius,
        frame.offset + extent * 0.002
      ));
      layers.lines.push({ lines: [ring], color: CONTACT, widthPixels: 2.5 });
      relation = `Plane section · r = ${tidy(contact.sectionRadius)}${location}`;
    } else {
      const clearance = tidy(Math.abs(contact.signedDistance) - sphereRadius);
      relation = `Clearance from plane · ${clearance} ${clearance === "1" ? "unit" : "units"}`;
    }
  }
  return {
    ...layers,
    readout: {
      name: object.name, preview: object.preview, centre: viewportTuple(centre),
      equation: sphereRadius !== null
        ? `${term("x", centre.x)}² + ${term("y", centre.y)}² + ${term("z", centre.z)}² = ${tidy(sphereRadius ** 2)}`
        : null,
      radius: sphereRadius === null ? null : tidy(sphereRadius), relation,
      dimensions: size.length ? size.map(tidy).join(" × ") : null,
    },
  };
}

export function sampleViewportNormals(positions: ArrayLike<number>, indices?: ArrayLike<number> | null) {
  const count = Math.floor((indices?.length ?? positions.length / 3) / 3);
  const samples: { point: Vec3; normal: Vec3 }[] = [];
  const at = (index: number) => {
    const start = (indices?.[index] ?? index) * 3;
    return new Vector3(positions[start], positions[start + 1], positions[start + 2]);
  };
  for (let triangle = 0; triangle < count && samples.length < 6; triangle += Math.max(1, Math.floor(count / 6))) {
    const a = at(triangle * 3), b = at(triangle * 3 + 1), c = at(triangle * 3 + 2);
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (!normal.lengthSq() || !Number.isFinite(normal.x + normal.y + normal.z)) continue;
    samples.push({ point: a.add(b).add(c).multiplyScalar(1 / 3), normal });
  }
  return samples;
}

export type ViewportSelectionReadout = ReturnType<typeof buildViewportSelection>["readout"];
