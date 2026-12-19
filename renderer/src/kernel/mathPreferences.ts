import {rememberTrial} from "./engineRoute";
import {executeMath} from "./mathRuntime";
import {engineExamples,matchesExample} from "./engineExamples";
import {parseOperation} from "./mathProviders";
import {unavailable} from "./providerComparison";
import type {TrialTable} from "./engineHealth";
import type {WolframTorusRuntime} from "@math3d/core/wolframTorusContract";
import { defaults, discover, local, providers, type Inventory, type Policy } from "./mathRuntime";
import type { MathBridge } from "@math3d/core/mathExecution";

const key = "math3d.execution.policy.v1";
export function readPolicy(raw: string | null): Policy {
  try {
    const data = JSON.parse(raw ?? "null");
    if (data?.version === 1 && data.policy && ["auto", ...providers].includes(data.policy.provider) &&
        Object.keys(data.policy).length === Object.keys(defaults).length &&
        Object.keys(defaults).every(k => k === "provider" || typeof data.policy[k] === "boolean"))
      return data.policy;
  } catch { /* Corrupt preferences cannot enable a provider. */ }
  return defaults;
}

function initialPolicy() {
  try { return readPolicy(window.localStorage.getItem(key)); } catch { return defaults; }
}

// Store preferences only. Runtime versions, availability and jobs belong to this session.
const listeners = new Set<() => void>();
let state = { torus:null as WolframTorusRuntime|null, trials:{} as TrialTable, testing:false, policy: initialPolicy(), inventory: local, scanning: false, temporary: false };
function update(patch: Partial<typeof state>) {
  state = { ...state, ...patch };
  listeners.forEach(fn => fn());
}
export const runtimeSnapshot = () => state;
export function subscribeRuntime(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function filtered(inventory: Inventory, policy: Policy) {
  const next = { ...inventory };
  if (policy.openSource || policy.offline) delete next.wolfram;
  return next;
}
export function savePolicy(policy: Policy) {
  let temporary = false;
  try { window.localStorage.setItem(key, JSON.stringify({ version: 1, policy })); }
  catch { temporary = true; }
  cancelScan();
  cancelEngineTests();
  update({ torus:null, trials:{}, policy, inventory: filtered(state.inventory, policy), temporary });
}
if (typeof window !== "undefined") window.addEventListener("storage", event => {
  if (event.key !== key && event.key !== null) return;
  const policy = readPolicy(event.newValue);
  cancelScan();
  cancelEngineTests();
  update({ torus:null, trials:{}, policy, inventory: filtered(state.inventory, policy), temporary: false });
});
let scan: AbortController | undefined;
export function cancelScan() {
  scan?.abort();
}
export async function scanRuntimes(bridge: MathBridge) {
  if (state.scanning || state.testing) return;
  const controller = new AbortController();
  scan = controller;
  const policy = state.policy;
  controller.signal.addEventListener("abort", () => {
    for (const p of providers) {
      if (p === "native" || (p === "wolfram" && (policy.offline || policy.openSource))) continue;
      void bridge.cancel("probe-" + p).catch(() => undefined);
    }
  }, { once: true });
  update({ scanning: true, trials:{} });
  try {
    const inventory = await discover(bridge, policy);
    if (controller.signal.aborted) return;
    update({ inventory: filtered(inventory, state.policy) });
  } finally { scan = undefined; update({ scanning: false }); }
}

export function publishTorusProbe(policy:Policy,torus:WolframTorusRuntime|null){
  if(state.policy===policy)update({torus});
}
let tests:AbortController|undefined;
export function cancelEngineTests(){tests?.abort();}

export async function testEngines(index:number,bridge?:MathBridge){
  if(state.scanning||state.testing)return;
  const example=engineExamples[index];
  if(!example)throw Error("Unknown provider example");
  const {inventory,policy}=state;
  const request=parseOperation(example.text,example.method,example.domain);
  const task=new AbortController();
  tests=task;
  update({testing:true,trials:{}});
  try{
    // Serial, pinned diagnostics keep one engine's queue out of another engine's timing.
    for(const provider of providers){
      if(task.signal.aborted)return;
      if(unavailable(provider,request,policy,inventory)||(!bridge&&provider!=="native"))continue;
      const version=inventory[provider]!.version;
      const start=performance.now();
      let trial;
      try{
        const run=await executeMath(request,{...policy,provider,verify:false,fallback:false},
          inventory,bridge,task.signal);
        const {output,evidence,jobId}=run.primary;
        const passed=evidence.check.status==="proven"&&matchesExample(index,output.value);
        trial={example:index,version,elapsedMs:performance.now()-start,passed,job:jobId,
          result:output.value,rule:evidence.check.rule,message:passed?"Exact match":"Reference mismatch"};
      }catch(error){
        trial={example:index,version,elapsedMs:performance.now()-start,passed:false,message:String(error)};
      }
      if(task.signal.aborted||inventory!==state.inventory||policy!==state.policy)return;
      rememberTrial(inventory,provider,trial);
      update({trials:{...state.trials,[provider]:trial}});
    }
  }finally{tests=undefined;update({testing:false});}
}
