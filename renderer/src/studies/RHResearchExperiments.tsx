import { useMemo, useState } from "react";
import {
  defaultRHStudy, rhExactReal, rhGramBlock, rhGueDensity, rhGueGaps, rhHardy, rhPrimeResearch, rhRiemannSiegel,
  rhUnfoldedSpacings, rhZeroEnclosures, type RHManifest, type RHStudyState,
  RH_DEFAULT_RESEARCH, RH_RESEARCH_EXPERIMENTS, RH_RESEARCH_X_LIMITS, type RHResearchSettings,
} from "@math3d/core";
import { planeDownload } from "../graph2d/PlaneActions";
import { ProfilePlot, readout } from "./ProfilePlot";
import type { StudyProfile } from "./studyProfile";
import { rhResearchFigure } from "./rhResearchFigure";

type Experiment = RHResearchSettings["kind"];
const experiments = RH_RESEARCH_EXPERIMENTS;
const colors = ["#005f73", "#9b2226", "#745000"];
const archivedOrdinates = rhZeroEnclosures("0", "100").map(row => (Number(row.lower) + Number(row.upper)) / 2);

function histogram(values: readonly number[]) {
  const counts = Array<number>(16).fill(0);
  for (const value of values) if (value >= 0 && value < 4) counts[Math.floor(value * 4)]++;
  return counts.map(count => values.length ? count / values.length * 4 : null);
}

export function RHResearchExperiments({ manifest, open, change }: {
  manifest: RHManifest; open: (s: RHStudyState) => void; change: (settings: RHResearchSettings) => void;
}) {
  const settings = manifest.state.research ?? RH_DEFAULT_RESEARCH;
  const {kind,gram,seed,catalogue,last,pairs} = settings;
  const [selected, select] = useState<number | null>(null);
  const update = (patch: Partial<RHResearchSettings>) => { select(null); change({...settings,...patch}); };
  const block = useMemo(() => rhGramBlock(gram, 3), [gram]);
  const data = useMemo(() => {
    if (kind === "Hardy Z and Gram blocks") {
      const lo = block[0]?.t, hi = block.at(-1)?.t;
      const x = lo === undefined || hi === undefined ? [] :
        [...new Set([...block.map(point => point.t), ...Array.from({ length: 65 }, (_, i) => lo + (hi - lo) * i / 64)])].sort((a,b) => a-b);
      const reference = x.map(t => rhHardy(t).hardy);
      const hardy = reference.map(sample => sample.status === "ok" ? sample.value.re : null);
      const rs = x.map(t => rhRiemannSiegel(t)?.approximation ?? null);
      const profile: StudyProfile = { x, axis:"Ordinate t", unit:"Hardy Z", series:[
        {label:"Euler–Maclaurin", color:colors[0], values:hardy},
        {label:"Riemann–Siegel (leading correction)", color:colors[1], values:rs},
      ]};
      return {profile, residual: rs.map((value,i) => value === null || hardy[i] === null ? null : value - hardy[i]!), caption:"Bounded numerical comparison across three adjacent Gram intervals."};
    }
    if (kind === "Zero spacing and GUE") {
      const ordinates = catalogue && manifest.state.candidateSource
        ? manifest.state.candidateSource.rows.filter(row => {
          const real = rhExactReal(row.re)!;
          return 2n * real.numerator === real.denominator;
        }).map(row => rhExactReal(row.im)!.value).sort((a,b) => a-b) : archivedOrdinates;
      const gaps = rhUnfoldedSpacings(ordinates);
      const x = Array.from({length: 16}, (_, i) => (i + .5) / 4);
      const profile: StudyProfile = { x, axis:"Unfolded spacing", unit:"Density", series:[
        {label:"Catalogue", color:colors[0], values:histogram(gaps.map(row => row.gap))},
        {label:"Seeded GUE 2×2", color:colors[1], values:histogram(rhGueGaps(seed, 2048))},
        {label:"Wigner surmise", color:colors[2], values:x.map(rhGueDensity)},
      ]};
      return {profile, gaps, caption:`${gaps.length} input-adjacent gaps. Missing catalogue entries can distort the histogram.`};
    }
    const rows = rhPrimeResearch(2, last, pairs);
    const isPrime = kind === "Prime counts";
    const profile: StudyProfile = {x: rows.map(row => row.x), axis: "x", unit: isPrime ? "Prime count" : "Chebyshev ψ", series:[
      {label:isPrime ? "Sieved π(x)" : "Sieved ψ (midpoint convention)", color:colors[0],
        values:rows.map(row => isPrime ? row.pi : row.measuredPsi)},
      {label:isPrime ? "x / log x" : "Finite zero sum", color:colors[1],
        values:rows.map(row => isPrime ? row.piApproximation : row.approximation)},
    ]};
    return {profile, residual: rows.map(row => isPrime ? row.piDifference : row.psiDifference),
      caption:isPrime ? "Finite sieve compared with x / log x." : `Truncated ψ with ${pairs} conjugate pairs. Discrepancy has no error bound.`};
  }, [kind, block, catalogue, manifest.state.candidateSource, seed, last, pairs]);
  const current = selected === null ? undefined : data.profile.x[selected];
  const point = current ?? data.profile.x[Math.floor(data.profile.x.length / 2)];
  const residualProfile = data.residual && { ...data.profile, unit:"Signed difference", series:[
    {label:"Observed discrepancy", color:colors[1], values:data.residual},
  ] };

  function exportNotebook() {
    const experiment = { kind, gram, seed, catalogue, last, pairs, selected, manifest, ...data };
    const notebook = { nbformat:4, nbformat_minor:5, metadata:{ kernelspec:{name:"python3", display_name:"Python 3", language:"python"} },
      cells:[
        { id:"scope", cell_type:"markdown", metadata:{}, source:[`# ${kind}\n`, data.caption + "\n", "Numerical research experiment. The saved RH manifest records methods and exact inputs.\n"] },
        { id:"replay", cell_type:"code", metadata:{}, execution_count:null, outputs:[], source:[
          "import json\n", "import matplotlib.pyplot as plt\n",
          "experiment = json.loads(" + JSON.stringify(JSON.stringify(experiment)) + ")\n",
          "profile = experiment['profile']\n",
          "for series in profile['series']:\n", "    plt.plot(profile['x'], series['values'], label=series['label'])\n",
          "plt.xlabel(profile['axis']); plt.ylabel(profile['unit']); plt.legend(); plt.show()\n",
        ] },
      ] };
    planeDownload("math3d-rh-research.ipynb", JSON.stringify(notebook, null, 2));
  }
  return <section aria-label="RH research experiments" className="rhw-reading">
    <label>Experiment <select value={kind} onChange={event => update({kind:event.target.value as Experiment})}>
      {experiments.map(item => <option key={item}>{item}</option>)}</select></label>
    {kind === experiments[0] && <><label>First Gram index <input type="number" min={0} max={60} value={gram}
      onChange={e => { if (e.target.validity.valid && Number.isInteger(e.target.valueAsNumber)) update({gram:e.target.valueAsNumber}); }} /></label>
      <p>The main sum stops at ⌊√(t/2π)⌋. Adding the leading Riemann–Siegel remainder gives a second numerical estimate of Hardy Z.</p>
      <table><thead><tr><th>Gram index</th><th>Ordinate</th><th>Signed Z</th></tr></thead><tbody>
      {block.map(row => <tr key={row.index}><th scope="row">{row.index}</th><td><button onClick={() => select(data.profile.x.indexOf(row.t))}>{readout(row.t,12)}</button></td>
        <td>{row.hardy.status === "ok" ? readout(row.hardy.value.re * (row.index % 2 ? -1 : 1),8) : "Unavailable"}</td></tr>)}</tbody></table>
      <p><a href="https://dlmf.nist.gov/25.10" target="_blank" rel="noreferrer">NIST DLMF §25.10</a></p></>}
    {kind === experiments[1] && <><label>Matrix simulation seed <input type="number" min={0} max={4294967295} value={seed}
      onChange={e => { if (e.target.validity.valid && Number.isInteger(e.target.valueAsNumber)) update({seed:e.target.valueAsNumber}); }}/></label>
      <label><input type="checkbox" checked={catalogue} disabled={!manifest.state.candidateSource}
        onChange={e => update({catalogue:e.target.checked})} /> Use imported critical-line catalogue</label>
      <p>Unfolding uses the smooth main term of the zero-counting function. The built-in observations use midpoints of archived enclosures.
        The Gaussian Hermitian simulation has 2,048 draws at the chosen seed. The histogram shows spacings below four.</p>
      <p><a href="https://personal.maths.manchester.ac.uk/jm/wiki/uploads/LMS/Hughes-lectures.pdf#page=27" target="_blank" rel="noreferrer">Hughes · Zeta zeros and random matrix theory</a></p></>}
    {(kind === "Prime counts" || kind === "Explicit formula") && <label>Upper x <select value={last}
      onChange={e => update({last:Number(e.target.value)})}>{RH_RESEARCH_X_LIMITS.map(value => <option key={value}>{value}</option>)}</select></label>}
    {kind === "Explicit formula" && <label>Conjugate zero pairs <select value={pairs} onChange={e => update({pairs:Number(e.target.value)})}>
      {[0,1,2,3,4,5,6].map(value => <option key={value}>{value}</option>)}</select></label>}
    <p>{data.caption}</p>
    <ProfilePlot profile={data.profile} index={selected} onPick={select} label={kind} />
    {residualProfile && <ProfilePlot profile={residualProfile} index={selected} onPick={select} label="Observed discrepancy profile" />}
    {data.gaps && <details><summary>Input gaps</summary>{data.gaps.map(row =>
      <p key={row.left}>{readout(row.left, 13)} → {readout(row.right, 13)} · unfolded {readout(row.gap, 8)}</p>)}</details>}
    {point !== undefined && kind !== experiments[1] && <button onClick={() => open(kind === experiments[0]
      ? {...defaultRHStudy("RH-S10"), research:settings, sigma:"1/2", t:String(point), a:String(block[0].t), b:String(block.at(-1)!.t), gramIndex:gram}
      : {...defaultRHStudy("RH-S14"), research:settings, a:String(point), end:last, zeroPairs:pairs})}>Inspect selected station in Viewer</button>}
    <div className="study-actions">
      <button onClick={exportNotebook}>Export research notebook</button>
      <button onClick={() => planeDownload("math3d-rh-figure.svg", rhResearchFigure(kind,data.profile,data.caption), "image/svg+xml")}>Export vector figure</button>
    </div>
  </section>;
}
