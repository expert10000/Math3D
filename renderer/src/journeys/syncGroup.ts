import type { ScientificPick } from "./liveSelection";

export type GroupEvent = Readonly<{ schema: 1; revision: string; clock: number; sender: string; pick: ScientificPick }>;
const follows = (e: GroupEvent, previous: GroupEvent) =>
  e.clock > previous.clock || (e.clock === previous.clock && e.sender > previous.sender);
export function groupClock(revision: string, sender: string, accepts: (pick: unknown) => pick is ScientificPick) {
  let winner: GroupEvent | null = null;
  return {
    latest: () => winner,
    publish(pick: ScientificPick) {
      if (!accepts(pick)) return null;
      winner = { schema: 1, revision, sender, clock: (winner?.clock ?? 0) + 1, pick };
      return winner;
    },
    receive(value: unknown) {
      const e = value as GroupEvent | null;
      if (!e || e.schema !== 1 || e.revision !== revision || e.sender === sender ||
          typeof e.sender !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(e.sender) ||
          !Number.isSafeInteger(e.clock) || e.clock < 1 || e.clock >= Number.MAX_SAFE_INTEGER ||
          !accepts(e.pick)) return null;
      if (winner && !follows(e,winner)) return null;
      winner = e;
      return e.pick;
    },
  };
}

/** The module supplies a current revision and validates membership, not just the pick shape. */
export function adapterPick(kind: "physical" | "complex", input: unknown): input is ScientificPick {
  const pick = input as ScientificPick | null;
  if (kind === "physical" && pick?.kind === "physical")
    return Array.isArray(pick.xyz) && pick.xyz.length === 3 && Array.from(pick.xyz).every(Number.isFinite) &&
      typeof pick.unit === "string" && pick.unit.trim().length > 0 && pick.unit.length <= 64;
  return kind === "complex" && pick?.kind === "complex" &&
    [pick.sigma, pick.t].every(literal => typeof literal === "string" && literal.trim().length > 0 && literal.length <= 128);
}
