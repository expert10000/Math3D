// The desktop build emits the Core implementation to dist/shared via tsconfig.scientific.json.
import type { Provider, Request } from "../../packages/core/src/mathExecutionTypes";
export type { Provider, Request } from "../../packages/core/src/mathExecutionTypes";
export function validRequest(provider: Provider, request: Request): boolean;
