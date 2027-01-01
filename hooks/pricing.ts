// List prices in US dollars per million tokens, as published for direct API use.
// Used to price past transcripts, cache figures and the shares in a receipt; live
// spend comes from Claude Code's own cost figure. Every figure is an estimate:
// the bill is the authority. A prices.json file corrects or adds to this table.

import type { EngineInterface } from "claude-code";

export type Price = { input: number; output: number; cacheRead: number };

/** The day this table was written. Prices change; a newer model than this is priced as a guess. */
export const TABLE_DATE = "2027-01-01";

// Order matters: the first pattern that matches the model id wins.
const TABLE: ReadonlyArray<readonly [RegExp, Price]> = [
  [/fable-5-2|mythos-5-2/, { input: 8, output: 40, cacheRead: 0.2 }],
  [/fable-5-1|mythos-5-1/, { input: 10, output: 50, cacheRead: 0.25 }],
  [/fable|mythos/, { input: 10, output: 50, cacheRead: 1 }],
  [/opus-5-[56]/, { input: 4, output: 20, cacheRead: 0.2 }],
  [/opus/, { input: 5, output: 25, cacheRead: 0.5 }],
  [/sonnet-5-[56]/, { input: 2, output: 10, cacheRead: 0.1 }],
  [/sonnet-5/, { input: 2, output: 10, cacheRead: 0.2 }],
  [/sonnet/, { input: 3, output: 15, cacheRead: 0.3 }],
  [/haiku-5-5/, { input: 0.1, output: 0.5, cacheRead: 0.01 }],
  [/haiku/, { input: 1, output: 5, cacheRead: 0.1 }],
];

// A model that charges more for a request whose prompt is over a number of tokens,
// counting what was read from the cache and written to it.
const LONG: ReadonlyArray<readonly [RegExp, number, Price]> = [
  [/haiku-5-5/, 100_000, { input: 0.5, output: 2.5, cacheRead: 0.05 }],
];

// Fast mode: the same model answering sooner, at twice its prices across the whole
// context window. A read from the cache keeps the share of the input price it has
// at standard speed. A model that is not here has no fast mode that is priced.
// Each row names the versions that have one, and no later version of the family:
// a digit after the version is another version, or the date of an earlier one.
const FAST: ReadonlyArray<readonly [RegExp, Price]> = [
  [/(?:fable|mythos)-5-2(?!\d)/, { input: 16, output: 80, cacheRead: 0.4 }],
  [/opus-5-[56](?!\d)/, { input: 8, output: 40, cacheRead: 0.4 }],
  // The first Opus 5, by its plain name or a dated one, and not Opus 5.7.
  [/opus-5(?!-\d{1,2}(?:\D|$))/, { input: 10, output: 50, cacheRead: 1 }],
];

// Unknown models are priced as the current Sonnet.
const FALLBACK: Price = { input: 2, output: 10, cacheRead: 0.1 };

/**
 * What a write to the prompt cache costs, as so many times the input price: a
 * quarter over it where the cache keeps it five minutes, and twice it where it
 * keeps it an hour.
 */
export const WRITE_5M = 1.25;
export const WRITE_1H = 2;

export type RawUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_creation?: { ephemeral_1h_input_tokens?: number };
  /** "fast" on a request answered in fast mode, as a transcript records it. */
  speed?: string;
};

// Rows from the person's own prices file. They are tried before the table.
let custom: ReadonlyArray<readonly [string, Price]> = [];

const ownRowOf = (id: string): Price | undefined => custom.find(([part]) => id.includes(part))?.[1];
const fastRowOf = (id: string): Price | undefined => FAST.find(([p]) => p.test(id))?.[1];

const rowOf = (id: string, promptTokens = 0, isFast = false): Price | undefined =>
  ownRowOf(id) ??
  (isFast ? fastRowOf(id) : undefined) ??
  LONG.find(([p, over]) => p.test(id) && promptTokens > over)?.[2] ??
  TABLE.find(([p]) => p.test(id))?.[1];

/**
 * A model's prices. `promptTokens` is the size of the request's prompt, for a
 * model whose price depends on it. `isFast` is for a request answered in fast
 * mode: where the model has no fast price here, its standard one is given.
 */
export function priceOf(model: string, promptTokens = 0, isFast = false): Price {
  return rowOf(model.toLowerCase(), promptTokens, isFast) ?? FALLBACK;
}

/**
 * False where the price given is a guess: a model priced by the fallback, or a
 * request in fast mode on a model with no fast price here.
 */
export function isKnown(model: string, isFast = false): boolean {
  const id = model.toLowerCase();
  if (ownRowOf(id)) return true;
  return isFast ? fastRowOf(id) !== undefined : rowOf(id) !== undefined;
}

const IN_FAST_MODE = " in fast mode";

/** The name a request priced by guess is listed under: the model, and that it was fast mode where that is what has no price. */
export const guessNameOf = (model: string, isFast: boolean): string =>
  isFast && isKnown(model) ? `${model}${IN_FAST_MODE}` : model;

/** Whether a name so listed is a model priced at its standard rate for want of a fast one; otherwise it is priced as the fallback. */
export const isFastGuess = (name: string): boolean => name.endsWith(IN_FAST_MODE);

/** The model in a name so listed. */
export const guessModelOf = (name: string): string =>
  isFastGuess(name) ? name.slice(0, -IN_FAST_MODE.length) : name;

/** Whether a name so listed is still priced by guess: a prices file may have given it a price since. */
export const isStillGuess = (name: string): boolean =>
  !isKnown(guessModelOf(name), isFastGuess(name));

/** Whether a prices file is in use. */
export const isCustom = () => custom.length > 0;

/** The names the person's prices file gives a price for. */
export const ownNames = (): string[] => custom.map(([name]) => name);

// The current model of each family, for comparing families by price.
// By full id, so that a person's own price for one, under any name that matches
// its id, is the price used for the family.
const CURRENT: Record<string, string> = {
  haiku: "claude-haiku-5-5",
  sonnet: "claude-sonnet-5-6",
  opus: "claude-opus-5-6",
  fable: "claude-fable-5-2",
};

/** One line of what `/spend prices` shows. */
export type PriceRow = {
  name: string;
  price: Price;
  /** In fast mode, where the model has it. */
  fast?: Price;
  /** For a prompt over so many tokens, where the model charges more for one. */
  long?: { over: number; price: Price };
};

/** The current model of each family at the prices in use, cheapest first: the person's own where their file names it. */
export function currentPrices(): PriceRow[] {
  return Object.entries(CURRENT).map(([tier, id]) => {
    const fast = ownRowOf(id) ? undefined : fastRowOf(id);
    const long = ownRowOf(id) ? undefined : LONG.find(([p]) => p.test(id));
    return {
      name: `${tier.charAt(0).toUpperCase()}${tier.slice(1)} ${id.slice(id.indexOf(tier) + tier.length + 1).replace("-", ".")}`,
      price: priceOf(id),
      ...(fast ? { fast } : {}),
      ...(long ? { long: { over: long[1], price: long[2] } } : {}),
    };
  });
}

/** The model an unknown one is priced as, by name. */
export const FALLBACK_NAME = "Sonnet 5.6";

// From these on, a change of effort part-way through a chat is stated in the
// message it applies to, and what the cache holds of the chat stays good. On an
// earlier model each effort level has a cache of its own.
const EFFORT_KEEPS_CACHE =
  /(?:fable|mythos)-(?:5-[1-9]|[6-9])(?!\d)|(?:opus|sonnet|haiku)-(?:5-[5-9]|[6-9])(?!\d)/;

/** Whether a change of effort on this model leaves the chat's prompt cache in use. */
export const effortKeepsCache = (model: string): boolean =>
  EFFORT_KEEPS_CACHE.test(model.toLowerCase());

/** The prices of a family's current model: "haiku" is the Haiku of today. */
export const familyPriceOf = (tier: string, promptTokens = 0): Price =>
  priceOf(CURRENT[tier] ?? tier, promptTokens);

/** How many times the input price of one model family another's is: Opus over Sonnet is 2. */
export function ratioOf(tier: string, base: string): number {
  const a = CURRENT[tier];
  const b = CURRENT[base];
  if (!a || !b) return 1;
  const over = priceOf(b).input;
  return over > 0 ? priceOf(a).input / over : 1;
}

/**
 * What it costs, once, to carry a chat of `tokens` on under another model family,
 * or under the same one after its cache is lost: the chat is read afresh and
 * written to the cache, where it would have been read from the cache. `write`
 * is what the session pays to write to its cache, as a multiple of the input
 * price: the five-minute rate unless the session is known to keep it longer.
 */
export function switchCostOf(tokens: number, from: string, to: string, write = WRITE_5M): number {
  const a = CURRENT[from];
  const b = CURRENT[to];
  if (!a || !b || tokens <= 0) return 0;
  // A model that charges more for a long prompt charges it for this one.
  const written = priceOf(b, tokens).input * write;
  return (tokens * Math.max(0, written - priceOf(a, tokens).cacheRead)) / 1_000_000;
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
  const n = (x: number | undefined) => (typeof x === "number" && x > 0 ? x : 0);
  const writes = n(u.cache_creation_input_tokens);
  const p = priceOf(
    model,
    n(u.input_tokens) + n(u.cache_read_input_tokens) + writes,
    u.speed === "fast",
  );
  const w1h = n(u.cache_creation?.ephemeral_1h_input_tokens);
  const w5m = Math.max(0, writes - w1h);
  const dollars =
    n(u.input_tokens) * p.input +
    n(u.output_tokens) * p.output +
    n(u.cache_read_input_tokens) * p.cacheRead +
    w5m * p.input * WRITE_5M +
    w1h * p.input * WRITE_1H;
  return dollars / 1_000_000;
}
