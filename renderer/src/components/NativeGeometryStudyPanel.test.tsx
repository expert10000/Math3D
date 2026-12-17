import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,it,expect} from "vitest";
import {createAtlasReference,createAtlasSurfaceDocument} from "@math3d/core";
import {NativeGeometryQualificationPanel} from "./NativeGeometryQualificationPanel";
import {NativeGeometryEvidencePanel} from "./NativeGeometryEvidencePanel";
import {runNativeGeometryStudy} from "../surfaceAnalysis/nativeGeometryStudy";
import {NativeGeometryStudyPanel} from "./NativeGeometryStudyPanel";
describe("MK-D07 workbench controls",()=>{
  it("shows a lazy three-level study and does not compute when mounted",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("torus"));
    const html=renderToStaticMarkup(<NativeGeometryStudyPanel context="Surface" source={source}/>);
    expect(html).toContain("Run 9");expect(html).toContain("Include geodesic");expect(html).toContain("Start u (%)");expect(html).toContain("Velocity v (%/time)");
    expect(html).not.toContain("Export report JSON");
  });
  it("withholds an unlinked Mesh comparison rather than using a guessed mapping",()=>{
    const html=renderToStaticMarkup(<NativeGeometryStudyPanel context="Mesh" source={null} binding={null}/>);
    expect(html).toContain("No current D07 source correspondence");
    expect(html).not.toContain("Verify saved Mesh");
  });
});


describe("MK-D09 field and topology controls",()=>{
  it("renders qualified UV data, field options, accessible probes and lazy topology controls",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("torus"));
    const study=runNativeGeometryStudy(source,{levels:[9]});
    const html=renderToStaticMarkup(<NativeGeometryEvidencePanel study={study} side={9}/>);
    expect(html).toContain("Native Gaussian curvature K");expect(html).toContain("Gaussian curvature error");
    expect(html).toContain("81/81 values");expect(html).toContain('aria-label="u sample"');
    expect(html).toContain('aria-label="Field"');expect(html).toContain('aria-label="Analysis chart"');
    expect(html).toContain("Verified Atlas periodic quotient");expect(html).toContain("Analyze topology");
    expect(html).not.toContain("Intrinsic topology and Gauss");
  });
});

describe("MK-D10 qualification controls",()=>{
  it("is lazy, exposes independent replay and benchmark controls, and warns about mismatching saved mesh bytes",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("torus"));
    const study=runNativeGeometryStudy(source,{levels:[9]});
    const html=renderToStaticMarkup(<NativeGeometryQualificationPanel study={study} savedMeshMismatch onDownload={()=>{}}/>);
    expect(html).toContain("Run scientific qualification");expect(html).toContain("Benchmark 3 study runs");
    expect(html).toContain("Saved Mesh bytes did not reproduce");expect(html).not.toContain("Export qualification JSON");
  });
});
