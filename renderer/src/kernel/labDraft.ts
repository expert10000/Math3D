import { useSyncExternalStore } from "react";
export type Destination="graph"|"algebra"|"surface";
type Draft={formula:string;jobId:string};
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
