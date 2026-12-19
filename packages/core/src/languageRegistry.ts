import {runSymbolicCommand} from "./nativeSymbolicCommands";
import {languageFixtures} from "./languageFixtures";
import {validateReservedHeads,type LanguageEffect,type LanguageProfile} from "./languageDocument";
import {getNativeMathematicalOperation} from "./nativeMathematicalOperationRegistry";
import {SCIENTIFIC_CAPABILITY_REGISTRY} from "./scientificCapabilityRegistry";
import {runGraphCommand} from "./nativeGraphCommands";
import {runSolidCommand} from "./nativeSolidCommands";
import {runSurfaceCommand} from "./nativeSurfaceCommands";
import {runNumericCommand} from "./nativeNumericCommands";

export const commandHandlers=Object.freeze({
  symbolic:runSymbolicCommand,numeric:runNumericCommand,graph:runGraphCommand,solid:runSolidCommand,surface:runSurfaceCommand,
  composite:(source:string)=>/\b(Graphics3D|Sphere|Cuboid|Cylinder|Cone|Tube)\s*\[/.test(source)
    ?runSolidCommand(source):runGraphCommand(source)
});
type Handler=keyof typeof commandHandlers;
export type CommandDescriptor=Readonly<{
  id:string;head:string;aliases:readonly string[];syntax:string;profile:LanguageProfile;handler:Handler|null;
  version:1;operation:string|null;arity:readonly [number,number];held:readonly number[];binders:readonly number[];
  effect:LanguageEffect;domain:string;exactness:string;options:Readonly<Record<string,number|string>>;
  limits:{characters:number;tokens:number};fixtures:readonly string[];example:string;help:string;
}>;

type Spec=[Handler,number,number?,string?];
const bindings=new Map<string,Spec>();
function bind(names:string,...spec:Spec){
  for(const name of names.split(" ")){
    if(bindings.has(name))throw Error("Duplicate head "+name);
    bindings.set(name,spec);
  }
}
bind("D","symbolic",2,2,"math.symbolic.differentiate");
bind("Expand","symbolic",1);
bind("Integrate","symbolic",2);
bind("N Det Inverse DiagonalMatrix Diagonal HadamardMatrix Conjugate Norm Normalize IdentityMatrix PauliMatrix Tr Transpose ConjugateTranspose Total Sqrt Sin Cos M3DCorrelationTensor M3DCHSHMaximum M3DConcurrence M3DTeleportationAverage","numeric",1);
bind("LinearSolve UnitVector MatrixPower M3DQubitFidelity M3DTeleport KroneckerProduct","numeric",2);
bind("Dot","numeric",2,128);
bind("Eigenvalues","numeric",1,2);
bind("M3DCNOT","numeric",0);
bind("M3DCorrelation","numeric",3);
bind("M3DCHSH","numeric",5);
bind("Plot ParametricPlot","graph",2);
bind("Graphics ListPlot ListLinePlot","graph",1);
bind("Show","composite",1,128);
bind("Manipulate","composite",2);
bind("Graphics3D Point Line Polygon","solid",1);
bind("Sphere Cuboid Cylinder Cone","solid",0,2);
bind("Translate","solid",2);
bind("Rotate","solid",3,4);
bind("Scale","solid",2,3);
bind("Tube","solid",1,2);
bind("Plot3D ParametricPlot3D","surface",3);
bind("M3DSurfacePoint M3DCurvature M3DMeanCurvature","surface",2);

function descriptor(head:string,spec?:Spec):CommandDescriptor{
  const catalog=languageFixtures.filter(f=>f.head===head);
  const handler=spec?.[0]??null;
  const min=spec?.[1]??0,max=spec?.[2]??min;
  const operation=spec?.[3]??null;
  const graphics=handler==="solid"||handler==="graph"||handler==="surface"||handler==="composite";
  const binders=head==="ParametricPlot3D"||head==="Plot3D"?[2,3]:
    ["D","Integrate","Plot","ParametricPlot","Manipulate"].includes(head)?[2]:[];
  const profile=head.startsWith("M3D")?"M3D":catalog[0]?.profile??(graphics?"WL-Graphics":"WL-Core");
  const syntax=catalog.map(f=>f.signature).join(" or ")||head+"["+Array.from({length:min},(_,i)=>"a"+(i+1)).join(",")+(max>min?",…":"")+"]";
  return {id:"native.v1."+head,head,aliases:[],version:1,profile,handler,operation,arity:[min,max],syntax,
    held:binders.length?[1]:[],binders,effect:graphics?"preview":"pure",
    domain:!handler?"unavailable":handler==="symbolic"?"real x, exact coefficients":graphics?"bounded real coordinates":"finite scalars, real vectors or square matrices up to 16",
    exactness:handler==="symbolic"?"exact":handler?"machine":"unavailable",limits:{characters:1024,tokens:256},options:{},
    fixtures:catalog.map(f=>f.id),example:catalog[0]?.input??"",
    help:!handler?"Syntax only · execution unavailable":handler==="solid"?"3D coordinates only at top level":"Native "+handler+" subset"};
}

export function validateCommandRegistry(entries:readonly CommandDescriptor[]){
  const ids=new Set<string>();
  validateReservedHeads(entries.flatMap(e=>[e.head,...e.aliases]));
  for(const entry of entries){
    const {id,handler,head,operation,fixtures,arity}=entry;
    if(ids.has(id)||!id||arity.length!==2||!arity.every(Number.isSafeInteger)||arity[0]<0||arity[1]<arity[0])
      throw Error("Duplicate signature or invalid arity "+id);
    ids.add(id);
    if(handler!==null&&(!Object.hasOwn(commandHandlers,handler)||typeof commandHandlers[handler]!=="function"||
        bindings.get(head)?.[0]!==handler))throw Error("Unknown handler for "+head);
    if(operation&&(!getNativeMathematicalOperation(operation)||!SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(operation)))
      throw Error("Missing scientific operation "+operation);
    if(fixtures.some(fid=>!languageFixtures.some(f=>f.id===fid&&f.head===head)))throw Error("Unknown fixture for "+head);
  }
}

const descriptors=[...new Set<string>([...bindings.keys(),...languageFixtures.map(f=>f.head)])].map(h=>descriptor(h,bindings.get(h)));
validateCommandRegistry(descriptors);
export const commandRegistry=Object.freeze(descriptors.map(entry=>{
  for(const value of Object.values(entry))if(value&&typeof value==="object")Object.freeze(value);
  return Object.freeze(entry);
}));
export function exploreCommands(prefix:string){
  return commandRegistry.filter(d=>d.head.toLowerCase().startsWith(prefix.toLowerCase()));
}
/** Untrusted plans may specify only a head, count and declared options. */
export function planCommand(request:unknown){
  const r=request as {head:string;arity:number;options?:Record<string,unknown>};
  if(!r||typeof r.head!=="string"||!Number.isSafeInteger(r.arity)||
    Object.keys(r).some(k=>!["head","arity","options"].includes(k)))throw Error("LANG001 Invalid request");
  const entry=commandRegistry.find(e=>e.head===r.head);
  if(!entry?.handler)throw Error("LANG001 "+r.head+" unavailable");
  if(r.options!==undefined&&(!r.options||typeof r.options!=="object"||Array.isArray(r.options)||
    Object.keys(r.options).some(key=>!Object.hasOwn(entry.options,key))))throw Error("LANG003 Unknown option");
  if(r.arity<entry.arity[0]||r.arity>entry.arity[1])throw Error("LANG002 Wrong argument count for "+entry.head);
  return {entry,handler:entry.handler,provider:"native" as const,options:{...entry.options,...r.options}};
}
