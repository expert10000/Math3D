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
