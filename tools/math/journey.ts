import { readFileSync,statSync } from "node:fs";
import { parseJourney,runJourney,validateJourney } from "../../renderer/src/kernel/mathJourney";

async function main(){
  const [mode,...args]=process.argv.slice(2);
  if(!["run","replay","differentiate"].includes(mode)||args.length!==1)
    throw Error("Usage: journey run FILE | replay RECEIPT | differentiate POLYNOMIAL");
  const controller=new AbortController();
  process.once("SIGINT",()=>controller.abort());
  if(mode==="differentiate"){
    if(/[\r\n]/.test(args[0]))throw Error("One polynomial required");
    return runJourney(parseJourney("let f = "+args[0]+"\nd = differentiate f"),{signal:controller.signal});
  }
  if(statSync(args[0]).size>4000000)throw Error("File too large");
  const text=readFileSync(args[0],"utf8");
  if(mode==="run")return runJourney(parseJourney(text),{signal:controller.signal});
  const receipt=JSON.parse(text);
  if(!receipt.manifest)throw Error("Missing manifest");
  return runJourney(validateJourney(receipt.journey),{signal:controller.signal,replay:receipt.manifest});
}
main().then(result=>console.log(JSON.stringify(result,null,2))).catch(error=>{
  console.error(String(error));process.exitCode=1;
});
