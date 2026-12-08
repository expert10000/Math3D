import { complexMapPhaseColor } from "../math/complexMapPresentation";

const gradient = `linear-gradient(90deg, ${Array.from({ length: 25 }, (_, i) => {
  const angle = -Math.PI + i / 24 * Math.PI * 2;
  const color = complexMapPhaseColor({ re: Math.cos(angle), im: Math.sin(angle) });
  return `rgb(${Math.round(color.r * 255)} ${Math.round(color.g * 255)} ${Math.round(color.b * 255)}) ${i / 24 * 100}%`;
}).join(", ")})`;

export function ComplexMapLegend({ bands, compact = false }: { bands: boolean; compact?: boolean }) {
  return <div className={`complex-map-phase-legend${compact ? " is-compact" : ""}`} data-testid={compact ? "complex-map-viewport-legend" : "complex-map-phase-legend"}>
    <strong>Phase · arg(w)</strong>
    <div className="complex-map-phase-ramp" style={{ background: gradient }} />
    <div className="complex-map-phase-ticks"><span>−π</span><span>−π/2</span><span>0</span><span>π/2</span><span>π</span></div>
    <small>Mathematical w · zero is gray{bands ? " · magnitude rings at |w| = 2ᵏ" : ""}</small>
  </div>;
}
