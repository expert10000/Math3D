import { useMemo, useState } from "react";
import {
  defaultRHStudy, rhExactReal, rhGramBlock, rhGueDensity, rhGueGaps, rhHardy, rhPrimeResearch, rhRiemannSiegel,
  rhUnfoldedSpacings, rhZeroEnclosures, type RHManifest, type RHStudyState,
  RH_ARITHMETIC_PROFILES, RH_DEFAULT_RESEARCH, RH_RESEARCH_EXPERIMENTS, RH_RESEARCH_X_LIMITS,
  rhArithmeticTable, rhScanHardy, type RHResearchSettings,
} from "@math3d/core";
import { planeDownload } from "../graph2d/PlaneActions";
import { ProfilePlot, readout } from "./ProfilePlot";
import type { StudyProfile } from "./studyProfile";
import { rhResearchFigure } from "./rhResearchFigure";
import { rhExtendedProfile } from "./rhExtendedProfiles";
import { archiveRHExperiment, compareRHProfiles, readRHExperiment, type RHExperimentArchive } from "./rhExperimentArchive";

type Experiment = RHResearchSettings["kind"];
const experiments = RH_RESEARCH_EXPERIMENTS;
const colors = ["#005f73", "#9b2226", "#745000"];
const archivedOrdinates = rhZeroEnclosures("0", "100").map(row => (Number(row.lower) + Number(row.upper)) / 2);

function histogram(values: readonly number[]) {
  const counts = Array<number>(16).fill(0);
  for (const value of values) if (value >= 0 && value < 4) counts[Math.floor(value * 4)]++;
  return counts.map(count => values.length ? count / values.length * 4 : null);
}

export function RHResearchExperiments({ manifest, open, change, replay }: {
  manifest: RHManifest; open: (s: RHStudyState) => void; change: (settings: RHResearchSettings) => void;
  replay: (manifest: RHManifest) => void;
}) {
  const settings = manifest.state.research ?? RH_DEFAULT_RESEARCH;
  const {kind,gram,seed,catalogue,last,pairs} = settings;
  const [selected, select] = useState<number | null>(null);
  const [baseline,setBaseline] = useState<RHExperimentArchive|null>(null);
  const [message,setMessage] = useState("");
  const update = (patch: Partial<RHResearchSettings>) => { select(null); change({...settings,...patch}); };
  const block = useMemo(() => rhGramBlock(gram, 3), [gram]);
  const scans = useMemo(() => kind === experiments[0] ? block.slice(1).map((right,i)=>
    rhScanHardy(block[i].t,right.t,32)) : [], [kind,block]);
  const data = useMemo<{profile:StudyProfile; residual?: (number|null)[]; caption:string;
    gaps?:ReturnType<typeof rhUnfoldedSpacings>}>(() => {
    const extended = rhExtendedProfile(settings,manifest.state);
    if (extended) return extended;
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
    const rows = rhPrimeResearch(2, last, pairs, settings.smoothing ?? false);
    const isPrime = kind === "Prime counts";
    const profile: StudyProfile = {x: rows.map(row => row.x), axis: "x", unit: isPrime ? "Prime count" : "Chebyshev ψ", series:[
      {label:isPrime ? "Sieved π(x)" : "Sieved ψ (midpoint convention)", color:colors[0],
        values:rows.map(row => isPrime ? row.pi : row.measuredPsi)},
      {label:isPrime ? "x / log x" : "Finite zero sum", color:colors[1],
        values:rows.map(row => isPrime ? row.piApproximation : row.approximation)},
    ]};
    return {profile, residual: rows.map(row => isPrime ? row.piDifference : row.psiDifference),
      caption:isPrime ? "Finite sieve compared with x / log x." : `Truncated ψ with ${pairs} conjugate pairs${settings.smoothing ? ", Cesàro average of truncations 0 through N" : ""}. Discrepancy has no error bound.`};
  }, [settings, block, manifest.state, kind, catalogue, seed, last, pairs]);
  const active = selected === null || selected >= data.profile.x.length
    ? data.profile.x.length ? Math.floor(data.profile.x.length / 2) : null : selected;
  const point = active === null ? undefined : data.profile.x[active];
  const residualProfile = data.residual && { ...data.profile, unit:"Signed difference", series:[
    {label:"Observed discrepancy", color:colors[1], values:data.residual},
  ] };
  const comparison = baseline && compareRHProfiles(baseline.profile,data.profile);
  const arithmetic = useMemo(() => kind === "Arithmetic functions" ? rhArithmeticTable(last) : null,[kind,last]);
  const integer = arithmetic && point ? arithmetic[point - 1] : null;
  const interval = settings.interval ?? [10,40];
  const canOpen = !["Zero spacing and GUE","Arithmetic functions"].includes(kind);
  const archive = () => archiveRHExperiment(manifest,data.profile,data.caption,active);

  function openStation() {
    if (point === undefined) return;
    const s = manifest.state;
    if (kind === experiments[0] || kind === "Zero catalogue counts") {
      open({...defaultRHStudy("RH-S10"), research:settings, sigma:"1/2", t:String(point),
        ...(kind === experiments[0] ? {a:String(block[0].t),b:String(block.at(-1)!.t),gramIndex:gram} : {a:"0",b:"100"})});
    } else if (kind === "Critical strip slices") {
      const strip = defaultRHStudy("RH-S09");
      open({...strip,research:settings,sigma:s.sigma,t:String(point),surfaceVisible:true,
        field:{...strip.field!,slice:"vertical",centerIm:(interval[0]+interval[1])/2,height:interval[1]-interval[0]}});
    } else if (kind === "Xi symmetry") open({...defaultRHStudy("RH-S13"),research:settings,sigma:s.sigma,t:String(point)});
    else if (kind === "Dirichlet convergence")
      open({...defaultRHStudy("RH-S05"),research:settings,sigma:s.sigma,t:s.t,end:last,selected:point});
    else open({...defaultRHStudy("RH-S14"), research:settings, a:String(point), end:last, zeroPairs:pairs});
  }

  function exportNotebook() {
    const experiment = { kind, gram, seed, catalogue, last, pairs, selected:active, manifest, ...data };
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
        ...(kind === "Hardy Z and Gram blocks" ? [{id:"independent",cell_type:"code",metadata:{},execution_count:null,outputs:[],source:[
          "# Optional independent check. Requires mpmath 1.3.0.\n","import mpmath as mp\n","mp.mp.dps = 50\n",
          "station = profile['x'][experiment['selected'] if experiment['selected'] is not None else 0]\n",
          "print('t =', station, 'mpmath Hardy Z =', mp.siegelz(mp.mpf(str(station))))\n",
        ]}] : kind === "Arithmetic functions" ? [{id:"independent",cell_type:"code",metadata:{},execution_count:null,outputs:[],source:[
          "# Change n to inspect a small exact example by trial division.\n","n = 8\n","from math import log\n",
          "m, factors = n, []\n","for p in range(2, n+1):\n","    e = 0\n","    while m % p == 0:\n","        e, m = e+1, m//p\n",
          "    if e:\n","        factors.append((p,e))\n","    if m == 1: break\n",
          "mu = 0 if any(e > 1 for p,e in factors) else (-1)**len(factors)\n",
          "print('μ =', mu, 'Λ =', log(factors[0][0]) if len(factors) == 1 else 0)\n",
        ]}] : []),
      ] };
    planeDownload("math3d-rh-research.ipynb", JSON.stringify(notebook, null, 2));
  }
  return <section aria-label="RH research experiments" className={baseline ? "rhw-reading rhw-experiments rhw-compare" : "rhw-reading rhw-experiments"}>
    <label>Experiment <select value={kind} onChange={event => update({kind:event.target.value as Experiment})}>
      <optgroup label="Complex analysis">{[experiments[6],experiments[7],experiments[8]].map(item=><option key={item}>{item}</option>)}</optgroup>
      <optgroup label="Critical line and zeros">{[experiments[0],experiments[1],experiments[5]].map(item=><option key={item}>{item}</option>)}</optgroup>
      <optgroup label="Arithmetic">{[experiments[2],experiments[3],experiments[4]].map(item=><option key={item}>{item}</option>)}</optgroup>
    </select></label>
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
    {["Prime counts","Explicit formula","Arithmetic functions","Dirichlet convergence"].includes(kind) && <label>Upper cutoff <select value={last}
      onChange={e => update({last:Number(e.target.value)})}>{RH_RESEARCH_X_LIMITS.map(value => <option key={value}>{value}</option>)}</select></label>}
    {kind === "Explicit formula" && <><label>Conjugate zero pairs <select value={pairs} onChange={e => update({pairs:Number(e.target.value)})}>
      {[0,1,2,3,4,5,6].map(value => <option key={value}>{value}</option>)}</select></label>
      <label><input type="checkbox" checked={settings.smoothing ?? false} onChange={e=>update({smoothing:e.target.checked})} /> Average successive truncations</label></>}
    {kind === "Arithmetic functions" && <label>Arithmetic family <select value={settings.arithmetic ?? RH_ARITHMETIC_PROFILES[0]}
      onChange={e=>update({arithmetic:e.target.value as RHResearchSettings["arithmetic"]})}>
      {RH_ARITHMETIC_PROFILES.map(name=><option key={name}>{name}</option>)}</select></label>}
    {["Critical strip slices","Xi symmetry"].includes(kind) && <div className="rhw-tools">
      {interval.map((t,i)=><label key={i}>{i === 0 ? "Minimum ordinate" : "Maximum ordinate"}
        <input type="number" step="any" min={-100} max={100} value={t} onChange={e=>{
          const value = e.target.valueAsNumber;
          if (e.target.validity.valid && Number.isFinite(value) && (i === 0 ? value < interval[1] : value > interval[0]))
            update({interval:i === 0 ? [value,interval[1]] : [interval[0],value]});
        }} /></label>)}
      <span>σ = {manifest.state.sigma} from the native probe</span></div>}
    <p>{data.caption}</p>
    {baseline ? <div className="rhw-views" data-count="2">
      <article><h4>Archived experiment A</h4>
        <ProfilePlot profile={baseline.profile} index={comparison ? active : baseline.selected}
          onPick={comparison ? select : ()=>{}} label="Archived experiment A" />
      </article>
      <article><h4>Current experiment B</h4>
        <ProfilePlot profile={data.profile} index={active} onPick={select} label={kind} />
      </article>
    </div> : <ProfilePlot profile={data.profile} index={active} onPick={select} label={kind} />}
    {comparison && <ProfilePlot profile={comparison} index={active} onPick={select} label="Experiment comparison B minus A" />}
    {residualProfile && <ProfilePlot profile={residualProfile} index={active} onPick={select} label="Observed discrepancy profile" />}
    {data.gaps && <details><summary>Input gaps</summary>{data.gaps.map(row =>
      <p key={row.left}>{readout(row.left, 13)} → {readout(row.right, 13)} · unfolded {readout(row.gap, 8)}</p>)}</details>}
    {!!scans.length && <p>Sampled sign changes per interval: {scans.map(scan=>scan.candidates.length).join(", ")}.
      {" "}Unresolved sampled brackets: {scans.reduce((sum,scan)=>sum+scan.unresolved.length,0)}. Samples can miss roots, and Gram’s law can fail.</p>}
    {kind === experiments[0] && <details><summary>Reference example outside this scan</summary>
      <p>At g₁₂₆ ≈ 282.454720823462 the signed Hardy value is approximately −0.0276294988572.
        This mpmath 1.3.0 numerical observation used 50 working digits and illustrates a failure of the sign heuristic.</p></details>}
    {integer && <p>At n = {integer.n}, π = {integer.pi}, θ = {readout(integer.theta)}, ψ = {readout(integer.psi)},
      {" "}Λ = {readout(integer.mangoldt)}, μ = {integer.mu}, M = {integer.mertens}, li = {readout(integer.li)}.</p>}
    {kind === "Zero catalogue counts" && <details><summary>Bundled interval catalogue</summary><ul>
      {rhZeroEnclosures("0","100").map(row=><li key={row.index}><button onClick={()=>{
        const preset=defaultRHStudy("RH-S11");
        open({...preset,research:settings,sigma:"1/2",t:row.lower,a:String(Number(row.lower)-.1),b:String(Number(row.upper)+.1)});
      }}>Enclosure {row.index}</button> [{row.lower}, {row.upper}]</li>)}</ul></details>}
    {point !== undefined && canOpen && <button onClick={openStation}>Inspect selected station in Viewer</button>}
    <div className="study-actions">
      <button onClick={exportNotebook}>Export research notebook</button>
      <button disabled={!data.profile.series.some(line=>line.values.some(value=>value !== null))}
        onClick={() => planeDownload("math3d-rh-figure.svg", rhResearchFigure(kind,data.profile,data.caption), "image/svg+xml")}>Export vector figure</button>
      <button onClick={()=>planeDownload("math3d-rh-experiment.json",JSON.stringify(archive(),null,2))}>Save experiment receipt</button>
      <button onClick={()=>setBaseline(archive())}>Pin current plot as A</button>
      <button onClick={()=> {
        const quote=(value:string)=>'"'+value.replaceAll('"','""')+'"';
        const header = [data.profile.axis,...data.profile.series.map(line=>line.label)].map(quote).join(",");
        const rows=data.profile.x.map((x,i)=>[x,...data.profile.series.map(line=>line.values[i])].join(","));
        planeDownload("rh-plot-data.csv",[header,...rows].join("\n"),"text/csv");
      }}>Export plot data</button>
      {arithmetic && <button onClick={()=>planeDownload("rh-arithmetic.csv",
        "n,pi,theta,psi,li,lambda,mu,M\n"+arithmetic.map(row=>
          [row.n,row.pi,row.theta,row.psi,row.li,row.mangoldt,row.mu,row.mertens].join(",")).join("\n"),"text/csv")}>Export arithmetic table</button>}
    </div>
    <label>Open experiment receipt as A <input type="file" accept=".json" onChange={async event=>{
      const file=event.target.files?.[0];event.target.value="";
      if (!file) return;
      try {
        const entry=file.size <= 2_000_000 && readRHExperiment(JSON.parse(await file.text()));
        if (!entry) throw Error();
        setBaseline(entry);setMessage("");
      } catch {setMessage("Open a valid Math3D numerical experiment receipt.");}
    }} /></label>
    {message && <p role="alert">{message}</p>}
    {baseline && <><p>A · {baseline.manifest.state.research?.kind ?? baseline.manifest.state.id} · {baseline.algorithm}.
      {" "}{comparison ? "Probes share identical stations. Differences use matching series labels." : "A and B require matching units, stations and series for differences."}</p>
      <button onClick={()=>{replay(baseline.manifest);select(baseline.selected);}}>Replay experiment A parameters</button>
      <button onClick={()=>setBaseline(null)}>Clear comparison</button></>}
  </section>;
}
