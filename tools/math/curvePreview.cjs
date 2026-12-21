const path = require("node:path"),
  http = require("node:http");
const { buildSync } = require(path.resolve("renderer/node_modules/esbuild"));
const { chromium } = require(path.resolve("node_modules/playwright"));
const options = {
  bundle: true,
  format: "esm",
  platform: "browser",
  write: false,
  tsconfig: "renderer/tsconfig.app.json",
  alias: { "@math3d/core": path.resolve("packages/core/src/index.ts") },
  define: { "process.env.NODE_ENV": '"production"' },
};
const worker = buildSync({ ...options, entryPoints: ["renderer/src/graph2d/graph2dSamplingWorker.ts"] })
  .outputFiles[0].text;
const src = buildSync({
  ...options,
  stdin: {
    contents: `
import {createRoot} from "react-dom/client"
import {flushSync} from "react-dom"
import {createElement as h} from "react"
import {createGraph2DDocument,applyGraph2DAuthoring} from "@math3d/core"
import {useGraph2DSampling} from "./src/graph2d/useGraph2DSampling"
const stage=document.getElementById("app"),root=createRoot(stage)
function scene(a){
const variables=[{name:"a",value:a}]
const d=createGraph2DDocument({stableKey:"bench",source:{objects:[],variables,assumptions:[]}})
const document=createGraph2DDocument({stableKey:"bench",...applyGraph2DAuthoring(d,{type:"create-parametric",draft:{label:"Loop",xExpression:"a*cos(t)",yExpression:"a*sin(t)",domain:{min:0,max:Math.PI*2,includeMin:true,includeMax:true},style:{color:"#2563eb",visible:true,lineWidth:2,lineStyle:"solid"}}})})
return {document,viewport:document.display.viewport,width:800,height:500,interaction:true}
}
function App({request}){
const s=useGraph2DSampling(request)
window.stats=s.previewStats
const points=s.series[0]?.artifact.segments[0]?.points||[]
return h('svg',{width:800,height:500},h('polyline',{points:points.map(p=>[400+p.x*20,250+p.y*20].join(',')).join(' '),fill:'none',stroke:'#123'}))
}
const frame=()=>new Promise(r=>requestAnimationFrame(r))
window.run=async()=>{
const times=[]
for(let i=0;i<101;i++){
const request=scene(1+i/100)
const before=performance.now()
flushSync(()=>root.render(h(App,{request})))
while(window.stats().count<=i){if(performance.now()-before>12000)throw Error('preview timeout');await frame()}
await frame()
times.push(performance.now()-before)
}
const cold=times.shift()
times.sort((a,b)=>a-b)
return {cold,p50:times[49],p95:times[94],...{lifecycle:window.stats()},points:document.querySelector("polyline").getAttribute("points").split(" ").length}
}
`,
    resolveDir: path.resolve("renderer"),
    loader: "ts",
  },
}).outputFiles[0].text;
const server = http.createServer((r, s) => {
  s.setHeader("Content-Type", r.url === "/" ? "text/html" : "text/javascript");
  s.end(
    r.url === "/"
      ? '<div id="app"></div><script type="module" src="/entry.js"></script>'
      : r.url === "/entry.js"
        ? src
        : worker,
  );
});
server.listen(0, "127.0.0.1", async () => {
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    });
    const p = await browser.newPage();
    const requests = new Set();
    p.on("request", (r) => requests.add(r.url()));
    p.on("pageerror", (e) => console.error(e.message));
    await p.goto("http://127.0.0.1:" + server.address().port);
    const result = await p.evaluate(() => window.run());
    const os = require("node:os");
    const commit = require("node:child_process")
      .execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" })
      .trim();
    const origin = new URL(p.url()).origin;
    console.log(
      JSON.stringify(
        {
          commit,
          cpu: os.cpus()[0].model,
          os: os.platform(),
          browser: browser.version(),
          fixture:
            "800x500 circle, one cold and 100 warm radius changes, milliseconds to next frame after publication",
          result,
          requests: [...requests],
        },
        null,
        2,
      ),
    );
    if (
      result.lifecycle.outstanding !== 0 ||
      result.lifecycle.count !== 101 ||
      result.points < 2 ||
      [...requests].some((u) => new URL(u).origin !== origin)
    )
      throw Error("Incomplete preview or unexpected network request");
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
});
