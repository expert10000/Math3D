import { useEffect, useMemo, useState } from "react";
import { ringProfile, sectionConvergence } from "@math3d/core";
import { runtimeSnapshot } from "../kernel/mathPreferences";
import { verifySection } from "../kernel/sectionVerification";
import { PointInspector, BranchInspector, fmt } from "./SectionInspectors";
import { initialCut, RingViews, type Cut } from "./RingViews";
import "./SectionLab.css";
function Compare({ r, h }: Cut) {
  const [rows, set] = useState<Awaited<ReturnType<typeof verifySection>>>();
  const [status, note] = useState("");
  const [controller] = useState(() => new AbortController());
  useEffect(() => () => controller.abort(), [controller]);
  async function run() {
    const { policy, inventory } = runtimeSnapshot();
    note("Checking…");
    set(undefined);
    try {
      const result = await verifySection(
        r,
        h,
        policy,
        inventory,
        window.mathExecution,
        controller.signal,
      );
      set(result);
      note("");
    } catch (e) {
      note(String(e));
    }
  }
  return (
    <>
      <button type="button" disabled={status === "Checking…"} onClick={run}>
        Compare Sage and Wolfram
      </button>
      <p role="status">{status}</p>
      {rows && (
        <>
          <p>Native exact r² − h² = {rows.reference}</p>
          {rows.rows.map((p) => (
            <p key={p.provider}>
              {p.provider} {p.version} · {p.status} {p.value ?? p.reason}{" "}
              <small>{p.job}</small>
            </p>
          ))}
        </>
      )}
    </>
  );
}
function MeshCheck({ R, r, h, branch }: Cut) {
  const result = useMemo(() => {
    try {
      return ringProfile(R, r, 32).samples;
    } catch {
      return undefined;
    }
  }, [R, r]);
  if (!result) return <p>Mesh outside supported limits</p>;
  if (Math.abs(h) > r) return null;
  const a = Math.asin(h / r),
    t = branch ? a : Math.PI - a;
  const p = result[(Math.round((t * 16) / Math.PI) + 32) % 32];
  return (
    <p>
      Nearest mesh latitude t = {fmt(p.t)} · K {fmt(p.K)} / {fmt(p.meshK)} · H{" "}
      {fmt(p.H)} / {fmt(p.meshH)} (analytic / mesh, outward normal, convex H
      negative)
    </p>
  );
}
export function SectionLab({
  value,
  onChange,
}: {
  value?: Cut;
  onChange?: (c: Cut) => void;
}) {
  const [local, change] = useState(initialCut),
    cut = value ?? local;
  const { R, r, h } = cut;
  const study = sectionConvergence(R, r, h);
  return (
    <section className="cut-lab" aria-label="Section laboratory">
      <PointInspector />
      <BranchInspector />
      <h3>Ring torus · horizontal section</h3>
      <code>
        M3DRingSection[{R},{r},{h}]
      </code>
      <RingViews cut={cut} change={onChange ?? change} />
      <details>
        <summary>Numerical and provider evidence</summary>
        <p>Inscribed polygon compared with analytic radii</p>
        <table>
          <thead>
            <tr>
              <th>Edges</th>
              <th>Radius error</th>
              <th>Residual</th>
            </tr>
          </thead>
          <tbody>
            {study.rows.map((p) => (
              <tr key={p.n}>
                <td>{p.n}</td>
                <td>{p.error === null ? "—" : fmt(p.error)}</td>
                <td>{p.residual === null ? "—" : fmt(p.residual)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <MeshCheck {...cut} />
        <p>
          Independent check of the branch discriminant r² − h². Requires
          configured engines.
        </p>
        <Compare key={[R, r, h].join("/")} {...cut} />
      </details>
    </section>
  );
}
