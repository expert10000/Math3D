import {useMemo,useRef,useState} from "react";
import {nativeReference,readReferenceFile,referenceTolerance,type ReferenceKind} from "../kernel/wolframSpectral";

type LabTarget="spectral"|"density"|"commands";
const experiments={
  graphidentity:{title:"D-46 · Graph identity",input:"Segments from (x, 1, 0) to (2, x², 4)",detail:"Check the midpoint and half-length after renaming an endpoint and reimporting its construction.",
    native:"Scratch graph → Scene Script → graph",external:"Mean and EuclideanDistance",lab:"Commands"},
  editreplay:{title:"D-47 · Edit replay",input:"Box widths 4, 5 + x², 6, then undo twice",detail:"Check width and volume at each edit and undo using a fixed height of 2 and depth of 3.",
    native:"Scene Script, commands and recorded history",external:"Cuboid and Volume",lab:"Commands"},
  scenebounds:{title:"D-44 · Scene Script bounds",input:"Nine translated Scene Script boxes with width 1 + x²",detail:"Compare the lower and upper corners of the generated Geometry meshes after translation.",
    native:"Scene Script projection and procedural box meshes",external:"Cuboid and RegionBounds",lab:"Commands"},
  journeyroots:{title:"D-45 · Journey roots",input:"Algebra Journey with a cubic and its derivative",detail:"Compare derivative coefficients, exact real roots, plotted values and slopes.",
    native:"Translated Journey plan and curve probes",external:"D, Solve and CoefficientList",lab:"Commands"},
  boxmetrics:{title:"D-42 · Box measurements",input:"Nine procedural boxes with width 1 + 2x²",detail:"Compare volume, surface area and space diagonal after applying the program to an isolated scene.",
    native:"Committed box dimensions and solid measures",external:"Cuboid, Volume, SurfaceArea and Norm",lab:"Commands"},
  programplots:{title:"D-43 · Derivative tangents",input:"Quartic derivative and box dimensions",detail:"Compare curve ordinates, tangent slopes and intercepts, then check all three box dimensions.",
    native:"Committed dimensions and native graph probes",external:"D and exact substitution",lab:"Commands"},
  definitions:{title:"D-40 · Session definitions",input:"An immediate derivative and a reassigned polynomial",detail:"Compare the original formula, the saved derivative and the new formula at nine points.",
    native:"Session snapshots and single-rule replacement",external:"Set, D and ReplaceAll",lab:"Commands"},
  sessionplots:{title:"D-41 · Plot and box width",input:"A derivative plot and a box dimension",detail:"Compare graph ordinates, tangents, interval endpoints and the proposed width before scene edits.",
    native:"Graph probes and the Geometry width command",external:"D, interval endpoints and substitution at 2",lab:"Commands"},
  rationals:{title:"D-38 · Rational arithmetic",input:"Reduced fractions at nine half-integers",detail:"Compare signed numerators, positive denominators and an exact sum.",
    native:"Reduced integer pairs in the native AST",external:"Rational, Numerator and Denominator",lab:"Commands"},
  reductions:{title:"D-39 · Factor and Simplify",input:"Repeated factors, trig identity and real square root",detail:"Check the values of factored and simplified expressions across zero.",
    native:"Rational polynomial factors and guarded rewrites",external:"Factor and Simplify over the reals",lab:"Commands"},
  derivatives:{title:"D-36 · Differentiation",input:"Sine, composition, powers and product",detail:"First through third derivatives at nine real points.",
    native:"Held D with native differentiation rules",external:"D before numerical substitution",lab:"Commands"},
  polynomials:{title:"D-37 · Polynomials",input:"Cubic times linear and a quadratic integrand",detail:"Expansion, zero-constant primitive and oriented integrals from 1 to x.",
    native:"Exact rational polynomial algebra",external:"Expand and Integrate before sampling",lab:"Commands"},
  solids3d:{title:"D-34 · Solid regions",input:"Sphere, box, tilted cylinder and cone",detail:"Four sizes per shape. Check enclosed volume, total surface area and centroid.",
    native:"Closed solid formulas in world coordinates",external:"Volume, SurfaceArea and RegionCentroid",lab:"Commands"},
  transforms3d:{title:"D-35 · Composition",input:"Scale, rotate and translate about different pivots",detail:"Five angles. Check eight cuboid corners, both cone endpoints and the centroid.",
    native:"Compose frames with Show and nested transforms",external:"Transformation functions applied to original points",lab:"Commands"},
  curveinvariants:{title:"GC-19 · Curve invariants",input:"Circle, two helices, cusp, node and double traversal",detail:"Increasing t in radians, right-handed XYZ. Reference evaluated at 40 digits and compared numerically in binary64.",native:"Curve differential fields and Graph probes",external:"Exact derivatives and a speed integral",lab:"Commands"},
  graphplots:{title:"D-32 · Curve probes",input:"Sine, cosine, figure eight and log polynomial",detail:"Nine positions and derivatives per curve. Derivatives use the original variable.",
    native:"Held expressions and automatic derivatives",external:"Differentiate symbolically before sampling",lab:"Commands"},
  graphcontrols:{title:"D-33 · Controls and overlays",input:"Two curves, five settings and one static overlay",detail:"Both curves at 0, π/4 and 2π/3. Scatter points, circle and polygon follow drawing order.",
    native:"Manipulate, Show and ordered layers",external:"Exact substitutions and graphics coordinates",lab:"Commands"},
  surfaceplots:{title:"D-30 · Surface plots",input:"Torus, catenoid, bilinear patch and waves",detail:"Seven samples per chart. Geometry entries are the area element, Gaussian curvature and signed mean curvature.",
    native:"Held coordinates → editable document → automatic derivatives",
    external:"Symbolic derivatives and the shape operator",lab:"Commands"},
  surfaceatlas:{title:"D-31 · Atlas parity",input:"Three ring tori and a catenoid",detail:"Compare typed and Atlas charts separately. Each row has area element, K, H and principal curvatures k₁ ≥ k₂.",
    native:"Atlas and command documents on the same parameter grid",
    external:"Closed-form principal curvatures",lab:"Commands"},
  gates:{title:"D-28 · Gates",input:"|00⟩ → H → CNOT → S",detail:"Four circuit snapshots, five squared fidelities and nine numeric cell examples. Gate order follows the wire labels from left to right.",
    native:"Density updates, qubit determinants and the native command evaluator",
    external:"Exact ket evolution, product spectra and numeric commands",lab:"Density"},
  teleportation:{title:"D-29 · Teleportation",input:"Three messages × seven resources",detail:"Four noise levels on Φ+ followed by a phased pair, a product and a partially entangled pair. Outcomes are ordered 00, 01, 10, 11.",
    native:"CNOT and H, measurement blocks and conditional X and Z",
    external:"Bell projections and a six-state mean",lab:"Density"},
  channels:{title:"D-26 · Channels",input:"Local channels and fixed Pauli counts",detail:"Dephasing, relaxation and depolarization in order. Choi uses the first qubit and the phased Bell probe uses the second. Includes two single and two joint reconstructions.",
    native:"Kraus maps, six probes, linear inversion and physical projection",
    external:"Direct channel matrices and analytic reference states",lab:"Density"},
  bell:{title:"D-27 · Bell",input:"Phased Bell pair, singlet, partial pair and product",detail:"Five white noise levels on the phased pair followed by three controls. Compare all four joint distributions, optimal scores, concurrence and noise limits.",
    native:"Pauli moments, optimized settings and Hermitian spin-flip dilation",
    external:"Spin projectors, SingularValueList and spin-flip eigenvalues",lab:"Density"},
  spectral:{title:"D-21 · Evolution",input:"H = X ⊗ X, ψ₀ = |00⟩",detail:"Five times from 0 to π/2. Matrices use row order with real and imaginary parts interleaved.",
    native:"Jacobi rotations → spectral reconstruction → scaling and squaring check",
    external:"Eigenvalues and MatrixExp",lab:"Spectral"},
  density:{title:"D-22 · Density",input:"(|00⟩ − i|11⟩)/√2",detail:"Five noise fractions followed by the product state (|00⟩ + i|10⟩)/√2. The last state distinguishes A from B.",
    native:"Projector → partial traces → partial transpose → negativity",
    external:"TensorContract, Transpose and Eigenvalues",lab:"Density"}
} as const;
const display=(x:number)=>Number(x.toPrecision(8)).toString();
type Replay=ReturnType<typeof readReferenceFile>;

export function ArchitectureReferences({open,symbolic=false,surfaces=false,graphs=false,solids=false}:{symbolic?:boolean;solids?:boolean;graphs?:boolean;surfaces?:boolean;open?:(kind:LabTarget)=>void}){
  const [kind,choose]=useState<ReferenceKind>(symbolic?"derivatives":solids?"solids3d":graphs?"graphplots":surfaces?"surfaceplots":"spectral");
  return <section className="arch-ref" aria-label={symbolic?"Symbolic reference checks":solids?"Solid reference checks":graphs?"Graph reference checks":surfaces?"Surface reference checks":"Quantum reference checks"}>
    <div className="architecture-nav-actions">
      {(symbolic?["derivatives","polynomials","reductions","rationals","definitions","sessionplots","boxmetrics","programplots","scenebounds","journeyroots","graphidentity","editreplay"] as const:solids?["solids3d","transforms3d"] as const:graphs?["graphplots","graphcontrols","curveinvariants"] as const:surfaces?["surfaceplots","surfaceatlas"] as const:["spectral","density","channels","bell","gates","teleportation"] as const).map(k=><button type="button" aria-pressed={kind===k} key={k}
        onClick={()=>choose(k)}>{experiments[k].title}</button>)}
    </div>
    <Experiment key={kind} kind={kind} open={open}/>
  </section>;
}
function Experiment({kind,open}:{kind:ReferenceKind;open?: (kind:LabTarget)=>void}){
  const info=experiments[kind],native=useMemo(()=>nativeReference(kind),[kind]);
  const [replay,setReplay]=useState<Replay>();
  const [error,setError]=useState("");
  const [field,focus]=useState(Object.keys(native.series)[0]);
  const [index,select]=useState(0);
  const [onlyFailed,filter]=useState(false);
  const generation=useRef(0);
  function show(name:string,i=0){focus(name);select(i);}
  function clear(){
    generation.current++;setError("");setReplay(undefined);filter(false);show(Object.keys(native.series)[0]);
  }
  async function load(file:File){
    clear();
    const id=generation.current;
    try{
      if(file.size>512000)throw Error("Reference record exceeds 512 KB.");
      const text=await file.text();
      if(id!==generation.current)return;
      const record=readReferenceFile(kind,text);
      setReplay(record);
      const worst=record.result.groups.reduce((a,b)=>a.worst.error>=b.worst.error?a:b);
      show(worst.field,worst.worst.index);
    }catch(e){if(id===generation.current)setError(String(e));}
  }
  const group=replay?.result.groups.find(g=>g.field===field);
  const row=group?.rows[index];
  const count=Object.values(native.series).reduce((n,a)=>n+a.length,0);
  const values=native.series[field];
  const scale=58/Math.max(1,...values.map(Math.abs));
  return <>
    <div className="arch-ref-flow">
      <article><h3>1 · Input</h3><strong>{info.input}</strong><p>{info.detail}</p>
        <small>{kind==="graphidentity"||kind==="editreplay"||kind==="scenebounds"||kind==="journeyroots"||kind==="boxmetrics"||kind==="programplots"||kind==="definitions"||kind==="sessionplots"||kind==="rationals"||kind==="reductions"||kind==="derivatives"||kind==="polynomials"?"x":kind==="solids3d"?"Size":kind==="transforms3d"?"Angle / π":kind==="graphcontrols"?"Control":kind==="spectral"?"Time":kind==="channels"?"Strength":kind==="gates"?"Stage":info.lab==="Commands"?"Parameter fraction":"Noise"} · {native.grid.map(display).join(" · ")}</small></article>
      <article><h3>2 · Native</h3><p>{info.native}</p><p>{count} real values · basis {native.basis.join(", ")}</p>
        {open&&<button type="button" onClick={()=>open(info.lab==="Commands"?"commands":kind==="spectral"?"spectral":"density")}>Open {info.lab}{info.lab==="Commands"?"":" example"}</button>}</article>
      <article><h3>3 · Wolfram</h3><p>{info.external}</p><code>npm run math:wolfram -- --allow-wolfram --{kind}</code>
        <p>Run locally with Wolfram Engine, then load {kind}.json below.</p></article>
    </div>
    <div className="arch-ref-review">
      <article>
        <h3>4 · Compare results</h3>
        <label>Load {kind}.json <input type="file" accept=".json,application/json" onChange={e=>{
          const file=e.target.files?.[0];e.target.value="";if(file)void load(file);
        }}/></label>
        <p role="status">{replay?(replay.result.passes?"Agreement":"Discrepancy")+" · "+replay.result.count+" entries · maximum error "+display(replay.result.maxError):"Native only · no external result loaded"}</p>
        {error&&<p role="alert">{error}</p>}
        {replay&&<>
          <small>Reported commit {replay.commit} · run {replay.runId}. The source is unauthenticated. Native values and differences are recomputed here.</small>
          <div className="architecture-nav-actions">
            <label><input type="checkbox" checked={onlyFailed} disabled={replay.result.passes} onChange={e=>{
              filter(e.target.checked);
              const failed=replay.result.groups.find(g=>!g.passes);
              if(failed&&e.target.checked)show(failed.field,failed.worst.index);
            }}/> Mismatches only</label>
            <button type="button" onClick={clear}>Clear receipt</button>
          </div>
        </>}
        <div className="arch-engine-scroll"><table aria-label="Reference groups">
          <thead><tr><th>Quantity</th><th>Count</th><th>Max |Δ|</th><th>Check</th></tr></thead>
          <tbody>{Object.entries(native.series).map(([name,array])=>{
            const g=replay?.result.groups.find(v=>v.field===name);
            if(onlyFailed&&g?.passes)return null;
            return <tr key={name}><td><button type="button" aria-pressed={field===name}
              onClick={()=>show(name,g?.worst.index)}>{name}</button></td>
              <td>{array.length}</td><td>{g?display(g.worst.error):"—"}</td><td>{g?g.passes?"Pass":"Mismatch":"Pending"}</td></tr>;
          })}</tbody>
        </table></div>
      </article>
      <article>
        <h3>5 · Inspect {field}</h3>
        <p>Choose an entry below. Loading a receipt selects the largest absolute difference.</p>
        <svg viewBox="0 0 360 142" role="img" aria-label="Native values and reference points">
          <path d="M10 70H350" stroke="currentColor" opacity=".3"/>
          {values.map((v,i)=>{
            const x=12+336*i/(values.length-1);
            const point=group?.rows[i];
            return <g key={i}>
              <path d={"M"+x+" 70v"+(-v*scale)} stroke="var(--arch-accent)" strokeWidth={Math.min(10,250/values.length)}/>
              {point&&<circle cx={x} cy={70-Math.max(-65,Math.min(65,point.reference*scale))} r={point.passes?2:4} fill={point.passes?"#1b8861":"#d65d13"}/>}
              {i===index&&<path d={"M"+x+" 2V138"} stroke="currentColor" strokeDasharray="3 3"/>}
            </g>;
          })}
        </svg>
        <label>Entry {index} of {values.length-1} (zero-based)
          <input type="range" min={0} max={values.length-1} aria-label="Reference entry" value={index} onChange={e=>select(Number(e.target.value))}/>
        </label>
        <dl><dt>Native</dt><dd>{display(values[index])}</dd>
          <dt>Imported</dt><dd>{row?display(row.reference):"—"}</dd>
          <dt>Absolute error</dt><dd>{row?display(row.error):"—"}</dd>
          <dt>Tolerance</dt><dd>{referenceTolerance}</dd></dl>
        {group&&<button type="button" onClick={()=>select(group.worst.index)}>Inspect largest difference</button>}
      </article>
    </div>
  </>;
}
