import { StudyMeshContext } from "../mesh/StudyMeshContext";
import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NativeCommandCell } from "./NativeCommandCell";
import type { Workspace } from "./CommandWorkspace";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import { boxProgram } from "../geometry/scripting/boxProgram";
import type { GeometryObject } from "../geometry/proceduralObjects";
import { validSceneId } from "@math3d/core";

export type BarRequest = { source: string; origin: "typed" | "inspector" | "migration"; message?: string };
export function BoxCommands({
  box,
  selected,
  open,
}: {
  box: GeometryObject;
  selected: boolean;
  open: (request: BarRequest) => void;
}) {
  if (box.type !== "box" || !validSceneId(box.id)) return null;
  const { add, edit } = boxProgram(box, selected);
  return (
    <div className="native-examples">
      <button
        type="button"
        onClick={async () => {
          let message = "Copy the command from the editor.";
          try {
            await navigator.clipboard.writeText(add);
            message = "Copied to the clipboard.";
          } catch {
            /* The focused text remains available for manual copy. */
          }
          open({
            source: add,
            origin: "inspector",
            message:
              message +
              " Use in a scene with a free ID. Includes position, dimensions, color, opacity and visibility. Rotation, scale, labels and subdivisions are omitted.",
          });
        }}
      >
        Copy as commands
      </button>
      <button
        type="button"
        onClick={() =>
          open({
            source: edit,
            origin: "inspector",
            message: "Edit dimensions, color, opacity or visibility. Run to review the changes.",
          })
        }
      >
        Edit as commands
      </button>
    </div>
  );
}

export function CommandBar({
  request,
  onOpen,
  close,
  geometry,
  workspace,
}: {
  request: BarRequest;
  onOpen?: import("./SurfaceCommandView").OpenCommandSurface;
  close: () => void;
  geometry?: SceneOwner;
  workspace: Workspace;
}) {
  const openMesh = useContext(StudyMeshContext);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const editor = dialog.querySelector("textarea");
    editor?.focus();
    if (request.origin === "inspector") editor?.select();
    return () => dialog.close();
  }, [request]);
  return createPortal(
    <dialog
      className="math-command-bar"
      ref={ref}
      aria-label="Math3D command bar"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
    >
      <header>
        <strong>
          Command bar · {request.origin === "inspector" ? "Geometry inspector" : "Shared session"}
        </strong>
        <button type="button" onClick={close}>
          Close
        </button>
      </header>
      <p>Ctrl + Enter runs or previews. Ctrl + Shift + Enter applies a reviewed edit. Escape closes.</p>
      {request.message && <p>{request.message}</p>}
      <StudyMeshContext.Provider value={openMesh ? mesh => { openMesh(mesh); close(); } : null}>
      <NativeCommandCell
        compact="Command bar"
        onOpen={onOpen ? (...args)=>{onOpen(...args);close();}:undefined}
        initial={request.source}
        origin={request.origin}
        geometry={geometry}
        workspace={workspace}
      />
      </StudyMeshContext.Provider>
    </dialog>,
    document.body,
  );
}

export function NotebookPrograms({ workspace, geometry, seed }: {
  workspace: Workspace; geometry?: SceneOwner; seed?: { source: string; id: number; returnToStudy: () => void };
}) {
  const [count, setCount] = useState(1);
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (seed && details.current) details.current.open = true;
  }, [seed]);
  return (
    <details ref={details}>
      <summary>Session command cells</summary>
      {seed && <>
        <NativeCommandCell key={seed.id} compact="RH Laboratory command" initial={seed.source} workspace={workspace} origin="notebook" />
        <button type="button" onClick={seed.returnToStudy}>Return to RH Laboratory</button>
      </>}
      {Array.from({ length: count }, (_, i) => (
        <NativeCommandCell
          key={i}
          compact={"Notebook command " + (i + 1)}
          initial=""
          workspace={workspace}
          geometry={geometry}
          origin="notebook"
        />
      ))}
      <button type="button" disabled={count >= 12} onClick={() => setCount((n) => n + 1)}>
        Add command cell
      </button>
    </details>
  );
}
