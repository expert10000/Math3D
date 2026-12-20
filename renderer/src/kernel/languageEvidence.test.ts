import {expect,it} from "vitest";
import {fixtureCatalog,inspectFixture} from "./languageEvidence";
it("L31 links source spans, the native derivative dispatch and registry owner",()=>{
 expect(new Set(fixtureCatalog.map(f=>f.id)).size).toBe(89);
 const f=inspectFixture("WL032");
 expect(f).toMatchObject({actual:"native",status:"executed",handlers:["languageSession.evaluate","runSymbolicCommand.D"]});
 expect(f.tree.args[0].text).toBe("D");
 expect(f.source.slice(f.effect[0].span.start,f.effect[0].span.end)).toBe(f.source);
 expect(inspectFixture("WL087").actual).toBeNull();
});

import {compareLanguage,comparisonIds} from "./languageComparison";
import {local,defaults} from "./mathRuntime";
it("L32 verifies reviewed native requests offline and preserves unavailable, mismatch and replay outcomes",async()=>{
 const signal=new AbortController().signal;
 for(const id of comparisonIds){
   const r=await compareLanguage(id,defaults,local,undefined,signal);
   expect(r.evidence.map(e=>e.status),JSON.stringify(r)).toEqual(["verified","unavailable","unavailable"]);
 }
 const ready={version:"test",available:true}, inventory={...local,sage:ready};
 const bridge={probe:async()=>ready,cancel:async()=>{},run:async()=>["0","0","4"]};
 const r=await compareLanguage("D-poly",defaults,inventory,bridge,signal);
 expect(r.evidence[1].status).toBe("mismatch");
 expect(r.evidence[0].status).toBe("verified");
 await expect(compareLanguage("D-poly",defaults,local,undefined,signal,r)).rejects.toThrow(/versions/);
 await expect(compareLanguage('Get["path"]',defaults,inventory,bridge,signal)).rejects.toThrow(/reviewed/);
});
