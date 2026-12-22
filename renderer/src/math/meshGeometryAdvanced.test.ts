import { describe, expect, it } from "vitest";
import {
  combineIndexedMeshes as join, diagnoseMeshGeometryAdvanced as run,
  diagnoseMeshGeometry, exampleBox, maxGeometryIssues, type MeshInput,
} from "@math3d/core";

const box = exampleBox();
const small = {...box,positions:box.positions.map(x => x/4)};
const nested = join(box,small,[0.5,0.75,1]);
const crossing = join(box,box,[1,0.5,1]);
const touch = join(box,box,[2,0,0]);
const disjoint = join(box,box,[4,0,0]);
const pair = (extra: number[], second: number[]) =>
  run({positions:[0,0,0,1,0,0,0,1,0,...extra], indices:[0,1,2,...second]});

describe("MK-N159 indexed adjacency", () => {
  it("preserves v1 exclusion and distinguishes a fold, extension and duplicate face", () => {
    const clean = run(box), old = diagnoseMeshGeometry(box);
    expect(clean.meshChecksum).toBe(old.meshChecksum);
    expect(clean.expectedAdjacency).toBe(old.excludedAdjacency);
    expect(clean).toMatchObject({excludedAdjacency:0,issueCount:0,complete:true});
    expect(pair([0,0,1],[1,0,3]).pairs[0]).toMatchObject({
      sharedVertices:[0,1],adjacency:"edge",classification:"expected",
    });
    expect(pair([0,-1,0],[1,0,3]).issues).toEqual([]);
    expect(pair([0.25,0.25,0],[1,0,3]).issues[0]).toMatchObject({
      adjacency:"edge",classification:"coplanar-overlap",id:"0/1",
    });
    expect(pair([],[2,0,1]).issues[0]).toMatchObject({
      adjacency:"duplicate",classification:"coplanar-overlap",
    });
  });
  it("distinguishes an expected vertex, an extended edge contact and a transverse intersection", () => {
    expect(pair([-1,0,0,0,-1,0],[0,3,4]).pairs[0]).toMatchObject({
      adjacency:"vertex",sharedVertices:[0],classification:"expected",
    });
    expect(pair([0.5,0,0,0,-1,0],[0,3,4]).issues[0].classification).toBe("contact");
    expect(pair([0.2,0.2,-1,0.2,0.2,1],[0,3,4]).issues[0].classification).toBe("crossing");
    expect(pair([0.25,0.25,1e-12],[1,0,3]).issues[0].classification).toBe("unresolved");
    expect(pair([0,0,0,1,0,0,0,-1,0],[3,4,5]).issues[0]).toMatchObject({
      classification:"contact",adjacency:"none",
    });
    expect(pair([0.5,0,0],[0,1,3]).issues[0].classification).toBe("unresolved");
  });
});

describe("MK-N160 filtered binary64 signs", () => {
  it("agrees with independent integer numerators on a common dyadic denominator", () => {
    // All coordinates divide the following integers by 8. Positive common
    // denominators cancel in both the determinant and the 2D minor.
    const indices = [0,1,2,3,4,5];
    for (let k=-7; k<=7; k++) {
      const u = [9n,2n,0n], v = [-1n,7n,0n], p = [3n,BigInt(k),BigInt(k)];
      const positions = [0n,0n,0n,...u,...v,...p,6n,5n,-6n,4n,2n,6n].map(n => Number(n)/8);
      const sign = (n: bigint) => n > 0n ? 1 : n < 0n ? -1 : 0;
      const plane = (u[0]*v[1]-u[1]*v[0])*p[2];
      expect(run({positions,indices}).predicates[3]).toMatchObject({
        kind:"plane",filtered:sign(plane),exact:sign(plane),
      });
      const minor = u[0]*p[1]-u[1]*p[0];
      const flat = positions.map((x,i) => i%3 === 2 ? 0 : x);
      expect(run({positions:flat,indices}).predicates[7]).toMatchObject({
        kind:"orient2d",filtered:sign(minor),exact:sign(minor),
      });
    }
  });
  it("keeps rounded cancellation, tiny offsets and sub-tolerance crossing intervals unresolved", () => {
    const n = 2**27;
    // n*n - (n-1)*(n+1) rounds to zero, but has numerator +1.
    const r = run({positions:[0,0,0,n,n-1,0,-1,n,0,n+1,n,0,0,n,0,0,1,0],indices:[0,1,2,3,4,5]});
    expect(r.predicates[7]).toMatchObject({kind:"orient2d",filtered:null,exact:1});
    expect(r.counts.unresolved).toBe(1);
    const d = 2**-50;
    const tiny = pair([0,0,d,1,0,d,0,1,d],[3,4,5]);
    expect(tiny.predicates[3]).toMatchObject({pairId:"0/1",filtered:null,exact:1});
    expect(tiny.counts.unresolved).toBe(1);
    expect(pair([0.25,0.25,1.1e-10,0.25,0,-1,0.25,0.5,-1],[3,4,5]).counts.unresolved).toBe(1);
  });
});

describe("MK-N161 bounded sweep and BVH", () => {
  function compare(mesh: MeshInput) {
    const a = run(mesh,{strategy:"sweep"}), b = run(mesh,{strategy:"bvh"});
    for (const r of [a,b]) {
      expect(r.complete).toBe(true);
      expect(r.totalPairs).toBe(r.pruned+r.candidatePairs+r.unvisitedPairs);
      expect(r.candidatePairs).toBe(r.expectedAdjacency+r.separated+r.issueCount);
      expect(r.predicates.every(p => p.filtered === null || p.filtered === p.exact)).toBe(true);
    }
    expect(a.visitedNodes).toBe(0);
    expect(b.visitedNodes).toBe(b.examined);
    expect({...a,visitedNodes:b.visitedNodes,examined:b.examined,strategy:b.strategy}).toEqual(b);
    return {a,b};
  }
  it("preserves source evidence on full runs, including row caps and tied boxes", () => {
    for (const m of [box,nested,crossing,touch,disjoint]) compare(m);
    const positions = Array.from({length:46},() => [0,0,0,1,0,0,0,1,0]).flat();
    const {b} = compare({positions,indices:Array.from({length:138},(_,i) => i)});
    expect(b).toMatchObject({issueCount:1035,truncated:true,pairsTruncated:true,
      predicatesTruncated:true,relationsTruncated:true});
    expect(b.pairs).toHaveLength(maxGeometryIssues);
    expect(b.issues).toHaveLength(maxGeometryIssues);
  });
  it("prunes groups of y-separated triangles with coincident x bounds", () => {
    const positions = Array.from({length:100},(_,i) => [0,2*i,0,1,2*i,0,0,2*i+1,0]).flat();
    const {a,b} = compare({positions,indices:Array.from({length:300},(_,i) => i)});
    expect(b.examined).toBeLessThan(a.examined);
    expect(b.pruned).toBe(b.totalPairs);
  });
  it("keeps deterministic partial work, validates settings and responds to cancellation", () => {
    for (const strategy of ["sweep","bvh"] as const) {
      const opts = {strategy,budget:17};
      const r = run(nested,opts);
      expect(run(nested,opts)).toEqual(r);
      expect(r).toMatchObject({complete:false,examined:17});
      expect(r.unvisitedPairs).toBe(r.totalPairs-r.pruned-r.candidatePairs);
      expect(r.relations.every(p => p.status === "ambiguous" && p.probe === null)).toBe(true);
      expect(() => run(nested,opts,AbortSignal.abort())).toThrow();
    }
    expect(() => run(box,{budget:500001})).toThrow("budget");
    expect(() => run(box,{strategy:"unknown" as never})).toThrow("strategy");
    expect(() => run(box,{containment:1 as never})).toThrow("containment");
  });
});

describe("MK-N162 component probes", () => {
  it("reports directed candidate parity for disjoint and nested shells", () => {
    expect(run(disjoint).relations.map(r => r.status)).toEqual(["outside","outside"]);
    expect(run(nested).relations).toMatchObject([
      {id:"0>1",source:0,target:1,status:"outside",intersections:0},
      {id:"1>0",source:1,target:0,status:"inside",probe:[0.5,0.75,1],intersections:1},
    ]);
    expect(run(nested,{containment:false}).relations).toEqual([]);
  });
  it("withholds parity on contacts, invalid shells, incomplete evidence and grazing rays", () => {
    expect(run(crossing).counts.crossing).toBeGreaterThan(0);
    expect(run(touch).counts["coplanar-overlap"]).toBeGreaterThan(0);
    const open = join(box,{...box,indices:box.indices.slice(3)},[4,0,0]);
    for (const mesh of [crossing,touch,open]) {
      const r = run(mesh);
      expect(r.relations).toHaveLength(2);
      expect(r.relations.every(p => p.status === "ambiguous" && p.reason && p.intersections === null)).toBe(true);
    }
    // The ray exits the outer box at [2,1.5,2], on a triangulation diagonal.
    const graze = join(box,small,[1,1.234375,1.85546875]);
    expect(run(graze).relations[1]).toMatchObject({
      status:"ambiguous",reason:"grazing or uncertain ray",intersections:null,
    });
  });
});

it("MK-N159 matches the independent common-ray criterion at a single indexed vertex", () => {
  // A common ray exists iff the null vector of [a b -c -d] has one sign.
  // Nonzero minors exclude boundary cases. Integer minors < 6*15^3 are exact.
  type Vector = [number,number,number];
  let seed = 731;
  const coordinate = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed % 31 - 15;
  };
  const vector = (): Vector => [coordinate(),coordinate(),coordinate()];
  const det = ([a,b,c]:Vector,[d,e,f]:Vector,[g,h,i]:Vector) =>
    a*(e*i-f*h) - b*(d*i-f*g) + c*(d*h-e*g);
  let checked = 0;
  for (let k=0; k<512; k++) {
    const [a,b,c,d] = [vector(),vector(),vector(),vector()];
    const minors = [det(b,c,d), -det(a,c,d), -det(a,b,d), det(a,b,c)];
    if (minors.includes(0)) continue;
    const crossing = minors.every(x=>x>0) || minors.every(x=>x<0);
    const r = run({positions:[0,0,0,...a,...b,...c,...d],indices:[0,1,2,0,3,4]});
    expect(r.pairs[0].classification).toBe(crossing ? "crossing" : "expected");
    checked++;
  }
  expect(checked).toBeGreaterThan(490);
});
