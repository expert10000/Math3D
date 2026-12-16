import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,it,expect} from "vitest";
import {ARCHITECTURE_PROJECTION} from "@math3d/core";
import {ArchitectureImplementationExplorer} from "./ArchitectureImplementationExplorer";
import {ArchitectureDependencyExplorer} from "./ArchitectureDependencyExplorer";
import {ArchitectureBackendMatrix} from "./ArchitectureBackendMatrix";
const capability=ARCHITECTURE_PROJECTION.entries.find(e=>e.id==="native.surface.laplace-beltrami")!;
describe("MK-ARCH-05–07 advanced view rendering",()=>{
  it("renders a source-only implementation with a revision-pinned external link",()=>{
    const html=renderToStaticMarkup(<ArchitectureImplementationExplorer capability={capability}/>);
    expect(html).toContain("Local mathematical source");
    expect(html).toContain("prepareMathematicalIntrinsicField");
    expect(html).toContain("github.com/expert10000/Math3D/blob/f32169469a18852fe89ed3c3fb29e56d85cea503/");
    expect(html).toContain("not the running build");
  });
  it("renders reviewed dependencies as both an SVG and a selectable accessible node list",()=>{
    const html=renderToStaticMarkup(<ArchitectureDependencyExplorer capability={capability}/>);
    expect(html).toContain('aria-label="Scientific dependency map"');
    expect(html).toContain('aria-label="Dependency nodes"');
    expect(html).toContain("Fundamental forms and metric");
    expect(html).toContain("not a complete runtime call trace");
  });
  it("renders all matrix columns without a discovery receipt or automatic probe",()=>{
    const html=renderToStaticMarkup(<ArchitectureBackendMatrix onNavigateCapability={()=>{}}/>);
    for(const text of ["Math3D Native","Sage","Wolfram","Python","CGAL","VTK / Python","No discovery receipt","Discover registered broker routes"])
      expect(html).toContain(text);
    expect(html).not.toContain('data-observation="advertised"');
  });
});
