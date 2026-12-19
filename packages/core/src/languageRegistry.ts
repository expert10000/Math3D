import {languageCatalog} from "./languageCatalog";
import {validateReservedHeads,type LanguageEffect,type LanguageProfile} from "./languageDocument";

export const languageSource="8b6b9543586d4c3867db38c68a287eb670d2f69d";
export const languageHandlers={
  scalar:"nativeSymbolic.ts",numeric:"nativeCommands.ts",graph:"nativeGraphCommands.ts",
  surface:"nativeSurfaceCommands.ts",solid:"nativeSolidCommands.ts",graphics:"nativeCommands.ts"
} as const;
export type LanguageHandler=keyof typeof languageHandlers;
export type CommandDescriptor={
  id:string;head:string;version:1;profile:LanguageProfile;handler:LanguageHandler|null;effect:LanguageEffect;
  signatures:string[];arity:readonly [number,number];held:number[];options:Record<string,string>;
  domain:string;precision:string;fixtures:string[];examples:string[];operation:string;help:string;
};
const routes=new Map<string,{handler:LanguageHandler;arity:[number,number]}>();
function admit(handler:LanguageHandler,names:string,min:number,max=min){
  for(const name of names.split(" ")){
    if(routes.has(name))throw Error("Duplicate route "+name);
    routes.set(name,{handler,arity:[min,max]});
  }
}
admit("scalar","Rational",2);
admit("scalar","D Set SetDelayed ReplaceAll Rule",2);
admit("scalar","Expand Factor Clear Abs Exp Log",1);
admit("scalar","Simplify",1,2);
admit("scalar","Solve",2,3);
admit("scalar","CompoundExpression",2,32);
admit("numeric","Plus Times Power",2);
admit("numeric","List",1,255);
admit("numeric","Dot",2,255);
admit("numeric","Sin Cos Sqrt Total N Det Transpose Inverse IdentityMatrix DiagonalMatrix Diagonal HadamardMatrix Conjugate Norm Normalize PauliMatrix Tr ConjugateTranspose M3DConcurrence M3DCHSHMaximum M3DCorrelationTensor M3DTeleportationAverage",1);
admit("numeric","LinearSolve UnitVector MatrixPower KroneckerProduct M3DQubitFidelity M3DTeleport",2);
admit("numeric","Eigenvalues",1,2);
admit("numeric","M3DCNOT",0);
admit("numeric","M3DCorrelation",3);
admit("numeric","M3DCHSH",5);
admit("graph","Plot ParametricPlot",2);
admit("graph","Graphics ListPlot ListLinePlot",1);
admit("solid","Graphics3D",1);
admit("graphics","Point Line Polygon",1);
admit("graph","Circle",0,2);
admit("solid","Sphere Cuboid Cylinder Cone",0,2);
admit("solid","Tube",1,2);
admit("solid","Scale",2,3);
admit("solid","Translate",2);
admit("solid","Rotate",3,4);
admit("graphics","Show",1,16);
admit("graphics","Manipulate",2);
admit("surface","Plot3D ParametricPlot3D",3);
admit("surface","M3DSurfacePoint M3DCurvature M3DMeanCurvature",2);
const binds:Record<string,number[]>={D:[1,2],Solve:[1,2],Set:[1],SetDelayed:[1,2],Clear:[1],
  Plot:[1,2],ParametricPlot:[1,2],Plot3D:[1,2,3],ParametricPlot3D:[1,2,3],Manipulate:[1,2]};
const operations:Record<string,string>={D:"math.symbolic.differentiate",Simplify:"math.symbolic.simplify",
  Factor:"factorMathematicalExpression",Expand:"mathematicalPolynomialFromAst",Solve:"solveMathematicalEquation"};
const forms:Record<string,string>={ListLinePlot:"ListLinePlot[{1,4,9}]",Cylinder:"Cylinder[{{0,0,0},{0,0,2}},1]",
  Cone:"Cone[{{0,0,0},{0,0,2}},1]",Tube:"Tube[{{0,0,0},{1,1,1}},.1]",Translate:"Translate[Sphere[],{1,2,3}]",
  Rotate:"Rotate[Cuboid[],Pi/4,{0,0,1}]",Scale:"Scale[Sphere[],2]",Cuboid:"Cuboid[]",
  Point:"Point[{1,2,3}]",Line:"Line[{{0,0,0},{1,1,1}}]",Polygon:"Polygon[{{0,0,0},{1,0,0},{0,1,0}}]"};
const names=[...new Set<string>([...languageCatalog.map(c=>c.head),...routes.keys()])];
function descriptor(head:string):CommandDescriptor{
  const catalog=languageCatalog.filter(f=>f.head===head),route=routes.get(head);
  const handler=route?.handler??null,arity=route?.arity??[0,0];
  const scalar=handler==="scalar",graphic=["solid","graph","graphics","surface"].includes(handler??"");
  const effect:LanguageEffect=["Set","SetDelayed","Clear","CompoundExpression"].includes(head)?"session":graphic?"preview":"pure";
  const signatures:string[]=catalog.map(c=>c.signature);
  if(["Point","Line","Polygon"].includes(head))signatures.push(forms[head]);
  if(!signatures.length)signatures.push(forms[head]??head+"["+Array.from({length:arity[0]},(_,i)=>"arg"+(i+1)).join(",")+"]");
  const profile:LanguageProfile=head.startsWith("M3D")?"M3D":catalog[0]?.profile??(graphic?"WL-Graphics":"WL-Core");
  const domain=!handler?"unavailable":head==="Solve"?"Univariate rational polynomial, Complexes or Reals":
    ["Factor","Expand"].includes(head)?"Univariate rational polynomial":scalar?"Bounded scalar expressions":
    graphic?"Finite real coordinates":"Numeric, subject to shape and context checks";
  return {id:"math3d.v1."+head,head,version:1,profile,handler,signatures,arity,held:binds[head]??[],options:{},
    domain,precision:!handler?"unavailable":scalar?"symbolic":"binary64",effect,fixtures:catalog.map(c=>c.id),
    examples:[...(forms[head]?[forms[head]]:[]),...catalog.map(c=>c.input)],operation:operations[head]??head,
    help:signatures.join(" or ")+" · "+domain};
}
export function validateCommandRegistry(entries:readonly CommandDescriptor[]){
  validateReservedHeads(entries.map(d=>d.head));
  const ids=new Set<string>(),fixtures=new Set<string>();
  for(const d of entries){
    const canonical=descriptor(d.head);
    if(!names.includes(d.head)||ids.has(d.id)||Object.keys(d).some(k=>!Object.hasOwn(canonical,k))||
      JSON.stringify(canonical)!==JSON.stringify(d))throw Error("Invalid signature or handler "+d.id);
    ids.add(d.id);
    for(const id of d.fixtures){
      if(fixtures.has(id)||!languageCatalog.some(c=>c.id===id&&c.head===d.head))throw Error("Invalid fixture "+id);
      fixtures.add(id);
    }
  }
}
export const commandRegistry=names.map(descriptor);
validateCommandRegistry(commandRegistry);
export function suggestCommands(prefix:string){
  return commandRegistry.filter(d=>d.head.toLowerCase().startsWith(prefix.toLowerCase())).sort((a,b)=>
    Number(!!b.handler)-Number(!!a.handler)||a.head.localeCompare(b.head));
}
export function planCommand(head:string,arity:number,options:string[]=[]){
  const entry=commandRegistry.find(d=>d.head===head);
  if(!entry)throw Error("LANG001 Unknown head "+head+". "+(suggestCommands(head)[0]?.help??""));
  if(!entry.handler)throw Error("LANG004 Unavailable in this profile. "+entry.help);
  if(options.some(k=>!Object.hasOwn(entry.options,k)))throw Error("LANG003 Unsupported option. "+entry.help);
  if(!Number.isSafeInteger(arity)||arity<entry.arity[0]||arity>entry.arity[1])throw Error("LANG002 Wrong argument count. "+entry.help);
  return {...entry,handler:entry.handler,provider:"native" as const,limits:{characters:1024,tokens:256},defaults:{...entry.options}};
}
