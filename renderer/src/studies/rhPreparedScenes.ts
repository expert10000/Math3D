import { defaultRHStudy, type RHStudyState } from "@math3d/core";

export const rhPreparedScenes: readonly Readonly<{ id: string; caption: string; open: () => RHStudyState }>[] = [
  { id: "gram-interval", caption: "Hardy Z across the first Gram interval", open: () => ({
    ...defaultRHStudy("RH-S10"), sigma: "1/2", a: "9", b: "18", t: "14.134725", gramIndex: -1,
  }) },
  { id: "absolute-tail", caption: "Dirichlet tail at s = 2", open: () => ({
    ...defaultRHStudy("RH-S05"), sigma: "2", t: "0", end: 100, selected: 100,
  }) },
  { id: "prime-factors", caption: "Euler factors through 3 at s = 2", open: () => ({
    ...defaultRHStudy("RH-S12"), sigma: "2", t: "0", start: 0, end: 3, selected: 3,
  }) },
  { id: "xi-pair", caption: "Xi reflection at 2/5 + 3i", open: () => ({
    ...defaultRHStudy("RH-S13"), sigma: "2/5", t: "3",
  }) },
  { id: "prime-power-jump", caption: "Prime-power jump at 8", open: () => ({
    ...defaultRHStudy("RH-S14"), a: "8", zeroPairs: 3,
  }) },
  {
    id: "power-sheets",
    caption: "Complex power on sheet 1",
    open: () => ({
      ...defaultRHStudy("RH-S02"), a: "-1", b: "1/2", sigma: "1/2", t: "0", branch: 1,
      surfaceVisible: true, view: "native",
    }),
  },
  {
    id: "critical-strip",
    caption: "First critical-line neighborhood",
    open: () => {
      const state = defaultRHStudy("RH-S09");
      return {
        ...state, sigma: "1/2", t: "141/10", surfaceVisible: true, view: "native",
        field: { ...state.field!, centerIm: 14.1, width: 2, height: 4, mode: "log-modulus", slice: "vertical" },
      };
    },
  },
  {
    id: "compensated-sums",
    caption: "Compensated Dirichlet sums at three σ values",
    open: () => ({
      ...defaultRHStudy("RH-S04"), sigma: "1/2", t: "3", end: 100, selected: 11,
      familyParameters: ["1/2", "1", "7/4"], view: "native", surfaceVisible: true,
    }),
  },
];
