import { useState } from "react";

export function parseFieldDecimal(text: string, locale: string) {
  const decimal = new Intl.NumberFormat(locale).formatToParts(1.1).find(part => part.type === "decimal")?.value;
  const normalized = decimal && decimal !== "." ? text.trim().replace(decimal, ".") : text.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return null;
  const result = Number(normalized);
  return Number.isFinite(result) ? result : null;
}

function localDecimal(value: number, locale: string) {
  const decimal = new Intl.NumberFormat(locale).formatToParts(1.1).find(part => part.type === "decimal")?.value;
  return String(value).replace(".", decimal ?? ".");
}

/** Accept an ungrouped decimal without changing the saved binary64 value or scientific unit. */
export function FieldDecimalInput({ value, min = -Infinity, onChange, locale = typeof navigator === "undefined" ? "en" : navigator.language }: {
  value: number; min?: number; onChange: (value: number) => void; locale?: string;
}) {
  const [draft, setDraft] = useState<{ text: string; committed: number }>();
  const text = draft?.committed === value ? draft.text : localDecimal(value, locale);
  const number = parseFieldDecimal(text, locale);
  const valid = number !== null && number >= min;
  return <input type="text" inputMode="decimal" value={text} aria-invalid={!valid || undefined}
    onChange={event => {
      const next = event.target.value;
      const parsed = parseFieldDecimal(next, locale);
      if (parsed === null || parsed < min) setDraft({ text: next, committed: value });
      else { setDraft({ text: next, committed: parsed }); onChange(parsed); }
    }}
    onBlur={() => setDraft(undefined)} />;
}
