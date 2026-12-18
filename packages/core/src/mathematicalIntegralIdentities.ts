import {integrateEmbedded} from "./mathematicalEmbeddedQuadrature";
import {parseMathematicalExpression} from "./mathematicalParser";

const tau=2*Math.PI;
type Point=[number,number,number];
const minus=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Point,b:Point):Point=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function angle(a:Point,b:Point,c:Point){
  const u=minus(b,a),v=minus(c,a);
  return Math.atan2(Math.hypot(...cross(u,v)),dot(u,v));
}
function integral(text:string,end:number,scale:number){
  const p=parseMathematicalExpression(text,[{id:"t",name:"t"}]);
  if(!p.ok)throw Error(p.diagnostic.message);
  const r=integrateEmbedded({expression:p.ast,variable:"t",lower:0,upper:end,absoluteTolerance:1e-11});
  if(r.status!=="converged"||r.estimate===null)throw Error(r.reason);
  return {value:scale*r.estimate,errorEstimate:Math.abs(scale)*r.estimatedError!,evaluations:r.evaluations};
}

/** Unit sphere F=X, unit disk G=(-y,x,0), ring torus R=3 and r=1.
 * Orientation +1 means outward sphere, upward disk and counterclockwise rim.
 * K dA uses unsigned surface area and is invariant under normal reversal. */
export function inspectIntegralIdentities(n:number,orientation:1|-1){
  if(!Number.isInteger(n)||n<8||n>256||n%2||![1,-1].includes(orientation))
    throw Error("Use an even resolution from 8 to 256 and orientation ±1.");
  let flux=0,line=0,curl=0;
  const defect=new Float64Array(n*n).fill(tau);
  const sphere=(i:number,j:number):Point=>{
    const a=tau*i/n,b=tau*j/n;
    if(j===0||j===n/2)return [0,0,j===0?1:-1];
    return [Math.sin(b)*Math.cos(a),Math.sin(b)*Math.sin(a),Math.cos(b)];
  };
  const torus=(k:number):Point=>{
    const u=tau*(k%n)/n,v=tau*Math.floor(k/n)/n;
    return [(3+Math.cos(v))*Math.cos(u),(3+Math.cos(v))*Math.sin(u),Math.sin(v)];
  };
  const points=Array.from({length:n*n},(_,k)=>torus(k));
  function face(i:number,j:number,k:number){
    const a=points[i],b=points[j],c=points[k];
    defect[i]-=angle(a,b,c);defect[j]-=angle(b,c,a);defect[k]-=angle(c,a,b);
  }
  for(let i=0;i<n;i++){
    const next=(i+1)%n;
    const a:Point=[Math.cos(tau*i/n),Math.sin(tau*i/n),0];
    const b:Point=[Math.cos(tau*next/n),Math.sin(tau*next/n),0];
    line+=dot([-(a[1]+b[1])/2,(a[0]+b[0])/2,0],minus(b,a));
    curl+=dot([0,0,2],cross(a,b))/2;
    for(let j=0;j<n/2;j++){
      // Integrating X·n on a planar face gives det(a,b,c)/2.
      const p=sphere(i,j),q=sphere(i,j+1),r=sphere(next,j+1),s=sphere(next,j);
      flux+=(dot(p,cross(q,r))+dot(p,cross(r,s)))/2;
    }
    for(let j=0;j<n;j++){
      const lo=j*n,hi=((j+1)%n)*n;
      face(lo+i,lo+next,hi+next);face(lo+i,hi+next,hi+i);
    }
  }
  const row=(reference:number,continuous:ReturnType<typeof integral>,discrete:number)=>({
    reference,continuous,discrete,absoluteError:Math.abs(reference-discrete)
  });
  return {n,orientation,
    sphereFlux:row(orientation*2*tau,integral("sin(t)",Math.PI,orientation*tau),orientation*flux),
    circulation:row(orientation*tau,integral("cos(t)^2+sin(t)^2",tau,orientation),orientation*line),
    curlFlux:row(orientation*tau,integral("2*t",1,orientation*tau),orientation*curl),
    torusTotalK:row(0,integral("cos(t)",tau,tau),defect.reduce((a,b)=>a+b,0)),
    torusVertices:defect.length,sphereFaces:n*(n-2)};
}
