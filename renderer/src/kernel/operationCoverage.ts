import { MATH3D_PLATFORM_DISCOVERY, type ScientificOperationDescriptor, scientificOperationMaturity } from "@math3d/core";
import { wolframProfiles, capabilities, matrixMethod, supported, type Method, type Provider } from "@math3d/core/mathExecution";
import { ALGEBRA_OPERATION_REGISTRY } from "@math3d/core/algebraOperationRegistry";
import { SCIENTIFIC_OPERATION_BINDINGS } from "../scientificOperationBindings";

// An alias describes one subset, never equivalence of entire APIs.
export const derivativeProfiles = [
  {descriptor:"cas.differentiate.polynomial",alias:"integer-derivative",method:"differentiate",
    subset:"Ascending integers ±1000000, degree ≤12",output:"coefficients"},
  {descriptor:"graph2d.derivative.polynomial",alias:"integer-slope",method:"differentiate",
    subset:"Ascending integers ±1000000, degree ≤8 at a safe integer with safe integer outputs",output:"value and slope"}
] as const;

const checker:Record<Method,string|null>={
  differentiate:"coefficient identity and chain rule",factor:"reconstruction only",
  simplify:"coefficients or branch sign",fullSimplify:"coefficients or branch sign",
  rank:"exact rank",determinant:"exact determinant",inverse:"matrix identity",
  integrate:"derivative and integration constant",expand:"coefficient identity",limit:"continuity at zero",
  rationalRoots:"substitution and degree bound",solve:"Sturm counts, multiplicity and domain",
  integral01:"exact endpoint difference",rowReduce:"Native rational row reduction",linearCases:"rank split and substitution",
  quadrature:"numerical comparison",root:"numerical residual",
  derivativeGcd:null,evaluate:null,evaluate50:null,eigenvalues:null,singularValues:null,
  minimum:null,interpolate:null,ode:null
};
const hosts:Record<Provider,string>={native:"in process",sage:"desktop Sage",python:"desktop Python",wolfram:"development desktop Wolfram"};
const providers=Object.keys(capabilities) as Provider[];
const methods=[...new Set(Object.values(capabilities).flat())].sort();

function unique(names:readonly string[]) {
  if (new Set(names).size!==names.length) throw Error("Duplicate operation or alias.");
}

export function operationCoverage(bindings=SCIENTIFIC_OPERATION_BINDINGS,
  profiles:readonly (typeof derivativeProfiles)[number][]=derivativeProfiles) {
  const entries=MATH3D_PLATFORM_DISCOVERY.list("scientific-operations")
    .filter((e):e is ScientificOperationDescriptor=>e.kind==="scientific-operations");
  const ids=new Set(entries.map(d=>d.id));
  unique([...entries.map(d=>d.id),...profiles.map(p=>p.alias),...methods,...ALGEBRA_OPERATION_REGISTRY.map(e=>e.id)]);
  unique(profiles.map(p=>p.descriptor));
  if(Object.keys(bindings).some(id=>!ids.has(id)) || profiles.some(p=>!ids.has(p.descriptor)||!bindings[p.descriptor]) ||
    derivativeProfiles.some(profile=>!profiles.some(p=>p.alias===profile.alias && p.descriptor===profile.descriptor)))
    throw Error("Missing operation or profile binding.");
  const scientific=entries.map(d=>{
    const binding=bindings[d.id], complete=d.schemaCompleteness==="complete";
    if((complete&&!binding) || (binding && (binding.implementationId!==d.implementationId || typeof binding.execute!=="function")))
      throw Error("Invalid scientific binding for "+d.id);
    const bridge=profiles.find(p=>p.descriptor===d.id);
    return {descriptor:d.id,module:d.module,workflowMethod:d.method,environments:d.environments,maturity:scientificOperationMaturity(d),schema:d.schemaCompleteness,
      implementation:d.implementationId,host:binding?"scientific workflow":null,
      method:bridge?.method??null,subset:bridge?.subset??null,alias:bridge?.alias??null,output:bridge?.output??null,
      checker:bridge?"portable coefficient identity only":null,
      excluded:bridge?null:complete?"No typed portable adapter for this workflow":"Partial schema, no portable binding"};
  });
  const portable=providers.flatMap(provider=>{
    unique(capabilities[provider]);
    return methods.map(method=>{
      const enabled=supported(provider,method);
      return {method,provider,host:hosts[provider],implementation:enabled?provider+"."+method:null,
        subset:method==="linearCases"?"Fixed real family a*x=b":matrixMethod(method)?"validRequest matrix over Q ≤8×8":"validRequest polynomial over Q, degree ≤12",
        checker:enabled?checker[method]:null,excluded:enabled?null:"Method absent from provider capabilities",
        unchecked:enabled && !checker[method]?"No independent checker registered":null};
    });
  });
  const specialist=ALGEBRA_OPERATION_REGISTRY.map(d=>({descriptor:d.id,implementation:d.capability,
    host:d.backends,subset:d.accepts,domain:d.domain,input:d.inputSchema,output:d.outputSchema,
    method:null,checker:null,excluded:"Requires a saved algebra parent and a specialist worker contract"}));
  return {version:1,scientific,portable,specialist,wolframProfiles};
}
