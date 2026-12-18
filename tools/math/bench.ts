import { writeFileSync } from "node:fs";
import { benchmark,csv } from "./benchmark";
benchmark(Number(process.argv[2]??5)).then(report=>{
  writeFileSync("mk-benchmark.json",JSON.stringify(report,null,2));
  writeFileSync("mk-benchmark.csv",csv(report));
  console.table(report.rows.map(({id,status,...r})=>({id,status,...("n" in r?{n:r.n,medianMs:r.medianMs,p95Ms:r.p95Ms}:{})})));
  if(report.rows.some(r=>r.status!=="pass"))process.exitCode=1;
});
