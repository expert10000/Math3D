import { useEffect, useMemo, useRef, useState } from "react";
import type { SurfaceConvergencePayload } from "../surfaceAnalysis/contracts";
import { rasterizeSurfaceConvergenceRegion, recordedSurfaceConvergenceRegion, SURFACE_REGION_PIXELS } from "../surfaceAnalysis/surfaceConvergenceRegion";
import "./surfaceConvergenceRegion.css";

type RecordedRegion = NonNullable<ReturnType<typeof recordedSurfaceConvergenceRegion>>;

function axisLabels({ min, max }: RecordedRegion["horizontal"]) {
  const [start, end] = [min, max].map(value => String(Number(value.toPrecision(6))));
  return start === end ? [String(min), String(max)] : [start, end];
}

function RecordedRegionPlot({ region }: { region: RecordedRegion }) {
  const { horizontal, vertical } = region;
  const [left, right] = axisLabels(horizontal);
  const [bottom, top] = axisLabels(vertical);
  const { pixels, extent } = useMemo(() => rasterizeSurfaceConvergenceRegion(region), [region]);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const size = SURFACE_REGION_PIXELS;
    const image = context.createImageData(size, size);
    const ink = [7, 94, 105, 255];
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i]) image.data.set(ink, i * 4);
    }
    context.putImageData(image, 0, 0);
  }, [pixels]);

  if (!extent) return <p>No recorded selected samples are within the study bounds.</p>;
  return <figure className="surface-convergence-region-plot">
    <div className="surface-convergence-region-vertical" aria-hidden="true">
      <span title={String(vertical.max)}>{top}</span><strong>{vertical.label}</strong><span title={String(vertical.min)}>{bottom}</span>
    </div>
    <canvas ref={canvas} role="img"
      aria-label={`Recorded selected samples. ${horizontal.label} increases to the right from ${horizontal.min} to ${horizontal.max}. ${vertical.label} increases upward from ${vertical.min} to ${vertical.max}.`}
      width={SURFACE_REGION_PIXELS} height={SURFACE_REGION_PIXELS} />
    <div className="surface-convergence-region-horizontal" aria-hidden="true">
      <span title={String(horizontal.min)}>{left}</span><strong>{horizontal.label}</strong><span title={String(horizontal.max)}>{right}</span>
    </div>
    <figcaption>Selected sample bounds · {horizontal.label} [{extent.minX}, {extent.maxX}] · {vertical.label} [{extent.minY}, {extent.maxY}]</figcaption>
  </figure>;
}

export function SurfaceConvergenceRegion({ result }: { result: SurfaceConvergencePayload }) {
  const [open, setOpen] = useState(false);
  const region = useMemo(() => recordedSurfaceConvergenceRegion(result), [result]);
  if (!region) return null;
  return <details className="surface-convergence-region" data-testid="surface-convergence-region"
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Recorded region</summary>
    {open && <RecordedRegionPlot region={region} />}
  </details>;
}
