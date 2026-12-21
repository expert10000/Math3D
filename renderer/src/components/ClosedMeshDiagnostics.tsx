import type { ClosedMeshVolume } from "@math3d/core";
export const meshNumber = (x: number | null) => x === null ? "Unavailable" : Number(x.toPrecision(8)).toString();
export function ClosedMeshDiagnostics({ report }: { report: ClosedMeshVolume }) {
  const { shell } = report;
  return <section aria-label="Shell diagnostics">
    <p role="status">{shell.volume === null ? "Shell checks failed" : "Oriented shell checks passed"} · {shell.vertices} used vertices · {shell.triangles} triangles · {shell.edges} edges</p>
    <dl>
      <dt>Signed tetrahedral volume (u³)</dt><dd data-testid="closed-signed-volume">{meshNumber(shell.signed)}</dd>
      <dt>Midpoint slice volume (u³)</dt><dd data-testid="closed-slice-volume">{meshNumber(report.volume)}</dd>
      <dt>Absolute difference (u³)</dt><dd>{meshNumber(report.difference)}</dd>
      <dt>Relative difference</dt><dd>{report.relativeDifference === null ? "Unavailable" : meshNumber(100 * report.relativeDifference) + "%"}</dd>
    </dl>
    <p>Self-intersections and geometric overlap are not checked. Agreement is a numerical consistency check, not a solid certification or error bound.</p>
    {shell.problems.length > 0 && <ul aria-label="Shell problems">{shell.problems.map(p => <li key={p}>{p}</li>)}</ul>}
    {shell.issues.length > 0 && <details><summary>Problem edges ({shell.issues.length})</summary><table aria-label="Problem edges"><thead><tr><th>Vertex pair</th><th>Faces</th><th>Reason</th></tr></thead><tbody>
      {shell.issues.slice(0, 100).map(e => <tr key={e.a + "/" + e.b}><td>{e.a}, {e.b}</td><td>{e.count}</td><td>{e.reason}</td></tr>)}
    </tbody></table>{shell.issues.length > 100 && <p>Showing first 100 edges.</p>}</details>}
    {shell.badFaces.length > 0 && <p>Bad triangle indices: {shell.badFaces.slice(0, 100).join(", ")}{shell.badFaces.length > 100 ? "…" : ""}</p>}
    {shell.pinched.length > 0 && <p>Disconnected vertex fans: {shell.pinched.slice(0, 100).join(", ")}{shell.pinched.length > 100 ? "…" : ""}</p>}
  </section>;
}
