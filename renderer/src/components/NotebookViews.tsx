import {useMemo} from "react";
import type {Notebook, Result} from "../kernel/mathNotebook";
import {notebookScene} from "../kernel/mathNotebookScene";

export function NotebookViews({book,result}:{book:Notebook;result:Result}) {
  const scene=useMemo(()=>{
    try {return notebookScene(book,result);}
    catch(e){return (e as Error).message;}
  },[book,result]);
  if(typeof scene==="string") return <p role="alert">{scene}</p>;
  const {plot}=scene;
  const {a,b}=book.parameters;
  const cx=100+b*4;
  return <div className="notebook-views">
    <figure>
      <svg viewBox="0 0 500 205" role="img" aria-label="Notebook graph">
        <path stroke="currentColor" opacity=".45" d={`M38 ${plot.axisY}H478 M${plot.axisX} 23V168`}/>
        <path d={plot.path} fill="none" stroke="var(--arch-accent)" strokeWidth="3"/>
        <g fill="currentColor" fontSize="16"><text x="30" y="188">−3</text><text x="472" y="188">3</text>
          <text x="5" y="16">{plot.max.toPrecision(3)}</text><text x="5" y="160">{plot.min.toPrecision(3)}</text></g>
      </svg>
      <figcaption>Graph · {result.id}(x) = {result.formula}</figcaption>
    </figure>
    <figure>
      <svg viewBox="0 0 200 116" role="img" aria-label="Geometry sphere">
        <path d="M8 58H192 M100 5V111" stroke="currentColor" opacity=".45"/>
        <g fill="var(--arch-accent)" stroke="var(--arch-accent)">
          <circle cx={cx} cy="58" r={5*a} fillOpacity=".15"/>
          <ellipse cx={cx} cy="58" rx={5*a} ry={1.5*a} fill="none" strokeDasharray="3 2"/>
          <path d={`M${cx} 58h${5*a}`} strokeWidth="2"/>
        </g>
      </svg>
      <figcaption>Geometry · Radius {a}, centre ({b}, 0, 0)</figcaption>
    </figure>
    <figure>
      <svg viewBox="0 -50 590 250" role="img" aria-label="Profile extrusion">
        {Array.from({length:13},(_,i)=><path key={i} d={plot.path} fill="none" stroke="var(--arch-accent)"
          transform={`translate(${i*a*.7} ${-i*a*.5})`} strokeWidth={i%12?1.6:3} opacity={i%12?.38:1}/>)}
      </svg>
      <figcaption>Surface · Graph extruded {a} units along z</figcaption>
    </figure>
  </div>;
}
