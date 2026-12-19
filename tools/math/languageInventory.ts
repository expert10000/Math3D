import {commandRegistry,languageSource,languageHandlers} from "../../packages/core/src/languageRegistry";
import {languageCatalog} from "../../packages/core/src/languageCatalog";
import {existsSync} from "node:fs";
import {resolve} from "node:path";
const rows=commandRegistry.map(entry=>{
  const implementation=entry.handler?"packages/core/src/"+languageHandlers[entry.handler]:null;
  if(implementation&&!existsSync(resolve(implementation)))throw Error("Missing "+implementation);
  const reference=entry.head==="D"||entry.head==="Simplify"?"D-36":
    ["Factor","Expand","Solve"].includes(entry.head)?"D-37":null;
  return {...entry,implementation,callable:!!entry.handler,broker:"not claimed",validation:"see fixture reports",
    independentOracle:reference,externalAgreement:"unverified",reachability:{
      web:entry.handler?"Commands source":"catalog only",desktop:"unqualified",android:"unqualified",cli:"inventory only"}};
});
const markdown=process.argv.includes("--markdown");
console.log(markdown?["# Native command signatures","","| Command | Implementation | Domain |","|---|---|---|",
  ...rows.map(d=>"| "+d.signatures.join(" / ")+" | "+(d.implementation??"Unavailable")+" | "+d.domain+" |")].join("\n"):
  JSON.stringify({schemaVersion:1,baseline:languageSource,catalog:languageCatalog,rows},null,2));
