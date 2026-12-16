import type { AnalyticSphereSection } from "../geometry/analyticSphereSection";
import type { SectionAreaProperties } from "../geometry/meshSectionRegions";

export function GeometryAnalyticSection({ section }: { section: AnalyticSphereSection }) {
  const format = (value: number) => value === 0 ? "0" : value.toPrecision(7);
  return <section aria-label="Analytic section">
    <strong>Analytic section</strong>
    {section.contact === "tangent" && <div>Tangent contact</div>}
    {section.contact === "separate" && <div>The plane is outside the solid.</div>}
    <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "2px 8px" }}>
      <dt>Area</dt><dd data-testid="geometry-analytic-section-area">{format(section.area)} scene units²</dd>
      <dt>Positive-side volume</dt><dd data-testid="geometry-analytic-section-positive-volume">{format(section.positiveVolume)} scene units³</dd>
      <dt>Negative-side volume</dt><dd data-testid="geometry-analytic-section-negative-volume">{format(section.negativeVolume)} scene units³</dd>
    </dl>
  </section>;
}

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
