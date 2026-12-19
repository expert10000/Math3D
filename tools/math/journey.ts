import {openPinnedJourney,pinJourney} from "../../renderer/src/kernel/journeyPins";
import {evidenceReport} from "../../renderer/src/kernel/mathReport";
import {readFileSync,statSync} from "node:fs";
import {parseJourney,runJourney,validateJourney} from "../../renderer/src/kernel/mathJourney";
import {defaults,executeMath,providers,type Policy} from "../../renderer/src/kernel/mathRuntime";
import {validRequest} from "../../packages/core/src/mathExecution";
import {host} from "./host";

async function main(){
  const [mode,...args]=process.argv.slice(2);
  const controller=new AbortController();
  const {signal}=controller;
  process.once("SIGINT",()=>controller.abort());
  if(mode==="discover"&&!args.length)
    return (await host({...defaults,offline:process.env.MATH3D_ALLOW_WOLFRAM!=="1"},signal)).inventory;
  if(!["pin","replay-project","rerun-project","inspect-project","run","replay","report","csv","differentiate","operation"].includes(mode)||args.length!==1)
    throw Error("Usage: journey discover | pin FILE | inspect-project FILE | replay-project FILE | rerun-project FILE | report RECEIPT | csv RECEIPT | operation FILE | run FILE | replay RECEIPT | differentiate POLYNOMIAL");
  if(mode==="differentiate"){
    if(/[\r\n]/.test(args[0]))throw Error("One polynomial required");
    return runJourney(parseJourney("let f = "+args[0]+"\nd = differentiate f"),{signal});
  }
  if(statSync(args[0]).size>4000000)throw Error("File too large");
  const text=readFileSync(args[0],"utf8").replace(/^\uFEFF/,"");
  if(mode==="pin"||mode.endsWith("-project")){
    const prior=mode==="pin"?null:openPinnedJourney(text);
    if(prior&&mode==="inspect-project"){
      const {id,parent,journey,manifest}=prior;
      return {id,parent,journey,manifest};
    }
    const journey=prior?.journey??parseJourney(text);
    const result=await runJourney(journey,{...await host(journey.policy,signal),
      replay:mode==="replay-project"?prior?.manifest:undefined});
    return pinJourney(result,prior?.id).raw;
  }
  if(mode==="operation"){
    const {policy,request}=JSON.parse(text) as {policy:Policy;request:Parameters<typeof executeMath>[0]};
    if(!policy||typeof policy!=="object"||Object.keys(policy).length!==Object.keys(defaults).length||
      Object.keys(defaults).some(k=>k!=="provider"&&typeof policy[k as keyof Policy]!=="boolean")||
      policy.provider==="auto"||policy.fallback||!providers.includes(policy.provider)||!validRequest(policy.provider,request))
      throw Error("Expected a valid request with pinned provider and no fallback");
    const {inventory,bridge}=await host(policy,signal);
    return executeMath(request,policy,inventory,bridge,signal);
  }
  const receipt=mode!=="run"?JSON.parse(text):null;
  if(mode!=="run"&&!receipt?.manifest)throw Error("Missing manifest");
  const journey=receipt?validateJourney(receipt.journey):parseJourney(text);
  const result=await runJourney(journey,{...await host(journey.policy,signal),replay:receipt?.manifest});
  if(mode==="report"||mode==="csv")return evidenceReport(result)[mode==="report"?"md":"csv"];
  return result;
}
main().then(result=>console.log(typeof result==="string"?result:JSON.stringify(result,null,2))).catch(error=>{
  console.error(String(error));process.exitCode=1;
});
