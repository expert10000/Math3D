import { useState } from "react";
import { MAX_WORKSPACE_LAYOUT_BYTES, readWorkspaceLayout, writeWorkspaceLayout,
  type WorkspaceDockId, type WorkspaceDockLayout } from "../workspaceDocks";

type Props = {
  workspace: WorkspaceDockId;
  layout: WorkspaceDockLayout;
  presentation: boolean;
  onImport: (settings: ReturnType<typeof readWorkspaceLayout>) => void;
};

export function WorkspaceLayoutTransfer({ workspace, layout, presentation, onImport }: Props) {
  const [message, setMessage] = useState("");
  const exportLayout = () => {
    const url = URL.createObjectURL(new Blob([writeWorkspaceLayout(workspace, layout, presentation)],
      { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `math3d-${workspace}-layout.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <details>
    <summary>Portable workspace layout</summary>
    <button type="button" onClick={exportLayout}>Export layout</button>
    <label>Import layout <input type="file" accept=".json,application/json" onChange={async event => {
      const input = event.currentTarget;
      const file = input.files?.[0];
      input.value = "";
      if (!file) return;
      try {
        if (file.size > MAX_WORKSPACE_LAYOUT_BYTES) throw new TypeError("The workspace layout file exceeds its size limit.");
        const settings = readWorkspaceLayout(await file.text(), workspace);
        if (!input.isConnected) return;
        onImport(settings);
        setMessage("Workspace layout restored.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "The workspace layout file could not be read.");
      }
    }} /></label>
    {message && <p role="status">{message}</p>}
  </details>;
}
