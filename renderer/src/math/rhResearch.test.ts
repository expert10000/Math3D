import { expect, it } from "vitest";
import { rhDomainGrid, rhGramBlock, rhGueDensity, rhGueGaps, rhPrimeResearch, rhRiemannSiegel, rhUnfoldedSpacings } from "@math3d/core";
import { rhProviderCommand } from "../../../src/shared/rhProviderContract";

it("improves the Riemann–Siegel main sum at independent mpmath siegelz references", () => {
  for (const [t, reference] of [[40,-1.3088823934565992], [100,2.6926970566644635],
    [180,.30132757490453356], [200,5.589783623150109]]) {
    const sample = rhRiemannSiegel(t)!;
    expect(Math.abs(sample.approximation - reference)).toBeLessThan(.02);
    expect(Math.abs(sample.approximation - reference)).toBeLessThan(Math.abs(sample.main - reference));
  }
  for (const p of [.25,.75]) {
    const sample = rhRiemannSiegel(2 * Math.PI * (4 + p) ** 2)!;
    expect(sample.correction).toBeCloseTo(-.5 / Math.sqrt(4 + p), 12);
  }
  expect(rhRiemannSiegel(0)).toBeNull();
  expect(rhGramBlock(10, 3).map(row => row.index)).toEqual([10,11,12,13]);
});

it("compares analytic density normalization, seeded ensemble mean and unfolded gap sums", () => {
  const ds = .001;
  const integral = Array.from({length:6000}, (_, i) => rhGueDensity((i+.5)*ds)*ds).reduce((a,b)=>a+b);
  expect(integral).toBeCloseTo(1, 10);
  const sample = rhGueGaps(7, 4096);
  expect(sample).toEqual(rhGueGaps(7,4096));
  expect(sample.reduce((a,b)=>a+b)/sample.length).toBeCloseTo(1, 1);
  const gaps = rhUnfoldedSpacings([14,21,25]);
  expect(gaps[0].gap + gaps[1].gap).toBeCloseTo(rhUnfoldedSpacings([14,25])[0].gap, 13);
  expect(rhUnfoldedSpacings([14,14])).toEqual([]);
});

it("reconstructs the prime-power jump and distinguishes tighter adaptive budgets", () => {
  const at8 = rhPrimeResearch(2, 8, 2).at(-1)!;
  expect(at8.pi).toBe(4);
  expect(at8.measuredPsi).toBeCloseTo(2.5 * Math.log(2) + Math.log(3*5*7), 12);
  const region = { minRe: -1, maxRe: 1, minIm: -1, maxIm: 1, size: 33 };
  const coarse = rhDomainGrid("z^2", region, 300, undefined, true, 2);
  const fine = rhDomainGrid("z^2", region, 300, undefined, true, .25);
  expect(fine.refined!.length).toBeGreaterThan(coarse.refined!.length);
  expect(fine.revision).not.toBe(coarse.revision);
});

it("admits only bounded fixed provider operations", () => {
  expect(rhProviderCommand({kind:"point",sigma:"-1/2",t:"2",digits:80})).toEqual({
    file:"rh-precision-probe.py",args:["--digits","80","--","-1/2","2"],
  });
  expect(rhProviderCommand({kind:"point",sigma:"-c",t:"2",digits:80})).toBeNull();
  expect(rhProviderCommand({kind:"grid",bounds:["0","1","14","15"],size:18,digits:80})).toBeNull();
  expect(rhProviderCommand({kind:"rectangle",bounds:["1","2","3","4"],bits:128,refinements:7})).toBeNull();
});
