import { describe, expect, it } from "vitest";
import {
  canonicalJsonStringify, createRHStudyReport, defaultRHStudy, evaluateRHStudy, readRHStudyReport,
  rhZeroEnclosures, sha256Checksum,
} from "@math3d/core";
import { createLanguageSession } from "../../../packages/core/src/languageSession";

describe("RH-S11 certified critical-line enclosures", () => {
  it("uses exact interval inclusion and keeps numerical counts separate", () => {
    const rows = rhZeroEnclosures("12", "28");
    expect(rows.map(row => row.index)).toEqual([1, 2, 3]);
    const first = rows[0];
    expect(first).toMatchObject({ realPart: "1/2", endpointSigns: [-1, 1], status: "VERIFIED_ENCLOSURE",
      provider: { flint: "3.3.1", pythonFlint: "0.8.0", bits: 128 } });
    expect(rhZeroEnclosures(first.lower, first.upper)).toEqual([first]);
    expect(rhZeroEnclosures(first.lower + "1", first.upper)).toEqual([]);
    expect(rhZeroEnclosures("-28", "-12")).toEqual([]);
    const state = { ...defaultRHStudy("RH-S11"), end: 0 };
    const result = evaluateRHStudy(state);
    expect(result.candidates).toHaveLength(0);
    expect(result.zeroEnclosures).toEqual(rows);
    expect(result.details["Total zeros in scan interval"]).toBe("Uncertified");
    expect(createLanguageSession().run("M3DZetaZeroCandidate[12,28,128,300]"))
      .toMatchObject({ value: { data: { zeroEnclosures: rows, certified: false } } });
  });

  it("reopens valid reports and rejects claims outside the compiled certificate corpus", () => {
    const state = defaultRHStudy("RH-S11");
    const { checksum, ...body } = createRHStudyReport(state, evaluateRHStudy(state));
    expect(readRHStudyReport({ ...body, checksum })).toEqual(state);
    const forged = { ...body, result: { ...body.result, zeroEnclosures: [
      { ...body.result.zeroEnclosures![0], upper: "30" },
    ] } };
    const recomputed = sha256Checksum(new TextEncoder().encode(canonicalJsonStringify(forged)));
    expect(readRHStudyReport({ ...forged, checksum: recomputed })).toBeNull();
    const changed = evaluateRHStudy(state);
    Reflect.set(changed.zeroEnclosures![0].provider, "bits", 999);
    expect(() => createRHStudyReport(state, changed)).toThrow(/enclosure evidence/);
    expect(rhZeroEnclosures("12", "28")[0].provider.bits).toBe(128);
    const { zeroEnclosures: omitted, ...legacy } = body.result;
    const { "Total zeros in scan interval": total, "Bundled verified enclosures": count, ...details } = legacy.details;
    expect(readRHStudyReport({ ...body, version: 1, result: { ...legacy,
      details: { ...details, "Formal zero count": "Unavailable" } } })).toEqual(state);
  });
});
