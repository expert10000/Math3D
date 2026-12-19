import {runSolidCommand,solidMeasures,solidWorld,type SolidPoint} from "@math3d/core";

export function solidFixture(kind:"solids3d"|"transforms3d"){
  const series:Record<string,number[]>={};
  const grid=kind==="solids3d"?[.5,1,1.5,2]:[0,1/6,1/4,1/2,1];
  if(kind==="solids3d"){
    const rows=grid.flatMap(r=>runSolidCommand(
      "Graphics3D[{Sphere[{1,2,3},"+r+"],Cuboid[{0,0,0},{"+r+",2,3}],"+
      "Cylinder[{{1,0,0},{4,4,0}},"+r+"],Cone[{{0,0,1},{0,3,5}},"+r+"]}]"
    ).objects.map(s=>{
      const measure=solidMeasures(s);
      if(!measure)throw Error("Expected closed solids.");
      return measure;
    }));
    series.volume=rows.map(m=>m.volume);
    series.area=rows.map(m=>m.area);
    series.centroid=rows.flatMap(m=>m.centroid);
  }else{
    const rows=grid.map(f=>{
      const [box,cone]=runSolidCommand("Translate[Rotate[Scale[Show[Graphics3D[Cuboid[{0,0,0},{2,4,6}]],"+
        "Graphics3D[Cone[{{0,0,0},{0,0,2}},1]]],3/2,{1,0,0}],"+f+" Pi,{1,2,3},{0,1,0}],{2,-1,3}]").objects;
      const corners:SolidPoint[]=[];
      for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])
        corners.push(solidWorld(box,[x*box.size[0]/2,y*box.size[1]/2,z*box.size[2]/2]));
      return {corners,axis:[-1,1].map(k=>solidWorld(cone,[0,k*cone.size[1]/2,0])),centroid:solidMeasures(cone)!.centroid};
    });
    series.corners=rows.flatMap(row=>row.corners.flat());
    series.axis=rows.flatMap(row=>row.axis.flat());
    series.centroid=rows.flatMap(row=>row.centroid);
  }
  return {version:1,fixture:kind==="solids3d"?"solids/regions":"solids/transform",basis:["x","y","z"],digits:15,grid,series};
}
