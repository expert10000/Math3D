export type WorkspaceDockId = "surfaces" | "mesh" | "volume" | "curves" | "graphs" | "topology" | "geometry" | "complex";

export type WorkspaceDockLayout = {
  left: number;
  right: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  viewerMaximized: boolean;
};

export const WORKSPACE_DOCKS_STORAGE_KEY = "math3d.ui.workspaceDocks.v1";
export const WORKSPACE_CUSTOM_DOCKS_STORAGE_KEY = "math3d.ui.customWorkspaceDocks.v1";
export const WORKSPACE_DOCK_MIN = 240;
export const WORKSPACE_DOCK_MAX = 640;

export const workspaceLayoutNames = {
  standard: "Standard",
  visualization: "Visualization",
  analysis: "Mathematical analysis",
  comparison: "Comparison",
  research: "Research",
  presentation: "Presentation",
  custom: "Custom",
} as const;
export type WorkspaceLayoutName = keyof typeof workspaceLayoutNames;

const recommendedWidths: Record<WorkspaceDockId, Pick<WorkspaceDockLayout, "left" | "right">> = {
  surfaces: { left: 320, right: 300 },
  mesh: { left: 300, right: 420 },
  volume: { left: 340, right: 380 },
  curves: { left: 360, right: 320 },
  graphs: { left: 320, right: 300 },
  topology: { left: 340, right: 360 },
  geometry: { left: 460, right: 340 },
  complex: { left: 420, right: 380 },
};

export const recommendedWorkspaceDockLayout = (id: WorkspaceDockId): WorkspaceDockLayout => ({
  ...recommendedWidths[id],
  leftCollapsed: false,
  rightCollapsed: false,
  viewerMaximized: false,
});

export function workspaceLayoutPreset(id: WorkspaceDockId, preset: Exclude<WorkspaceLayoutName, "custom">): WorkspaceDockLayout {
  const standard = recommendedWorkspaceDockLayout(id);
  switch (preset) {
    case "standard": return standard;
    case "visualization":
    case "presentation": return { ...standard, viewerMaximized: true };
    case "analysis": return { ...standard, right: Math.max(380, standard.right), leftCollapsed: true };
    case "comparison": return { ...standard, leftCollapsed: true, rightCollapsed: true };
    case "research": return { ...standard, left: 300, right: 440 };
  }
}

export function currentWorkspaceLayout(id: WorkspaceDockId, layout: WorkspaceDockLayout, presentation: boolean): WorkspaceLayoutName {
  if (presentation && layout.viewerMaximized) return "presentation";
  const names = ["standard", "visualization", "analysis", "comparison", "research"] as const;
  return names.find((name) => {
    const preset = workspaceLayoutPreset(id, name);
    return layout.left === preset.left && layout.right === preset.right && layout.leftCollapsed === preset.leftCollapsed &&
      layout.rightCollapsed === preset.rightCollapsed && layout.viewerMaximized === preset.viewerMaximized;
  }) ?? "custom";
}

export function resizeWorkspaceDock(width: number, min = WORKSPACE_DOCK_MIN, max = WORKSPACE_DOCK_MAX) {
  return Math.round(Math.max(min, Math.min(max, width)));
}

/** Fit the two desktop docks around a usable viewer without rewriting the saved preferences. */
export function fitWorkspaceDocks(layout: WorkspaceDockLayout, availableWidth: number): WorkspaceDockLayout {
  const left = layout.leftCollapsed || layout.viewerMaximized ? 0 : layout.left;
  const right = layout.rightCollapsed || layout.viewerMaximized ? 0 : layout.right;
  const minimum = Number(left > 0) * WORKSPACE_DOCK_MIN + Number(right > 0) * WORKSPACE_DOCK_MIN;
  const budget = Math.max(minimum, availableWidth - 360 - 16);
  if (left + right <= budget) return layout;
  const share = (budget - minimum) / (left + right - minimum);
  return {
    ...layout,
    left: left ? WORKSPACE_DOCK_MIN + Math.floor((left - WORKSPACE_DOCK_MIN) * share) : layout.left,
    right: right ? WORKSPACE_DOCK_MIN + Math.floor((right - WORKSPACE_DOCK_MIN) * share) : layout.right,
  };
}

export const normalizeWorkspaceDockLayout = (id: WorkspaceDockId, value: unknown): WorkspaceDockLayout => {
  const fallback = recommendedWorkspaceDockLayout(id);
  if (!value || typeof value !== "object") return fallback;
  const candidate = value as Partial<WorkspaceDockLayout>;
  return {
    left: typeof candidate.left === "number" && Number.isFinite(candidate.left) ? resizeWorkspaceDock(candidate.left) : fallback.left,
    right: typeof candidate.right === "number" && Number.isFinite(candidate.right) ? resizeWorkspaceDock(candidate.right) : fallback.right,
    leftCollapsed: candidate.leftCollapsed === true,
    rightCollapsed: candidate.rightCollapsed === true,
    viewerMaximized: candidate.viewerMaximized === true,
  };
};

export const parseWorkspaceDockLayouts = (value: string | null): Partial<Record<WorkspaceDockId, WorkspaceDockLayout>> => {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return {};
    return (Object.keys(recommendedWidths) as WorkspaceDockId[]).reduce<Partial<Record<WorkspaceDockId, WorkspaceDockLayout>>>(
      (layouts, id) => {
        const candidate = (parsed as Record<string, unknown>)[id];
        if (candidate && typeof candidate === "object") layouts[id] = normalizeWorkspaceDockLayout(id, candidate);
        return layouts;
      },
      {}
    );
  } catch {
    return {};
  }
};

export function readWorkspaceDockPreferences(key: string) {
  try { return parseWorkspaceDockLayouts(globalThis.localStorage.getItem(key)); }
  catch { return {}; }
}

export const MAX_WORKSPACE_LAYOUT_BYTES = 4096;
const WORKSPACE_LAYOUT_FORMAT = "math3d.workspace-layout";

export function writeWorkspaceLayout(workspace: WorkspaceDockId, layout: WorkspaceDockLayout, presentation: boolean) {
  return JSON.stringify({ format: WORKSPACE_LAYOUT_FORMAT, version: 1, workspace,
    preset: currentWorkspaceLayout(workspace, layout, presentation), layout }, null, 2);
}

export function readWorkspaceLayout(text: string, workspace: WorkspaceDockId): {
  preset: WorkspaceLayoutName; layout: WorkspaceDockLayout;
} {
  if (new TextEncoder().encode(text).byteLength > MAX_WORKSPACE_LAYOUT_BYTES)
    throw new TypeError("The workspace layout file exceeds its size limit.");
  const record = JSON.parse(text);
  if (record?.format !== WORKSPACE_LAYOUT_FORMAT || record.version !== 1 || record.workspace !== workspace)
    throw new TypeError("Choose a layout file for this workspace.");
  const layout = record.layout;
  const preset = record.preset;
  const width = (value: unknown) => typeof value === "number" && Number.isInteger(value) &&
    value >= WORKSPACE_DOCK_MIN && value <= WORKSPACE_DOCK_MAX;
  if (!layout || !width(layout.left) || !width(layout.right) ||
      typeof layout.leftCollapsed !== "boolean" || typeof layout.rightCollapsed !== "boolean" ||
      typeof layout.viewerMaximized !== "boolean" ||
      currentWorkspaceLayout(workspace, layout, preset === "presentation") !== preset)
    throw new TypeError("The workspace layout contains invalid settings.");
  return { preset, layout: normalizeWorkspaceDockLayout(workspace, layout) };
}
