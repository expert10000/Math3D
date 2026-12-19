import {requireBoundedMathData} from "./mathematicalCertificate";

export type Amplitude=[number,number];
export type TwoState=[Amplitude,Amplitude];
export type TwoStateInput={
  version:1; basis:["0","1"]; units:"dimensionless"; hbar:1;
  matrix:[TwoState,TwoState]; initial:TwoState; times:number[];
};
export function pauliXStudy():TwoStateInput{
  return {version:1,basis:["0","1"],units:"dimensionless",hbar:1,
    matrix:[[[0,0],[1,0]],[[1,0],[0,0]]],initial:[[1,0],[0,0]],
    times:Array.from({length:17},(_,i)=>i*Math.PI/8)};
}
const pair=(z:unknown):z is Amplitude=>Array.isArray(z)&&z.length===2&&
  [z[0],z[1]].every(x=>Number.isFinite(x)&&Math.abs(x)<=8);
const vector=(v:unknown):v is TwoState=>Array.isArray(v)&&v.length===2&&pair(v[0])&&pair(v[1]);
const norm2=([x,y]:Amplitude)=>x*x+y*y;

export function readTwoState(raw:unknown):TwoStateInput{
  requireBoundedMathData(raw);
  const x=raw as TwoStateInput;
  if(!x||Object.keys(x).sort().join()!=="basis,hbar,initial,matrix,times,units,version"||
    x.version!==1||x.units!=="dimensionless"||x.hbar!==1||JSON.stringify(x.basis)!=='["0","1"]')
    throw Error("Expected ordered basis |0⟩, |1⟩ and dimensionless ℏ = 1.");
  if(!Array.isArray(x.matrix)||x.matrix.length!==2||!vector(x.matrix[0])||!vector(x.matrix[1]))
    throw Error("Expected bounded 2 × 2 complex matrix.");
  const [[a,b],[c,d]]=x.matrix;
  if(a[1]!==0||d[1]!==0||b[0]!==c[0]||b[1]!==-c[1])throw Error("Hamiltonian must be Hermitian.");
  if(!vector(x.initial)||Math.abs(norm2(x.initial[0])+norm2(x.initial[1])-1)>1e-12)
    throw Error("Normalize the initial state.");
  if(!Array.isArray(x.times)||x.times.length<2||x.times.length>257||x.times[0]!==0||
    x.times.some((t,i)=>!Number.isFinite(t)||t>32||(i>0&&t<=x.times[i-1])))
    throw Error("Use 2–257 increasing times from zero through at most 32.");
  return structuredClone(x);
}

// Decompose the Hamiltonian as centre I + x σx + y σy + z σz.
export function twoStateSpectrum(raw:unknown){
  const input=readTwoState(raw);
  const [[a],[b,d]]=input.matrix;
  const centre=(a[0]+d[0])/2,z=(a[0]-d[0])/2,x=b[0],y=b[1];
  const radius=Math.hypot(x,y,z);
  return {input,centre,x,y,z,radius,energies:[centre-radius,centre+radius],gap:2*radius};
}

function observe(state:TwoState,h:ReturnType<typeof twoStateSpectrum>){
  const [[a,b],[c,d]]=state;
  const p0=norm2(state[0]),p1=norm2(state[1]);
  const bloch=[2*(a*c+b*d),2*(a*d-b*c),p0-p1];
  const energy=h.centre*(p0+p1)+h.x*bloch[0]+h.y*bloch[1]+h.z*bloch[2];
  return {state,p0,p1,bloch,energy,norm:p0+p1};
}

/** Constant Hamiltonian propagator. Keep the global phase for amplitude comparisons. */
export function propagateTwoState(raw:unknown){
  const h=twoStateSpectrum(raw);
  const {input,centre,radius,x,y,z}=h;
  const [[a,b],[c,d]]=input.initial;
  const action:TwoState=[[z*a+x*c+y*d,z*b+x*d-y*c],[x*a-y*b-z*c,x*b+y*a-z*d]];
  const samples=input.times.map(time=>{
    const f=Math.cos(radius*time),s=radius*time<1e-8?time:Math.sin(radius*time)/radius;
    const co=Math.cos(centre*time),si=Math.sin(centre*time);
    function amplitude(i:0|1):Amplitude{
      const re=f*input.initial[i][0]+s*action[i][1],im=f*input.initial[i][1]-s*action[i][0];
      return [co*re+si*im,co*im-si*re];
    }
    return {time,...observe([amplitude(0),amplitude(1)],h)};
  });
  const drift=(key:"norm"|"energy")=>Math.max(...samples.map(v=>Math.abs(v[key]-samples[0][key])));
  const normDrift=drift("norm"),energyDrift=drift("energy");
  if(!(normDrift<=1e-10&&energyDrift<=1e-9))throw Error("Conservation check failed.");
  return {input,energies:h.energies,gap:h.gap,samples,normDrift,energyDrift};
}

/** Independently evaluate dψ/dt = −iHψ using the original matrix.
 * Budget the substeps by a bound on the spectral radius. */
export function checkTwoStateEvolution(raw:unknown){
  const result=propagateTwoState(raw);
  const {matrix:[[a,b],[c,d]],initial}=result.input;
  const bound=Math.max(Math.abs(a[0]),Math.abs(d[0]))+Math.hypot(...b);
  const rate=([u,v,w,q]:number[])=>[
    a[0]*v+b[0]*q+b[1]*w, -a[0]*u-b[0]*w+b[1]*q,
    c[0]*v+c[1]*u+d[0]*q, -c[0]*u+c[1]*v-d[0]*w
  ];
  let state=initial.flat(),start=0,steps=0;
  const rows=result.samples.map(sample=>{
    const span=sample.time-start,count=Math.ceil(span*bound/.025);
    if(steps+count>26000)throw Error("Independent integration budget exceeded.");
    const dt=count?span/count:0;
    const shift=(k:number[],f:number)=>state.map((x,i)=>x+dt*f*k[i]);
    for(let i=0;i<count;i++){
      const k1=rate(state),k2=rate(shift(k1,.5)),k3=rate(shift(k2,.5)),k4=rate(shift(k3,1));
      state=state.map((x,j)=>x+dt*(k1[j]+2*k2[j]+2*k3[j]+k4[j])/6);
    }
    steps+=count;start=sample.time;
    const error=Math.hypot(...sample.state.flat().map((v,i)=>v-state[i]));
    return {time:start,p1:state[2]**2+state[3]**2,error};
  });
  const maxError=Math.max(...rows.map(r=>r.error));
  return {...result,check:{method:"RK4" as const,steps,rows,maxError,limit:3e-6,passes:maxError<=3e-6}};
}
