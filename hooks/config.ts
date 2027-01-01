import type { EngineInterface } from "claude-code";

import type {
  Config,
  PeriodTotal,
  PlanLimit,
  ProfileName,
  ProjectBudgets,
  Spend,
  Totals,
} from "../types";
import { isProfile, PROFILES } from "./guidance";
import { dayBefore, dayOf } from "./history";

// ---------------------------------------------------------------- settings

export const DEFAULTS: Config = {
  basis: "list",
  discountPct: 0,
  taskLimit: 5,
  isTaskLimitSet: false,
  profile: "daily",
  profileBy: null,
  profiles: {},
  autoLimit: false,
  askAbove: null,
  dailyBudget: null,
  rules: [],
  correction: 1,
  correctionLog: [],
  weekly: null,
  monthly: null,
  warnAt: [80],
  windowShare: null,
  projects: {},
  agentModels: {},
  agentsAtOnce: null,
  fanOut: 10,
  stepLimit: null,
  minuteLimit: null,
  unattendedMin: 60,
  nobody: "wrapup",
  awayLimit: 25,
  alertUsd: 1,
  emoji: false,
  sizing: true,
  feedback: true,
  tips: true,
  notify: false,
  prompts: true,
  fit: true,
};

/** How settings stored before a weekly and a monthly budget could both be set held the one there was. */
type OldPeriod = { period?: { kind?: unknown; usd?: unknown } | null };

/**
 * Marks settings that are the defaults for want of a read, not the person's own.
 * A copy made by spreading carries the mark, so a change built on them is not
 * saved over what the store still holds.
 */
const UNREAD = Symbol("settings that could not be read");
type Marked = Config & { [UNREAD]?: true };

export async function loadConfig($: EngineInterface): Promise<Config> {
  let isUnread = false;
  const v = await $.store.get("config").catch(() => {
    isUnread = true;
    return undefined;
  });
  const { period, ...stored } = (v && typeof v === "object" ? v : {}) as Partial<Config> &
    OldPeriod;
  const c: Marked = { ...DEFAULTS, ...stored };
  if (isUnread) c[UNREAD] = true;
  // The one longer budget of earlier settings becomes the weekly or the monthly one.
  const usd = typeof period?.usd === "number" && period.usd > 0 ? period.usd : null;
  if (usd !== null && stored.weekly === undefined && stored.monthly === undefined) {
    if (period?.kind === "month") c.monthly = usd;
    else c.weekly = usd;
  }
  if (!Array.isArray(c.warnAt)) c.warnAt = DEFAULTS.warnAt;
  if (typeof c.correction !== "number" || !(c.correction > 0)) c.correction = 1;
  if (!Array.isArray(c.correctionLog)) c.correctionLog = [];
  if (!Array.isArray(c.rules)) c.rules = [];
  if (!c.agentModels || typeof c.agentModels !== "object") c.agentModels = {};
  if (!c.projects || typeof c.projects !== "object") c.projects = {};
  // A budget is an amount above nothing, or it is not set. One stored as zero or less,
  // which no command writes, would be met before a cent was spent and pause everything.
  const budgetOf = (n: unknown): number | null => (typeof n === "number" && n > 0 ? n : null);
  c.dailyBudget = budgetOf(c.dailyBudget);
  // Asking nothing is a choice, and is kept. Anything else that is not a count is not one.
  if (c.fanOut !== null && !(Number.isSafeInteger(c.fanOut) && c.fanOut > 0))
    c.fanOut = DEFAULTS.fanOut;
  if (!(["wrapup", "sonnet", "stop"] as unknown[]).includes(c.nobody)) c.nobody = DEFAULTS.nobody;
  // No limit is a choice, and is kept. Anything else that is not an amount is not one.
  if (c.awayLimit !== null && budgetOf(c.awayLimit) === null) c.awayLimit = DEFAULTS.awayLimit;
  c.weekly = budgetOf(c.weekly);
  c.monthly = budgetOf(c.monthly);
  // A project left with neither budget has none: it is not a project whose spend is kept.
  c.projects = Object.fromEntries(
    Object.entries(c.projects)
      .map(([path, b]): [string, ProjectBudgets] => [
        path,
        { ...b, weekly: budgetOf(b?.weekly), monthly: budgetOf(b?.monthly) },
      ])
      .filter(([, b]) => b.weekly !== null || b.monthly !== null),
  );
  // Before profiles every setting was stored, so the limit everyone started with says
  // nothing of a choice. Any other limit, or none, was chosen.
  if (typeof stored.isTaskLimitSet !== "boolean")
    c.isTaskLimitSet = stored.taskLimit !== undefined && stored.taskLimit !== DEFAULTS.taskLimit;
  if (!isProfile(c.profile)) c.profile = DEFAULTS.profile;
  c.profiles = Object.fromEntries(
    Object.entries(c.profiles && typeof c.profiles === "object" ? c.profiles : {}).filter(([, p]) =>
      isProfile(p),
    ),
  );
  return c;
}

/** At most this many projects keep a profile of their own; the oldest is dropped for a new one. */
export const PROFILES_KEPT = 50;

/**
 * The folder whose own profile a project uses: itself, or the nearest folder
 * above it that has one. Null where none does.
 */
export function profileFolderOf(c: Config, project: string | null): string | null {
  if (!project) return null;
  const above = Object.keys(c.profiles).filter((p) => {
    // The top of a disk, or a drive, ends in the separator a folder below it begins with.
    const base = p.replace(/[\\/]+$/, "");
    return project === p || (project.startsWith(base) && /^[\\/]/.test(project.slice(base.length)));
  });
  return above.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** The profile in force in a project: its own, or the one used everywhere else. */
export function profileOf(c: Config, project: string | null): ProfileName {
  const own = profileFolderOf(c, project);
  return own !== null ? (c.profiles[own] ?? c.profile) : c.profile;
}

/**
 * The limit a task gets where it has none of its own and limits do not follow
 * estimates: the one set by hand, or else the profile's.
 */
export const taskLimitOf = (c: Config, profile: ProfileName): number | null =>
  c.isTaskLimitSet ? c.taskLimit : PROFILES[profile].taskLimit;

/**
 * One longer budget: over everything, or for one project by its folder. A
 * project's counts that project's spend from the day it was set, `from`.
 */
export type Budget = {
  kind: "week" | "month";
  usd: number;
  project: string | null;
  from: string | null;
};

/**
 * The longer budgets that apply: those over everything, the week's before the
 * month's, then those of the project the session is in, if it has any.
 */
export function budgetsOf(c: Config, project: string | null = null): Budget[] {
  const of = (b: ProjectBudgets, p: string | null): Budget[] => [
    ...(b.weekly !== null
      ? [{ kind: "week" as const, usd: b.weekly, project: p, from: b.weeklyFrom ?? null }]
      : []),
    ...(b.monthly !== null
      ? [{ kind: "month" as const, usd: b.monthly, project: p, from: b.monthlyFrom ?? null }]
      : []),
  ];
  const mine = project ? c.projects[project] : undefined;
  return [...of(c, null), ...(mine && project ? of(mine, project) : [])];
}

/** What a budget is known by where answers and notices about it are kept: "week", or "week@<folder>". */
export const budgetKey = (b: { kind: string; project: string | null }): string =>
  b.project ? `${b.kind}@${b.project}` : b.kind;

/** The folder's own name: "billing" for "/Users/me/work/billing". */
const nameOf = (path: string): string =>
  path
    .split(/[\\/]+/)
    .filter(Boolean)
    .at(-1) ?? path;

/**
 * Saves the settings. False when they could not be saved: a failed write never
 * throws into a hook. Settings that could not be read are never saved: they are
 * the defaults, and would replace the person's own.
 */
export function saveConfig($: EngineInterface, c: Config): Promise<boolean> {
  if ((c as Marked)[UNREAD]) return Promise.resolve(false);
  return $.store.set("config", c).then(
    () => true,
    () => false,
  );
}

/** What a list-price dollar is worth to this user: less any discount, then corrected to match an invoice where one was given. */
export const multOf = (c: Config) =>
  c.basis === "subscription"
    ? // A subscription is not billed by the token, so there is no invoice to correct toward.
      1
    : (c.basis === "discount" ? Math.max(0, 1 - c.discountPct / 100) : 1) * c.correction;

/**
 * The correction a day's spend was counted under. With no change on record, the
 * one in force now is taken to have always been.
 */
export const correctionOn = (c: Config, day: string): number =>
  c.correctionLog.length === 0
    ? c.correction
    : (c.correctionLog.filter((x) => x.from <= day).at(-1)?.factor ?? 1);

/** "+8%" or "-10%": how far a correction moves every cost. */
export const correctionLabel = (c: Config): string =>
  `${c.correction >= 1 ? "+" : "-"}${Math.round(Math.abs(c.correction - 1) * 100)}%`;

/** The session's cost so far at list prices, as Claude Code counts it. An estimate. */
export async function listNow($: EngineInterface): Promise<number> {
  const u = await $.session.usage().catch(() => undefined);
  return u?.cost?.usd ?? 0;
}

/** Formats dollars; on a subscription they are API-equivalent, marked with ≈. */
export const fmt = (c: Config) => (n: number) =>
  `${c.basis === "subscription" ? "≈" : ""}$${n.toFixed(2)}`;

export const basisLabel = (c: Config) =>
  (c.basis === "list"
    ? "API list prices"
    : c.basis === "discount"
      ? `list prices less ${c.discountPct}%`
      : "subscription (API-equivalent dollars)") +
  (c.correction === 1 || c.basis === "subscription"
    ? ""
    : `, corrected by ${correctionLabel(c)} to match an invoice`);

const PLAN_NAMES: Record<string, string> = {
  five_hour: "5-hour",
  seven_day: "weekly",
  spend_limit: "spend limit",
};

export const planName = (kind: string) => PLAN_NAMES[kind] ?? kind;

/** The plan's rate-limit windows as the session reports them. */
export async function planOf($: EngineInterface): Promise<PlanLimit[]> {
  const u = await $.session.usage().catch(() => undefined);
  return (u?.rateLimits ?? []).map((r) => ({
    kind: r.kind,
    percent: Math.round(r.percentUsed),
    resetsAt: r.resetsAt ?? null,
  }));
}

/** The plan's 5-hour window, or null when the session reports none. */
export async function fiveHourOf($: EngineInterface): Promise<PlanLimit | null> {
  return (await planOf($)).find((r) => r.kind === "five_hour") ?? null;
}

/** "14:30" for a time today, "11-28 09:00" for another day, "" when unknown. */
export function whenOf(iso: string | null, nowMs: number): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  const time = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return dayOf(ms) === dayOf(nowMs) ? time : `${dayOf(ms).slice(5)} ${time}`;
}

// How long each plan window runs.
const WINDOW_MS: Record<string, number> = {
  five_hour: 5 * 3_600_000,
  seven_day: 7 * 86_400_000,
};

/**
 * When a plan window will be full at the pace so far, or null when it will last
 * until it resets. Rough: it takes the window to have begun its full length
 * before the reset time, and the pace to hold.
 */
export function runsOutAt(p: PlanLimit, nowMs: number): number | null {
  const length = WINDOW_MS[p.kind];
  const resetMs = p.resetsAt ? Date.parse(p.resetsAt) : NaN;
  if (!length || !Number.isFinite(resetMs) || p.percent <= 0 || p.percent >= 100) return null;
  const startMs = resetMs - length;
  const gone = nowMs - startMs;
  // In the first tenth of a window, what has been used says little about the rest.
  if (gone < length * 0.1) return null;
  const fullMs = startMs + (gone * 100) / p.percent;
  return fullMs < resetMs ? fullMs : null;
}

/** "full about 13:40 at this pace", or "" when the window will last until it resets. */
export function paceOf(p: PlanLimit, nowMs: number): string {
  const fullMs = runsOutAt(p, nowMs);
  return fullMs === null
    ? ""
    : `full about ${whenOf(new Date(fullMs).toISOString(), nowMs)} at this pace`;
}

/** The plan's rate-limit windows, for subscription users: "5-hour 23% (resets 14:30) · weekly 41%". */
export async function planLine($: EngineInterface): Promise<string> {
  const now = await $.clock.now();
  return (await planOf($))
    .map((r) => {
      const notes = [
        whenOf(r.resetsAt, now) && `resets ${whenOf(r.resetsAt, now)}`,
        paceOf(r, now),
      ];
      const said = notes.filter(Boolean).join(", ");
      return `${planName(r.kind)} ${r.percent}%${said ? ` (${said})` : ""}`;
    })
    .join(" · ");
}

// ---------------------------------------------------------------- spend by day

/** How many days of daily totals are kept. */
export const SPEND_DAYS_KEPT = 120;

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** What is kept of spend if it is spend, and none kept otherwise. */
const spendOf = (v: unknown): Spend => {
  const s = v as Spend | undefined;
  return s && typeof s.days === "object" && typeof s.sess === "object" ? s : { days: {}, sess: {} };
};

/**
 * What is kept of spend, with the version it was read at, or null where the
 * store could not be read: that is not the same as nothing kept.
 */
async function readSpend($: EngineInterface): Promise<{ s: Spend; version: number } | null> {
  const held = await $.store.get("spend", { isVersioned: true }).catch(() => null);
  return held ? { s: spendOf(held.value), version: held.version } : null;
}

/** What is kept of spend, for a reader: one that cannot be had reads as none. */
export async function loadSpend($: EngineInterface): Promise<Spend> {
  return spendOf(await $.store.get("spend").catch(() => undefined));
}

/**
 * How many times a change to spend is tried. Every session on the machine
 * writes the one value, so a write is made only if nobody has written since it
 * was read, and is worked out again from what they wrote if somebody has.
 */
const SPEND_TRIES = 3;

let chain: Promise<unknown> = Promise.resolve();

/**
 * Adds what this session has cost since it was last counted to today's total.
 * Calls run one at a time, so two subagents finishing together count once each.
 * Sessions are remembered at list prices and only the new spend is converted,
 * so a change of cost basis counts nothing twice.
 */
export function flushSpend(
  $: EngineInterface,
  c: Config,
  project: string | null = null,
): Promise<Spend> {
  const run = chain.then(() => doFlush($, c, project));
  chain = run.catch(() => undefined);
  return run;
}

async function doFlush($: EngineInterface, c: Config, project: string | null): Promise<Spend> {
  const usage = await $.session.usage();
  const id = (await $.session.id().catch(() => "")) || "unknown";
  let out: Spend | null = null;
  for (let tries = 0; tries < SPEND_TRIES; tries += 1) {
    // Nothing is written on top of spend that could not be read, nor from a session's
    // cost that could not be: either would be taken for nothing spent, and the days
    // already counted, or what this session has cost, would be lost or counted again.
    const held = await readSpend($);
    if (!held) throw new Error("spend could not be read, so nothing was counted");
    const next = await countedInto($, c, project, held.s, usage?.cost?.usd ?? 0, id);
    // Nothing new to count.
    if (next === held.s) return next;
    out = next;
    const kept = await $.store.set("spend", next, { ifVersion: held.version }).catch(() => null);
    // A write that failed is not tried again: what was not counted is counted at the next.
    if (!kept || kept.isSet) return next;
    // Another session wrote first. This one's spend is counted again, on top of theirs.
  }
  // Still not written. The totals given include this session's spend, which the store
  // does not yet: it is counted in at the next flush.
  return out as Spend;
}

/** `s` with what this session has cost since it was last counted added to today; `s` itself where there is nothing to add. */
async function countedInto(
  $: EngineInterface,
  c: Config,
  project: string | null,
  s: Spend,
  list: number,
  id: string,
): Promise<Spend> {
  const mult = multOf(c);
  // Before 0.4.1 session costs were kept in the cost basis: bring them back to list prices once.
  const isList = s.unit === "list";
  const old: Record<string, number> = {};
  for (const [k, n] of Object.entries(s.sess)) old[k] = isList || mult <= 0 ? n : n / mult;
  const seen = old[id] ?? 0;
  // A session whose cost fell (a /clear) starts counting again from zero.
  const delta = (list + 0.0001 < seen ? list : Math.max(0, list - seen)) * mult;
  if (delta === 0 && old[id] !== undefined && isList) return s;
  const now = await $.clock.now();
  const today = dayOf(now);
  const cutoff = dayOf(now - SPEND_DAYS_KEPT * 86_400_000);
  const days: Record<string, number> = {};
  for (const [d, n] of Object.entries(s.days)) if (d >= cutoff) days[d] = n;
  days[today] = round4((days[today] ?? 0) + delta);
  const sess: Record<string, number> = {};
  for (const [k, n] of Object.entries(old).slice(-40)) if (k !== id) sess[k] = round4(n);
  sess[id] = round4(list);
  // Spend is also kept by project, for the projects that have a budget and for no other:
  // a folder's path is not recorded for nothing. A session is in one project throughout.
  // What is already kept is not dropped here for want of a budget in the settings: they
  // may only have failed to load. It is dropped when the budget is taken away.
  const projects: Record<string, Record<string, number>> = {};
  for (const [path, byDay] of Object.entries(s.projects ?? {}))
    projects[path] = Object.fromEntries(Object.entries(byDay).filter(([d]) => d >= cutoff));
  if (project && c.projects[project]) {
    const mine = projects[project] ?? {};
    projects[project] = { ...mine, [today]: round4((mine[today] ?? 0) + delta) };
  }
  return {
    days,
    sess,
    unit: "list",
    ...(Object.keys(projects).length > 0 ? { projects } : {}),
  };
}

/** Drops what was kept of a project's spend, when its last budget is taken away. */
export function forgetProject($: EngineInterface, project: string): Promise<void> {
  const run = chain.then(async () => {
    for (let tries = 0; tries <= SPEND_TRIES; tries += 1) {
      const held = await readSpend($);
      if (!held?.s.projects?.[project]) return;
      const { [project]: _gone, ...rest } = held.s.projects;
      const { projects: _all, ...base } = held.s;
      const next = Object.keys(rest).length > 0 ? { ...base, projects: rest } : base;
      // Taken out of what is there now, whatever another session has just added to it.
      // Nothing tries this again later, and a folder's path is not to be left behind: where
      // other sessions have written each time, the last try is made whatever they wrote.
      // What one of them counted in that moment is counted again at its next request.
      if (tries === SPEND_TRIES) {
        await $.store.set("spend", next);
        return;
      }
      if ((await $.store.set("spend", next, { ifVersion: held.version })).isSet) return;
    }
  });
  chain = run.catch(() => undefined);
  return run.catch(() => undefined);
}

// ---------------------------------------------------------------- periods

/** The days of the current week (from Monday) or month so far, and its full length. */
export function periodDays(
  kind: "week" | "month",
  nowMs: number,
): { days: string[]; length: number; startMs: number } {
  const d = new Date(nowMs);
  d.setHours(12, 0, 0, 0);
  let start: Date;
  let length: number;
  if (kind === "week") {
    start = new Date(d);
    start.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    length = 7;
  } else {
    start = new Date(d.getFullYear(), d.getMonth(), 1, 12);
    length = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }
  // Stepped by the calendar, at noon each day. Stepped by 24 hours, a day's noon
  // drifts an hour when the clocks change, and from then on today was left out.
  const days: string[] = [];
  for (const at = new Date(start); at.getTime() <= d.getTime() + 1000; at.setDate(at.getDate() + 1))
    days.push(dayOf(at.getTime()));
  return { days, length, startMs: start.getTime() };
}

export function totalsOf(
  s: Spend,
  c: Config,
  nowMs: number,
  plan: PlanLimit | null = null,
  project: string | null = null,
): Totals {
  const day = dayOf(nowMs);
  const today = s.days[day] ?? 0;
  const usualDay = usualDayOf(s, nowMs);
  const periods = budgetsOf(c, project).map((b): PeriodTotal => {
    const { kind, usd } = b;
    const p = periodDays(kind, nowMs);
    // A project's budget is set against that project's own days, from the day it was set.
    const byDay = b.project ? (s.projects?.[b.project] ?? {}) : s.days;
    const spent = p.days.reduce((sum, d) => sum + (b.from && d < b.from ? 0 : (byDay[d] ?? 0)), 0);
    // Taken as the day began, so the figure holds still while today's spend moves against it.
    const left = usd - (spent - (byDay[day] ?? 0));
    const perDay = spent / Math.max(1, p.days.length);
    const projected = perDay * p.length;
    let hitDay: string | null = null;
    if (perDay > 0 && projected > usd) {
      const idx = Math.ceil(usd / perDay);
      hitDay = dayOf(p.startMs + (Math.min(idx, p.length) - 1) * 86_400_000);
    }
    return {
      kind,
      project: b.project,
      budget: usd,
      spent,
      projected,
      hitDay,
      safeToday: left > 0 ? left / (p.length - p.days.length + 1) : null,
    };
  });
  // Today must fit every budget, so it is the least of what they leave. One with none
  // left leaves nothing.
  // A project's budget is left out of it: the line it feeds is set beside the day's spend
  // on everything.
  const overall = periods.filter((p) => p.project === null);
  const safeToday =
    overall.length > 0 && overall.every((p) => p.safeToday !== null)
      ? Math.min(...overall.map((p) => p.safeToday ?? 0))
      : null;
  return { day, today, periods, plan, safeToday, usualDay };
}

/** Too few days with any spend say nothing about what is usual. */
const USUAL_DAYS_NEEDED = 5;

/**
 * What a usual day costs: the middle of the days with any spend among the
 * fourteen before today. Days with none are left out, or someone who works five
 * days in seven would have their weekends count as usual.
 */
function usualDayOf(s: Spend, nowMs: number): number | null {
  const spent = Array.from({ length: 14 }, (_, i) => s.days[dayBefore(nowMs, i + 1)] ?? 0)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  if (spent.length < USUAL_DAYS_NEEDED) return null;
  const mid = Math.floor(spent.length / 2);
  return spent.length % 2 ? spent[mid]! : (spent[mid - 1]! + spent[mid]!) / 2;
}

/** "Safe to spend today: $8.00, $5.60 of it left" */
export function safeLine(t: Totals, c: Config): string {
  if (t.safeToday === null) return "";
  const m = fmt(c);
  const left = t.safeToday - t.today;
  return `Safe to spend today: ${m(t.safeToday)}, ${left >= 0 ? `${m(left)} of it left` : `passed by ${m(-left)}`}`;
}

/** "This week $31.40 of $100 · on pace for $62" */
export function paceLine(p: PeriodTotal, c: Config): string {
  const m = fmt(c);
  const where = p.project ? ` in ${nameOf(p.project)}` : "";
  const head = `${p.kind === "week" ? "This week" : "This month"}${where} ${m(p.spent)} of ${m(p.budget)}`;
  if (p.spent >= p.budget) return `${head} · budget reached`;
  if (p.hitDay) return `${head} · at this pace the budget runs out on ${p.hitDay.slice(5)}`;
  return `${head} · on pace for ${m(p.projected)}`;
}

// ---------------------------------------------------------------- small drawings

/** A bar of `width` cells: ▰▰▰▱▱▱▱▱ */
export function bar(ratio: number, width = 8): string {
  const r = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const full = Math.round(r * width);
  return "▰".repeat(full) + "▱".repeat(width - full);
}

/** ▁▂▅▃▇▂▄ for a run of values. */
export function spark(values: readonly number[]): string {
  const max = Math.max(0.0001, ...values);
  return values.map((v) => "▁▂▃▄▅▆▇█".charAt(Math.min(7, Math.round((v / max) * 7)))).join("");
}

/** The theme colour for how full something is. */
export const toneOf = (ratio: number): "success" | "warning" | "error" =>
  ratio >= 1 ? "error" : ratio >= 0.75 ? "warning" : "success";

export const markOf = (c: Config, ratio: number) =>
  c.emoji ? (ratio >= 1 ? "🔴 " : ratio >= 0.75 ? "🟡 " : "🟢 ") : "";
