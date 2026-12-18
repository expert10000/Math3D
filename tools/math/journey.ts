import {readFileSync,statSync} from "node:fs";
import {parseJourney,runJourney,validateJourney} from "../../renderer/src/kernel/mathJourney";
import {defaults,executeMath,providers,type Policy} from "../../renderer/src/kernel/mathRuntime";
import {validRequest} from "../../src/shared/mathExecution";
import {host} from "./host";

async function main(){
  const [mode,...args]=process.argv.slice(2);
  const controller=new AbortController();
  const {signal}=controller;
  process.once("SIGINT",()=>controller.abort());
  if(mode==="discover"&&!args.length)
    return (await host({...defaults,offline:process.env.MATH3D_ALLOW_WOLFRAM!=="1"},signal)).inventory;
  if(!["run","replay","differentiate","operation"].includes(mode)||args.length!==1)
    throw Error("Usage: journey discover | operation FILE | run FILE | replay RECEIPT | differentiate POLYNOMIAL");
  if(mode==="differentiate"){
    if(/[\r\n]/.test(args[0]))throw Error("One polynomial required");
    return runJourney(parseJourney("let f = "+args[0]+"\nd = differentiate f"),{signal});
  }
  if(statSync(args[0]).size>4000000)throw Error("File too large");
  const text=readFileSync(args[0],"utf8");
  if(mode==="operation"){
    const {policy,request}=JSON.parse(text) as {policy:Policy;request:Parameters<typeof executeMath>[0]};
    if(!policy||typeof policy!=="object"||Object.keys(policy).length!==Object.keys(defaults).length||
      Object.keys(defaults).some(k=>k!=="provider"&&typeof policy[k as keyof Policy]!=="boolean")||
      policy.provider==="auto"||policy.fallback||!providers.includes(policy.provider)||!validRequest(policy.provider,request))
      throw Error("Expected a valid request with pinned provider and no fallback");
    const {inventory,bridge}=await host(policy,signal);
    return executeMath(request,policy,inventory,bridge,signal);
  }
  const receipt=mode==="replay"?JSON.parse(text):null;
  if(mode==="replay"&&!receipt?.manifest)throw Error("Missing manifest");
  const journey=receipt?validateJourney(receipt.journey):parseJourney(text);
  return runJourney(journey,{...await host(journey.policy,signal),replay:receipt?.manifest});
}
main().then(result=>console.log(JSON.stringify(result,null,2))).catch(error=>{
  console.error(String(error));process.exitCode=1;
});
