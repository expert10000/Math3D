import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { ConstructionGraphResult } from "../geometry/problemGraph";

type Recovery = { canUndoDrag: boolean; canRestore: boolean; restoreLabel: string; undoDrag: () => void; restore: () => void };
type Selection = { ids: string[]; origin: "scene" | "script" | "check"; token: number };
type Link = {
  selection: Selection; select: (ids: string[], origin: Selection["origin"]) => void;
  graph: ConstructionGraphResult | null; setGraph: (graph: ConstructionGraphResult | null) => void;
  recovery: Recovery | null; setRecovery: (actions: Recovery | null) => void;
  runRevision: number; runSource: string | null; didRun: (source?: string) => void;
};
const noop = () => {};
const Context = createContext<Link>({ selection: { ids: [], origin: "script", token: 0 }, select: noop,
  graph: null, setGraph: noop, recovery: null, setRecovery: noop, runRevision: 0, runSource: null, didRun: noop });
export const useGeometryWorkspaceLink = () => useContext(Context);
export function GeometryWorkspaceLink({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<Selection>({ ids: [], origin: "script", token: 0 });
  const [graph, setGraph] = useState<ConstructionGraphResult | null>(null);
  const [recovery, updateRecovery] = useState<Recovery | null>(null);
  const [runRevision, setRunRevision] = useState(0);
  const [runSource, setRunSource] = useState<string | null>(null);
  const select = useCallback((ids: string[], origin: Selection["origin"]) => setSelection(previous =>
    origin === "script" && previous.origin === origin && previous.ids.join("\0") === ids.join("\0") ? previous : { ids, origin, token: previous.token + 1 }), []);
  const didRun = useCallback((source?: string) => { setRunSource(source ?? null); setRunRevision(value => value + 1); }, []);
  const setRecovery = useCallback((next: Recovery | null) => updateRecovery(previous =>
    previous?.canUndoDrag === next?.canUndoDrag && previous?.canRestore === next?.canRestore && previous?.restoreLabel === next?.restoreLabel &&
    previous?.undoDrag === next?.undoDrag && previous?.restore === next?.restore ? previous : next), []);
  const value = useMemo(() => ({ selection, select, graph, setGraph, recovery, setRecovery, runRevision, runSource, didRun }), [selection, select, graph, recovery, setRecovery, runRevision, runSource, didRun]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
