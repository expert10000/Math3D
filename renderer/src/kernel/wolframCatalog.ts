import {validRequest,wolframProfiles,type Request} from "@math3d/core/mathExecution";
import {parseOperation} from "./mathProviders";
import {unavailable} from "./providerComparison";
import type {Inventory,Policy} from "./mathRuntime";

/** Pure inspection. Listing examples never probes the machine or starts a job. */
export function wolframCatalog(policy:Policy,inventory:Inventory,current?:Request){
  return wolframProfiles.map(profile=>{
    const example=parseOperation(profile.example,profile.method,"real");
    if(!validRequest("wolfram",example))throw Error("Invalid Wolfram example for "+profile.method);
    const request=current?.method===profile.method?current:example;
    return {...profile,reason:unavailable("wolfram",request,policy,inventory)??null};
  });
}
