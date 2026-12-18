export type WolframTorusInput = Readonly<{ major: number; minor: number; sampleCount: 24 }>;

export type WolframTorusRequest = Readonly<{
  jobId: string;
  source: Readonly<{ documentId: string; revision: number; generation: number; structuralHash: string }>;
  input: WolframTorusInput;
}>;
type Formula = { inputForm: string; latex: string };

export type WolframTorusResult = {
  schemaVersion: 2;
  operation: "surface.differential-geometry.exact";
  provider: "wolfram";
  version: string;
  input: WolframTorusInput;
  formulas: Record<"firstForm" | "secondForm" | "gaussian" | "mean" | "area", Formula>;
  checks: Record<"outer" | "inner" | "total", Formula>;
  measurements: { outer: number; inner: number; total: number; area: number };
  samples: { gaussian: number[]; mean: number[] };
};

export type WolframTorusReply = { ok: true; result: WolframTorusResult } | { ok: false; message: string };

export type WolframTorusRuntime = {
  available: boolean;
  message: string;
};

export type WolframTorusBridge = {
  status(probe?: boolean, policy?:unknown): Promise<WolframTorusRuntime>;
  openSetup(): Promise<void>;
  run(request: WolframTorusRequest, policy?:unknown): Promise<WolframTorusReply>;
  cancel(jobId: string): Promise<void>;
};
