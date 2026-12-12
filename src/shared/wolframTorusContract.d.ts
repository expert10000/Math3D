// Electron loads the Core implementation compiled to dist/shared by tsconfig.scientific.json.
import type { WolframTorusInput, WolframTorusRequest, WolframTorusResult } from "../../packages/core/src/wolframTorusTypes";

export type {
  WolframTorusInput, WolframTorusReply, WolframTorusRequest, WolframTorusRuntime,
} from "../../packages/core/src/wolframTorusTypes";

export function isWolframTorusRequest(value: unknown): value is WolframTorusRequest;
export function isWolframTorusResult(value: unknown, input: WolframTorusInput): value is WolframTorusResult;
