import { useMemo, useState } from "react";
import { meshGeometryFrame, solidOperations, type SolidOperation } from "@math3d/core";
import {
  booleanCsv,
  booleanRows,
  cutters,
  outputChecksum,
  saveBooleanStudy,
  type BooleanStudy,
  type Cutter,
} from "../graph2d/booleanStudy";
import WorkerFactory from "../workers/booleanStudyWorker.ts?worker&inline";
import { publishStudy, useStudy, type StudyProps } from "./SolidStudyPanel";
import { GeometrySpatialPair } from "./GeometrySpatialPair";
import { planeDownload } from "../graph2d/PlaneActions";

export function BooleanStudyPanel({ source, locked, commit }: StudyProps) {
  const { study, set, busy, reset, stop, start, message, tell, attempt } = useStudy<BooleanStudy>(source);
  const [operation, choose] = useState<SolidOperation>("union"),
    [budget, change] = useState(100000);
  const [cutter, pick] = useState<Cutter>(cutters[0]),
    [other, upload] = useState<File>();
  const [archive, restored] = useState(false);
  const r = study?.report,
    face = study?.face ?? -1,
    origin = r?.sources[face];
  const preview = useMemo(
    () =>
      r?.mesh
        ? { frame: meshGeometryFrame(r.mesh), faceCount: r.sources.length, meshChecksum: outputChecksum(r)! }
        : null,
    [r],
  );
  function invalidate() {
    reset();
    restored(false);
  }
  function run(file?: File) {
    start(
      () => new WorkerFactory(),
      { mesh: source, other, cutter, file, locked, operation, budget },
      (v) => {
        restored(!!file);
        change(v.report.budget);
        choose(v.report.operation);
        tell(file ? "Recomputed archived operands" : "Computed current operands");
      },
    );
  }
  return (
    <details>
      <summary>Mesh Boolean operations</summary>
      <section aria-label="Boolean mesh study">
        <p>
          A is the selected mesh. Choose B in the same local coordinates. Operations act on material interiors
          and keep at most 512 input triangles per operand.
        </p>
        <label>
          Operand B{" "}
          <select
            disabled={busy}
            value={other ? "file" : cutter}
            onChange={(e) => {
              invalidate();
              upload(undefined);
              pick(e.target.value as Cutter);
            }}
          >
            {cutters.map((c) => (
              <option key={c}>{c}</option>
            ))}
            {other && <option value="file">{other.name}</option>}
          </select>
        </label>
        <label>
          Import operand B{" "}
          <input
            disabled={busy}
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                invalidate();
                upload(f);
              }
              e.target.value = "";
            }}
          />
        </label>
        <label>
          Boolean operation{" "}
          <select
            disabled={busy}
            value={operation}
            onChange={(e) => {
              invalidate();
              choose(e.target.value as SolidOperation);
            }}
          >
            {solidOperations.map((x, i) => (
              <option key={x} value={x}>
                {["Union", "Intersection", "Difference · A − B"][i]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Boolean pair budget{" "}
          <select
            disabled={busy}
            value={budget}
            onChange={(e) => {
              invalidate();
              change(+e.target.value);
            }}
          >
            {[1, 10000, 100000, 500000].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button type="button" disabled={busy} onClick={() => run()}>
          Run Boolean operation
        </button>
        {busy && (
          <button type="button" onClick={stop}>
            Cancel Boolean operation
          </button>
        )}
        <label>
          Reopen Boolean study{" "}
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
        {r && study && (
          <>
            {archive && <p>Archived pair shown below. Running again uses the current A and B controls.</p>}
            <p data-testid="boolean-result">
              <strong>
                {r.operation} · {r.status}
              </strong>{" "}
              · {r.volume === null ? "Volume withheld" : r.volume + " u³"} · {r.reason}
            </p>
            <table aria-label="Boolean volumes">
              <thead>
                <tr>
                  <th>Mesh</th>
                  <th>Source</th>
                  <th>Faces</th>
                  <th>Volume (u³)</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ...r.inputs,
                  {
                    checksum: preview?.meshChecksum ?? "",
                    faces: r.sources.length,
                    volume: r.volume,
                    status: r.status,
                  },
                ].map((x, i) => (
                  <tr key={i}>
                    <th>{["A", "B", "Result"][i]}</th>
                    <td>
                      {x.checksum.slice(-8)} {x.status}
                    </td>
                    <td>{x.faces}</td>
                    <td>
                      {x.volume ?? "—"}
                      {x.volume !== null && (
                        <meter
                          min={0}
                          max={Math.max(...r.inputs.map((t) => t.volume ?? 0), r.volume ?? 0)}
                          value={x.volume}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <small>
              {r.work.splits} splits · {r.work.classifications} classifications · {r.work.edgeTests} edge
              checks. Rational clipping, binary64 output.
            </small>
            {origin && r.mesh && preview && (
              <>
                <label>
                  Output face{" "}
                  <select value={face} onChange={(e) => set({ ...study, face: +e.target.value })}>
                    {r.sources.map((v, i) => (
                      <option key={i} value={i}>
                        {i} ← {v.operand} / {v.face}
                      </option>
                    ))}
                  </select>
                </label>
                <p data-testid="face-lineage">
                  Output {face} came from {origin.operand} face {origin.face}
                </p>
                <GeometrySpatialPair mesh={r.mesh} faces={[face]} report={preview} />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => planeDownload("boolean-mesh.json", JSON.stringify(r.mesh))}
                >
                  Download indexed result
                </button>
              </>
            )}
            {commit && (
              <button
                type="button"
                disabled={busy || r.status === "withheld"}
                onClick={() =>
                  attempt(() => {
                    publishStudy(
                      commit,
                      r.operation +
                        " · volume of A, B, result · " +
                        r.inputs.map((i) => i.checksum.slice(-6)).join("/"),
                      booleanRows(r),
                    );
                    tell("Boolean volumes added to Graph");
                  })
                }
              >
                Plot Boolean volumes in Graph
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => planeDownload("boolean.csv", booleanCsv(r), "text/csv")}
            >
              Download Boolean CSV
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => attempt(() => planeDownload("boolean-study.json", saveBooleanStudy(study)))}
            >
              Save Boolean study
            </button>
          </>
        )}
      </section>
    </details>
  );
}
