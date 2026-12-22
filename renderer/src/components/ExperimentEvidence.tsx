import { useRef } from "react";
import { StudyProfile } from "./StudyProfile";
import type { Experiment } from "../kernel/experiment";
export function ExperimentEvidence({
  run,
  stale,
}: {
  run: Experiment;
  stale: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  function download() {
    const source = ref.current?.querySelector("svg");
    if (!source || stale) return;
    const doc = document.implementation.createHTMLDocument(
      "Math3D · experiment",
    );
    const charset = doc.createElement("meta");
    charset.setAttribute("charset", "utf-8");
    doc.head.append(charset);
    const title = doc.createElement("h1");
    title.textContent = run.command;
    const figure = source.cloneNode(true) as SVGSVGElement;
    figure.setAttribute("width", "100%");
    const description = doc.createElement("p");
    description.textContent =
      figure.getAttribute("aria-label") +
      " · " +
      run.summary +
      " · " +
      run.data.method +
      " · " +
      run.data.unit;
    const evidence = doc.createElement("pre");
    evidence.textContent = JSON.stringify(
      { schema: "math3d.experiment/1", engine: "native", ...run },
      null,
      2,
    );
    doc.body.append(title, figure, description, evidence);
    const url = URL.createObjectURL(
      new Blob(["<!doctype html>", doc.documentElement.outerHTML], {
        type: "text/html;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "math3d-" + run.data.kind + "-experiment.html";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return (
    <div ref={ref} className="experiment-notebook">
      <strong>
        {stale ? "Historical experiment · source changed" : "Native experiment"}
      </strong>
      <code>{run.command}</code>
      <StudyProfile data={run.data} />
      <small>
        {run.summary} · {run.data.method} · {run.source} · {run.hash}
      </small>
      {!stale && (
        <button type="button" onClick={download}>
          Export figure and evidence
        </button>
      )}
    </div>
  );
}
