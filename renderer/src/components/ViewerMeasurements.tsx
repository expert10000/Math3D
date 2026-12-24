import { useState } from "react";
import { StudyAction } from "../studies/StudyStrip";
import type { GeometryAnalysisBasicMetrics as Metrics } from "../geometry/analysisBridge";
import { displayValue as fmt } from "../geometry/viewerMeasurements";
import { ViewportOperationPanel } from "./GeometryViewportOperationPanel";
export function ViewerMeasurements({
  name,
  metrics,
  history,
  source,
  pinned,
  onPin,
  onUndo,
  onClose,
}: {
  name: string;
  metrics: Metrics;
  history: string[];
  source?: Metrics;
  pinned: boolean;
  onPin: () => void;
  onUndo?: () => void;
  onClose: () => void;
}) {
  const [inspected, inspect] = useState(false);
  const { area, volume, bounds, centerOfMass } = metrics;
  return (
    <ViewportOperationPanel title="Measure body" testId="geometry-viewer-measurements" onClose={onClose}>
      <strong>{name}</strong>
      <div className="geometry-viewport-operation-fields">
        <span>
          Surface area
          <br />
          <strong data-testid="geometry-body-area">{fmt(area)} u²</strong>
        </span>
        <span>
          Volume
          <br />
          <strong data-testid="geometry-body-volume">
            {volume === null ? "Unavailable" : fmt(volume) + " u³"}
          </strong>
        </span>
      </div>
      {volume === null && <span>{metrics.volumeReason}</span>}
      {bounds && (
        <span>World X × Y × Z · {bounds.max.map((v, i) => fmt(v - bounds.min[i])).join(" × ")} u</span>
      )}
      {centerOfMass && (
        <span>Mass center · ({[centerOfMass.x, centerOfMass.y, centerOfMass.z].map(fmt).join(", ")}) u</span>
      )}
      {onUndo && (
        <StudyAction
          index={inspected ? -1 : -2}
          action={inspected ? "Undo study" : "Inspect mathematics"}
          go={inspected ? onUndo : () => inspect(true)}
        />
      )}
      <details open={inspected} onToggle={(event) => inspect(event.currentTarget.open)}>
        <summary>Inspect mathematics</summary>
        {history.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        {source && (
          <>
            <p>
              Reflection across n · p = d sends p to p − 2(n · p − d)n for unit n. Reversing the triangle
              winding restores outward orientation.
            </p>
            <p data-testid="geometry-mirror-difference">
              Copy minus source · ΔA = {fmt(area - source.area)} u²{" "}
              {volume !== null && source.volume !== null && " · ΔV = " + fmt(volume - source.volume) + " u³"}
            </p>
          </>
        )}
        <p>
          Each triangle contributes ½ ‖(b − a) × (c − a)‖ to area. The signed volumes (a · (b × c))/6 sum to
          enclosed volume for a verified, consistently oriented boundary.
        </p>
      </details>
      <div className="geometry-viewport-operation-actions">
        <button type="button" onClick={onPin}>
          {pinned ? "Unpin dimensions" : "Pin dimensions"}
        </button>
        {onUndo && (
          <button type="button" onClick={onUndo}>
            Undo study
          </button>
        )}
      </div>
    </ViewportOperationPanel>
  );
}
