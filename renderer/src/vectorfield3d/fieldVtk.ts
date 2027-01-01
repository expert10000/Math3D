import { createScientificBundleProject, exportProjectPackage, sha256Checksum,
  verifyVectorField3DVolumes, type VectorField3DDocument, type VerifiedVectorFieldTransfer } from "@math3d/core";

export function importLegacyVtkField(raw: Uint8Array, lengthUnit: "m" | "cm" | "mm") {
  if (!raw.length || raw.length > 4 * 1024 * 1024 || !["m", "cm", "mm"].includes(lengthUnit))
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
  take("DATASET"); take("STRUCTURED_POINTS"); take("DIMENSIONS"); const shape = vector();
  if (shape.some(n => !Number.isInteger(n) || n < 2 || n > 32))
    throw new RangeError("Portable VTK import requires 2–32 points per axis.");
  // Both header orders occur in legacy VTK writers.
  const spacingFirst = tokens[next] === "SPACING";
  take(spacingFirst ? "SPACING" : "ORIGIN"); const first = vector();
  take(spacingFirst ? "ORIGIN" : "SPACING"); const second = vector();
  const origin = spacingFirst ? second : first, spacing = spacingFirst ? first : second;
  if (spacing.some(n => !(n > 0))) throw new RangeError("VTK spacing must be positive.");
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
      sourceSchema: "vtk-legacy-structured-points-ascii/v1", sha256: hash },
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
    ...components.map(c => ({ path: `${c.name}.f64`, bytes: c.buffer }))], `vtk:${hash}:${lengthUnit}`);
  return { ...verified, sourceHash: hash, serialized: exportProjectPackage(verified.project, verified.resources) };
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
