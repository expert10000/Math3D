import { meshPath } from "./meshPath";
import { meshHarmonic } from "./meshHarmonic";
import { meshDistance } from "./meshDistance";
import { meshContour } from "./meshContour";
import { meshAreaProfile } from "./meshAreaProfile";
import { meshSplit } from "./meshSplit";
import { meshExtract } from "./meshExtract";
import { meshMirror } from "./meshMirror";
import { meshBands } from "./meshBands";
import { meshHeat } from "./meshHeat";
import { discreteSurface } from "./discreteSurface";
import { meshHomology } from "./meshHomology";
import { booleanSolid, solidOperations } from "./solidBoolean";
import { checkSolid } from "./solidValidity";
import { diagnoseMeshGeometry, diagnoseMeshGeometryAdvanced } from "./meshGeometry";
import { closedMeshVolume, meshInput } from "./closedMesh";
import { computeMeshDifferentialGeometry, estimateMeshFaceCurvature, MESH_FACE_CURVATURE_QUALIFICATION } from "./meshDifferentialGeometry";
import { createCurveMeshFaceStationLookup, CURVE_MESH_FACE_STATION_METHOD, type CurveMeshStationRun } from "./curveMeshFaceStations";
import { adaptiveVolume } from "./adaptiveVolume";
import { sectionProfile, sectionVolume } from "./sectionVolume";
import { parseLanguage, type SyntaxNode } from "./languageParser";
import { constant } from "./nativePlotSyntax";
import { measurePlane, sectionSurface, sectionSweep } from "./planeStudy";
import type { SectionVector } from "./obliqueSection";

export const planeCommands = new Map<string, [string, string, number, string]>([
  ["M3DMeshFaceStations", ["indices,vertexCount,stationRuns,face,{tMin,tMax}",
    "{0,2,4,0,4,3},5,{{0,0},{2,3/4},{4,0}},0,{0,1}", 5,
    "Distinct stored Curve parameters of the three zero-based face vertices. Each run is {firstVertex,parameter}. No interpolation or source verification."]],
  ["M3DMeshTopology", ["positions,indices","{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3}",2,"Indexed triangulation over Z/2Z, unused vertices excluded, genus only on orientable manifolds."]],
  ["M3DMeshCurvature", ["positions,indices","{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3}",2,"Barycentric area, interior Gaussian and mean magnitude, boundary turning in radians."]],
  ["M3DMeshFaceCurvature", ["positions,indices,face", "{0,0,0,1,0,0,0,1,0},{0,1,2},0", 3,
    "Viewer-compatible mean absolute H and mean K at a zero-based indexed triangle. Unreliable faces are withheld."]],
  ["M3DMeshHeat", ["positions,indices,{vertex,time}","{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},{0,0.25}",3,"Mass-normalized cotangent eigenmodes and unit heat impulse with zero normal flux."]],
  ["M3DMeshPath", ["positions,indices,{source,target}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2}",3,"Shortest distance along triangle edges in mesh units, with straight chord and unreachable vertices."]],
  ["M3DMeshHarmonic", ["positions,indices,{zeroPin,unitPin}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2}",3,"Cotangent harmonic potential with zero and unit pins, natural boundary and integrated vertex flux."]],
  ["M3DMeshDistance", ["positions,indices,{source,target,timeFactor}","{0,0,0,1,0,0,0,1,0},{0,1,2},{0,2,1}",3,"Approximate heat-method distance with natural boundary conditions, source gauge and chord and edge comparisons."]],
  ["M3DMeshContour", ["positions,indices,{zeroPin,unitPin,level}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,0.5}",3,"Piecewise-linear harmonic level sets with original edge IDs, shared segments counted once and plateau faces flagged."]],
  ["M3DMeshAreaProfile", ["positions,indices,{zeroPin,unitPin,intervals}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,4}",3,"Cumulative surface area at or below a harmonic level on the pinned component, with constant faces included."]],
  ["M3DMeshSplit", ["positions,indices,{zeroPin,unitPin,level}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,0.5}",3,"Two uncapped surfaces cut at a harmonic level with shared edge crossings and source triangle IDs."]],
  ["M3DMeshExtract", ["positions,indices,{zeroPin,unitPin,count,band}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,4,2}",3,"Extract a one-based equal-area band and its original source face IDs."]],
  ["M3DMeshMirror", ["positions,indices,{nx,ny,nz,offset}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,0,0,0}",3,"Reflect about a unit-normal plane at signed offset and reverse triangle winding."]],
  ["M3DMeshBands", ["positions,indices,{zeroPin,unitPin,count}","{0,0,0,1,0,0,0,1,0},{0,1,2},{1,2,4}",3,"Harmonic thresholds that divide the pinned component into equal areas. Equality belongs to the lower band."]],
  ["M3DSolidBoolean", ["positionsA,indicesA,positionsB,indicesB,{op,budget}",
    "{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},{1,10000}",5,
    "Bounded mesh union (0), intersection (1) or A minus B (2) with revalidated indexed output."]],
  ["M3DSolidValidity", ["positions,indices,budget", "{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},10000", 3,
    "Bounded exact binary64 mesh predicates, shell hierarchy, signed volume and solid validity."]],
  [
    "M3DMeshDiagnostics",
    ["positions,indices,{budget,bvh,containment}", "{0,0,0,1,0,0,0,1,0,1,1,0},{0,1,2,1,3,2},{10000,1,1}", 3,
      "Shared topology and shell probes. Use 0 for sweep or 1 for BVH, then 0 or 1 for containment."],
  ],
  [
    "M3DMeshGeometry",
    ["positions,indices,budget", "{0,0,0,1,0,0,0,1,0,0.25,0.25,-1,0.25,0.25,1,0.25,0.8,0},{0,1,2,3,4,5},10000", 3, "Bounded nonadjacent indexed triangle geometric diagnostics"],
  ],
  [
    "M3DClosedMeshVolume",
    ["positions,indices,normal,slabs", "{0,0,0,1,0,0,0,1,0,0,0,1},{0,2,1,0,1,3,1,2,3,2,0,3},{0,0,1},32", 4, "Oriented indexed shell and independent midpoint volume comparison"],
  ],
  [
    "M3DAdaptiveVolume",
    [
      "surface,normal,{initial,budget,threshold}",
      "Torus[3,1],{1,0,0},{16,48,0.12}",
      3,
      "Refine parallel slabs around large relative area changes and sampled topology transitions",
    ],
  ],
  [
    "M3DSectionProfile",
    [
      "surface,normal,slabs",
      "Torus[3,1],{0,0,1},32",
      3,
      "Midpoint sections of a sphere or ring torus at 8, 16, 32 or 64 slabs",
    ],
  ],
  [
    "M3DSectionVolume",
    [
      "surface,normal,slabs",
      "Sphere[3],{1,1,1},32",
      3,
      "Midpoint volume and refinement difference at 16, 32 or 64 slabs",
    ],
  ],
  [
    "M3DPlaneSection",
    [
      "surface,normal,distance",
      "Sphere[3],{1,1,1},2",
      3,
      "Mesh contours in the plane with signed unit-normal offset",
    ],
  ],
  [
    "M3DSectionArea",
    [
      "section",
      "M3DPlaneSection[Torus[3,1],{0,0,1},0]",
      1,
      "Even-odd area for simple closed contours",
    ],
  ],
  [
    "M3DSectionLength",
    [
      "section",
      "M3DPlaneSection[Sphere[2],{1,0,0},0]",
      1,
      "Total polygonal length",
    ],
  ],
  [
    "M3DSectionContours",
    [
      "section",
      "M3DPlaneSection[Torus[3,1],{1,0,0},0]",
      1,
      "World-space contour vertices",
    ],
  ],
  [
    "M3DSectionSweep",
    [
      "surface,normal,{min,max,step}",
      "Sphere[2],{0,0,1},{-3,3,0.1}",
      3,
      "At most 129 offsets on a 32 by 32 mesh",
    ],
  ],
]);
export function planeCommand(source: string, signal?: AbortSignal) {
  const { tokens, root } = parseLanguage(source),
    n = root.args[0];
  const node = n.args.length === 1 ? n.args[0] : n;
  if (n.text === "M3DMeshFaceStations") {
    if (root.args.length !== 1 || n.kind !== "call" || n.args.length !== 5)
      throw new Error("Expected indices, vertex count, station runs, face and Curve domain.");
    const number = (a: SyntaxNode) => constant(tokens.filter(t => t.start >= a.span.start && t.end <= a.span.end).map(t => t.text));
    const entries = (a: SyntaxNode) => {
      if (a.kind !== "list") throw new Error("Use lists for indices, station runs and Curve domain.");
      return a.args;
    };
    const [indices, vertexCount, runs, face, domain] = n.args;
    const bounds = entries(domain).map(number);
    if (bounds.length !== 2) throw new Error("Use the Curve domain {tMin,tMax}.");
    const stationRuns = entries(runs).map(run => {
      const pair = entries(run).map(number);
      if (pair.length !== 2) throw new Error("Use station runs {firstVertex,parameter}.");
      const station: CurveMeshStationRun = [pair[0], pair[1]];
      return station;
    });
    const ordinal = number(face);
    const stations = createCurveMeshFaceStationLookup(entries(indices).map(number), number(vertexCount), stationRuns,
      { min: bounds[0], max: bounds[1] })(ordinal);
    return { method: CURVE_MESH_FACE_STATION_METHOD, face: ordinal, stations };
  }
  const meshStudies = ["M3DMeshMirror","M3DMeshExtract","M3DMeshSplit","M3DMeshBands","M3DMeshAreaProfile","M3DMeshContour","M3DMeshDistance","M3DMeshHarmonic","M3DMeshPath","M3DMeshHeat","M3DMeshCurvature","M3DMeshFaceCurvature","M3DMeshTopology"];
  if(meshStudies.includes(n.text)){
    if(root.args.length!==1||n.kind!=="call"||n.args.length!==planeCommands.get(n.text)![2])throw Error("Expected indexed mesh study arguments");
    const list=(a:SyntaxNode)=>{
      if(a.kind!=="list")throw Error("Use flat numeric lists");
      return a.args.map(v=>constant(tokens.filter(t=>t.start>=v.span.start&&t.end<=v.span.end).map(t=>t.text)));
    };
    const input={positions:list(n.args[0]),indices:list(n.args[1])};
    if(n.text==="M3DMeshCurvature")return discreteSurface(input,signal);
    if (n.text === "M3DMeshFaceCurvature") {
      const { positions, indices } = meshInput(input);
      const selector = n.args[2];
      const face = constant(tokens.filter(t => t.start >= selector.span.start && t.end <= selector.span.end).map(t => t.text));
      if (!Number.isSafeInteger(face) || face < 0 || face >= indices.length / 3) throw Error("Choose an existing zero-based face index.");
      signal?.throwIfAborted();
      const vertices = indices.slice(3 * face, 3 * face + 3);
      const field = computeMeshDifferentialGeometry({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices) });
      const curvature = field && estimateMeshFaceCurvature(field, vertices);
      return { face, vertices, curvature, status: curvature ? "numerical" : "withheld", qualification: MESH_FACE_CURVATURE_QUALIFICATION };
    }
    if(n.text==="M3DMeshHeat")return meshHeat(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshPath")return meshPath(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshHarmonic")return meshHarmonic(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshDistance")return meshDistance(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshContour")return meshContour(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshAreaProfile")return meshAreaProfile(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshBands")return meshBands(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshSplit")return meshSplit(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshExtract")return meshExtract(input,list(n.args[2]),signal);
    if(n.text==="M3DMeshMirror")return meshMirror(input,list(n.args[2]),signal);
    return meshHomology(input,signal);
  }
  if (n.text === "M3DSolidBoolean" || n.text === "M3DSolidValidity" || n.text === "M3DMeshGeometry" || n.text === "M3DMeshDiagnostics") {
    if (root.args.length !== 1 || n.kind !== "call" || n.args.length !== (n.text === "M3DSolidBoolean" ? 5 : 3)) throw Error("Expected indexed operands and search settings");
    const number=(a:SyntaxNode)=>constant(tokens.filter(t=>t.start>=a.span.start&&t.end<=a.span.end).map(t=>t.text));
    const list=(a:SyntaxNode)=>{if(a.kind!=="list")throw Error("Use flat numeric lists");return a.args.map(number);};
    if(n.text==="M3DSolidBoolean"){
      const [x,i,y,j,settings]=n.args.map(list);
      const [op,limit]=settings;
      if(settings.length!==2||!Number.isInteger(op)||!solidOperations[op])throw Error("Expected {operation 0, 1 or 2, budget}");
      return booleanSolid({positions:x,indices:i},{positions:y,indices:j},solidOperations[op],limit,signal);
    }
    const [positions,indices,budget]=n.args;
    const input = { positions: list(positions), indices: list(indices) };
    if (n.text === "M3DSolidValidity") return checkSolid(input,number(budget),signal);
    if (n.text === "M3DMeshGeometry") return diagnoseMeshGeometry(input,number(budget),signal);
    const settings = list(budget);
    const [limit, bvh, containment] = settings;
    if (settings.length !== 3 || ![0,1].includes(bvh) || ![0,1].includes(containment))
      throw Error("Expected {budget, bvh (0 or 1), containment (0 or 1)}");
    return diagnoseMeshGeometryAdvanced(input, {
      strategy: bvh ? "bvh" : "sweep", budget: limit, containment: Boolean(containment),
    }, signal);
  }
  if (n.text === "M3DClosedMeshVolume") {
    if (root.args.length !== 1 || n.kind !== "call" || n.args.length !== 4)
      throw Error("Expected positions, indices, normal and slabs");
    const number = (a: SyntaxNode) => constant(tokens.filter(t => t.start >= a.span.start && t.end <= a.span.end).map(t => t.text));
    const list = (a: SyntaxNode) => {
      if (a.kind !== "list") throw Error("Use flat numeric lists");
      return a.args.map(number);
    };
    const [positions, indices, direction, slabs] = n.args;
    const normal = list(direction);
    if (normal.length !== 3) throw Error("Use a three-coordinate normal");
    return closedMeshVolume({positions: list(positions), indices: list(indices)}, normal as SectionVector, number(slabs), signal);
  }
  if (
    node.kind !== "call" ||
    node.args.length !== 3 ||
    node.text !==
      (planeCommands.get(n.text)?.[2] === 3 ? n.text : "M3DPlaneSection")
  )
    throw Error("Expected a plane section expression");
  const [surface, direction, h] = node.args;
  const num = (a: SyntaxNode) =>
    constant(
      tokens
        .filter((t) => t.start >= a.span.start && t.end <= a.span.end)
        .map((t) => t.text),
    );
  const vector = (a: SyntaxNode) => {
    if (a.kind !== "list" || a.args.length !== 3)
      throw Error("Use a vector with three entries");
    return a.args.map(num) as SectionVector;
  };
  const normal = vector(direction),
    mesh = sectionSurface(
      source.slice(surface.span.start, surface.span.end),
      32,
      signal,
    );
  if (n.text === "M3DAdaptiveVolume") {
    const [initial, budget, threshold] = vector(h);
    return adaptiveVolume(mesh, normal, initial, budget, threshold, signal);
  }
  if (n.text === "M3DSectionProfile")
    return sectionProfile(mesh, normal, num(h), signal);
  if (n.text === "M3DSectionVolume") {
    const { rows, ...summary } = sectionVolume(mesh, normal, num(h), signal);
    return {
      ...summary,
      unresolved: rows.filter((r) => r.area === null).length,
    };
  }
  if (n.text === "M3DSectionSweep")
    return sectionSweep(mesh, normal, vector(h), signal);
  const cut = measurePlane(mesh, normal, num(h), signal);
  if (n.text === "M3DSectionArea" || n.text === "M3DSectionLength") {
    const x = n.text === "M3DSectionArea" ? cut.area : cut.length;
    if (x === null)
      throw Error("Measurement undefined for " + cut.status + " section");
    return x;
  }
  if (n.text === "M3DSectionContours")
    return cut.contours.map(({ id, closed, world }) => ({ id, closed, world }));
  const { contours, ...summary } = cut;
  return {
    ...summary,
    source: mesh.source,
    side: mesh.side,
    contours: contours.map(({ id, length, area, closed, depth, vertices }) => ({
      id,
      length,
      area,
      closed,
      depth,
      samples: vertices.length,
    })),
  };
}
