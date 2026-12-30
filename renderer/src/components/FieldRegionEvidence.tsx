import { useEffect, useState } from "react";
import type { AnalysisResultEnvelope, Math3DProject, FieldRegionRecipe, ScientificProjectResourceReader } from "@math3d/core";
import type { NotebookReference } from "@math3d/workbook";
import { replayFieldRegion } from "../projects/fieldRegionWorkbook";
import { SCIENTIFIC_FIELD_REVERIFY_EVENT } from "../vectorfield3d/loadVerifiedVectorFieldTransfer";

export function FieldRegionEvidence({ project, reference, readResource }: {
  project?: Math3DProject | null; reference?: NotebookReference; readResource?: ScientificProjectResourceReader;
}) {
  const [state,set] = useState<{project:Math3DProject;reference:NotebookReference;result?:AnalysisResultEnvelope;error?:string}>();
  useEffect(()=>{
    if (!project || !reference) return;
    let epoch=0;
    const check=()=>{
      const run=++epoch;
      set(undefined);
      void replayFieldRegion(project,reference,undefined,readResource).then(result=>{
        if (run===epoch) set({project,reference,result});
      }).catch(e=>{ if (run===epoch) set({project,reference,error:String(e)}); });
    };
    check();
    window.addEventListener("focus",check);
    window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT,check);
    return ()=>{ epoch++; window.removeEventListener("focus",check);
      window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT,check); };
  },[project,reference,readResource]);
  if (!project || !reference || state?.project!==project || state.reference!==reference)
    return <p role="status">Region values withheld pending Project verification.</p>;
  const r=state.result;
  if (!r) return <p role="alert">Region values withheld · {state.error}</p>;
  const p=r.provenance.operation.parameters, recipe=p.recipe as unknown as FieldRegionRecipe;
  const s=r.summary, area=s.area as {area:number;integral:number;weightedMean:number};
  return <section aria-label="Verified field region evidence">
    <strong>Verified · {recipe.policy.metric} · {recipe.channel} · {recipe.alignment}</strong>
    <p>Plane {recipe.region.normalAxis} at {recipe.region.fixedCoordinate} · {JSON.stringify(recipe.region.bounds)}</p>
    <p>RMS {String(s.rms)} {String(s.unit)} · above {recipe.policy.threshold} · {String(s.exceed)}/{String(s.count)}</p>
    <p>Area {area.area} {String(s.areaUnit)} · weighted mean {area.weightedMean} · integral {area.integral} {String(s.unit)}·{String(s.areaUnit)}</p>
    <details><summary>Verified generations and recipe</summary>
      <pre>{JSON.stringify({a:r.provenance.source,b:p.secondSource,recipe},null,2)}</pre></details>
  </section>;
}
