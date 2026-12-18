import { describe,it,expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { ARCHITECTURE_PROJECTION, ARCHITECTURE_NATIVE_SOURCE_IDS, architectureImplementations,
  architectureSourceUrl, ARCHITECTURE_SOURCE_REFERENCE_REVISION } from "@math3d/core";
const root=fileURLToPath(new URL("../../",import.meta.url));
describe("MK-ARCH-05 source navigation",()=>{
  it("has actual checked-in source files and exported symbols for every reference",()=>{
    // The catalog has many links into the same source file. Parse each immutable
    // checked-in file once per test, while still asserting every individual link.
    const exportedNamesByPath = new Map<string, (string | undefined)[]>();
    for(const entry of ARCHITECTURE_PROJECTION.entries) {
      if(entry.origin==="native-source") for(const file of entry.source.testReferences)
        expect(existsSync(resolve(root,file)),file).toBe(true);
      for(const implementation of architectureImplementations(entry)) for(const ref of implementation.sourceLinks) {
        const path=resolve(root,ref.path);
        expect(existsSync(path),ref.path).toBe(true);
        let names = exportedNamesByPath.get(path);
        if (!names) {
          const source=ts.createSourceFile(path,readFileSync(path,"utf8"),ts.ScriptTarget.Latest,true);
          names=source.statements.flatMap(statement=>{
            const modifiers=ts.canHaveModifiers(statement)?ts.getModifiers(statement):undefined;
            if(!modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword))return [];
            if(ts.isVariableStatement(statement))return statement.declarationList.declarations.map(d=>d.name.getText(source));
            if(ts.isFunctionDeclaration(statement)||ts.isClassDeclaration(statement))return [statement.name?.text];
            return [];
          });
          exportedNamesByPath.set(path, names);
        }
        expect(names,`${ref.path}:${ref.symbol}`).toContain(ref.symbol);
        expect(architectureSourceUrl(ref)).toContain(ARCHITECTURE_SOURCE_REFERENCE_REVISION);
      }
    }
  });
  it("separates native source index IDs from scientific operation registry keys",()=>{
    const entry=ARCHITECTURE_PROJECTION.entries.find(e=>e.id===ARCHITECTURE_NATIVE_SOURCE_IDS.metric)!;
    expect(entry.origin).toBe("native-source");
    expect(architectureImplementations(entry)[0]).toMatchObject({operationId:null,owner:"math3d-js",
      sourceLinks:[{role:"algorithm",symbol:"computeMathematicalSurfaceMetric"}]});
  });
  it("retains distinct operations and binding keys, and rejects unsafe source URLs",()=>{
    const entry=ARCHITECTURE_PROJECTION.entries.find(e=>e.id==="surface.curvature.gaussian")!;
    expect(new Set(architectureImplementations(entry).map(i=>i.operationId)).size).toBe(3);
    const valid=architectureImplementations(entry)[0]!.sourceLinks[0]!;
    for(const path of ["../secrets","/etc/passwd","https://evil.invalid/file","a/../b","a/%2e%2e/b","a\\b"])
      expect(architectureSourceUrl({...valid,path})).toBeNull();
    expect(architectureSourceUrl({...valid,revision:"main"})).toBeNull();
  });
});
