import {atlasImplicitSource,evaluateGraph2DExpression,type SurfaceDocument} from "@math3d/core";
import {marchingCubesVolume} from "../math/marchingCubes";
/** Exact reference box, native real AST evaluation and existing marching cubes. No topology proof. */
export function extractAtlasImplicitMesh(document:SurfaceDocument,cells=28){
  if(!Number.isInteger(cells)||cells<8||cells>48)throw new TypeError("Implicit grid resolution must be 8–48 cells per axis.");
  const {bounds,ast}=atlasImplicitSource(document),n=cells+1;
  const origin:[number,number,number]=[bounds[0],bounds[2],bounds[4]],
    spacing:[number,number,number]=[(bounds[1]-bounds[0])/cells,(bounds[3]-bounds[2])/cells,(bounds[5]-bounds[4])/cells];
  const scalars=new Float64Array(n**3);
  let invalid=0;
  for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const result=evaluateGraph2DExpression(ast,{x:origin[0]+i*spacing[0],y:origin[1]+j*spacing[1],z:origin[2]+k*spacing[2]});
    scalars[i+n*j+n*n*k]=result.ok?result.value:NaN;
    if(!result.ok)invalid++;
  }
  // An undefined field is not a continuous sign-change certificate.
  if(invalid)throw new TypeError("Undefined field samples in reference box: "+invalid+".");
  const mesh=marchingCubesVolume({dims:[n,n,n],scalars,spacing,origin,centering:"point"},0);
  if(!mesh||!mesh.indices.length)throw new TypeError("No sign-changing surface detected at this resolution in the reference box.");
  let maxResidual=0;
  for(let i=0;i<mesh.positions.length;i+=3){
    const value=evaluateGraph2DExpression(ast,{x:mesh.positions[i]!,y:mesh.positions[i+1]!,z:mesh.positions[i+2]!});
    if(!value.ok)throw new TypeError("Undefined field on generated mesh.");
    maxResidual=Math.max(maxResidual,Math.abs(value.value));
  }
  return {...mesh,bounds,cells,sourceHash:document.identity.structuralHash,maxResidual,sampleCount:scalars.length};
}
