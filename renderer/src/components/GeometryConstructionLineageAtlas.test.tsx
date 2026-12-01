import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GeometryConstructionLineageAtlas } from "./GeometryConstructionLineageAtlas";
import { buildGeometryConstructionLineageAtlas } from "../geometry/constructionLineageAtlas";

const model = buildGeometryConstructionLineageAtlas({
  nodes: [
    { id: "object:source", label: "Source surface", kind: "geometry-object", status: "valid" },
    { id: "derived:frozen", label: "Frozen section", kind: "derived-line", status: "frozen",
      sourceRevision: 2, currentRevision: 3, reason: "Frozen at source r2; source is now r3." },
  ],
  edges: [{ sourceId: "object:source", targetId: "derived:frozen", relation: "section-of" }],
  revisions: { source: 3 },
  history: {},
  products: [],
  analyses: [],
  meshRelations: [{
    id: "mesh", sourceId: "source", meshId: "linked", role: "saved-derived-mesh",
    sourceRevision: 2, status: "stale", ephemeral: false, preset: "Fine analysis",
  }],
});

const render = (selectedId: string) => renderToStaticMarkup(
  <GeometryConstructionLineageAtlas model={model} selectedId={selectedId} compact={false} height={420}
    onHeightChange={() => {}} onSelect={() => {}} onOpen={() => {}} onFrame={() => {}}
    onRegenerate={() => {}} onClose={() => {}} />
);

it("explains a stale linked Mesh and exposes only its safe regeneration action", () => {
  const html = render("mesh-relation:mesh");
  expect(html).toContain("source revision 2 → 3");
  expect(html).toContain("Open linked Mesh");
  expect(html).toContain("Regenerate");
  expect(html).toContain("section-of");
});

it("explains a frozen construction without offering regeneration", () => {
  const html = render("derived:frozen");
  expect(html).toContain("Frozen at source r2; source is now r3.");
  expect(html).not.toContain(">Regenerate</button>");
});
