import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { diagnoseMeshGeometryAdvanced, exampleBox } from "@math3d/core";
import { GeometrySpatialPair } from "./GeometrySpatialPair";

it("MK-I144 highlights live source IDs only on a matching index buffer", () => {
  const mesh = exampleBox();
  const report = diagnoseMeshGeometryAdvanced(mesh);
  const draw = (live: typeof mesh) => renderToStaticMarkup(
    <GeometrySpatialPair mesh={mesh} live={live} report={report} faces={[0, 1]} />,
  );
  expect(draw(mesh)).toContain('data-face-id="0"');
  expect(draw(mesh)).toContain('data-face-id="1"');
  const reordered = { ...mesh, indices: [...mesh.indices.slice(3), ...mesh.indices.slice(0, 3)] };
  expect(draw(reordered)).toContain("highlighting withheld");
  expect(draw(reordered)).not.toContain("data-face-id");
});
