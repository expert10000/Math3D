import type {Provider,Runtime} from "@math3d/core/mathExecution";
import type {WolframTorusRuntime} from "@math3d/core/wolframTorusContract";
import type {Policy} from "./mathRuntime";

export type EngineTrial={example:number;version:string;elapsedMs:number;passed:boolean;message:string;
  result?:unknown;job?:string;rule?:string};
export type TrialTable=Partial<Record<Provider,EngineTrial>>;

export function torusPermitted(policy:Policy){
  return !policy.offline&&!policy.openSource&&(policy.provider==="auto"||policy.provider==="wolfram"||policy.fallback);
}

// A file on disk alone does not establish a usable license or a successful calculation.
export function engineHealth(provider:Provider,policy:Policy,runtime:Runtime|undefined,
    trial?:EngineTrial,torus?:WolframTorusRuntime|null){
  const wolfram=provider==="wolfram",native=provider==="native";
  const reason=runtime?.reason??"";
  const denied=wolfram&&(policy.offline||policy.openSource||/development only|WL_DENIED/i.test(reason));
  const ready=!!runtime?.available&&!!runtime.version.trim()&&!denied;
  const torusReady=wolfram&&torusPermitted(policy)&&torus?.available===true;
  const activationFailed=/WL_LICENSE/.test(reason);
  const detected=ready||torusReady||activationFailed||/WL_KERNEL|WL_TIMEOUT|Missing dependency/.test(reason);
  const installed=native?"Built in":detected?"Yes":/not installed|WL_UNAVAILABLE/i.test(reason)?"Not found":"Unknown";
  const activation=!wolfram?"N/A":activationFailed?"Required":ready||torusReady?"Confirmed":"Unknown";
  const tested=ready&&trial&&trial.version===runtime?.version?(trial.passed?"Verified":"Failed"):"Untested";
  return {installed,activation,permitted:!denied,ready,tested,
    detail:denied?(policy.offline||policy.openSource?"Excluded by policy":reason):
      runtime?.available?runtime.version:reason||"Unchecked"};
}
