import type { SectionAreaProperties } from "../geometry/meshSectionRegions";

export function GeometrySectionAreaProperties({ properties }: { properties: SectionAreaProperties }) {
  const { centroid: { x, y, z }, principalMoments: [minimum, maximum] } = properties;
  return <>
    <div data-testid="geometry-section-material-centroid">
      <strong>Material centroid:</strong> ({x.toFixed(4)}, {y.toFixed(4)}, {z.toFixed(4)}) scene units
    </div>
    <div data-testid="geometry-section-principal-moments">
      <strong>Principal second moments:</strong> min {minimum.toPrecision(7)} · max {maximum.toPrecision(7)} scene-units⁴
    </div>
  </>;
}
