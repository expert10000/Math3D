import { useState, type CSSProperties, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { RH_STUDIES, type RHStudyId, type RHStudyState } from "@math3d/core";
import "./rhWorkspace.css";
import { rhPreparedScenes } from "./rhPreparedScenes";

const groups = [
  ["Powers & series", "RH-S01", "RH-S02", "RH-S03", "RH-S04", "RH-S05", "RH-S06"],
  ["Complex analysis", "RH-S07", "RH-S08", "RH-S09", "RH-S10", "RH-S11"],
  ["Arithmetic & symmetry", "RH-S12", "RH-S13", "RH-S14"],
] as const;
const shortcuts = [["Zeta","RH-S07"],["Critical Strip","RH-S09"],["Hardy Z","RH-S10"],["Zeros","RH-S11"],["Euler Product","RH-S12"],["Xi","RH-S13"],["Prime Distribution","RH-S14"]] as const;
const lessons = [
  { title: "Completed xi", tex: String.raw`\xi(s)=\tfrac12 s(s-1)\pi^{-s/2}\Gamma(s/2)\zeta(s)`, definition: "The completed function combines zeta with a Gamma factor and removes its simple pole.", derivation: "Near s = 1, (s − 1)ζ(s) tends to one. Substituting Γ(1/2) = √π gives ξ(1) = 1/2. Reflection gives the same value at zero.", example: "Open the symmetry study and compare the two completed values at s and 1 − s. Check the evaluation methods before interpreting their difference.", study:"RH-S13" },
  { title: "Prime-power jumps", tex: String.raw`\psi(x)=\sum_{p^k\le x}\log p`, definition: "Each prime power contributes the logarithm of its underlying prime.", derivation: "The logarithmic derivative of the Euler product expands each prime factor into a geometric series, contributing log p at each positive power of p.", example: "At x = 8 the step has size log 2 because 8 = 2³. The midpoint comparison uses half this jump. Compare the finite zero sum at successive truncations.", study:"RH-S14" },
  { title: "Dirichlet series", tex: String.raw`\zeta(s)=\sum_{n=1}^{\infty} n^{-s},\quad \Re(s)>1`, definition: "The real part of s controls decay. Its imaginary part rotates each term in the complex plane.", derivation: "Writing s = σ + it gives n⁻ˢ = n⁻σ exp(−it log n). Taking magnitudes leaves n⁻σ, whose series converges for σ > 1.", example: "At s = 2 the sum is π²/6. Compare the finite sum and its tail in the convergence study.", study:"RH-S05" },
  { title: "Critical line", tex: String.raw`Z(t)=e^{i\theta(t)}\zeta\!\left(\tfrac12+it\right)`, definition: "Hardy Z is real on the real t axis. Its zeros correspond to zeta zeros on the critical line.", derivation: "The functional equation fixes the phase of ζ on the critical line. Multiplication by the compensating unit phase makes the result real while preserving its modulus.", example: "Inspect t near 14.134725. A small computed modulus gives a candidate. The separate Arb segment supplies a bounded enclosure.", study:"RH-S10" },
  { title: "Euler product", tex: String.raw`\zeta(s)=\prod_p(1-p^{-s})^{-1},\quad\Re(s)>1`, definition:"Each prime contributes one geometric factor.", derivation:"Expand each factor into its geometric series. Unique prime factorization makes each positive integer appear exactly once in the infinite expansion.", example:"At s = 2 the factors for 2 and 3 multiply to 3/2. Increase the cutoff to compare with ζ(2).", study:"RH-S12" },
] as const;
type Props = { state: RHStudyState; choose:(id:RHStudyId)=>void; prepare:(state:RHStudyState)=>void; changeLayout:(layout:NonNullable<RHStudyState["workspaceLayout"]>)=>void; changeMode:(view:RHStudyState["view"])=>void; close:()=>void;
  controls:ReactNode; inspector:ReactNode; surface:ReactNode; profile:ReactNode; domain:ReactNode; samples:ReactNode; comparison:ReactNode;
  report:(showViewer:()=>void)=>ReactNode; research:(open:(state:RHStudyState)=>void)=>ReactNode; precisionGrid?:ReactNode;
  openReference:(file:File)=>void; openPreset:(id:string)=>void; evidence:ReactNode; message:string|null; scope:string };
export function RHWorkspace(p:Props) {
  const layout=p.state.workspaceLayout ?? {count:2,left:210,right:286,primary:0};
  const [tab,setTab]=useState("Viewer");
  const [inspector,setInspector]=useState("Probe");
  const [lesson,setLesson]=useState(lessons.findIndex(item => item.study === "RH-S10"));
  const [query,setQuery]=useState("");
  const filter = query.trim().toLowerCase();
  const primary=layout.primary;
  const setPrimary=(primary:number)=>p.changeLayout({...layout,primary});
  const choose=(id:RHStudyId)=>{p.choose(id);setTab("Viewer");};
  function openLessonExample() {
    const study = lessons[lesson].study;
    const scene = rhPreparedScenes.find(item => item.open().id === study);
    if (scene) { p.prepare(scene.open()); setTab("Viewer"); }
    else choose(study);
  }
  const cards = [[p.surface ? "Height landscape" : "Component profile",p.surface || p.profile],
    [p.domain ? "Domain coloring" : "Source samples",p.domain || p.samples],
    [p.surface ? "Selected slice" : "Numerical comparison", p.surface ? p.profile : p.comparison || p.inspector],
    [p.domain ? "Source samples" : "Numerical evidence",p.domain ? p.samples : p.evidence]] as const;
  const divider=(side:"left"|"right")=>{
    const change=(x:number)=>p.changeLayout({...layout,[side]:Math.min(side==="left"?340:420,Math.max(side==="left"?160:220,x))});
    return <div role="separator" aria-label={"Resize "+side+" panel"} aria-orientation="vertical" aria-valuenow={layout[side]} tabIndex={0} className="rhw-divider"
      onKeyDown={e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();change(layout[side]+(e.key==="ArrowLeft"?-12:12)*(side==="left"?1:-1));}}}
      onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){
        const rect=e.currentTarget.parentElement!.getBoundingClientRect();change(side==="left"?e.clientX-rect.left:rect.right-e.clientX);}}}/>;
  };
  return <section className="rh-workbench" aria-label="RH Laboratory workspace" style={{"--nav":layout.left+"px","--inspector":layout.right+"px"} as CSSProperties}>
    <header><span className="rhw-mark">ζ</span><h1>RH Laboratory</h1><div className="rhw-modes">{(["guided","full","native"] as const).map(m=><button key={m} aria-pressed={p.state.view===m} onClick={()=>{p.changeMode(m);setInspector(m==="full"?"Parameters":"Probe");setTab(m==="guided"?"Theory":"Viewer");}}>{m}</button>)}</div><button onClick={p.close} aria-label="Close RH workspace">×</button></header>
    <nav className="rhw-tools" aria-label="Research tools">{shortcuts.map(([name,id])=><button key={id} aria-pressed={p.state.id===id} onClick={()=>choose(id)}>{name}</button>)}</nav>
    <div className="rhw-columns"><aside><h3>Study navigator</h3>
      <label className="rhw-study-search">Filter studies <input type="search" value={query} onChange={event=>setQuery(event.target.value)} /></label>
      {groups.map(([group,...ids])=>{
        const matches=ids.filter(id=>!filter || group.toLowerCase().includes(filter) || RH_STUDIES[id].title.toLowerCase().includes(filter));
        return !!matches.length && <details open key={group}><summary>{group}</summary>{matches.map(id=>
          <button key={id} aria-current={p.state.id===id?"page":undefined} onClick={()=>choose(id)}>{RH_STUDIES[id].title}</button>)}</details>;
      })}</aside>{divider("left")}
    <main><nav>{["Viewer","Theory","Research Library","Experiments",...(p.precisionGrid ? ["Precision grid"] : [])].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
    <div className="rhw-title"><h2>{tab==="Viewer"?RH_STUDIES[p.state.id].title:tab}</h2>{tab==="Viewer"&&<select aria-label="Viewer layout" value={layout.count} onChange={e=>p.changeLayout({...layout,count:Number(e.target.value)})}><option value={1}>Single view</option><option value={2}>Split view</option><option value={4}>Quad view</option></select>}</div>
    {tab==="Precision grid" ? p.precisionGrid : tab==="Experiments" ? p.research(next=>{p.prepare(next);setTab("Viewer");}) :
    tab==="Viewer"?<><div className="rhw-readout"><span>σ <b>{["RH-S10", "RH-S11"].includes(p.state.id) ? "1/2" : p.state.sigma}</b></span><span>t <b>{p.state.t}</b></span><span>Precision <b>binary64</b></span></div>
    <div className="rhw-views" data-count={layout.count}>{Array.from({length:layout.count},(_,i)=>{const index=(i+primary)%4;return <article key={index}><h4>{i===0?<select aria-label="Primary viewer" value={primary} onChange={e=>setPrimary(Number(e.target.value))}>{cards.map(([name],j)=><option key={j} value={j}>{name}</option>)}</select>:cards[index][0]}</h4>{cards[index][1]}</article>;})}</div><p>{p.scope}</p></>:
    tab==="Theory"?<article className="rhw-reading"><label>Topic <select value={lesson} onChange={e=>setLesson(Number(e.target.value))}>{lessons.map((l,i)=><option key={l.title} value={i}>{l.title}</option>)}</select></label><div dangerouslySetInnerHTML={{__html:katex.renderToString(lessons[lesson].tex,{displayMode:true})}}/><h3>Definition</h3><p>{lessons[lesson].definition}</p><h3>Derivation</h3><p>{lessons[lesson].derivation}</p><h3>Worked example</h3><p>{lessons[lesson].example}</p><button onClick={openLessonExample}>Explore this example</button><p><a href="https://dlmf.nist.gov/25" target="_blank" rel="noreferrer">NIST DLMF · Zeta and related functions</a></p></article>:<article className="rhw-reading"><h3>Chapter navigation</h3><div className="rhw-tools">
      <button onClick={()=>p.openPreset("dirichlet-series")}>Dirichlet series</button>
      <button onClick={()=>p.openPreset("first-zero-neighborhood")}>Critical line</button></div>
      <h4>Mathematical lessons</h4><nav aria-label="Library lessons">{lessons.map((item, index) =>
        <button key={item.title} onClick={() => { setLesson(index); setTab("Theory"); }}>{item.title}</button>)}</nav>
      <h4>Prepared experiments</h4><nav aria-label="Prepared experiments">{rhPreparedScenes.map(scene =>
        <button key={scene.id} onClick={() => { p.prepare(scene.open()); setTab("Viewer"); }}>{scene.caption}</button>)}</nav>
      <p>Bind a pinned chapter or declaration to this experiment using its Proof Explorer reference.</p>
      <label>Open authorized chapter reference <input type="file" accept=".json" onChange={event=>{
        const file=event.target.files?.[0]; if(file)p.openReference(file); event.target.value="";
      }}/></label>{p.report(()=>setTab("Viewer"))}</article>}
    {p.message&&<p role="status">{p.message}</p>}</main>{divider("right")}
    <aside><h3>Numerical inspector</h3><nav>{["Probe","Parameters","Evidence"].map(t=><button key={t} aria-pressed={inspector===t} onClick={()=>setInspector(t)}>{t}</button>)}</nav>
    {inspector==="Probe"?p.inspector:inspector==="Parameters"?p.controls:p.evidence}</aside></div>
  </section>;
}
