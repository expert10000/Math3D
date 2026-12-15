import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ARCHITECTURE_PROJECTION } from "@math3d/core";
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
