import type {Graph2DFunctionDraft,Graph2DPiecewiseDraft,VectorField3DDocument} from "@math3d/core";
import { useSyncExternalStore } from "react";
export type Destination="graph"|"algebra"|"surface";
type Draft={review?:import("./graphReview").GraphReview;formula:string;jobId:string;pieces?:Graph2DPiecewiseDraft["pieces"];domain?:Graph2DFunctionDraft["domain"];field?:VectorField3DDocument};
const drafts:Partial<Record<Destination,Draft>>={};
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void) {
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
export function stageLabDraft(target:Destination,draft?:Draft) {
  drafts[target]=draft;
  listeners.forEach(fn=>fn());
}
export function useLabDraft(target:Destination) {
  return useSyncExternalStore(subscribe,()=>drafts[target],()=>undefined);
}
