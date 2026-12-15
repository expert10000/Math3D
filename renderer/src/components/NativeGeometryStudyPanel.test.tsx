import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,it,expect} from "vitest";
import {createAtlasReference,createAtlasSurfaceDocument} from "@math3d/core";
import {NativeGeometryStudyPanel} from "./NativeGeometryStudyPanel";
describe("MK-D07 workbench controls",()=>{
  it("shows a lazy three-level study and does not compute when mounted",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("torus"));
    const html=renderToStaticMarkup(<NativeGeometryStudyPanel context="Surface" source={source}/>);
    expect(html).toContain("Run 9");expect(html).toContain("Include geodesic");
    expect(html).not.toContain("Export report JSON");
  });
  it("withholds an unlinked Mesh comparison rather than using a guessed mapping",()=>{
    const html=renderToStaticMarkup(<NativeGeometryStudyPanel context="Mesh" source={null} binding={null}/>);
    expect(html).toContain("No current D07 source correspondence");
    expect(html).not.toContain("Verify saved Mesh");
  });
});
