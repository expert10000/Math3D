import { useState } from "react";
import type { Math3DProject } from "@math3d/core";
import { loadProjectResources } from "../projects/projectResourceArchive";
import { verifySavedVolumeThresholdMeasurement } from "../projects/verifySavedVolumeThresholdMeasurement";

type Verification = Awaited<ReturnType<typeof verifySavedVolumeThresholdMeasurement>>;
type Status =
  | { kind: "idle" | "running" }
  | { kind: "complete"; result: Verification }
  | { kind: "refused"; reason: string };

const fieldLabels: Record<string, string> = {
  voxelCount: "Voxel count", componentCount: "Component count", physicalVolume: "Physical volume",
  surfaceContactArea: "Boundary area", centroid: "World centroid", positionUnits: "Position units", valueUnits: "Value units",
};

export function ProjectSavedVolumeMeasurementCheck({ project, resultId, historicalRevision }: {
  project: Math3DProject;
  resultId: string;
  historicalRevision?: number;
}) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const historical = historicalRevision !== undefined;
  const verify = async () => {
    setStatus({ kind: "running" });
    try {
      const result = await verifySavedVolumeThresholdMeasurement(project, resultId,
        snapshot => loadProjectResources(snapshot, { primaryOnly: true }), historical ? "historical" : "current");
      setStatus({ kind: "complete", result });
    } catch (error) {
      setStatus({ kind: "refused", reason: error instanceof Error ? error.message : String(error) });
    }
  };

  const result = status.kind === "complete" ? status.result : null;
  const scope = result ? (historical ? "recomputed-historical" : "recomputed") : status.kind === "refused" ? "unavailable" : "not-checked";
  return <div>
    <button type="button" data-testid="project-verify-volume-measurement" disabled={status.kind === "running"}
      onClick={() => void verify()}>{historical ? "Verify saved revision" : "Verify measurement"}</button>
    <p role="status" data-testid="project-result-verification" data-scope={scope} data-source-checksum={result?.sourceChecksum}>
      {status.kind === "idle" && (historical ? "Rerun the measurement from the retained Project history." :
        "Rerun the recorded threshold measurement from the verified Project source.")}
      {status.kind === "running" && "Checking source bytes and rerunning the measurement…"}
      {status.kind === "refused" && `Verification refused. ${status.reason}`}
      {result && (result.differences.length ? "The recomputed measurement differs from the saved result." : "The recomputed measurement matches the saved result.")}
      {result && (result.sourceChecksum === "matched" ? " The source checksum matches." : " No source checksum was recorded for this measurement.")}
    </p>
    {historical && result && <div data-testid="project-volume-historical-measurement">
      <strong>Recomputed historical revision {historicalRevision}</strong>
      <dl>
        <div><dt>Voxel count</dt><dd>{result.summary.voxelCount}</dd></div>
        <div><dt>Component count</dt><dd>{result.summary.componentCount}</dd></div>
        <div><dt>Physical volume</dt><dd>{result.summary.physicalVolume} {result.summary.positionUnits}³</dd></div>
        <div><dt>Boundary area</dt><dd>{result.summary.surfaceContactArea} {result.summary.positionUnits}²</dd></div>
        <div><dt>World centroid</dt><dd>{result.summary.centroid ?
          `(${result.summary.centroid.join(", ")}) ${result.summary.positionUnits}` : "Unavailable"}</dd></div>
      </dl>
    </div>}
    {!!result?.differences.length && <ul aria-label="Measurement differences" data-testid="project-volume-measurement-differences">
      {result.differences.map(({ field, recorded, recomputed }) => <li key={field}>
        {fieldLabels[field] ?? field} · recorded <code>{JSON.stringify(recorded) ?? "missing"}</code> · recomputed <code>{JSON.stringify(recomputed)}</code>
      </li>)}
    </ul>}
  </div>;
}
