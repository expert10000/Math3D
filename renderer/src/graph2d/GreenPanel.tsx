import { useState } from "react";
import type { Region } from "./regionStudy";
import {
  greenRecipe,
  verifyGreenRecipe,
  type Integrands,
  type greenComparison,
} from "./regionIntegrals";
const num = (n: number) => String(+n.toPrecision(8));
export function GreenPanel({ region }: { region: Region }) {
  const [values, set] = useState<Integrands>({ density: "1", p: "-y", q: "x" });
  const [evidence, show] = useState<ReturnType<typeof greenComparison>>(),
    [error, warn] = useState(""),
    [recipe, write] = useState("");
  function compute(replay: boolean) {
    show(undefined);
    warn("");
    try {
      const input = replay ? verifyGreenRecipe(region, recipe) : values;
      const raw = greenRecipe(region, input);
      set(input);
      write(raw);
      show(JSON.parse(raw).evidence);
    } catch (e) {
      warn(String(e));
    }
  }
  return (
    <details>
      <summary>Green’s theorem and density</summary>
      <p>
        Integer polynomials in x and y through degree 8. The occupied cells
        include window cuts. Hole boundaries run clockwise.
      </p>
      {(["density", "p", "q"] as const).map((k, i) => (
        <label key={k}>
          {["Density ρ", "Field P", "Field Q"][i]}
          <input
            maxLength={160}
            value={values[k]}
            onChange={(e) => {
              set({ ...values, [k]: e.target.value });
              show(undefined);
              warn("");
            }}
          />
        </label>
      ))}
      <button type="button" onClick={() => compute(false)}>
        Integrate field
      </button>
      {error && <p role="alert">{error}</p>}
      {evidence && (
        <section aria-label="Green comparison">
          <p>
            Signed integral ∫ρ dA ≈ {num(evidence.fine.integral)} · ∫xρ dA ≈{" "}
            {num(evidence.fine.firstX)} · ∫yρ dA ≈ {num(evidence.fine.firstY)}
          </p>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  {[
                    "Grid",
                    "Circulation",
                    "∫curl",
                    "Residual",
                    "Flux",
                    "∫div",
                    "Residual",
                  ].map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[evidence.fine, evidence.coarse].map(
                  (a) =>
                    a && (
                      <tr key={a.grid}>
                        <th>{a.grid}²</th>
                        {[
                          a.circulation,
                          a.curl,
                          a.curlResidual,
                          a.flux,
                          a.divergence,
                          a.fluxResidual,
                        ].map((x, i) => (
                          <td key={i}>{num(x)}</td>
                        ))}
                      </tr>
                    ),
                )}
              </tbody>
            </table>
          </div>
          {!evidence.coarse && <p>Coarser grid unavailable or ambiguous.</p>}
          <small>
            Residuals check the grid identities only. The curved boundary can
            differ from these cells.
          </small>
          <ol style={{ maxHeight: 160, overflow: "auto" }}>
            {evidence.fine.loops.map((l, i) => (
              <li key={i}>
                Component {l.component} · {l.area < 0 ? "hole" : "outer"}
                {l.clipped ? " · clipped" : ""} · circulation{" "}
                {num(l.circulation)} · flux {num(l.flux)}
              </li>
            ))}
          </ol>
        </section>
      )}
      <label>
        Field recipe
        <textarea
          value={recipe}
          onChange={(e) => {
            write(e.target.value);
            show(undefined);
          }}
        />
      </label>
      <button type="button" disabled={!recipe} onClick={() => compute(true)}>
        Verify field recipe
      </button>
    </details>
  );
}
