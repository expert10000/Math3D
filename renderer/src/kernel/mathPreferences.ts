import { defaults, discover, local, providers, type Inventory, type Policy } from "./mathRuntime";
import type { MathBridge } from "../../../src/shared/mathExecution";

const key = "math3d.execution.policy.v1";
export function readPolicy(raw: string | null): Policy {
  try {
    const data = JSON.parse(raw ?? "null");
    if (data?.version === 1 && data.policy && ["auto", ...providers].includes(data.policy.provider) &&
        Object.keys(data.policy).length === Object.keys(defaults).length &&
        Object.keys(defaults).every(k => k === "provider" || typeof data.policy[k] === "boolean"))
      return data.policy;
  } catch { /* Corrupt preferences cannot enable a provider. */ }
  return defaults;
}

function initialPolicy() {
  try { return readPolicy(window.localStorage.getItem(key)); } catch { return defaults; }
}

// Store preferences only. Runtime versions, availability and jobs belong to this session.
const listeners = new Set<() => void>();
let state = { policy: initialPolicy(), inventory: local, scanning: false, temporary: false };
function update(patch: Partial<typeof state>) {
  state = { ...state, ...patch };
  listeners.forEach(fn => fn());
}
export const runtimeSnapshot = () => state;
export function subscribeRuntime(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function filtered(inventory: Inventory, policy: Policy) {
  const next = { ...inventory };
  if (policy.openSource || policy.offline) delete next.wolfram;
  return next;
}
export function savePolicy(policy: Policy) {
  let temporary = false;
  try { window.localStorage.setItem(key, JSON.stringify({ version: 1, policy })); }
  catch { temporary = true; }
  cancelScan();
  update({ policy, inventory: filtered(state.inventory, policy), temporary });
}
if (typeof window !== "undefined") window.addEventListener("storage", event => {
  if (event.key !== key && event.key !== null) return;
  const policy = readPolicy(event.newValue);
  cancelScan();
  update({ policy, inventory: filtered(state.inventory, policy), temporary: false });
});
let scan: AbortController | undefined;
export function cancelScan() {
  scan?.abort();
}
export async function scanRuntimes(bridge: MathBridge) {
  if (state.scanning) return;
  const controller = new AbortController();
  scan = controller;
  const policy = state.policy;
  controller.signal.addEventListener("abort", () => {
    for (const p of providers) {
      if (p === "native" || (p === "wolfram" && (policy.offline || policy.openSource))) continue;
      void bridge.cancel("probe-" + p).catch(() => undefined);
    }
  }, { once: true });
  update({ scanning: true });
  try {
    const inventory = await discover(bridge, policy);
    if (controller.signal.aborted) return;
    update({ inventory: filtered(inventory, state.policy) });
  } finally { scan = undefined; update({ scanning: false }); }
}
