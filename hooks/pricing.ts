// List prices in US dollars per million tokens (Anthropic first-party API rates).
// Used only to price past transcripts; live spend comes from Claude Code's own
// cost ledger. Every figure is an estimate: the bill is the authority.
// Edit this table if your organization has negotiated rates.

import type { EngineInterface } from "claude-code";

export type Price = { input: number; output: number; cacheRead: number };

/** The day this table was written. Prices change; a newer model than this is priced as a guess. */
export const TABLE_DATE = "2026-11-25";

// Order matters: the first pattern that matches the model id wins.
const TABLE: ReadonlyArray<readonly [RegExp, Price]> = [
  [/fable-5-2|mythos-5-2/, { input: 8, output: 40, cacheRead: 0.2 }],
  [/fable|mythos/, { input: 10, output: 50, cacheRead: 1 }],
  [/opus-5-5/, { input: 4, output: 20, cacheRead: 0.2 }],
  [/opus/, { input: 5, output: 25, cacheRead: 0.5 }],
  [/sonnet-5-5/, { input: 2, output: 10, cacheRead: 0.1 }],
  [/sonnet-5/, { input: 2, output: 10, cacheRead: 0.2 }],
  [/sonnet/, { input: 3, output: 15, cacheRead: 0.3 }],
  [/haiku-5-5/, { input: 0.1, output: 0.5, cacheRead: 0.01 }],
  [/haiku/, { input: 1, output: 5, cacheRead: 0.1 }],
];

// Unknown models are priced as Sonnet 5.5.
const FALLBACK: Price = { input: 2, output: 10, cacheRead: 0.1 };

export type RawUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
};

// Rows from the person's own prices file. They are tried before the table.
let custom: ReadonlyArray<readonly [string, Price]> = [];

const rowOf = (id: string): Price | undefined =>
  custom.find(([part]) => id.includes(part))?.[1] ?? TABLE.find(([p]) => p.test(id))?.[1];

export function priceOf(model: string): Price {
  return rowOf(model.toLowerCase()) ?? FALLBACK;
}

/** False for a model priced by the fallback: its figures are a guess. */
export const isKnown = (model: string) => rowOf(model.toLowerCase()) !== undefined;

/** Whether a prices file is in use. */
export const isCustom = () => custom.length > 0;

// The current model of each family, for comparing families by price.
const CURRENT: Record<string, string> = {
  haiku: "haiku-5-5",
  sonnet: "sonnet-5-5",
  opus: "opus-5-5",
  fable: "fable-5-2",
};

/** How many times the input price of one model family another's is: Opus over Sonnet is 2. */
export function ratioOf(tier: string, base: string): number {
  const a = CURRENT[tier];
  const b = CURRENT[base];
  if (!a || !b) return 1;
  const over = priceOf(b).input;
  return over > 0 ? priceOf(a).input / over : 1;
}

const isRate = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

/**
 * Reads the person's prices file, if there is one:
 * { "models": { "opus-5-5": { "input": 4, "output": 20, "cacheRead": 0.2 } } }
 * A name matches any model id that contains it. Dollars per million tokens.
 * "bad" means the file was there and could not be used; built-in prices stand.
 */
export async function loadPrices($: EngineInterface, path: string): Promise<"none" | "ok" | "bad"> {
  custom = [];
  if (!(await $.fs.exists(path).catch(() => false))) return "none";
  try {
    const v = JSON.parse(String(await $.fs.read(path))) as { models?: unknown };
    if (!v.models || typeof v.models !== "object") return "bad";
    const rows: [string, Price][] = [];
    for (const [name, r] of Object.entries(v.models as Record<string, Partial<Price>>)) {
      if (!name.trim() || !isRate(r?.input) || !isRate(r?.output)) return "bad";
      const cacheRead = isRate(r.cacheRead) ? r.cacheRead : r.input * 0.1;
      rows.push([name.trim().toLowerCase(), { input: r.input, output: r.output, cacheRead }]);
    }
    custom = rows;
    return rows.length > 0 ? "ok" : "none";
  } catch {
    return "bad";
  }
}

/** The estimated dollar cost of one API response's usage. */
export function costOf(model: string, u: RawUsage): number {
  const p = priceOf(model);
  const n = (x: number | undefined) => (typeof x === "number" && x > 0 ? x : 0);
  const writes = n(u.cache_creation_input_tokens);
  const w1h = n(u.cache_creation?.ephemeral_1h_input_tokens);
  const w5m = Math.max(0, writes - w1h);
  const dollars =
    n(u.input_tokens) * p.input +
    n(u.output_tokens) * p.output +
    n(u.cache_read_input_tokens) * p.cacheRead +
    w5m * p.input * 1.25 +
    w1h * p.input * 2;
  return dollars / 1_000_000;
}
