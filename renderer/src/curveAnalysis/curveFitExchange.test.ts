import { describe, it, expect } from "vitest";
import { parseCurvePoints, fitCurvePoints, exportCurveSource, importCurveSource, exportSampledCurve } from "./curveFitExchange";
import { adaptCurveDefinition } from "./infrastructure";
import { curveFromSceneDefinition } from "./curveScene";
const options = { dimension: 2 as const, degree: 1, controls: 2, tolerance: 1e-8, parameterization: "chord" as const, ridge: 0, units: "m" };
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
        expect(parseCurvePoints(csv, 3).length).toBeGreaterThan(20);
        const svg = exportSampledCurve(d, "svg", { projection: "xz" });
        expect(svg).toContain("XZ projection");
        expect(svg).toContain("<metadata>");
        expect(svg).toContain("Helix &lt;source&gt;");
        expect(svg).not.toContain('NaN');
        expect(exportSampledCurve(d, "obj")).toContain("\nl ");
    });
});
