import type { ScientificPick } from "../journeys/liveSelection";

type Module = "geometry" | "mesh" | "curves" | "graph" | "surface" | "field" | "complex" | "rh";
type Group = "Viewer" | "Selection" | "Camera" | "Layers" | "Measure" | "Analysis" | "Comparison" | "Export" | "Quality";
export type WorkspaceAction = {
  id: string;
  group: Group;
  label: string;
  description: string;
  run: () => void;
  pressed?: boolean;
};

/** Capabilities are owned by the active module. Shared UI invokes declared actions only. */
export interface ProfessionalWorkspaceAdapter {
  module: Module;
  actions: readonly WorkspaceAction[];
  panes?: Readonly<{ current: "single" | "split" | "quad"; select: (layout: "single" | "split" | "quad") => void }>;
  selection?: Readonly<{ sourceGeneration: string; accepts: (pick: ScientificPick) => boolean;
    apply: (sourceGeneration: string, pick: ScientificPick) => boolean }>;
}

export function WorkspaceActionStrip({ adapter }: { adapter: ProfessionalWorkspaceAdapter }) {
  const groups = new Map<Group, WorkspaceAction[]>();
  for (const action of adapter.actions) {
    const actions = groups.get(action.group);
    if (actions) actions.push(action);
    else groups.set(action.group, [action]);
  }
  return <div role="group" aria-label="Contextual workspace actions" className="professional-action-strip" data-module={adapter.module}>
    {Array.from(groups, ([group, actions]) => <div key={group} role="group" aria-label={group}>
      {actions.map(action => <button key={action.id} type="button" aria-label={action.description}
        title={action.description} aria-pressed={action.pressed} onClick={action.run}>{action.label}</button>)}
    </div>)}
    {adapter.panes && <label>Viewer panes <select aria-label="Layout" value={adapter.panes.current}
      onChange={(event) => {
        const layout = event.target.value;
        if (layout === "single" || layout === "split" || layout === "quad") adapter.panes?.select(layout);
      }}>
      <option value="single">Single</option><option value="split">Split</option><option value="quad">Quad</option>
    </select></label>}
  </div>;
}
