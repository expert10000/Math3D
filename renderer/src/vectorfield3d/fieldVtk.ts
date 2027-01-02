import { captureProjectResources, createMath3DProject, createMixedWorkspaceDocument,
  createScientificBundleProject, createTemporalFieldSourceDocument, exportProjectPackage,
  readPackagedScientificField, sha256Checksum, upsertProjectTemporalFieldSource,
  verifyVectorField3DVolumes, type VectorField3DDocument, type VerifiedVectorFieldTransfer } from "@math3d/core";

export type VtkLengthUnit = "m" | "cm" | "mm";
const importLimit = 4 * 1024 * 1024;

function createVtkProject(raw: Uint8Array, lengthUnit: VtkLengthUnit, frame?: number) {
  if (!raw.length || raw.length > importLimit || !["m", "cm", "mm"].includes(lengthUnit))
    throw new RangeError("Choose a bounded legacy VTK file and its physical length unit.");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  const [signature, title, encoding, ...body] = text.trimEnd().split(/\r?\n/);
  if (!/^# vtk DataFile Version [1-5]\.\d+$/.test(signature ?? "") || encoding?.trim() !== "ASCII")
    throw new TypeError("Only legacy ASCII VTK is supported here.");
  const tokens = body.join(" ").trim().split(/\s+/);
  let next = 0;
  const token = () => tokens[next++];
  const take = (expected: string) => {
    if (token() !== expected) throw new TypeError(`Expected VTK ${expected}.`);
  };
  const number = () => {
    const literal = token();
    if (!literal || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(literal) || !Number.isFinite(Number(literal)))
      throw new TypeError("VTK coordinates and values must be finite decimal literals.");
    return Number(literal);
  };
  const vector = () => [number(), number(), number()] as const;
  take("DATASET"); const format = token();
  if (format !== "STRUCTURED_POINTS" && format !== "RECTILINEAR_GRID")
    throw new TypeError("Expected STRUCTURED_POINTS or a uniform RECTILINEAR_GRID.");
  take("DIMENSIONS"); const shape = vector();
  if (shape.some(n => !Number.isInteger(n) || n < 2 || n > 32))
    throw new RangeError("Portable VTK import requires 2–32 points per axis.");
  let origin: readonly number[], spacing: readonly number[];
  if (format === "RECTILINEAR_GRID") {
    const axes = ["X", "Y", "Z"].map((axis, index) => {
      take(`${axis}_COORDINATES`);
      if (number() !== shape[index]) throw new RangeError("VTK coordinate count differs from dimensions.");
      const precision = token();
      if (precision !== "float" && precision !== "double")
        throw new TypeError("VTK rectilinear coordinates require float or double precision.");
      const coordinates = Array.from({ length: shape[index]! }, () => {
        const n = number();
        return precision === "float" ? Math.fround(n) : n;
      });
      const start = coordinates[0]!, step = coordinates[1]! - start;
      if (coordinates.some((value, i) => !Number.isFinite(value) || value !== start + i * step ||
          i > 0 && value <= coordinates[i - 1]!))
        throw new RangeError("VTK rectilinear coordinates must fit the native uniform lattice exactly.");
      return { start, step };
    });
    origin = axes.map(axis => axis.start);
    spacing = axes.map(axis => axis.step);
  } else {
    // Both header orders occur in legacy VTK writers.
    const spacingFirst = tokens[next] === "SPACING";
    take(spacingFirst ? "SPACING" : "ORIGIN"); const first = vector();
    take(spacingFirst ? "ORIGIN" : "SPACING"); const second = vector();
    origin = spacingFirst ? second : first;
    spacing = spacingFirst ? first : second;
  }
  if (spacing.some(n => !Number.isFinite(n) || n <= 0))
    throw new RangeError("VTK spacing must be finite and positive.");
  const [nx, ny, nz] = shape, size = nx * ny * nz;
  take("POINT_DATA"); if (number() !== size) throw new RangeError("VTK point count and dimensions differ.");
  take("VECTORS"); const quantity = token(); const type = token();
  if (!quantity || !/^[a-zA-Z_][\w.-]{0,62}$/.test(quantity) || (type !== "float" && type !== "double"))
    throw new TypeError("Expected one float or double point VECTORS array.");
  const components = ["vx", "vy", "vz"].map(name => ({ name, buffer: new Uint8Array(size * 8) }));
  const views = components.map(component => new DataView(component.buffer.buffer));
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const destination = ((x * ny + y) * nz + z) * 8;
    for (const view of views) {
      const value = number(), stored = type === "float" ? Math.fround(value) : value;
      if (!Number.isFinite(stored)) throw new RangeError("VTK value overflows the declared precision.");
      view.setFloat64(destination, stored, true);
    }
  }
  if (next !== tokens.length) throw new TypeError("Trailing VTK data is outside this import profile.");
  const hash = sha256Checksum(raw).slice(7);
  const manifest = { schema: "scientific-scene/v1", sceneId: `vtk-${hash.slice(0, 20)}`,
    title: title?.trim().slice(0, 150) || "VTK vector field",
    source: { producer: "math3d-field-explorer", sourceId: `vtk-${hash.slice(0, 48)}`,
      sourceSchema: format === "RECTILINEAR_GRID" ? "vtk-legacy-uniform-rectilinear-ascii/v1" :
        "vtk-legacy-structured-points-ascii/v1", sha256: hash },
    coordinates: [{ id: "space", kind: "cartesian", axes: ["x", "y", "z"].map(name => ({ name, unit: lengthUnit })),
      origin, spacing, periodic: [false, false, false] }],
    datasets: [{ id: "field", semanticType: "vector-field", coordinateSystem: "space", shape,
      order: "last-axis-fastest", quantity: { name: quantity, unit: `${lengthUnit}/s` },
      components: components.map(c => ({ name: c.name, resource: c.name })) }],
    resources: components.map(c => ({ id: c.name, path: `${c.name}.f64`, format: "f64le", count: size,
      bytes: c.buffer.length, sha256: sha256Checksum(c.buffer).slice(7) })), views: [] };
  const encoder = new TextEncoder(), manifestBytes = encoder.encode(JSON.stringify(manifest));
  const bundle = encoder.encode(JSON.stringify({ schema: "scientific-scene-bundle/v1", manifest: {
    path: "manifest.json", bytes: manifestBytes.length, sha256: sha256Checksum(manifestBytes).slice(7),
  } }));
  const verified = createScientificBundleProject([{ path: "bundle.json", bytes: bundle },
    { path: "manifest.json", bytes: manifestBytes },
    ...components.map(c => ({ path: `${c.name}.f64`, bytes: c.buffer }))],
    `vtk:${hash}:${lengthUnit}${frame === undefined ? "" : `:${frame}`}`);
  return { ...verified, sourceHash: hash };
}

export function importLegacyVtkField(raw: Uint8Array, lengthUnit: VtkLengthUnit) {
  const verified = createVtkProject(raw, lengthUnit);
  return { ...verified, serialized: exportProjectPackage(verified.project, verified.resources) };
}

/** Times belong to the temporal contract and supplied bytes retain their original file hashes. */
export function importLegacyVtkSeries(frames: readonly { time: number; raw: Uint8Array }[], lengthUnit: VtkLengthUnit) {
  if (frames.length < 2 || frames.length > 4 || frames.reduce((sum, frame) => sum + frame.raw.byteLength, 0) > importLimit ||
      frames.some(({ time }, i) => !Number.isFinite(time) || i > 0 && time <= frames[i - 1]!.time))
    throw new RangeError("Choose 2–4 files totalling at most 4 MiB and strictly increasing finite times in seconds.");
  const imports = frames.map(({ time, raw }) => createVtkProject(raw, lengthUnit, time));
  const entries = imports.flatMap(result => result.project.workspace.entries);
  const key = { lengthUnit, frames: frames.map(({ time }, i) => ({ time, hash: imports[i]!.sourceHash })) };
  const first = imports[0]!.project;
  const combined = createMath3DProject(createMixedWorkspaceDocument({ ...first.workspace, entries }),
    { stableKey: key, title: `${first.metadata.title.slice(0, 130)} · VTK time series` });
  const transfers = new Map(entries.map(({ expected, checkpoint }, i) => [
    expected.id, readPackagedScientificField(checkpoint as VectorField3DDocument, item => imports[i]!.resources.bytes(item)),
  ]));
  const temporal = createTemporalFieldSourceDocument(combined,
    entries.map(({ expected }, i) => ({ documentId: expected.id, time: frames[i]!.time })),
    { stableKey: key, timeUnit: "s", interpolation: "linear", transfers, title: "VTK frame times" });
  const project = upsertProjectTemporalFieldSource(combined, temporal, transfers);
  const resources = captureProjectResources(project, item => {
    for (const result of imports) {
      const data = result.resources.bytes(item);
      if (data) return data;
    }
    return null;
  });
  return { project, resources, temporal, sourceHashes: imports.map(frame => frame.sourceHash),
    serialized: exportProjectPackage(project, resources) };
}

export function exportLegacyVtkField(document: VectorField3DDocument, transfer: VerifiedVectorFieldTransfer) {
  const field = document.source.field;
  if (field.kind !== "scientific-bundle") throw new TypeError("VTK export requires a verified native lattice.");
  const volumes = verifyVectorField3DVolumes(document, transfer.manifestJson, transfer.fingerprint, transfer.volumes);
  const { axes, shape } = field.references[0];
  if (volumes.some(v => v.sampleShape.some((n, i) => n !== shape[i])))
    throw new RangeError("A downsampled transfer cannot be exported as a native VTK lattice.");
  const [nx, ny, nz] = shape as readonly [number, number, number];
  const lines = ["# vtk DataFile Version 3.0", `Math3D ${transfer.fingerprint} · ${field.componentUnits.join("/")}`,
    "ASCII", "DATASET STRUCTURED_POINTS", `DIMENSIONS ${shape.join(" ")}`,
    `ORIGIN ${axes.map(axis => axis.origin).join(" ")}`, `SPACING ${axes.map(axis => axis.spacing).join(" ")}`,
    `POINT_DATA ${nx * ny * nz}`, "VECTORS velocity double"];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const index = (x * ny + y) * nz + z;
    lines.push(volumes.map(v => Object.is(v.values[index], -0) ? "-0" : v.values[index]).join(" "));
  }
  return lines.join("\n") + "\n";
}
