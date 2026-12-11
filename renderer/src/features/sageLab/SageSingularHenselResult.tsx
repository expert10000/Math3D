import { compareSingularHenselRoots, MAX_SAGE_HENSEL_RESIDUES, type SagePadicSingularRoots } from "@math3d/core";

type Run = { roots: SagePadicSingularRoots; requested: number };

const matchLabels = {
  certified: "Certified continuation",
  ambiguous: "Ambiguous match",
  none: "No continuation",
};

function checkedLevel({ roots, requested }: Run, prime: number) {
  return <>{roots.rootResidues.length} candidate residues modulo {prime}<sup>{roots.checkedPrecision}</sup>{" "}
    ({roots.checkedPrecision} of {requested} requested powers checked).</>;
}

export default function SageSingularHenselResult({ current, earlier, prime }: {
  current: Run; earlier?: Run; prime: number;
}) {
  const bounded = current.roots.checkedPrecision < current.requested ||
    !!earlier && earlier.roots.checkedPrecision < earlier.requested;
  const matches = earlier && !bounded ? compareSingularHenselRoots(earlier.roots, current.roots, prime) : null;
  return <section className="sage-study sage-padic-digits" aria-label="Singular Hensel candidates">
    <h3>{earlier ? "Singular Hensel refinement" : "Singular Hensel candidates"}</h3>
    {earlier && <p>Earlier run. {checkedLevel(earlier, prime)}</p>}
    <p>{earlier && "Current run. "}{checkedLevel(current, prime)}</p>
    {bounded && <p>Search stopped at the last complete level because the next level exceeded {MAX_SAGE_HENSEL_RESIDUES} residues.
      {earlier && " Root matching is unresolved at the requested precision."}</p>}
    {matches && (matches.length ? <div className="sage-study-table">
      <table aria-label="Singular Hensel root matching">
        <thead><tr><th scope="col">Earlier residue</th><th scope="col">Matching higher residues</th>
          <th scope="col">Root match</th></tr></thead>
        <tbody>{matches.map(({ residue, matches: residues, status }) => <tr key={residue}>
          <th scope="row">{residue}</th><td>{residues.join(", ") || "—"}</td><td>{matchLabels[status]}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>The earlier run has no candidate residues to continue.</p>)}
    <p className="sage-study-note">Candidate residues solve the polynomial modulo the checked power.
      A certified continuation identifies one p-adic root in the earlier class.</p>
    <details>
      <summary>Candidate residues</summary>
      {earlier && <p>Earlier residues · {earlier.roots.rootResidues.join(", ") || "None"}</p>}
      <p>{earlier && "Current residues · "}{current.roots.rootResidues.join(", ") || "None"}</p>
    </details>
  </section>;
}
