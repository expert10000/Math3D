import { parseLanguage } from "./languageParser";
import { commandHandlers, commandRegistry, planCommand } from "./languageRegistry";
import { runNumericCommand, type NativeCommandContext } from "./nativeNumericCommands";
import { items } from "./nativePlotSyntax";
export { nativeMatrixExamples, type NativeCommandContext } from "./nativeNumericCommands";

/** Numeric infix expressions retain their original precedence and context. */
export function runNativeCommand(source: string, context?: NativeCommandContext) {
  if (typeof source !== "string" || source.length > 1024) throw Error("Use at most 1024 characters.");
  const parsed = parseLanguage(source);
  if (parsed.root.args.length !== 1 || parsed.suppressed) throw Error("LANG004 Expected one command.");
  if (parsed.comments.length)
    source = parsed.comments.reduceRight((s, c) => s.slice(0, c.start) + " " + s.slice(c.end), source);
  const name = /^\s*([A-Za-z][A-Za-z0-9]*)\s*\[/.exec(source)?.[1];
  if (!name || context) return runNumericCommand(source, context);
  const entry = commandRegistry.find((d) => d.head === name);
  if (!entry?.handler) throw Error("LANG001 " + name + " unavailable");
  if (source.includes("->")) throw Error("LANG003 Unknown option");
  if (entry.handler === "numeric") return runNumericCommand(source);
  const tokens = source.match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g) ?? [];
  if (tokens.length > entry.limits.tokens) throw Error("Command exceeds 256 tokens.");
  const arity = tokens.length === 3 && tokens[2] === "]" ? 0 : items(tokens.slice(1), "[").length;
  const { handler } = planCommand({ head: name, arity });
  return commandHandlers[handler](source);
}
