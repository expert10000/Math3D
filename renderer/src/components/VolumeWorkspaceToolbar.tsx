import type { VolumeObject } from "../volume/contracts";
import "./volumeWorkspace.css";

type Props = {
  volume: VolumeObject;
  layout: "quad" | "slices" | "3d" | "xy" | "xz" | "yz";
  focused: boolean;
  onLayoutChange: (layout: "quad" | "slices" | "3d") => void;
  onResetCrosshair: () => void;
  onOpenInspector: (view: "analysis" | "reports") => void;
};

export function VolumeWorkspaceToolbar({ volume, layout, focused, onLayoutChange, onResetCrosshair, onOpenInspector }: Props) {
  return <header className="volume-workspace-toolbar" data-testid="volume-view-switcher" aria-label="Volume view layout">
    <div className="volume-workspace-identity">
      <svg viewBox="0 0 40 44" fill="none" aria-hidden="true"><path d="m20 2 17 10v20L20 42 3 32V12L20 2Zm0 20L3 12m17 10 17-10M20 22v20M3 22l17 10 17-10" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></svg>
      <div><span className="volume-workspace-eyebrow">VOLUME / FIELD WORKSPACE</span><h2>{volume.identity.label.replace(/^Volume:\s*/i, "")}</h2>
        <p><span className="volume-workspace-status" data-status={volume.state}>{volume.state}</span><span>r{volume.identity.volumeRevision} · grid {volume.identity.sampledGridRevision}</span></p>
      </div>
    </div>
    <dl className="volume-workspace-facts"><div><dt>Sampling grid</dt><dd>{volume.spatial.dimensions.join(" × ")}</dd></div>
      <div><dt>Samples</dt><dd>{volume.spatial.sampleCount.toLocaleString()}</dd></div></dl>
    <div className="volume-workspace-controls">
      <div className="volume-workspace-layouts" role="group" aria-label="Volume layouts">
        {(["quad", "slices", "3d"] as const).map(value => <button key={value} type="button" aria-pressed={layout === value && !focused}
          onClick={() => onLayoutChange(value)}><span className={`volume-layout-icon volume-layout-icon-${value}`} aria-hidden="true" />{value === "quad" ? "Quad" : value === "slices" ? "Slices" : "3D"}</button>)}
      </div>
      <div className="volume-workspace-actions"><button type="button" onClick={onResetCrosshair}>Center</button>
        <button type="button" onClick={() => onOpenInspector("analysis")}>Analyze</button>
        <button type="button" className="volume-workspace-reports-action" data-testid="volume-workspace-open-reports" onClick={() => onOpenInspector("reports")}>Reports <span aria-hidden="true">↗</span></button>
      </div>
    </div>
  </header>;
}
