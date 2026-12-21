import { projectLocus } from "./graphLocus";
import { GraphReceipts } from "./GraphReceipts";
import { graphPlot } from "../kernel/graphIntent";
import { useEffect, useRef, useState } from "react";
import type { Graph2DDocument, Graph2DAuthoringAction } from "@math3d/core";
import {
  GraphCalculation,
  type CalculationProps,
} from "../components/GraphCalculation";
import { graphGeneration, projectFunction } from "./graphProjection";

export function GraphComputeDialog({
  doc,
  close,
  scope,
  onReport,
  commit,
}: {
  doc: Graph2DDocument;
  close: () => void;
  scope: CalculationProps["scope"];
  onReport: CalculationProps["onReport"];
  commit?: (a: Graph2DAuthoringAction) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, warn] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const source = graphGeneration(doc);
  const selected = doc.source.objects.find(
    (o) => o.id === doc.selection.objectId,
  );
  const fn = selected?.kind === "explicit-cartesian" ? selected : null;
  const closed = fn && fn.domain.includeMin && fn.domain.includeMax;
  const initial = closed
    ? graphPlot(
        commandBody(fn.expression.source),
        String(fn.domain.min),
        String(fn.domain.max),
      )
    : "Plot[x^3-3*x+1,{x,-2,2}]";
  function add(action: () => Graph2DAuthoringAction) {
    if (!commit) return;
    try {
      commit(action());
      close();
    } catch (e) {
      warn((e as Error).message);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Scientific computation"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      style={{
        width: "min(45rem,93vw)",
        maxHeight: "86vh",
        overflow: "auto",
        borderRadius: "12px",
        border: "1px solid #8396aa",
        padding: "1.2rem",
      }}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h3>Scientific computation</h3>
        <button type="button" onClick={close}>
          Close computation
        </button>
      </header>
      <p>
        {closed
          ? "From " + fn.label + " · " + fn.id
          : "Example · select a closed-domain explicit function to load its formula."}{" "}
        Review the command before adding an editable copy.
      </p>
      <GraphCalculation
        initial={initial}
        key={JSON.stringify(source)}
        onPlot={
          commit
            ? (input) =>
                add(() => ({
                  type: "create",
                  draft: { ...input.draft, label: "Plot" },
                }))
            : undefined
        }
        plotLabel="Add editable plot"
        source={source}
        scope={scope}
        onReport={onReport}
        extra={(report, accept) => (
          <GraphReceipts report={report} accept={accept} />
        )}
        actions={
          commit
            ? (report, row) => (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      add(() => projectFunction(report, row, source))
                    }
                  >
                    Add editable{" "}
                    {report.intent.request.method === "integrate"
                      ? "primitive"
                      : report.intent.request.method === "factor"
                        ? "product"
                        : "derivative"}
                  </button>
                  {report.intent.request.method === "factor" && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          add(() => projectLocus(report, row, source))
                        }
                      >
                        Add zero locus
                      </button>
                      <small>
                        Exact factors · numerical contour in y ∈ [−10, 10].
                        Rational linear roots in the x domain are recorded with
                        the command.
                      </small>
                    </>
                  )}
                </>
              )
            : undefined
        }
      />
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}

// Convert the editor's unary call delimiters only. Plot still owns parsing.
function commandBody(text: string) {
  const ends: string[] = [];
  return text.replace(
    /\b(sin|cos|exp|tan|sqrt|abs|ln)\s*\(|[()]/g,
    (t, name) => {
      if (t === ")") return ends.pop() ?? t;
      if (t === "(") {
        ends.push(")");
        return t;
      }
      ends.push("]");
      return (
        (name === "ln" ? "Log" : name[0].toUpperCase() + name.slice(1)) + "["
      );
    },
  );
}
