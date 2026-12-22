import { stageLabDraft } from "../kernel/labDraft";
import { PlaneCurveEvidence } from "./PlaneCurveEvidencePanel";
import { PlanarLab } from "./PlanarLab";
import { radialIsosurface } from "./radialIsosurface";
import { useContext, useEffect, useRef, useState } from "react";
import {
  type Graph2DDocument,
  type Graph2DAuthoringAction,
  type Graph2DAnyPromotion,
  type Graph2DRevolveOptions,
} from "@math3d/core";
import { ExperimentNotebook } from "../components/ExperimentNotebook";
import { StudyMeshContext } from "../mesh/StudyMeshContext";
import type { Experiment } from "../kernel/experiment";
import {
  matchingProfile,
  promoteExperiment,
  revolution,
} from "./experimentLinks";
import { studyDraft, sourceKey } from "./experimentProjection";
import { profilePair } from "./experimentProfiles";
import { pointTableStore } from "./pointTableStore";
import { meridianMesh } from "./experimentMesh";

export function ExperimentDialog({
  doc,
  commit,
  promote,
  save,
  close,
  onResult,
  initial,
}: {
  doc: Graph2DDocument;
  commit?: (a: Graph2DAuthoringAction) => void;
  promote?: (target: Graph2DAnyPromotion) => void;
  save?: (id: string, options: Graph2DRevolveOptions) => Promise<string>;
  close: () => void;
  onResult: (r: Experiment) => void;
  initial?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const openMesh = useContext(StudyMeshContext);
  const [note, tell] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function perform(fn: () => void | Promise<string>) {
    if (busy) return;
    setBusy(true);
    tell("");
    try {
      const message = await fn();
      if (message) tell(message);
    } catch (e) {
      tell((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function actions(run: Experiment) {
    const data = run.data;
    const selected = matchingProfile(doc, run);
    return (
      <>
        <div className="exp-actions">
          {commit && (
            <button
              type="button"
              onClick={() =>
                void perform(() => {
                  commit(studyDraft(doc, run));
                  tell(
                    "Created a copy. Run again on this Graph revision to link it.",
                  );
                })
              }
            >
              Add{" "}
              {data.kind === "ring"
                ? "ring profile"
                : data.kind === "rotation"
                  ? "streamline"
                  : "implicit cubic"}
            </button>
          )}
          {commit && data.kind !== "cubic" && (
            <button
              type="button"
              onClick={() =>
                void perform(() => {
                  commit(profilePair(doc, run, pointTableStore));
                  tell("Two series added. Undo removes the pair.");
                })
              }
            >
              Add comparison to Graph
            </button>
          )}
          {selected &&
            promote &&
            (["curve", "geometry", "surface"] as const).map((target) =>
              target === "surface" && data.kind !== "ring" ? null : (
                <button
                  type="button"
                  key={target}
                  onClick={() =>
                    void perform(() => {
                      promote(promoteExperiment(doc, run, target));
                      close();
                    })
                  }
                >
                  Open {target}
                </button>
              ),
            )}
          {selected && save && data.kind === "ring" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void perform(() => save(selected, revolution))}
            >
              Save linked revolution project
            </button>
          )}
          {data.kind === "ring" && openMesh && (
            <button
              type="button"
              onClick={() =>
                void perform(() => {
                  openMesh(meridianMesh(data));
                  close();
                })
              }
            >
              Open measured mesh
            </button>
          )}
        </div>
        {data.kind === "cubic" && (
          <div>
            <p>
              Real locus · y² = x³ + ({data.a})x + ({data.b}). The implicit
              graph is clipped to its viewport.
            </p>
            <button
              type="button"
              onClick={() => {
                stageLabDraft("algebra", {
                  formula: "x^3+(" + data.a + ")*x+(" + data.b + ")",
                  jobId: run.hash,
                });
                tell(
                  "Right-hand side staged. Choose Load Kernel Lab expression in Algebra.",
                );
              }}
            >
              Stage polynomial for Algebra
            </button>
            <details>
              <summary>
                Inspect implicit equation and optional Sage evidence
              </summary>
              <PlaneCurveEvidence
                key={run.hash}
                equation={"y^2-(x^3+(" + data.a + ")*x+(" + data.b + "))"}
                revision={run.hash}
              />
            </details>
          </div>
        )}
        {data.kind === "rotation" && (
          <div>
            {data.r <= 2 ? (
              <details className="gux-lab">
                <summary>Explore XY field and streamline</summary>
                <p>
                  Seeded at ({data.r}, 0). This editable, unitless view follows
                  the field forward. Reversing the integration direction leaves
                  the field unchanged.
                </p>
                <PlanarLab
                  key={run.hash}
                  initialSeed={[data.r, 0]}
                  scope={"rotation." + run.hash}
                  commit={commit}
                />
              </details>
            ) : (
              <p>Use a radius up to 2 for the planar field view.</p>
            )}
            <p>
              Separate scalar example · speed of (x,y,z) at 1 m/s. The
              rotational field has cylindrical speed levels.
            </p>
            {openMesh ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void perform(() => {
                    const promoted = radialIsosurface();
                    openMesh(promoted.adapter.mesh());
                    close();
                  })
                }
              >
                Open verified sphere mesh
              </button>
            ) : (
              <small>Mesh requires the full workspace.</small>
            )}
          </div>
        )}
        {data.kind === "ring" && (
          <small>
            Revolve around Y. Select the matching Graph profile and rerun before
            creating linked targets. Project Mesh uses its own sampling.
          </small>
        )}
      </>
    );
  }
  return (
    <dialog
      className="journey-dialog"
      ref={ref}
      aria-label="Graph experiments"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <button type="button" onClick={close}>
        Close experiments
      </button>
      {note && <p role="status">{note}</p>}
      <ExperimentNotebook
        initial={initial}
        source={sourceKey(doc)}
        actions={actions}
        onResult={(run) => {
          tell("");
          onResult(run);
        }}
      />
    </dialog>
  );
}
