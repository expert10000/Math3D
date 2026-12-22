import { ComparisonReplay, TorusComparison } from "./TorusComparison";
import { useState } from "react";
import { commandRegistry, sweepCSV, type TorusSweep } from "@math3d/core";

const families = [
  ["Spectrum", "Eigensystem"],
  ["Bell reduction", "M3DPartialTrace"],
  ["Pauli shots", "M3DMeasure"],
  ["Pair tomography", "M3DPairTomography"],
  ["Integer LCM", "LCM"],
  ["Sphere homology", "M3DHomology"],
  ["Cartesian curl", "Curl"],
  ["Ring torus", "M3DTorusSweep"],
  ["Ring mesh", "M3DTorusMeshStudy"],
  ["Ring profile", "M3DRingProfile"],
  ["Rotation", "M3DRotationStudy"],
  ["Real cubic", "M3DCubicStudy"],
];
export function ScienceCommands({ insert }: { insert: (source: string) => void }) {
  const [state, setState] = useState("0"),
    [model, setModel] = useState("3"),
    [p, strength] = useState(25);
  return (
    <details>
      <summary>Scientific studies</summary>
      <div className="native-examples">
        {families.map(([label, head]) => {
          const entry = commandRegistry.find((e) => e.head === head)!;
          return (
            <button key={head} type="button" title={entry.domain} onClick={() => insert(entry.example)}>
              {label}
            </button>
          );
        })}
      </div>
      <fieldset>
        <legend>Qubit channel</legend>
        <label>
          Prepared state{" "}
          <select value={state} onChange={(e) => setState(e.target.value)}>
            <option value="0">Zero</option>
            <option value="1">One</option>
            <option value="+">Plus</option>
          </select>
        </label>
        <label>
          Channel model{" "}
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="1">Relaxation</option>
            <option value="2">Dephasing</option>
            <option value="3">Depolarization</option>
          </select>
        </label>
        <label>
          Strength {p}%{" "}
          <input
            type="range"
            min="0"
            max="100"
            value={p}
            onChange={(e) => strength(Number(e.target.value))}
          />
        </label>
        <button
          type="button"
          onClick={() =>
            insert(
              "M3DQubitChannel[M3DDensityMatrix[{" +
                (state === "0" ? "1,0" : state === "1" ? "0,1" : "1/Sqrt[2],1/Sqrt[2]") +
                "}]," +
                model +
                "," +
                p +
                "/100,0]",
            )
          }
        >
          Insert channel
        </button>
      </fieldset>
      <ComparisonReplay insert={insert} />
    </details>
  );
}
export function SweepTable({ table, evidence, insert }: { table: TorusSweep; evidence: unknown; insert: (source: string) => void }) {
  const file = (s: string) => "data:text/plain;charset=utf-8," + encodeURIComponent(s);
  return (
    <section aria-label="Ring torus dataset">
      <a download="torus.csv" href={file(sweepCSV(table))}>
        Download CSV
      </a>
      {" · "}
      <a download="torus.json" href={file(JSON.stringify({ table, evidence }))}>
        Download study JSON
      </a>
      <div style={{ maxHeight: 220, overflow: "auto" }}>
        <table>
          <thead>
            <tr>
              {Object.entries(table.units).map(([k, u]) => (
                <th key={k}>
                  {k} ({u})
                </th>
              ))}
              <th>Validity</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i}>
                {[r.R, r.r, r.area, r.outerK, r.innerK].map((x, j) => (
                  <td key={j}>{x == null ? "—" : Number(x.toPrecision(7))}</td>
                ))}
                <td>{r.reason || "Valid"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TorusComparison key={JSON.stringify([table.domain, table.total, table.rows.length, table.rows[0]?.r])} table={table} insert={insert} />
    </section>
  );
}
