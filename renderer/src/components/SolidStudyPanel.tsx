import { useEffect, useRef, useState } from "react";
import { graph2DPointDomain, type Graph2DAuthoringAction, type SliceMesh } from "@math3d/core";
import { planeDownload } from "../graph2d/PlaneActions";
import { pointTableStore } from "../graph2d/pointTableStore";
import { saveSolidStudy, shellCsv, shellRows, type SolidStudy } from "../graph2d/solidStudy";
import WorkerFactory from "../workers/solidStudyWorker.ts?worker&inline";
export type StudyProps = {
  source: SliceMesh;
  locked: boolean;
  commit?: (action: Graph2DAuthoringAction) => void;
};
export function useStudy<T>(source: SliceMesh) {
  const [study, set] = useState<T>(),
    [busy, working] = useState(false),
    [message, tell] = useState("");
  const current = useRef<Worker | null>(null);
  function stop() {
    current.current?.terminate();
    current.current = null;
    working(false);
  }
  function reset() {
    stop();
    set(undefined);
    tell("");
  }
  useEffect(() => {
    reset();
    return () => {
      current.current?.terminate();
      current.current = null;
    };
  }, [source.positions, source.indices]);
  function attempt(action: () => void) {
    try {
      action();
    } catch (e) {
      tell((e as Error).message);
    }
  }
  function start(create: () => Worker, data: object, accept: (value: T) => void) {
    stop();
    tell("");
    attempt(() => {
      const w = create();
      current.current = w;
      working(true);
      w.onmessage = ({ data }) => {
        if (current.current !== w) return;
        stop();
        if (data.error) tell(data.error);
        else {
          set(data.study);
          accept(data.study);
        }
      };
      w.onerror = () => {
        if (current.current === w) {
          stop();
          tell("Study worker failed");
        }
      };
      try {
        w.postMessage(data);
      } catch (e) {
        stop();
        throw e;
      }
    });
  }
  return { study, set, busy, reset, stop, start, message, tell, attempt };
}
export function publishStudy(
  commit: NonNullable<StudyProps["commit"]>,
  label: string,
  rows: { x: number; y: number; id: string }[],
) {
  commit({
    type: "create-point-series",
    draft: {
      label,
      table: pointTableStore.publish(rows),
      mode: "points",
      domain: graph2DPointDomain(rows),
      style: { visible: true, color: "#0d9488", lineWidth: 2, lineStyle: "solid" },
    },
  });
}
export function SolidStudyPanel({ source, locked, commit }: StudyProps) {
  const { study, set, busy, reset, stop, start, message, tell, attempt } = useStudy<SolidStudy>(source);
  const [budget, change] = useState(100000);
  const r = study?.report,
    s = r?.shells[study!.selected];
  const run = (file?: File) =>
    start(
      () => new WorkerFactory(),
      { mesh: source, budget, locked, file },
      (v) => {
        change(v.report.budget);
        tell(file ? "Recomputed archive. Check again to use the current mesh." : "Checked current mesh");
      },
    );
  const scale = Math.max(0, ...(r?.shells.map((row) => Math.abs(row.signedVolume ?? 0)) ?? [])) || 1;
  return (
    <details>
      <summary>Solid validity and shell volumes</summary>
      <section aria-label="Exact solid study">
        <p>Check the supplied binary64 coordinates. Outer shells must face outward and cavities inward.</p>
        <label>
          Solid pair budget{" "}
          <select
            disabled={busy}
            value={budget}
            onChange={(e) => {
              reset();
              change(+e.target.value);
            }}
          >
            {[1, 10000, 100000, 500000].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button type="button" disabled={busy} onClick={() => run()}>
          Check solid validity
        </button>
        {busy && (
          <button type="button" onClick={stop}>
            Cancel solid check
          </button>
        )}
        <label>
          Reopen solid study{" "}
          <input
            type="file"
            accept=".json"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) run(f);
              e.target.value = "";
            }}
          />
        </label>
        <p role="status">{message}</p>
        {study && r && s && (
          <>
            <p data-testid="solid-result">
              <strong>{r.status}</strong> · Material volume{" "}
              {r.volume === null ? "withheld" : r.volume + " u³"} · source {r.meshChecksum.slice(-12)}
            </p>
            <details>
              <summary>Exact arithmetic and search coverage</summary>
              <p>
                {r.signTests} signs · {r.search.visitedNodes} BVH visits · {r.search.unvisitedPairs} unvisited
                pairs · {r.probeTests} ray tests
              </p>
              {r.exactVolume && (
                <p style={{ overflowWrap: "anywhere" }}>
                  {r.exactVolume.numerator} × 2^{r.exactVolume.exponent} / 6 u³
                </p>
              )}
            </details>
            {r.findings.length > 0 && (
              <details open>
                <summary>
                  {r.invalid} invalid · {r.uncertain} unresolved (first 100)
                </summary>
                <ul>
                  {r.findings.map((f, i) => (
                    <li key={i}>
                      {f.reason} · face {f.faceA}
                      {f.faceB !== null ? " / " + f.faceB : ""}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <label>
              Selected shell{" "}
              <select value={s.id} onChange={(e) => set({ ...study, selected: +e.target.value })}>
                {r.shells.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.id} · {x.role}
                  </option>
                ))}
              </select>
            </label>
            <p data-testid="shell-detail">
              Shell {s.id} · {s.role} · depth {s.depth ?? "unknown"} · parent {s.parent ?? "—"} · genus{" "}
              {s.genus ?? "—"} · first face {s.firstFace} · V/E/F {s.vertices}/{s.edges}/{s.faces}
            </p>
            <div role="group" aria-label="Signed shell volumes" style={{ maxHeight: 240, overflow: "auto" }}>
              {r.shells.slice(0, 100).map((row) => (
                <button
                  key={row.id}
                  type="button"
                  style={{ display: "block", width: "100%", textAlign: "left" }}
                  aria-pressed={s.id === row.id}
                  onClick={() => set({ ...study, selected: row.id })}
                >
                  Shell {row.id}{" "}
                  <svg width="126" height="14" aria-hidden="true">
                    <path d="M63 0v14" stroke="currentColor" />
                    <rect
                      x={63 + Math.min(0, ((row.signedVolume ?? 0) / scale) * 62)}
                      y="2"
                      width={(Math.abs(row.signedVolume ?? 0) / scale) * 62}
                      height="10"
                      fill={(row.signedVolume ?? 0) < 0 ? "#c2410c" : "#0d9488"}
                    />
                  </svg>{" "}
                  {row.signedVolume ?? "—"} u³
                </button>
              ))}
            </div>
            {r.shells.length > 100 && <p>First 100 shells plotted. Use the selector for all shells.</p>}
            {commit && (
              <button
                type="button"
                disabled={busy || r.status !== "valid"}
                onClick={() =>
                  attempt(() => {
                    publishStudy(commit, "Signed shell volume · " + r.meshChecksum.slice(-8), shellRows(r));
                    tell("Shell volumes added to Graph");
                  })
                }
              >
                Plot shell volumes in Graph
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => planeDownload("shells.csv", shellCsv(r), "text/csv")}
            >
              Download shell CSV
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => attempt(() => planeDownload("solid-study.json", saveSolidStudy(study)))}
            >
              Save solid study
            </button>
          </>
        )}
      </section>
    </details>
  );
}
