import type { ConstructionNode, ProblemCheckDef } from "./problemGraph";

const checkKey = (check: ProblemCheckDef) => JSON.stringify(Object.fromEntries(Object.entries(check)
  .filter(([key]) => !["id", "label", "tolerance", "toleranceDeg"].includes(key)).sort(([a], [b]) => a.localeCompare(b))));

/** Script owns mathematical definitions; retain GUI metadata for matching identities. */
export const reconcileConstructionScript = (parsedNodes: ConstructionNode[], parsedChecks: ProblemCheckDef[], currentNodes: ConstructionNode[], currentChecks: ProblemCheckDef[]): { nodes: ConstructionNode[]; checks: ProblemCheckDef[] } => {
  const nodesById = new Map(currentNodes.map(node => [node.id, node]));
  const remaining = currentChecks.slice();
  return {
    nodes: parsedNodes.map(node => {
      const previous = nodesById.get(node.id);
      if (!previous || previous.type !== node.type) return node;
      return { ...node, ...(previous.label !== undefined ? { label: previous.label } : {}),
        ...(previous.style ? { style: { ...previous.style } } : {}), ...(previous.hidden !== undefined ? { hidden: previous.hidden } : {}) };
    }),
    checks: parsedChecks.map(check => {
      const index = remaining.findIndex(previous => checkKey(previous) === checkKey(check));
      if (index < 0) return check;
      const previous = remaining.splice(index, 1)[0];
      return { ...check, id: previous.id, label: previous.label,
        ...("tolerance" in previous ? { tolerance: previous.tolerance } : {}),
        ...("toleranceDeg" in previous ? { toleranceDeg: previous.toleranceDeg } : {}) } as ProblemCheckDef;
    }),
  };
};
