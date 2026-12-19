import {createVectorField3DDocument,vectorField3DExpression,structuralHash,parseMathematicalExpression,
  prepareMathematicalField,type VectorField3DSource} from "@math3d/core";

const axes=(["x","y","z"] as const).map(id=>({id,min:-4,max:4,includeMin:true,includeMax:true,unit:"1"}));
function native(expressions:string[]){
  const components=expressions.map(text=>{
    const p=parseMathematicalExpression(text,axes.map(({id})=>({id,name:id})));
    if(!p.ok)throw Error(p.diagnostic.message);
    return p.ast;
  });
  return prepareMathematicalField({kind:components.length===1?"scalar":"vector",axes,components});
}

export function verifyWolframField(raw:unknown){
  const vector=native(["-y","x","0"]).evaluate([1,2,3]);
  const gradient=native(["x^2+y^2+z^2"]).evaluate([1,1,1]).gradient;
  const derivative=native(["1/x"]).evaluate([1,0,0]).gradient?.[0];
  const expected={version:1,provider:"wolfram",domain:[-4,4],derivative:{coefficient:derivative,power:-2,exclude:[0]},
    gradientDiagonal:gradient,divergence:vector.divergence,curl:vector.curl};
  if(derivative!==-1||!gradient||gradient.some(x=>x!==2)||vector.divergence!==0||
    !Array.isArray(vector.curl)||vector.curl.join(",")!=="0,0,2"||structuralHash(raw)!==structuralHash(expected))
    throw Error("Wolfram field, derivative or domain disagrees with Native.");
  return {wire:expected,method:"native-forward-ad",fingerprint:structuralHash(expected)};
}

export function fieldTransfers(raw:unknown){
  const {wire,fingerprint}=verifyWolframField(raw);
  const formula=wire.derivative.coefficient+"/(x^2)";
  const [min,max]=wire.domain,zero=wire.derivative.exclude[0];
  const pieces=[{expression:formula,domain:{min,max:zero,includeMin:true,includeMax:false}},
    {expression:formula,domain:{min:zero,max,includeMin:false,includeMax:true}}];
  function field(kind:"curl"|"gradient",values:string[],unit:string){
    const component=(i:number)=>vectorField3DExpression(values[i],unit);
    return createVectorField3DDocument({
      axes:axes.map(({id:role,min,max,unit})=>({role,label:role,min,max,unit})) as unknown as VectorField3DSource["axes"],
      timeUnit:"s",field:{kind:"expressions",components:[component(0),component(1),component(2)]},seeds:[],
      display:{density:[5,5,5],maxGlyphs:512,magnitudeScale:1,colorBy:"speed"},
      solver:{absoluteTolerance:1e-6,relativeTolerance:1e-6,maxSteps:10000,maxTime:20}
    },{stableKey:{fingerprint,kind},title:"Wolfram · "+kind});
  }
  return {derivative:{formula,pieces,jobId:fingerprint},divergence:{formula:String(wire.divergence),
    domain:{min,max,includeMin:true,includeMax:true},jobId:fingerprint},
    gradient:field("gradient",wire.gradientDiagonal!.map((n,i)=>n+"*"+axes[i].id),"1/s"),
    curl:field("curl",(wire.curl as readonly number[]).map(String),"1/s")};
}
