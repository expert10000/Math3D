import {createRequire, isBuiltin} from "node:module";
import {cp, mkdir, readFile, readdir, rename, writeFile} from "node:fs/promises";
import {dirname, join, relative, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {createPackageWithOptions} from "@electron/asar";

// Build an unpacked, real ASAR desktop app for the workspace smoke. Optional
// provider/installer assets belong to the separate release packaging pipeline.
const root=resolve(fileURLToPath(new URL("..",import.meta.url)));
const require=createRequire(join(root,"package.json"));
if(process.platform!=="win32")throw Error("The workspace-sync packaging probe targets Windows.");
const out=join(root,"test-results","hc140-packaged-"+Date.now());
const staging=join(out,"app-input");
const runtime=join(out,"win-unpacked");
await mkdir(staging,{recursive:true});
await cp(dirname(require("electron")),runtime,{recursive:true,errorOnExist:true,force:false});
await rename(join(runtime,"electron.exe"),join(runtime,"Math3D Workspace Probe.exe"));

const manifest=JSON.parse(await readFile(join(root,"package.json"),"utf8"));
await writeFile(join(staging,"package.json"),JSON.stringify({
  name:manifest.name, productName:"Math3D Workspace Probe", version:manifest.version, main:manifest.main,
},null,2));
await mkdir(join(staging,"renderer"),{recursive:true});
for(const path of ["dist","renderer/dist","gallery-images"]){
  await cp(join(root,path),join(staging,path),{recursive:true,force:false});
}

// Build the exact static runtime closure from compiled desktop JS. Renderer
// dependencies are already bundled by Vite. Resolve hoisted or nested modules
// from their importer and keep that resolution order in the staged package.
const copied=new Set();
async function copyPackage(name,from,destination){
  if(name==="electron" || isBuiltin(name))return;
  const entry=createRequire(from).resolve(name);
  let pkg=dirname(entry);
  for(;;){
    try{
      const meta=JSON.parse(await readFile(join(pkg,"package.json"),"utf8"));
      if(meta.name===name){
        const target=join(destination,"node_modules",name);
        if(copied.has(target))return;
        copied.add(target);
        await mkdir(dirname(target),{recursive:true});
        await cp(pkg,target,{recursive:true,force:false});
        for(const dependency of Object.keys(meta.dependencies??{}))await copyPackage(dependency,join(pkg,"package.json"),target);
        return;
      }
    }catch(error){if(error.code!=="ENOENT")throw error;}
    const parent=dirname(pkg);
    if(parent===pkg)throw Error("Missing runtime package manifest for "+name);
    pkg=parent;
  }
}
async function scan(dir){
  for(const item of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,item.name);
    if(item.isDirectory())await scan(path);
    else if(item.name.endsWith(".js")){
      const source=await readFile(path,"utf8");
      for(const match of source.matchAll(/\brequire\(["']([^"'./][^"']*)["']\)/g))
        await copyPackage(match[1],path,staging);
    }
  }
}
await scan(join(root,"dist"));
await createPackageWithOptions(staging,join(runtime,"resources","app.asar"),{unpack:"*.node"});
const executable=join(runtime,"Math3D Workspace Probe.exe");
await writeFile(join(out,"executable.txt"),executable);
console.log(relative(root,executable));
