import { ClosedMeshPanel } from "./ClosedMeshPanel";
import { PlaneInspector } from "./PlaneInspector";
import { MeshSliceInspector } from "./MeshSliceInspector";
import { useEffect, useMemo, useState, useRef } from "react";
import { ringProfile, sectionConvergence } from "@math3d/core";
import { runtimeSnapshot } from "../kernel/mathPreferences";
import { verifySection } from "../kernel/sectionVerification";
import { PointInspector, BranchInspector, fmt } from "./SectionInspectors";
import { initialCut, RingViews, type Cut } from "./RingViews";
import "./SectionLab.css";
export type SectionEvidence = Awaited<ReturnType<typeof verifySection>>;
function Compare({
  R,
  r,
  h,
  onEvidence,
}: Cut & { onEvidence?: (e: SectionEvidence) => void }) {
  const [rows, set] = useState<Awaited<ReturnType<typeof verifySection>>>();
  const [status, note] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), [controller]);
  async function run() {
    const { policy, inventory } = runtimeSnapshot();
    controller.current?.abort();
    const job = (controller.current = new AbortController());
    note("Checking…");
    set(undefined);
    try {
      const result = await verifySection(
        r,
        h,
        policy,
        inventory,
        window.mathExecution,
        job.signal,
        R,
      );
      job.signal.throwIfAborted();
      set(result);
      onEvidence?.(result);
      note("");
    } catch (e) {
      if (!job.signal.aborted) note(String(e));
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
          <div style={{ overflowX: "auto" }}>
            <table aria-label="Section evidence">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Quantity</th>
                  <th>Result</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {rows.check?.exact.radii.map((v, i) => (
                  <tr key={i}>
                    <td>Native</td>
                    <td>radius {i + 1}</td>
                    <td>{fmt(v)}</td>
                    <td>analytic</td>
                  </tr>
                ))}
                {rows.check?.rows.at(-1)?.radii.map((v, i) => (
                  <tr key={"n" + i}>
                    <td>128 edges</td>
                    <td>radius {i + 1}</td>
                    <td>{fmt(v)}</td>
                    <td>Δ {fmt(Math.abs(v - rows.check!.exact.radii[i]))}</td>
                  </tr>
                ))}
                {rows.rows.flatMap((p) => [
                  <tr key={p.provider}>
                    <td>
                      {p.provider} {p.version}
                    </td>
                    <td>discriminant</td>
                    <td>{"value" in p ? p.value : "—"}</td>
                    <td>{p.status}</td>
                  </tr>,
                  ...p.radii.map((r) => (
                    <tr key={p.provider + r.quantity}>
                      <td>{p.provider}</td>
                      <td>{r.quantity}</td>
                      <td>{r.observed ?? "—"}</td>
                      <td>{r.status}</td>
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
          <p>Radius tolerance {rows.radiusTolerance} · rational offsets only</p>
          {rows.rows.map((row) => (
            <small style={{ display: "block" }} key={row.provider}>
              {row.provider} · {"reason" in row && row.reason}{" "}
              {"job" in row && row.job} {"radiusJob" in row && row.radiusJob}
            </small>
          ))}
          <a
            download="section-evidence.json"
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(JSON.stringify(rows))
            }
          >
            Export evidence
          </a>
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
  planeCommit,
  value,
  onChange,
  onEvidence,
}: {
  planeCommit?: (a: import("@math3d/core").Graph2DAuthoringAction) => void;
  value?: Cut;
  onEvidence?: (e: SectionEvidence) => void;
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
      <PlaneInspector commit={planeCommit} />
      <ClosedMeshPanel commit={planeCommit} />
      <h3>Ring torus · horizontal section</h3>
      <code>
        M3DRingSection[{R},{r},{h}]
      </code>
      <RingViews cut={cut} change={onChange ?? change} />
      <MeshSliceInspector {...cut} />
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
          Independent checks of rational offsets and the branch discriminant r²
          − h². Requires configured engines.
        </p>
        <Compare onEvidence={onEvidence} key={[R, r, h].join("/")} {...cut} />
      </details>
    </section>
  );
}
