// Structured logs (spec 10, section 5; D-211): one JSON line per event, `event` first, so the outside
// tool can filter and alert on it. No imports: the CMS tree and the proxy log too.
//
// No personal data: callers pass names, codes, counts and hashes, never a visitor's value or Magento's
// words, which can quote one. The patterns below are the second line of defence, for a value that
// reaches a string all the same.

type Value = string | number | boolean | null | undefined | readonly string[];

/** Longest first: a token must not be left half replaced. */
const PERSONAL: readonly (readonly [RegExp, string])[] = [
  [/\beyJ[\w-]+\.[\w-]+(?:\.[\w-]*)?/g, "[token]"],
  [/\bBearer\s+\S+/gi, "[token]"],
  // As typed, or percent-encoded in a path.
  [/[\w.!#$&'*+=?^`{|}~%-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi, "[email]"],
  // Magento's masked cart IDs and its random tokens: 32 letters and digits, some of each. A SKU or
  // URL key has separators; a delivery ID, a UUID, has hyphens.
  [/\b(?=[A-Za-z]*\d)(?=\d*[A-Za-z])[A-Za-z0-9]{32,}\b={0,2}/g, "[id]"],
];

export function redact(text: string): string {
  return PERSONAL.reduce((result, [pattern, label]) => result.replace(pattern, label), text);
}

export function logEvent(
  level: "info" | "warn" | "error",
  event: string,
  fields: Readonly<Record<string, Value>> = {},
): void {
  const line: Record<string, Value> = { event };
  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    line[name] =
      typeof value === "string" ? redact(value) : Array.isArray(value) ? value.map(redact) : value;
  }
  console[level](JSON.stringify(line));
}
