import {benchmarkWorker} from "./benchmarkWorker";
import {engineBench} from "./engineBench";
import { writeFileSync } from "node:fs";
import { benchmark,csv } from "./benchmark";
if(process.argv[2]==="--providers"){
  const args=process.argv.slice(3);
  const allow=args.includes("--allow-wolfram");
  const [list,count,...extra]=args.filter(x=>x!=="--allow-wolfram");
  if(extra.length||!list)throw Error("Expected --providers native,python [count] [--allow-wolfram]");
  engineBench(list.split(","),Number(count??3),allow,benchmarkWorker()).then(report=>{
    const file="mk-engines-"+Date.now()+".json";
    writeFileSync(file,JSON.stringify(report,null,2),{flag:"wx"});
    console.table(report.engines.map(e=>({engine:e.provider,version:e.version,probeMs:e.probeMs,status:e.status})));
    console.log("Engine measurements",file);
    if(report.engines.some(e=>e.status!=="pass"))process.exitCode=1;
  });
}else benchmark(Number(process.argv[2]??5)).then(report=>{
  writeFileSync("mk-benchmark.json",JSON.stringify(report,null,2));
  writeFileSync("mk-benchmark.csv",csv(report));
  console.table(report.rows.map(({id,status,...r})=>({id,status,...("n" in r?{n:r.n,medianMs:r.medianMs,p95Ms:r.p95Ms}:{})})));
  if(report.rows.some(r=>r.status!=="pass"))process.exitCode=1;
});
