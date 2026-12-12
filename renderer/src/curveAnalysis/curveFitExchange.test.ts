import { describe, it, expect } from "vitest";
import { parseCurvePoints, fitCurvePoints, exportCurveSource, importCurveSource, exportSampledCurve } from "./curveFitExchange";
import { adaptCurveDefinition } from "./infrastructure";
import { curveFromSceneDefinition } from "./curveScene";
const options = { dimension: 2 as const, degree: 1, controls: 2, tolerance: 1e-8, parameterization: "chord" as const, ridge: 0, units: "m" };
const recordedPolyline = (points: number[][], closed = false, dimension: 2 | 3 = 3) => adaptCurveDefinition({
    id: "stored", revision: 2, label: "Recorded polyline", representation: "polyline", dimension, points,
    domain: { parameter: "t", min: -2, max: 3, closed, periodic: false },
    units: { position: "mm", parameter: "segment index", angle: "rad" },
});
describe("point fitting and source exchange", () => {
    it("parses quoted CSV, reordered headers, semicolon tables and JSON points", () => {
        expect(parseCurvePoints('"y","x"\n"0","1"\n"2","3"', 2)).toEqual([{ x: 1, y: 0, z: 0 }, { x: 3, y: 2, z: 0 }]);
        expect(parseCurvePoints('x;y;z\n0;1;2\n3;4;5', 3)[1].z).toBe(5);
        expect(parseCurvePoints('[[0,0],[1,1]]', 2)).toHaveLength(2);
        expect(() => parseCurvePoints('x,y\n0,\n1,2', 2)).toThrow(/finite/);
        expect(() => parseCurvePoints('segment,t,x,y,z,valid\n1,0,0,0,0,1\n2,1,1,1,0,1', 2)).toThrow(/Disconnected/);
    });
    it("fits an ordered line exactly and retains the complete residual study", () => {
        const points = Array.from({ length: 20 }, (_, i) => ({ x: i / 19, y: 2 * i / 19, z: 0 })), fit = fitCurvePoints(points, options);
        expect(fit.accepted).toBe(true);
        expect(fit.maximum).toBeLessThan(1e-12);
        expect(fit.parameters.at(-1)).toBe(1);
        expect(JSON.parse(fit.definition.source.settings!.fitStudy as string).points).toEqual(points);
        expect(curveFromSceneDefinition(fit.definition).eval(.5)).toEqual({ x: .5, y: 1 });
    });
    it("uses QR for an overdetermined 3D spline and distinguishes failed tolerance", () => {
        const points = Array.from({ length: 40 }, (_, i) => ({ x: i / 39, y: Math.sin(i / 39), z: (i / 39) ** 2 }));
        const fit = fitCurvePoints(points, { ...options, dimension: 3, degree: 3, controls: 8, tolerance: .01 });
        expect(fit.accepted).toBe(true);
        expect(fit.rms).toBeLessThan(.01);
        const rejected = fitCurvePoints(points, { ...options, dimension: 3, tolerance: 1e-10 });
        expect(rejected.accepted).toBe(false);
        expect(rejected.maximum).toBeGreaterThan(.1);
        expect(() => fitCurvePoints(points, { ...options, controls: 64 })).toThrow(/controls/);
    });
    it("round-trips full definitions and rejects corruption", () => {
        const fit = fitCurvePoints([{ x: 0, y: 0, z: 0 }, { x: 1, y: 2, z: 0 }], options), raw = exportCurveSource(fit.definition);
        expect(importCurveSource(raw)).toEqual(fit.definition);
        const corrupt = JSON.parse(raw);
        corrupt.definition.units.position = "mm";
        expect(() => importCurveSource(JSON.stringify(corrupt))).toThrow(/checksum/);
    });
    it("exports finite sampled CSV, projected SVG with full metadata and 3D OBJ lines", () => {
        const d = adaptCurveDefinition({ id: "3d", revision: 1, label: "Helix <source>", representation: "parametric", dimension: 3, expressions: { x: "cos(t)", y: "sin(t)", z: "t" }, domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false } });
        const csv = exportSampledCurve(d, "csv");
        expect(JSON.parse(csv.split("\n")[0].slice(2))).toMatchObject({ method: "adaptive sampled curve export", tolerance: .0001 });
        expect(parseCurvePoints(csv, 3).length).toBeGreaterThan(20);
        const svg = exportSampledCurve(d, "svg", { projection: "xz" });
        expect(svg).toContain("XZ projection");
        expect(svg).toContain("<metadata>");
        expect(svg).toContain("Helix &lt;source&gt;");
        expect(svg).not.toContain('NaN');
        expect(exportSampledCurve(d, "obj")).toContain("\nl ");
    });
    it("exports every recorded vertex in order beyond the adaptive sample budget", () => {
        const points = Array.from({ length: 5001 }, (_, i) => [i / 5000, i % 2, 7]);
        const d = recordedPolyline(points);
        const [comment, header, ...rows] = exportSampledCurve(d, "csv").split("\n");
        expect(JSON.parse(comment.slice(2))).toMatchObject({
            sourceId: "stored", revision: 2, units: { position: "mm" },
            method: "recorded polyline vertices", tolerance: null, coverage: 1, closed: false, warnings: [],
        });
        expect(header).toBe("segment,t,x,y,z,valid");
        const csvPoints = rows.map(row => row.split(",").slice(2, 5).map(Number));
        expect(csvPoints).toEqual(points);
        expect(rows[0]).toBe("1,-2,0,0,7,1");
        expect(rows.at(-1)).toBe("1,3,1,0,7,1");

        const [objComment, , ...objRows] = exportSampledCurve(d, "obj").trimEnd().split("\n");
        expect(objComment).toBe(comment);
        expect(objRows.pop()?.split(" ")).toEqual(["l", ...points.map((_, i) => String(i + 1))]);
        const objPoints = objRows.map(row => row.split(" ").slice(1).map(Number));
        expect(objPoints).toEqual(points);
        const expectedLength = 5000 * Math.hypot(1 / 5000, 1);
        for (const exported of [csvPoints, objPoints]) {
            const length = exported.slice(1).reduce((sum, [x, y], i) =>
                sum + Math.hypot(x - exported[i][0], y - exported[i][1]), 0);
            expect(Math.abs(length - expectedLength)).toBeLessThan(1e-8);
        }
    });
    it("writes one closing edge for explicit and implicit closure and leaves an open path open", () => {
        const points = [[0, 0], [3, 0], [0, 4]];
        const open = recordedPolyline(points, false, 2);
        const closed = recordedPolyline(points, true, 2);
        const explicit = recordedPolyline([...points, points[0]], true, 2);
        for (const format of ["csv", "obj"] as const) {
            expect(exportSampledCurve(closed, format)).toBe(exportSampledCurve(explicit, format));
        }
        expect(exportSampledCurve(open, "csv").split("\n").slice(2)).toEqual([
            "1,-2,0,0,0,1", "1,0.5,3,0,0,1", "1,3,0,4,0,1",
        ]);
        expect(exportSampledCurve(closed, "csv").split("\n").at(-1)).toBe("1,3,0,0,0,1");
        expect(exportSampledCurve(open, "obj")).toContain("\nl 1 2 3\n");
        expect(exportSampledCurve(closed, "obj")).toContain("\nl 1 2 3 4\n");
        const path = (d: typeof open) => exportSampledCurve(d, "svg").match(/<path d="([^"]+)"/)?.[1];
        expect(path(closed)).toBe("M40.00000,400.00000 L295.00000,400.00000 L40.00000,60.00000 L40.00000,400.00000");
        expect(path(explicit)).toBe(path(closed));
        expect(path(open)).toBe(path(closed)?.split(" ").slice(0, -1).join(" "));
    });
    it("keeps recipe evaluation ahead of stored preview vertices and preserves invalid sample gaps", () => {
        const formula = adaptCurveDefinition({
            id: "gapped", revision: 1, label: "Gapped formula", representation: "parametric", dimension: 2,
            expressions: { x: "t", y: "sqrt(t*t - 0.09)" },
            domain: { parameter: "t", min: -1, max: 1, closed: false, periodic: false },
        });
        const preview = recordedPolyline([[100, 100], [200, 200]], false, 2);
        const recipe = { ...preview, source: {
            ...preview.source,
            settings: { recipe: JSON.stringify({ version: 1, operation: "reverse", branch: 0, parameters: {}, inputs: [formula] }) },
        } };
        for (const source of [formula, recipe]) {
            const [comment, , ...rows] = exportSampledCurve(source, "csv").split("\n");
            expect(JSON.parse(comment.slice(2))).toMatchObject({ method: "adaptive sampled curve export" });
            expect(rows[0].split(",").slice(2, 3)).toEqual([source === formula ? "-1" : "1"]);
            expect(rows.some(row => row.endsWith(",,,,0"))).toBe(true);
            expect(rows.at(-1)).toMatch(/^2,/);
            expect(exportSampledCurve(source, "obj").match(/^l /gm)).toHaveLength(2);
            const svgPath = exportSampledCurve(source, "svg").match(/<path d="([^"]+)"/)?.[1];
            expect(svgPath?.match(/M/g)).toHaveLength(2);
        }
    });
});
