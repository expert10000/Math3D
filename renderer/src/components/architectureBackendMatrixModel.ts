import { ARCHITECTURE_PROJECTION, architectureImplementations, type ArchitectureCapability,
  type ScientificEnvironment, type ScientificMethod, type ScientificModule } from "@math3d/core";
import type { ScientificBackendCapabilitySnapshot } from "@math3d/kernel";
import type { BrokerDiscoveryFailure } from "../features/computeCenter/scientificJobTelemetry";

export const MATRIX_PROVIDERS=[
  {id:"native",title:"Math3D Native"},
  {id:"sage",title:"Sage"},
  {id:"wolfram",title:"Wolfram"},
  {id:"python",title:"Python"},
  {id:"cgal",title:"CGAL"},
  {id:"vtk",title:"VTK / Python"},
] as const;
export type MatrixProviderId=typeof MATRIX_PROVIDERS[number]["id"];
export const MATRIX_RECEIPT_TTL_MS=60_000;
export type MatrixDiscoveryReceipt=Readonly<{
  checkedAt:number; environment:ScientificEnvironment;
  backends:readonly ScientificBackendCapabilitySnapshot[];
  failures:readonly BrokerDiscoveryFailure[];
}>;
const ownerProvider:Readonly<Record<string,MatrixProviderId>>={
  "math3d-js":"native",sage:"sage","native-cgal":"cgal","python-vtk":"vtk",
};
/** Only exact reviewed broker backend identifiers may attribute a live route to a provider. */
const backendProvider:Readonly<Record<string,MatrixProviderId>>={
  "curve-worker":"native","volume-native-worker":"native","mesh-analysis-worker":"native","math3d-native-math":"native",
  "sage-local-wsl":"sage","sage-docker":"sage","sage-private-gateway":"sage",
  wolfram:"wolfram","legacy-vtk-bridge":"vtk",
};
export function architectureMatrixBackendProvider(id:string):MatrixProviderId|undefined{
  return Object.prototype.hasOwnProperty.call(backendProvider,id)?backendProvider[id]:undefined;
}
export type MatrixDeclaration="registered"|"outside-platform"|"local-source"|"not-catalogued";
export type MatrixObservation="unknown"|"advertised"|"not-advertised"|"observed-unavailable"|"stale"|"other-platform";
export type MatrixCell=Readonly<{
  provider:MatrixProviderId; declaration:MatrixDeclaration; observation:MatrixObservation;
  declaredOperationIds:readonly string[]; advertisedOperationIds:readonly string[];
  routes:readonly ScientificBackendCapabilitySnapshot[];
}>;
export type MatrixRow=Readonly<{capability:ArchitectureCapability;cells:readonly MatrixCell[]}>;
export type MatrixFilter=Readonly<{
  environment:ScientificEnvironment|"all"; module:ScientificModule|"all";
  method:ScientificMethod|"all"|"source"; query:string;
}>;
const unique=(values:readonly string[])=>[...new Set(values)].sort();
export function matrixReceiptFresh(receipt:MatrixDiscoveryReceipt,now:number) {
  return Number.isFinite(receipt.checkedAt)&&Number.isFinite(now)&&receipt.checkedAt>0&&
    now>=receipt.checkedAt&&now-receipt.checkedAt<=MATRIX_RECEIPT_TTL_MS;
}
export function buildArchitectureBackendMatrix(filter:MatrixFilter,receipt:MatrixDiscoveryReceipt|null,
  now:number,entries:readonly ArchitectureCapability[]=ARCHITECTURE_PROJECTION.entries):readonly MatrixRow[]{
  const query=filter.query.trim().toLowerCase();
  return entries.filter(entry=>{
    if(filter.module!=="all"&&entry.module!==filter.module)return false;
    if(filter.method==="source"&&entry.origin!=="native-source")return false;
    if(filter.method!=="all"&&filter.method!=="source"&&
      (entry.origin!=="scientific-registry"||!entry.operations.some(op=>op.method===filter.method)))return false;
    return !query||[entry.title,entry.id,entry.module,entry.category].some(x=>x.toLowerCase().includes(query));
  }).map(capability=>{
    const implementations=architectureImplementations(capability);
    const operationIds=capability.origin==="scientific-registry"?capability.operations
      .filter(op=>filter.method==="all"||op.method===filter.method).map(op=>op.id):[];
    const cells=MATRIX_PROVIDERS.map(({id:provider}):MatrixCell=>{
      const owned=implementations.filter(i=>ownerProvider[i.owner]===provider &&
        (i.operationId===null||operationIds.includes(i.operationId)));
      const eligible=owned.filter(i=>filter.environment==="all"||i.environments.includes(filter.environment));
      const declaration:MatrixDeclaration=capability.origin==="native-source"&&provider==="native"?"local-source":
        eligible.length?"registered":owned.length?"outside-platform":"not-catalogued";
      const routes=receipt?.backends.filter(route=>architectureMatrixBackendProvider(route.backendId)===provider)??[];
      const currentPlatform=filter.environment==="all"||filter.environment===receipt?.environment;
      const fresh=receipt!==null&&matrixReceiptFresh(receipt,now);
      const ready=routes.filter(route=>route.availability==="available");
      const advertised=unique(ready.flatMap(route=>route.operations.filter(op=>operationIds.includes(op.operationType)).map(op=>op.operationType)));
      // A local source entry is intentionally not an independently brokered operation.
      const relevant=operationIds.length>0&&(owned.length>0||advertised.length>0);
      // A failed or duplicate discovery could hide a ready route; never promote partial negative evidence.
      const observation:MatrixObservation=!receipt||!routes.length||!relevant?"unknown":
        !currentPlatform?"other-platform":!fresh?"stale":
        advertised.length?"advertised":receipt.failures.length?"unknown":
        ready.length?"not-advertised":"observed-unavailable";
      return {provider,declaration,observation,declaredOperationIds:unique(owned.flatMap(i=>i.operationId?[i.operationId]:[])),
        advertisedOperationIds:observation==="advertised"?advertised:[],
        routes:receipt&&currentPlatform&&fresh&&relevant?routes:[]};
    });
    return {capability,cells};
  });
}
