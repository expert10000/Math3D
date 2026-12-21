import { useEffect, useRef, useState } from "react";
import type { Graph2DDocument, Graph2DAuthoringAction } from "@math3d/core";
import {
  GraphCalculation,
  type CalculationProps,
} from "../components/GraphCalculation";
import { graphGeneration } from "./graphProjection";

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
      <GraphCalculation
        initial="Plot[x^3-3*x+1,{x,-2,2}]"
        source={source}
        scope={scope}
        onReport={onReport}
      />
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
