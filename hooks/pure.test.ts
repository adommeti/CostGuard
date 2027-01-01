import { expect, test } from "claude-code/testing";

import type { Config, LedgerRow, Spend } from "../types";
import { DEFAULTS, totalsOf } from "./config";
import { dayBefore, dayOf, digestOf, estimate, todayByOf } from "./history";
import type { History, Sample } from "./history";
import {
  costOf,
  currentPrices,
  effortKeepsCache,
  isKnown,
  priceOf,
  ratioOf,
  switchCostOf,
} from "./pricing";

// The functions the figures come from, called directly. Everything else is tested
// through the hooks, in register.test.tsx. Each expected figure is worked in a comment.

/** To hundredths of a cent, as spend is kept: a sum a computer makes a hair off is still the sum. */
const exact = (n: number) => Math.round(n * 10_000) / 10_000;

/** Noon on Wednesday 26 November 2025, by the clock of whatever zone the tests run in. */
const WEDNESDAY = new Date(2025, 10, 26, 12).getTime();
/** The day so many days before that Wednesday. */
const ago = (days: number) => dayBefore(WEDNESDAY, days);

// ---------------------------------------------------------------- costOf

test("a response is priced from its tokens: input, output and what was read from the cache", () => {
  // Opus 5.6 is $4, $20 and $0.20 a million.
  // 1M in at $4, 100k out at $20 and 2M read at $0.20: $4.00 + $2.00 + $0.40.
  const usd = costOf("claude-opus-5-6", {
    input_tokens: 1_000_000,
    output_tokens: 100_000,
    cache_read_input_tokens: 2_000_000,
  });
  expect(exact(usd)).toBe(6.4);
});

test("a write to the cache costs a quarter over the input price, and twice it where it is kept an hour", () => {
  // 1M written for five minutes on Opus 5.6: $4 x 1.25.
  expect(exact(costOf("claude-opus-5-6", { cache_creation_input_tokens: 1_000_000 }))).toBe(5);
  // The same million with 400k of it kept an hour: 0.6 x $5.00 + 0.4 x $8.00.
  const mixed = costOf("claude-opus-5-6", {
    cache_creation_input_tokens: 1_000_000,
    cache_creation: { ephemeral_1h_input_tokens: 400_000 },
  });
  expect(exact(mixed)).toBe(6.2);
});

test("the first row of the price table that names a model is its price", () => {
  expect(priceOf("claude-opus-5-6").input).toBe(4);
  // An Opus the table has no row of its own for is priced as the older ones.
  expect(priceOf("claude-opus-4-7").input).toBe(5);
  expect(priceOf("claude-fable-5-2").input).toBe(8);
  expect(priceOf("CLAUDE-SONNET-5-6").cacheRead).toBe(0.1);
});

test("a model the table does not know is priced as the current Sonnet, and said to be a guess", () => {
  expect(isKnown("some-new-model-9")).toBe(false);
  expect(isKnown("claude-haiku-5-5")).toBe(true);
  // 1M in at Sonnet 5.6's $2.
  expect(exact(costOf("some-new-model-9", { input_tokens: 1_000_000 }))).toBe(2);
});

test("a model that charges more for a long prompt charges it past the size, counting the cache", () => {
  // Haiku 5.5 is $0.10 in and $0.01 read; past 100k tokens of prompt, $0.50 and $0.05.
  // 40k in and 50k read is 90k: 0.04 x $0.10 + 0.05 x $0.01.
  const short = costOf("claude-haiku-5-5", {
    input_tokens: 40_000,
    cache_read_input_tokens: 50_000,
  });
  expect(exact(short)).toBe(0.0045);
  // 50k in and 60k read is 110k: 0.05 x $0.50 + 0.06 x $0.05.
  const long = costOf("claude-haiku-5-5", {
    input_tokens: 50_000,
    cache_read_input_tokens: 60_000,
  });
  expect(exact(long)).toBe(0.028);
});

test("a count that is missing or below zero is no tokens", () => {
  expect(costOf("claude-opus-5-6", {})).toBe(0);
  expect(costOf("claude-opus-5-6", { input_tokens: -5, output_tokens: -1 })).toBe(0);
});

test("one family's price over another's, and what carrying a chat to another costs", () => {
  // Input prices of the current models: Opus $4 over Sonnet $2, Fable $8 over Sonnet $2.
  expect(ratioOf("opus", "sonnet")).toBe(2);
  expect(ratioOf("fable", "sonnet")).toBe(4);
  expect(ratioOf("opus", "nothing")).toBe(1);
  // 1M tokens of chat from Opus to Sonnet: written at $2 x 1.25 where it would have been
  // read at Opus's $0.20: $2.50 less $0.20.
  expect(exact(switchCostOf(1_000_000, "opus", "sonnet"))).toBe(2.3);
  expect(switchCostOf(0, "opus", "sonnet")).toBe(0);
  expect(switchCostOf(1_000_000, "opus", "nothing")).toBe(0);
});

test("fast mode is priced at twice the standard rates, and a cache read keeps the model's share", () => {
  const each = {
    input_tokens: 1_000_000,
    output_tokens: 1_000_000,
    cache_read_input_tokens: 1_000_000,
  };
  // Opus 5.6 in fast mode: $8 in, $40 out, and a read at a twentieth of $8, $0.40.
  expect(exact(costOf("claude-opus-5-6", { ...each, speed: "fast" }))).toBe(48.4);
  // At standard speed: $4 + $20 + $0.20.
  expect(exact(costOf("claude-opus-5-6", { ...each, speed: "standard" }))).toBe(24.2);
  expect(exact(costOf("claude-opus-5-6", each))).toBe(24.2);
  // Fable 5.2 in fast mode: $16 + $80, and a read at a fortieth of $16, $0.40.
  expect(exact(costOf("claude-fable-5-2", { ...each, speed: "fast" }))).toBe(96.4);
  // The first Opus 5 in fast mode: $10 + $50, and a read at a tenth of $10, $1.00.
  expect(exact(costOf("claude-opus-5", { ...each, speed: "fast" }))).toBe(61);
});

test("a write to the cache in fast mode is over the fast input price", () => {
  // 1M tokens on Opus 5.6 in fast mode, half kept five minutes and half an hour:
  // 0.5 x $8 x 1.25 + 0.5 x $8 x 2 = $5 + $8.
  const u = {
    cache_creation_input_tokens: 1_000_000,
    cache_creation: { ephemeral_1h_input_tokens: 500_000 },
    speed: "fast",
  };
  expect(exact(costOf("claude-opus-5-6", u))).toBe(13);
});

test("fast mode on a model with no fast price is priced at its standard one, and said to be a guess", () => {
  const u = { input_tokens: 1_000_000, speed: "fast" };
  expect(exact(costOf("claude-sonnet-5-6", u))).toBe(2);
  expect(isKnown("claude-sonnet-5-6", true)).toBe(false);
  expect(isKnown("claude-sonnet-5-6")).toBe(true);
  expect(isKnown("claude-opus-5-6", true)).toBe(true);
  expect(isKnown("claude-mythos-5-2", true)).toBe(true);
  expect(priceOf("claude-opus-5-6", 0, true).output).toBe(40);
});

test("a fast price belongs to the versions that have one, and not to a later version of the family", () => {
  // The first Opus 5 has a fast price, under its plain name or a dated one.
  expect(priceOf("claude-opus-5", 0, true).input).toBe(10);
  expect(priceOf("claude-opus-5-20260301", 0, true).input).toBe(10);
  // A later Opus 5 this list has never heard of does not: its standard price, $5, and a guess.
  expect(priceOf("claude-opus-5-7", 0, true).input).toBe(5);
  expect(isKnown("claude-opus-5-7", true)).toBe(false);
  expect(isKnown("claude-opus-5-7-20270301", true)).toBe(false);
  // Nor a dated Fable 5, whose name begins as Fable 5.2's does.
  expect(isKnown("claude-fable-5-20260101", true)).toBe(false);
  expect(effortKeepsCache("claude-fable-5-20260101")).toBe(false);
  expect(effortKeepsCache("claude-fable-5-2-20261201")).toBe(true);
});

test("a change of effort keeps the cache from Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5 on", () => {
  for (const kept of [
    "claude-fable-5-1",
    "claude-fable-5-2",
    "claude-mythos-5-2",
    "claude-opus-5-5",
    "claude-opus-5-6",
    "claude-sonnet-5-5",
    "claude-sonnet-5-6",
    "claude-haiku-5-5",
    "claude-opus-6",
  ])
    expect([kept, effortKeepsCache(kept)]).toEqual([kept, true]);
  for (const lost of [
    "claude-fable-5",
    "claude-opus-5",
    "claude-opus-4-8",
    "claude-sonnet-5",
    "claude-sonnet-4-6",
    "claude-haiku-4-5",
    "some-new-model-9",
  ])
    expect([lost, effortKeepsCache(lost)]).toEqual([lost, false]);
});

test("carrying a chat on is priced at the lifetime the session writes its cache for", () => {
  // 1M tokens from Opus to Sonnet on a session that caches for an hour: written at
  // twice Sonnet's $2 where it would have been read at Opus's $0.20: $4.00 less $0.20.
  expect(exact(switchCostOf(1_000_000, "opus", "sonnet", 2))).toBe(3.8);
});

test("the prices shown are the current model of each family, with fast mode and a long prompt where it has them", () => {
  const rows = currentPrices();
  expect(rows.map((r) => r.name)).toEqual(["Haiku 5.5", "Sonnet 5.6", "Opus 5.6", "Fable 5.2"]);
  const [haiku, sonnet, opus, fable] = rows;
  expect(sonnet).toEqual({ name: "Sonnet 5.6", price: { input: 2, output: 10, cacheRead: 0.1 } });
  expect(opus?.fast).toEqual({ input: 8, output: 40, cacheRead: 0.4 });
  expect(fable?.fast).toEqual({ input: 16, output: 80, cacheRead: 0.4 });
  expect(haiku?.long).toEqual({
    over: 100_000,
    price: { input: 0.5, output: 2.5, cacheRead: 0.05 },
  });
});

// ---------------------------------------------------------------- totalsOf

const settings = (more: Partial<Config> = {}): Config => ({ ...DEFAULTS, ...more });
const spent = (days: Record<string, number>, more: Partial<Spend> = {}): Spend =>
  ({ days, sess: {}, ...more }) as Spend;

test("today is the day's own spend, and with no budget there is nothing to fit it to", () => {
  const t = totalsOf(spent({ [ago(0)]: 6.1, [ago(1)]: 3 }), settings(), WEDNESDAY);
  expect(t.day).toBe(dayOf(WEDNESDAY));
  expect(t.today).toBe(6.1);
  expect(t.periods).toEqual([]);
  expect(t.safeToday).toBe(null);
});

test("a week's and a month's budget are each totalled, and today may spend the tighter of what they leave", () => {
  // Monday $20 and Tuesday $10; Wednesday has spent nothing yet.
  const s = spent({ [ago(2)]: 20, [ago(1)]: 10 });
  const t = totalsOf(s, settings({ weekly: 70, monthly: 400 }), WEDNESDAY);
  const [week, month] = t.periods;
  expect(week!.kind).toBe("week");
  expect(week!.spent).toBe(30);
  // $30 over 3 days of 7 is $10 a day: $70 by Sunday, which is the budget and not past it.
  expect(week!.projected).toBe(70);
  expect(week!.hitDay).toBe(null);
  // $40 of the week left over the 5 days from Wednesday to Sunday.
  expect(week!.safeToday).toBe(8);
  expect(month!.kind).toBe("month");
  expect(month!.spent).toBe(30);
  // $370 of the month left over the same 5 days, the 26th to the 30th.
  expect(month!.safeToday).toBe(74);
  expect(t.safeToday).toBe(8);
});

test("a budget on pace to be passed says the day it runs out", () => {
  const s = spent({ [ago(2)]: 20, [ago(1)]: 10 });
  const [week] = totalsOf(s, settings({ weekly: 50 }), WEDNESDAY).periods;
  // $10 a day reaches $50 on the fifth day of the week: Friday the 28th.
  expect(week!.projected).toBe(70);
  expect(week!.hitDay).toBe(dayBefore(WEDNESDAY, -2));
});

test("what is safe today is taken as the day began, and is nothing once a budget is spent", () => {
  // $30 before today and $15 today, of $70: still $40 over 5 days as the day began.
  const s = spent({ [ago(2)]: 20, [ago(1)]: 10, [ago(0)]: 15 });
  expect(totalsOf(s, settings({ weekly: 70 }), WEDNESDAY).safeToday).toBe(8);
  // $30 before today of a $30 budget: none left.
  expect(totalsOf(s, settings({ weekly: 30 }), WEDNESDAY).safeToday).toBe(null);
});

test("a project's budget counts that project's own days, from the day it was set", () => {
  const folder = "/Users/me/work/billing";
  const s = spent(
    { [ago(2)]: 20, [ago(1)]: 10 },
    { projects: { [folder]: { [ago(2)]: 5, [ago(1)]: 4, [ago(0)]: 1 } } },
  );
  const c = settings({
    weekly: 70,
    projects: { [folder]: { weekly: 12, monthly: null, weeklyFrom: ago(1) } },
  });
  const t = totalsOf(s, c, WEDNESDAY, null, folder);
  const mine = t.periods.find((p) => p.project === folder);
  // Monday's $5 was before the budget was set: Tuesday's $4 and Wednesday's $1.
  expect(mine!.spent).toBe(5);
  expect(mine!.budget).toBe(12);
  // The day's allowance is from the budgets over everything, and not the project's.
  expect(t.safeToday).toBe(8);
  // Seen from another folder, the project's budget is not there.
  expect(totalsOf(s, c, WEDNESDAY, null, "/Users/me/work/site").periods.length).toBe(1);
});

test("a usual day is the middle of the days with any spend, and unknown with fewer than five", () => {
  // Five days with spend among the fourteen before today, and days with none between them.
  const five = spent({ [ago(1)]: 9, [ago(2)]: 1, [ago(5)]: 4, [ago(9)]: 2, [ago(14)]: 30 });
  expect(totalsOf(five, settings(), WEDNESDAY).usualDay).toBe(4);
  // Today's own spend, and a day fifteen back, are not among them.
  const four = spent({
    [ago(0)]: 50,
    [ago(1)]: 9,
    [ago(2)]: 1,
    [ago(5)]: 4,
    [ago(9)]: 2,
    [ago(15)]: 30,
  });
  expect(totalsOf(four, settings(), WEDNESDAY).usualDay).toBe(null);
  // With six, the middle is between the third and the fourth: $4 and $6.
  const six = spent({
    [ago(1)]: 9,
    [ago(2)]: 1,
    [ago(5)]: 4,
    [ago(9)]: 2,
    [ago(14)]: 30,
    [ago(3)]: 6,
  });
  expect(totalsOf(six, settings(), WEDNESDAY).usualDay).toBe(5);
});

// ---------------------------------------------------------------- estimate

const past = (samples: Sample[]): History => ({ scannedAt: 0, files: 0, samples, days: {} });
const tasks = (kind: Sample["kind"], costs: number[], more: Partial<Sample> = {}): Sample[] =>
  costs.map((usd) => ({ kind, usd, day: ago(1), ...more }));

test("with no history an estimate is the starter figure for the kind of task", () => {
  const o = estimate("fix the failing login test", null, null);
  expect(o.kind).toBe("debug");
  expect([o.p50, o.p80]).toEqual([0.9, 2.8]);
  expect(o.basis).toContain("starter figures");
  // A limit a quarter over the 80% figure, up to the next 50 cents: $3.50.
  expect(o.suggestedLimit).toBe(3.5);
  expect(o.askedLimit).toBe(null);
});

test("starter figures are scaled by the task's size, the model family and what a dollar is worth", () => {
  // A code task is $1.20 and $3.50. Small is 0.45 of that, and Sonnet half.
  const small = estimate("x", null, null, { kind: "code", size: "small", tier: "sonnet" });
  expect([small.p50, small.p80]).toEqual([0.27, 0.79]);
  // At 80 cents to the list-price dollar.
  expect(estimate("x", null, null, { kind: "code", mult: 0.8 }).p50).toBe(0.96);
  // A correction is held between a half and twice.
  expect(estimate("x", null, null, { kind: "code", bias: 10 }).p50).toBe(2.4);
  expect(estimate("x", null, null, { kind: "code", bias: 0.01 }).p50).toBe(0.6);
});

test("with no size given, a longer request is taken for a bigger task", () => {
  const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
  // An "other" task is $0.30: as it stands to 50 words, a quarter more past that, 1.6 times past 120.
  expect(estimate(words(50), null, null, { kind: "other" }).p50).toBe(0.3);
  expect(estimate(words(51), null, null, { kind: "other" }).p50).toBe(0.38);
  expect(estimate(words(121), null, null, { kind: "other" }).p50).toBe(0.48);
});

test("five past tasks of the kind are used in place of starter figures", () => {
  const h = past(tasks("code", [1, 2, 3, 4, 5]));
  const o = estimate("x", h, null, { kind: "code" });
  // The middle of the five, and four-fifths of the way up them: $4 and a fifth of the way to $5.
  expect([o.p50, o.p80]).toEqual([3, 4.2]);
  expect(o.basis).toBe("5 of your past code tasks");
  // Four are too few: starter figures.
  expect(estimate("x", past(tasks("code", [1, 2, 3, 4])), null, { kind: "code" }).p50).toBe(1.2);
});

test("the closest match with five past tasks wins: size and model before kind alone", () => {
  const h = past([
    ...tasks("code", [10, 10, 10, 10, 10]),
    ...tasks("code", [1, 1, 1, 1, 1], { size: "small", tier: "sonnet" }),
  ]);
  const close = estimate("x", h, null, { kind: "code", size: "small", tier: "sonnet" });
  expect(close.p50).toBe(1);
  expect(close.basis).toBe("5 of your past small code tasks on sonnet");
  // A size with no five of its own falls back to the kind, all ten of them.
  const wide = estimate("x", h, null, { kind: "code", size: "large" });
  expect(wide.basis).toBe("10 of your past code tasks");
  // Five at $1 and five at $10: the middle is half-way, $5.50. The tasks were not chosen
  // by size, so the size is applied to it: a large task is 2.4 times, $13.20.
  expect(wide.p50).toBe(13.2);
});

test("what a past task spent re-reading its own chat is left out, and this chat's is added", () => {
  // Five code tasks of $3, each with $1 of re-reading and 10 requests.
  const h = past(tasks("code", [3, 3, 3, 3, 3], { reread: 1, steps: 10 }));
  expect(estimate("x", h, null, { kind: "code" }).p50).toBe(2);
  // In a chat that costs 5 cents a request to read again: 10 requests of it.
  const o = estimate("x", h, null, { kind: "code", reread: 0.05 });
  expect([o.p50, o.p80]).toEqual([2.5, 2.5]);
  expect(o.basis).toContain("with this chat's length counted");
  // With nothing known of how many requests, a medium task is taken to make 12, and 18
  // for the 80% figure: $1.20 + 12 x $0.10, and $3.50 + 18 x $0.10.
  const guess = estimate("x", null, null, { kind: "code", reread: 0.1 });
  expect([guess.p50, guess.p80]).toEqual([2.4, 5.3]);
});

test("too few of a kind, and ten tasks in all: the starter shape scaled by the person's own spend", () => {
  const h = past(tasks("other", [0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6]));
  const o = estimate("x", h, null, { kind: "code" });
  // Their usual task is $0.60 where the starter one is $0.30: twice. Half of a code task
  // at twice its starter $1.20, and half of their usual: $1.20 + $0.30.
  expect(o.p50).toBe(1.5);
  // One and a half times that, being more than four-fifths of the way up their own tasks.
  expect(o.p80).toBe(2.25);
  expect(o.basis).toBe("10 of your past tasks (few were code)");
});

test("recent tasks are preferred once there are ten of them", () => {
  const old = tasks("code", [9, 9, 9, 9, 9, 9, 9, 9, 9, 9]).map((s) => ({ ...s, day: ago(200) }));
  const recent = tasks("code", [1, 1, 1, 1, 1, 1, 1, 1, 1]);
  const hint = { kind: "code" as const, since: ago(89) };
  // Nine recent ones are too few to go on alone: all nineteen, whose middle is $9.
  expect(estimate("x", past([...old, ...recent]), null, hint).p50).toBe(9);
  // With a tenth, the recent ones are used and the old left out.
  const ten = [...recent, ...tasks("code", [1])];
  expect(estimate("x", past([...old, ...ten]), null, hint).p50).toBe(1);
});

test("an estimate is never under a cent, and the 80% figure never under the likely one", () => {
  const o = estimate("x", past(tasks("docs", [0, 0, 0, 0, 0])), null, { kind: "docs" });
  expect([o.p50, o.p80]).toEqual([0.01, 0.01]);
  expect(o.suggestedLimit).toBe(0.5);
});

// ---------------------------------------------------------------- digestOf

const usd = (n: number) => `$${n.toFixed(2)}`;
const row = (more: Partial<LedgerRow>): LedgerRow => ({
  at: new Date(WEDNESDAY).toISOString(),
  day: ago(0),
  text: "tidy the parser",
  kind: "code",
  p50: 1,
  p80: 2,
  limit: 5,
  actual: 1,
  isStopped: false,
  ...more,
});

test("the digest covers the seven days that end today, and leaves out tasks that cost nothing", () => {
  const d = digestOf(
    [
      row({ actual: 2, kind: "code" }),
      row({ actual: 1.5, kind: "debug", day: ago(6) }),
      row({ actual: 3, kind: "debug", day: ago(3) }),
      // A week and a day ago, and one that spent nothing.
      row({ actual: 40, day: ago(7) }),
      row({ actual: 0 }),
    ],
    WEDNESDAY,
    usd,
  );
  expect(d.total).toBe(6.5);
  expect(d.tasks).toBe(3);
  // Costliest kind first: debug $4.50, code $2.00.
  expect(d.byKind).toEqual([
    { kind: "debug", usd: 4.5 },
    { kind: "code", usd: 2 },
  ]);
  // Nothing recorded a project, a model or an effort.
  expect([d.byProject, d.byModel, d.byEffort, d.byBranch]).toEqual([[], [], [], []]);
  expect(d.habits).toEqual([]);
});

test("the week is split by project folder, model family and effort where tasks recorded them", () => {
  const d = digestOf(
    [
      row({ actual: 2, project: "/Users/me/work/billing", tier: "opus", effort: "high" }),
      row({ actual: 3, project: "/Users/me/work/site", tier: "sonnet", effort: "medium" }),
      // Handed to Sonnet part-way, and moved to a lower effort: neither one thing nor the other.
      row({
        actual: 1,
        project: "/Users/me/work/site",
        tier: "opus",
        handed: "claude-sonnet-5-6",
        effort: "high",
        effortTo: "low",
      }),
    ],
    WEDNESDAY,
    usd,
  );
  expect(d.byProject).toEqual([
    { project: "site", usd: 4 },
    { project: "billing", usd: 2 },
  ]);
  expect(d.byModel).toEqual([
    { model: "sonnet", usd: 3 },
    { model: "opus", usd: 2 },
    { model: "mixed", usd: 1 },
  ]);
  expect(d.byEffort).toEqual([
    { effort: "medium", usd: 3 },
    { effort: "high", usd: 2 },
    { effort: "mixed", usd: 1 },
  ]);
});

test("re-reading a long chat is named as a habit from 15% of the week, with half of it as the saving", () => {
  // $1.40 of $10 is 14%: said nothing of.
  const under = digestOf([row({ actual: 10, reread: 1.4 })], WEDNESDAY, usd);
  expect(under.habits.length).toBe(0);
  // $1.50 of $10 is 15%.
  const at = digestOf([row({ actual: 10, reread: 1.5 })], WEDNESDAY, usd);
  expect(at.habits.length).toBe(1);
  expect(at.habits[0]!.text).toContain("$1.50 (15% of the week) went on re-reading");
  expect(at.habits[0]!.saves).toBe(0.75);
});

test("routine tasks on Opus or Fable are named, with what Sonnet would have saved", () => {
  const d = digestOf(
    [
      // Small tasks are routine. On Sonnet an Opus task costs half, and a Fable one a quarter.
      row({ actual: 4, size: "small", tier: "opus" }),
      row({ actual: 8, size: "small", tier: "fable" }),
      // Not routine, already on Sonnet, and already handed to it part-way.
      row({ actual: 20, size: "large", tier: "opus" }),
      row({ actual: 20, size: "small", tier: "sonnet" }),
      row({ actual: 20, size: "small", tier: "opus", handed: "claude-sonnet-5-6" }),
    ],
    WEDNESDAY,
    usd,
  );
  const habit = d.habits.find((h) => h.text.includes("routine tasks"));
  expect(habit!.text).toContain("2 routine tasks ran on Opus or Fable and cost $12.00");
  // Half of $4 and three quarters of $8.
  expect(habit!.saves).toBe(8);
});

test("tasks stopped at their own limit are named from the third", () => {
  const stopped = (stoppedBy?: LedgerRow["stoppedBy"]) =>
    row({ isStopped: true, ...(stoppedBy ? { stoppedBy } : {}) });
  const about = (rows: LedgerRow[]) =>
    digestOf(rows, WEDNESDAY, usd).habits.filter((h) => h.text.includes("stopped at their limit"));
  // A row from before the cause was logged counts as the task's own limit.
  expect(about([stopped("task"), stopped("task"), stopped()]).length).toBe(1);
  expect(about([stopped("task"), stopped("task")]).length).toBe(0);
  // A stop at a budget says nothing of the task's limit.
  expect(about([stopped("task"), stopped("task"), stopped("day")]).length).toBe(0);
});

// ---------------------------------------------------------------- todayByOf

const S1 = "11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const S2 = "22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

test("today's tasks are split by session once there are two, this one named and the dearest first", () => {
  const rows = [
    row({ session: S1, actual: 1 }),
    row({ session: S2, actual: 2.5 }),
    row({ session: S2, actual: 0.5 }),
    // Yesterday's, a task that cost nothing, and one logged before sessions were: none counts.
    row({ session: S2, actual: 9, day: ago(1) }),
    row({ session: "33333333-cccc", actual: 0 }),
    row({ actual: 4 }),
  ];
  expect(todayByOf(rows, ago(0), S1, null)).toEqual({
    sessions: [
      { name: "22222222", usd: 3, win: null },
      { name: "this session", usd: 1, win: null },
    ],
    branches: [],
  });
});

test("with one session today, and one branch, there is nothing to split", () => {
  const rows = [row({ session: S1, branch: "main" }), row({ session: S1, branch: "main" })];
  expect(todayByOf(rows, ago(0), S1, "/work/billing")).toBe(null);
  expect(todayByOf([], ago(0), S1, null)).toBe(null);
});

test("today is split by branch within the project the session is in, once there are two", () => {
  const here = "/work/billing";
  const rows = [
    row({ session: S1, project: here, branch: "main", actual: 1 }),
    row({ session: S1, project: here, branch: "feat/refunds", actual: 2 }),
    // No branch was recorded for this one.
    row({ session: S1, project: here, actual: 0.5 }),
    // Another project's branch of the same name is another branch.
    row({ session: S1, project: "/work/site", branch: "main", actual: 7 }),
  ];
  expect(todayByOf(rows, ago(0), S1, here)).toEqual({
    sessions: [],
    branches: [
      { name: "feat/refunds", usd: 2, win: null },
      { name: "main", usd: 1, win: null },
      { name: "none recorded", usd: 0.5, win: null },
    ],
  });
  // With no project to be in, a branch means nothing.
  expect(todayByOf(rows, ago(0), S1, null)).toBe(null);
});

test("each part says how many points of the plan limit its tasks used, where any recorded them", () => {
  const rows = [
    row({ session: S1, actual: 1, win: 3 }),
    row({ session: S1, actual: 1 }),
    row({ session: S2, actual: 2, win: 4 }),
    row({ session: S2, actual: 2, win: 6 }),
  ];
  expect(todayByOf(rows, ago(0), S1, null)?.sessions).toEqual([
    { name: "22222222", usd: 4, win: 10 },
    { name: "this session", usd: 2, win: 3 },
  ]);
});

test("one branch and a task with none recorded is not two branches", () => {
  const here = "/work/billing";
  const rows = [
    row({ session: S1, project: here, branch: "main", actual: 1 }),
    row({ session: S1, project: here, actual: 0.5 }),
  ];
  expect(todayByOf(rows, ago(0), S1, here)).toBe(null);
});

test("a row whose session is not a name is left out of the split, and breaks nothing", () => {
  const rows = [
    row({ session: S1, actual: 1 }),
    row({ session: S2, actual: 2 }),
    // A ledger line somebody edited by hand.
    row({ session: 12345 as unknown as string, actual: 4 }),
    row({ session: "", actual: 4 }),
  ];
  expect(todayByOf(rows, ago(0), S1, null)?.sessions.map((x) => x.name)).toEqual([
    "22222222",
    "this session",
  ]);
});
