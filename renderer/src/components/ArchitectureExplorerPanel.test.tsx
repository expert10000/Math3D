import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ARCHITECTURE_PROJECTION, type ArchitectureCapability } from "@math3d/core";
import { ArchitectureExplorerPanel, ArchitectureMap } from "./ArchitectureExplorerPanel";

describe("MK-ARCH-02 SVG architecture navigation", () => {
  it("renders every projected node and edge with an accessible node button and list alternative", () => {
    const html = renderToStaticMarkup(<ArchitectureMap selected="native" onSelect={()=>{}}/>);
    for(const node of ARCHITECTURE_PROJECTION.nodes) {
      expect(html).toContain(`data-testid="architecture-node-${node.id}"`);
      expect(html).toContain(`data-testid="architecture-list-${node.id}"`);
    }
    expect(html.match(/data-testid="architecture-edge"/g)).toHaveLength(ARCHITECTURE_PROJECTION.edges.length);
    expect(html).toContain('aria-label="Math3D Native" aria-pressed="true"');
    expect(html).toContain('tabindex="0" role="button"');
  });
  it("opens on the mathematical kernel and explains the conceptual flow", () => {
    const html=renderToStaticMarkup(<ArchitectureExplorerPanel onClose={()=>{}}/>);
    expect(html).toContain("Architecture &amp; capabilities");
    expect(html).toContain('aria-label="Mathematical Kernel" aria-pressed="true"');
    expect(html).toContain("Conceptual Math3D scientific architecture");
    expect(html).not.toContain("Run example");
  });
});

import { ArchitectureCapabilityInspector } from "./ArchitectureCapabilityInspector";
describe("MK-ARCH-04 grounded inspector",()=>{
  it("shows a real native source, declared test and mathematical reference without pretending to execute",()=>{
    const entry=ARCHITECTURE_PROJECTION.entries.find(e=>e.id==="native.surface.laplace-beltrami")!;
    const html=renderToStaticMarkup(<ArchitectureCapabilityInspector capability={entry}/>);
    expect(html).toContain("prepareMathematicalIntrinsicField");
    expect(html).toContain("mathematicalIntrinsicDifferential.test.ts");
    expect(html).toContain("−cos(v)/2");
    expect(html).toContain("Not run in this view");
    expect(html).not.toContain("Run example");
  });
  it("preserves actual scientific registry ports, operation keys and names",()=>{
    const entry=ARCHITECTURE_PROJECTION.entries.find(e=>e.id==="surface.curvature.gaussian")!;
    const html=renderToStaticMarkup(<ArchitectureCapabilityInspector capability={entry}/>);
    expect(html).toContain("surfaceSamples");
    expect(html).toContain("length^-2");
    expect(html).toContain("math3d.surface.curvature-field");
    expect(html).toContain("operation-registered");
    expect(html).toContain("Not probed");
  });
  it("renders a catalogued but unbound capability honestly",()=>{
    const base=ARCHITECTURE_PROJECTION.entries.find(e=>e.origin==="scientific-registry")!;
    if(base.origin!=="scientific-registry") throw new Error("Missing registry fixture");
    const entry:ArchitectureCapability={...base,record:{...base.record,status:"catalogued",inputs:[],outputs:[],parameters:[],methods:[],validation:[],execution:null},operations:[],providerIds:[]};
    const html=renderToStaticMarkup(<ArchitectureCapabilityInspector capability={entry}/>);
    expect(html).toContain("No operation registered");
    expect(html).toContain("Not catalogued");
    expect(html).not.toContain("PASS");
  });
});
