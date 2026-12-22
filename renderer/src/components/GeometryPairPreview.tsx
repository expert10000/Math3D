import {geometryTriangle,type MeshInput,type GeometryIssue,type AdvancedGeometryPair} from "@math3d/core";
export const geometryPlanes=["xy","xz","yz"] as const;
export type GeometryPlane=typeof geometryPlanes[number];
export function GeometryPairPreview({mesh,issue,plane,setPlane}:{mesh:MeshInput;issue:GeometryIssue|AdvancedGeometryPair;plane:GeometryPlane;setPlane:(p:GeometryPlane)=>void}){
  const axes=plane.split("").map(c=>"xyz".indexOf(c));
  const triangles=[geometryTriangle(mesh,issue.faceA),geometryTriangle(mesh,issue.faceB)];
  const all=triangles.flat(),minX=Math.min(...all.map(p=>p[axes[0]])),maxX=Math.max(...all.map(p=>p[axes[0]])),minY=Math.min(...all.map(p=>p[axes[1]])),maxY=Math.max(...all.map(p=>p[axes[1]]));
  const scale=220/(Math.max(maxX-minX,maxY-minY)||1),x=(v:number)=>30+(v-minX)*scale,y=(v:number)=>260-(v-minY)*scale;
  return <section aria-label="Selected geometric face pair">
    <label>Local projection <select aria-label="Geometric projection" value={plane} onChange={e=>setPlane(e.target.value as GeometryPlane)}>{geometryPlanes.map(p=><option key={p}>{p}</option>)}</select></label>
    <p>Faces {issue.faceA} and {issue.faceB} · {issue.classification}. Orthographic local-coordinate projection; an apparent projected crossing is not independent intersection evidence.</p>
    <svg role="img" aria-label="Selected triangle pair projected in local coordinates" viewBox="0 0 280 282" style={{width:"100%",maxHeight:280}}>
      <path d="M25 25 V265 H265" fill="none" stroke="currentColor"/>
      <text x="260" y="278" textAnchor="end" fill="currentColor" fontSize="11">{plane[0]} (u)</text>
      <text x="8" y="14" fill="currentColor" fontSize="11">{plane[1]} (u)</text>
      {triangles.map((t,i)=><g key={i}><polygon points={t.map(p=>x(p[axes[0]])+","+y(p[axes[1]])).join(" ")} fill={i?"#b45309":"#0d9488"} fillOpacity=".24" stroke={i?"#b45309":"#0d9488"} strokeDasharray={i?"5 3":undefined} strokeWidth="2"/>
        {t.map((p,j)=><circle key={j} cx={x(p[axes[0]])} cy={y(p[axes[1]])} r="3" fill={i?"#b45309":"#0d9488"}/>)}</g>)}
    </svg>
    <p>Face {issue.faceA}: solid teal · Face {issue.faceB}: dashed orange</p>
  </section>;
}
