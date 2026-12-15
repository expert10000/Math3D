import { ARCHITECTURE_PROJECTION, architectureEntriesForNode,
  type ArchitectureNodeId, type ScientificModule } from "@math3d/core";
export type ArchitectureSelection = Readonly<{
  node: ArchitectureNodeId; module?: ScientificModule; family?: string; capability?: string;
}>;
export const DEFAULT_ARCHITECTURE_SELECTION: ArchitectureSelection = {node:"mathematical-kernel"};
export const ARCHITECTURE_LINK_KEYS = ["m3dArchitecture","m3dArchDomain","m3dArchFamily","m3dArchCapability"] as const;
export type ArchitectureLocation = { selection: ArchitectureSelection; present: boolean; invalid: boolean };
export function validateArchitectureSelection(candidate: ArchitectureSelection): boolean {
  if (!ARCHITECTURE_PROJECTION.nodes.some(n=>n.id===candidate.node)) return false;
  const entries = architectureEntriesForNode(candidate.node);
  if (candidate.module && !entries.some(e=>e.module===candidate.module)) return false;
  if (candidate.family && (!candidate.module || !entries.some(e=>e.module===candidate.module&&e.category===candidate.family))) return false;
  if (candidate.capability && (!candidate.family || !entries.some(e=>e.id===candidate.capability &&
      e.module===candidate.module && e.category===candidate.family))) return false;
  return true;
}
export function readArchitectureLink(href: string): ArchitectureLocation {
  const params=new URL(href).searchParams;
  const present=ARCHITECTURE_LINK_KEYS.some(key=>params.has(key));
  const candidate: ArchitectureSelection = {node:(params.get(ARCHITECTURE_LINK_KEYS[0])??"") as ArchitectureNodeId,
    module:(params.get(ARCHITECTURE_LINK_KEYS[1])??undefined) as ScientificModule|undefined,
    family:params.get(ARCHITECTURE_LINK_KEYS[2])??undefined, capability:params.get(ARCHITECTURE_LINK_KEYS[3])??undefined};
  const invalid=present&&(!validateArchitectureSelection(candidate)||ARCHITECTURE_LINK_KEYS.some(key=>
    params.getAll(key).length>1 || (params.has(key)&&!params.get(key))));
  return {present,invalid,selection:present&&!invalid?candidate:DEFAULT_ARCHITECTURE_SELECTION};
}
export function architectureLink(href: string, selection: ArchitectureSelection|null): string {
  const url=new URL(href);
  for(const key of ARCHITECTURE_LINK_KEYS) url.searchParams.delete(key);
  if(selection&&validateArchitectureSelection(selection)) {
    url.searchParams.set(ARCHITECTURE_LINK_KEYS[0],selection.node);
    if(selection.module) url.searchParams.set(ARCHITECTURE_LINK_KEYS[1],selection.module);
    if(selection.family) url.searchParams.set(ARCHITECTURE_LINK_KEYS[2],selection.family);
    if(selection.capability) url.searchParams.set(ARCHITECTURE_LINK_KEYS[3],selection.capability);
  }
  return url.href;
}
export function architectureUp(s:ArchitectureSelection): ArchitectureSelection|null {
  if(s.capability) return {node:s.node,module:s.module,family:s.family};
  if(s.family) return {node:s.node,module:s.module};
  if(s.module) return {node:s.node};
  return null;
}
export type ArchitectureNavigation = Readonly<{ current: ArchitectureSelection; history: readonly ArchitectureSelection[] }>;
export function architectureNavigate(state:ArchitectureNavigation, selection:ArchitectureSelection):ArchitectureNavigation {
  if(!validateArchitectureSelection(selection)||JSON.stringify(state.current)===JSON.stringify(selection)) return state;
  return {current:selection,history:[...state.history.slice(-49),state.current]};
}
export function architectureBack(state:ArchitectureNavigation):ArchitectureNavigation {
  const current=state.history.at(-1);
  return current?{current,history:state.history.slice(0,-1)}:state;
}
export function matchingArchitectureEntries(selection: ArchitectureSelection, query:string) {
  const q=query.trim().toLowerCase();
  return architectureEntriesForNode(selection.node).filter(entry=>
    (!selection.module||entry.module===selection.module)&&(!selection.family||entry.category===selection.family)&&
    (!q||[entry.title,entry.id,entry.module,entry.category].some(v=>v.toLowerCase().includes(q))));
}
