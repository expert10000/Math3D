import {describe,expect,it} from "vitest";
import { architectureLink, readArchitectureLink, architectureNavigate, architectureBack, architectureUp,
  matchingArchitectureEntries, DEFAULT_ARCHITECTURE_SELECTION, type ArchitectureSelection } from "./architectureNavigation";
const selected:ArchitectureSelection={node:"mathematical-kernel",module:"surface",
  family:"intrinsic-differential-operators",capability:"native.surface.laplace-beltrami"};
describe("MK-ARCH-03 stable hierarchy and deep links",()=>{
  it("round-trips an existing intrinsic capability without replacing unrelated route data",()=>{
    const url=architectureLink("https://example.test/app?atlas=torus#project",selected);
    expect(readArchitectureLink(url)).toEqual({selection:selected,present:true,invalid:false});
    expect(architectureLink(url,null)).toBe("https://example.test/app?atlas=torus#project");
  });
  it("rejects unknown capability, wrong provider, orphan family and duplicate link values",()=>{
    for(const url of [
      "https://example.test/?m3dArchitecture=unknown",
      "https://example.test/?m3dArchitecture=mathematical-kernel&m3dArchCapability=native.surface.laplace-beltrami",
      "https://example.test/?m3dArchitecture=wolfram&m3dArchDomain=surface",
      "https://example.test/?m3dArchitecture=native&m3dArchitecture=sage",
      "https://example.test/?m3dArchitecture=mathematical-kernel&m3dArchDomain=surface&m3dArchFamily=intrinsic-differential-operators&m3dArchCapability=bad"
    ]) expect(readArchitectureLink(url)).toEqual({selection:DEFAULT_ARCHITECTURE_SELECTION,present:true,invalid:true});
  });
  it("navigates, backs and goes up through the same canonical ID",()=>{
    const initial={current:DEFAULT_ARCHITECTURE_SELECTION,history:[]};
    const next=architectureNavigate(initial,selected);
    expect(next.current).toEqual(selected);
    expect(architectureBack(next)).toEqual(initial);
    const family=architectureUp(selected)!;
    expect(family).toEqual({node:"mathematical-kernel",module:"surface",family:"intrinsic-differential-operators"});
    expect(architectureUp(architectureUp(family)!)).toEqual(DEFAULT_ARCHITECTURE_SELECTION);
    expect(matchingArchitectureEntries(family,"laplace").map(e=>e.id)).toEqual([selected.capability]);
    expect(matchingArchitectureEntries(family,"no match")).toEqual([]);
  });
});
