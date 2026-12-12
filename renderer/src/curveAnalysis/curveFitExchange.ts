import { createSplineDefinition, buildSplineCurve, evaluateSplineBasis, canonicalJsonStringify, structuralHash, type CanonicalSplineDefinition } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
import { adaptCurveDefinition } from "./infrastructure";
import { curveFromSceneDefinition, curveSceneDocument, scenePolylinePath } from "./curveScene";
import { readCurveRecipe } from "./curveRecipe";
import { point3, distance, workflowSamples, type Point3 } from "./curveNumericalWorkflows";
import { reportEscape as h } from "./curveReportChart";
export type CurveFitOptions = {
    dimension: 2 | 3;
    degree: number;
    controls: number;
    tolerance: number;
    parameterization: "chord" | "centripetal";
    ridge: number;
    units: string;
};
export type CurveFitStudy = {
    definition: CanonicalCurveDefinition;
    spline: CanonicalSplineDefinition;
    points: Point3[];
    parameters: number[];
    residuals: number[];
    maximum: number;
    rms: number;
    accepted: boolean;
    method: string;
    options: CurveFitOptions;
};
function csvFields(line: string, separator: string): string[] { const fields: string[] = []; let current = "", quoted = false; for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
        if (quoted && line[i + 1] === '"') {
            current += '"';
            i++;
        }
        else
            quoted = !quoted;
    }
    else if (c === separator && !quoted) {
        fields.push(current.trim());
        current = "";
    }
    else
        current += c;
} if (quoted)
    throw new Error("Quoted numeric CSV fields must end on the same line."); fields.push(current.trim()); return fields; }
export function parseCurvePoints(text: string, dimension: 2 | 3): Point3[] {
    if (text.length > 2 * 1024 * 1024)
        throw new Error("Point input exceeds 2 MiB.");
    const raw = text.replace(/^\uFEFF/, "").trim();
    let rows: unknown[][];
    if (raw.startsWith("[")) {
        const value = JSON.parse(raw);
        if (!Array.isArray(value) || value.some(r => !Array.isArray(r) || r.length !== dimension))
            throw new Error(`JSON must contain ${dimension}-coordinate point arrays.`);
        rows = value;
    }
    else {
        const lines = raw.split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith("#"));
        if (!lines.length)
            throw new Error("No point rows found.");
        const separator = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
        const fields = lines.map(l => csvFields(l, separator)), first = fields[0], hasHeader = first.some(v => !v || !Number.isFinite(Number(v))), header = hasHeader ? fields.shift()!.map(v => v.toLowerCase()) : null;
        const axes = dimension === 3 ? ["x", "y", "z"] : ["x", "y"], indices = header ? axes.map(axis => header.indexOf(axis)) : axes.map((_, i) => i);
        if (indices.some(i => i < 0))
            throw new Error("CSV headers must include x, y, and z for a 3D source.");
        const validIndex = header?.indexOf("valid") ?? -1, segmentIndex = header?.indexOf("segment") ?? -1;
        if (validIndex >= 0 && fields.some(r => r[validIndex] !== "1" && r[validIndex] !== "true") || segmentIndex >= 0 && new Set(fields.map(r => r[segmentIndex])).size > 1)
            throw new Error("Disconnected or invalid CSV spans cannot be joined into one point curve. Import each valid segment separately, or transfer the complete source JSON.");
        rows = fields.map(r => indices.map(i => r[i]?.trim() ? Number(r[i]) : NaN));
    }
    if (rows.length < 2 || rows.length > 4096 || rows.some(r => r.some(v => typeof v !== "number" || !Number.isFinite(v))))
        throw new Error("Enter between 2 and 4096 finite numeric points using dot decimals.");
    return rows.map(p => ({ x: Number(p[0]), y: Number(p[1]), z: dimension === 3 ? Number(p[2]) : 0 }));
}
/** Householder QR solves the least-squares system directly, without squaring its condition number. */
function leastSquares(matrix: number[][], rhs: number[][]): number[][] {
    const a = matrix.map(r => [...r]), b = rhs.map(r => [...r]), m = a.length, n = a[0].length, axes = b[0].length;
    for (let k = 0; k < n; k++) {
        let length = 0;
        for (let i = k; i < m; i++)
            length = Math.hypot(length, a[i][k]);
        if (length < 1e-12)
            throw new Error("Rank-deficient fit. Reduce the control count or remove repeated parameter samples.");
        const alpha = a[k][k] >= 0 ? -length : length, v = Array.from({ length: m - k }, (_, i) => a[k + i][k]);
        v[0] -= alpha;
        const beta = 2 / v.reduce((s, x) => s + x * x, 0);
        for (let j = k; j < n; j++) {
            let projection = 0;
            for (let i = k; i < m; i++)
                projection += v[i - k] * a[i][j];
            for (let i = k; i < m; i++)
                a[i][j] -= beta * v[i - k] * projection;
        }
        for (let axis = 0; axis < axes; axis++) {
            let projection = 0;
            for (let i = k; i < m; i++)
                projection += v[i - k] * b[i][axis];
            for (let i = k; i < m; i++)
                b[i][axis] -= beta * v[i - k] * projection;
        }
        a[k][k] = alpha;
        for (let i = k + 1; i < m; i++)
            a[i][k] = 0;
    }
    const result = Array.from({ length: n }, () => Array(axes).fill(0));
    for (let i = n - 1; i >= 0; i--)
        for (let axis = 0; axis < axes; axis++) {
            let value = b[i][axis];
            for (let j = i + 1; j < n; j++)
                value -= a[i][j] * result[j][axis];
            result[i][axis] = value / a[i][i];
        }
    return result;
}
export function fitCurvePoints(points: Point3[], options: CurveFitOptions): CurveFitStudy {
    const { dimension, degree, controls, tolerance, ridge } = options;
    if (![2, 3].includes(dimension) || !["chord", "centripetal"].includes(options.parameterization) || points.length < 2 || points.length > 4096 || points.some(p => ![p.x, p.y, p.z].every(Number.isFinite) || dimension === 2 && p.z !== 0) || !Number.isInteger(degree) || degree < 1 || degree > 5 || !Number.isInteger(controls) || controls < degree + 1 || controls > Math.min(64, points.length) || !Number.isFinite(tolerance) || tolerance <= 0 || !Number.isFinite(ridge) || ridge < 0 || !options.units.trim())
        throw new Error("Use degree 1–5, at most 64 controls (and no more than input points), and positive finite tolerance/units.");
    const cumulative = [0];
    for (let i = 1; i < points.length; i++) {
        const chord = distance(points[i], points[i - 1]);
        cumulative.push(cumulative[i - 1] + (options.parameterization === "centripetal" ? Math.sqrt(chord) : chord));
    }
    const total = cumulative.at(-1)!;
    if (total < 1e-14)
        throw new Error("The point set has no measurable ordered extent.");
    const parameters = cumulative.map(s => s / total), template = createSplineDefinition({ id: "point-fit", name: "Fitted point curve", kind: "b-spline", dimension, degree, controlPoints: Array.from({ length: controls }, () => dimension === 3 ? { x: 0, y: 0, z: 0 } : { x: 0, y: 0 }) });
    const basis = parameters.map(t => evaluateSplineBasis(template, t)), unknowns = controls - 2, coords = (p: Point3) => dimension === 3 ? [p.x, p.y, p.z] : [p.x, p.y], first = coords(points[0]), last = coords(points.at(-1)!);
    let interior: number[][] = [];
    if (unknowns) {
        const matrix = basis.map(row => row.slice(1, -1)), rhs = points.map((p, i) => coords(p).map((v, axis) => v - basis[i][0] * first[axis] - basis[i][controls - 1] * last[axis]));
        if (ridge > 0)
            for (let i = 0; i < unknowns; i++) {
                matrix.push(Array.from({ length: unknowns }, (_, j) => i === j ? Math.sqrt(ridge) : 0));
                rhs.push(Array(dimension).fill(0));
            }
        interior = leastSquares(matrix, rhs);
    }
    const controlCoordinates = [first, ...interior, last], spline = createSplineDefinition({ ...template, controlPoints: controlCoordinates.map(p => dimension === 3 ? { x: p[0], y: p[1], z: p[2] } : { x: p[0], y: p[1] }) }), curve = buildSplineCurve(spline), residuals = parameters.map((t, i) => distance(point3(curve.eval(t)), points[i])), maximum = Math.max(...residuals), rms = Math.sqrt(residuals.reduce((s, v) => s + v * v, 0) / residuals.length);
    const method = `Endpoint-constrained clamped B-spline least squares; ${options.parameterization} parameterization; Householder QR; corresponding-parameter residuals. Ridge penalizes interior control coordinates when nonzero. No orthogonal/global approximation bound is claimed.`;
    let definition = adaptCurveDefinition({ id: "point-fit", label: "Fitted point curve", revision: 1, representation: "b-spline", dimension, degree, controlPoints: controlCoordinates, knots: spline.knotVector, domain: { parameter: "u", min: 0, max: 1, closed: false, periodic: false }, units: { position: options.units, parameter: "normalized chord parameter", angle: "rad" } });
    definition = { ...definition, source: { ...definition.source, settings: { ...definition.source.settings, fitStudy: JSON.stringify({ version: 1, scope: "Original fit generation; later source edits do not recompute these residuals.", method, options, spline, points, parameters, residuals, maximum, rms, accepted: maximum <= tolerance }) } }, warnings: [...definition.warnings, ...(maximum > tolerance ? ["The point-fit residual exceeds the requested tolerance."] : [])] };
    return { definition, spline, points, parameters, residuals, maximum, rms, accepted: maximum <= tolerance, method, options };
}
export function exportCurveSource(definition: CanonicalCurveDefinition): string { curveSceneDocument({ id: definition.identity.curveId, name: definition.identity.label, visible: true, locked: false, group: "", definition }); const clean = JSON.parse(JSON.stringify(definition)); const raw = canonicalJsonStringify({ format: "math3d.curve-source", version: 1, definition: clean, checksum: structuralHash(clean) }); if (new TextEncoder().encode(raw).length > 3 * 1024 * 1024)
    throw new Error("The complete source exceeds 3 MiB. Transfer its native project instead, or simplify an intermediate recipe."); return raw; }
export function importCurveSource(text: string): CanonicalCurveDefinition {
    if (new TextEncoder().encode(text).length > 3 * 1024 * 1024)
        throw new Error("Curve source JSON exceeds 3 MiB.");
    const value = JSON.parse(text);
    if (value?.format !== "math3d.curve-source" || value.version !== 1 || value.definition?.version !== 1 || value.checksum !== structuralHash(value.definition))
        throw new Error("Invalid Curve source envelope or checksum.");
    const d = value.definition as CanonicalCurveDefinition;
    curveSceneDocument({ id: d.identity.curveId, name: d.identity.label, visible: true, locked: false, group: "", definition: d });
    curveFromSceneDefinition(d);
    return d;
}
export function exportSampledCurve(definition: CanonicalCurveDefinition, format: "csv" | "svg" | "obj", options: {
    tolerance?: number;
    projection?: "xy" | "xz" | "yz";
} = {}): string {
    const tolerance = options.tolerance ?? .0001;
    const projection = options.projection ?? "xy";
    // A saved recipe owns evaluation even when the definition carries preview points.
    const recordedPath = definition.representation === "polyline" && !readCurveRecipe(definition)
        ? scenePolylinePath(definition)
        : null;
    const geometry = recordedPath ? {
        nodes: recordedPath.map(([x, y, z = 0], index) => {
            const { min, max } = definition.domain;
            const end = recordedPath.length - 1;
            return { t: index === end ? max : min + index / end * (max - min), p: { x, y, z }, valid: true };
        }),
        coverage: 1,
        warnings: [],
    } : workflowSamples(curveFromSceneDefinition(definition), tolerance, 4096);
    const metadata = {
        sourceId: definition.identity.curveId,
        revision: definition.identity.curveRevision,
        units: definition.units,
        method: recordedPath ? "recorded polyline vertices" : "adaptive sampled curve export",
        tolerance: recordedPath ? null : tolerance,
        coverage: geometry.coverage,
        projection,
        warnings: geometry.warnings,
        ...(recordedPath ? { closed: definition.domain.closed, dependencies: definition.dependencies } : {}),
    };
    let segment = 0, previousValid = false;
    const rows = geometry.nodes.map(n => { if (n.valid && !previousValid)
        segment++; previousValid = n.valid; return { ...n, segment }; });
    if (format === "csv")
        return `# ${JSON.stringify(metadata)}\nsegment,t,x,y,z,valid\n${rows.map(n => n.valid ? `${n.segment},${n.t},${n.p.x},${n.p.y},${n.p.z},1` : `${n.segment},${n.t},,,,0`).join("\n")}`;
    if (format === "obj") {
        const vertices: string[] = [], lines: string[] = [];
        let indices: number[] = [];
        const flush = () => { if (indices.length > 1)
            lines.push(`l ${indices.join(" ")}`); indices = []; };
        for (const n of rows) {
            if (!n.valid) {
                flush();
                continue;
            }
            vertices.push(`v ${n.p.x} ${n.p.y} ${n.p.z}`);
            indices.push(vertices.length);
        }
        flush();
        return `# ${JSON.stringify(metadata)}\no ${definition.identity.label.replace(/[^\w-]/g, "_")}\n${vertices.join("\n")}\n${lines.join("\n")}\n`;
    }
    const axes = projection === "xy" ? ["x", "y"] as const : projection === "xz" ? ["x", "z"] as const : ["y", "z"] as const;
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const { p, valid } of rows) {
        if (!valid) continue;
        xmin = Math.min(xmin, p[axes[0]]);
        xmax = Math.max(xmax, p[axes[0]]);
        ymin = Math.min(ymin, p[axes[1]]);
        ymax = Math.max(ymax, p[axes[1]]);
    }
    if (xmin === Infinity)
        throw new Error("No valid geometry is available for SVG export.");
    const factor = Math.min(560 / Math.max(1e-12, xmax - xmin), 340 / Math.max(1e-12, ymax - ymin));
    let pen = false;
    const path = rows.map(n => { if (!n.valid) {
        pen = false;
        return "";
    } const command = `${pen ? "L" : "M"}${(40 + (n.p[axes[0]] - xmin) * factor).toFixed(5)},${(400 - (n.p[axes[1]] - ymin) * factor).toFixed(5)}`; pen = true; return command; }).join(" ");
    const methodLabel = recordedPath ? "recorded vertices" : `sampled tolerance ${tolerance}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><title>${h(definition.identity.label)}</title><desc>${h(JSON.stringify(metadata))}</desc><metadata>${h(exportCurveSource(definition))}</metadata><rect width="640" height="480" fill="white"/><text x="40" y="25" font-size="16">${h(definition.identity.label)}</text><path d="${path}" fill="none" stroke="#087c87" stroke-width="2"/><text x="40" y="440" font-size="12">${projection.toUpperCase()} projection · ${h(definition.units.position)} · ${methodLabel}</text><text x="40" y="462" font-size="10">Source definition and provenance retained in SVG metadata.</text></svg>`;
}
