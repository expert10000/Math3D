import { defaultRHStudy, type RHStudyState } from "@math3d/core";

export const rhPreparedScenes: readonly Readonly<{ id: string; caption: string; open: () => RHStudyState }>[] = [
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
