// What Cost Guard knows about working cheaply with the current models. Data and
// the small rules that read it; the hooks decide when to speak. This guidance
// reaches a person only through an update of the mod, so it says when it was
// last gone over and which models it was written for.

import type { ProfileName, Size, TaskKind } from "../types";

/** The day this guidance and the price table were last gone over, and the models they were written for. */
export const REVIEWED = {
  date: "2026-12-28",
  models: ["Opus 5.6", "Sonnet 5.6", "Haiku 5.5", "Fable 5.2"],
} as const;

/** "Opus 5.6, Sonnet 5.6, Haiku 5.5 and Fable 5.2" */
export const reviewedFor = (): string =>
  `${REVIEWED.models.slice(0, -1).join(", ")} and ${REVIEWED.models.at(-1)}`;

/** Effort levels, least first. */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

/** What a small, well-specified task needs. More than this buys a small task little. */
export const SMALL_TASK_EFFORT = "medium";

/**
 * Most of what more effort buys is had by here. Above it the gain is uneven and
 * depends on the task, while the cost always rises.
 */
export const ENOUGH_EFFORT = "high";

/** Whether one effort level is above another. An unknown level is above nothing. */
export function isAbove(effort: string | null | undefined, level: string): boolean {
  const at = EFFORTS.indexOf(effort as (typeof EFFORTS)[number]);
  return at >= 0 && at > EFFORTS.indexOf(level as (typeof EFFORTS)[number]);
}

/**
 * The effort to suggest in place of the one a task is at, or null when it is at
 * no more than it needs. A large task is left alone: long, hard work is what
 * the highest levels are for.
 */
export function lowerEffortFor(
  size: Size | null,
  effort: string | null | undefined,
): "medium" | "high" | null {
  if (size === "small" && isAbove(effort, SMALL_TASK_EFFORT)) return SMALL_TASK_EFFORT;
  if (size === "medium" && isAbove(effort, ENOUGH_EFFORT)) return ENOUGH_EFFORT;
  return null;
}

/**
 * A change of effort part-way through a chat can cost the prompt cache, and the
 * whole chat is then written to it again. An effort change is suggested only
 * when that would be no more than this share of what the task is likely to cost.
 */
export const EFFORT_SWITCH_SHARE = 0.1;

/**
 * A chat this long, in tokens, re-read at every step, is worth a note once
 * re-reading it is this share of what a task has cost.
 */
export const COMPACT_CTX = 150_000;
export const COMPACT_SHARE = 0.4;

/**
 * The band says what re-reading the chat costs at each step once that is this
 * many dollars and this share of the step.
 */
export const REREAD_NOTE_USD = 0.05;
export const REREAD_NOTE_SHARE = 0.3;

/** Subagents are worth a word in the week's digest once they are this share of what tasks cost. */
export const SUBAGENT_SHARE = 0.4;

/**
 * A profile is a set of starting points for one kind of work. It sets the limit
 * a task gets where the person has set none, which mid-sized tasks are routine
 * enough to be offered Sonnet, and which advice is put first. A small task is
 * routine on every profile. It never touches what was spent, a budget, the
 * history or what estimates have learned.
 *
 * `first` names kinds of tip and of weekly habit: "model", "effort", "reread",
 * "vague". The figures are drafts, to be gone over against real use.
 */
export type Profile = {
  label: string;
  /** The work it is for, as `/spend profile` lists it. */
  work: string;
  /** Dollars as the person counts them, as the limit everyone started with was. */
  taskLimit: number;
  routineMedium: readonly TaskKind[];
  first: readonly string[];
};

export const PROFILES: Record<ProfileName, Profile> = {
  // What everyone had before there were profiles. A test holds it to that.
  daily: {
    label: "Daily driver",
    work: "mixed work",
    taskLimit: 5,
    routineMedium: ["research", "review", "docs", "data", "other"],
    first: [],
  },
  developer: {
    label: "Developer",
    work: "code, debugging and review",
    taskLimit: 5,
    routineMedium: ["docs", "review"],
    first: ["effort", "vague"],
  },
  operations: {
    label: "Operations",
    work: "scripts, logs, configuration and many short jobs",
    taskLimit: 3,
    routineMedium: ["research", "code", "debug", "review", "docs", "data", "other"],
    first: ["model", "effort"],
  },
  research: {
    label: "Research",
    work: "research, review, investigation, docs and data",
    taskLimit: 8,
    routineMedium: [],
    first: ["reread"],
  },
};

export const PROFILE_NAMES = Object.keys(PROFILES) as ProfileName[];

/**
 * Proposing a profile sends the small model the openings of past prompts, once:
 * at most this many of the most recent, each cut to this many characters, and
 * fewer where the call would cost more than this many dollars at list prices.
 */
export const PROPOSAL_PROMPTS = 200;
export const PROPOSAL_OPENING = 400;
export const PROPOSAL_MAX_USD = 0.03;

/**
 * Where the small model gives no usable answer, a profile is worked out from
 * the kinds of past tasks: one whose kinds are at least half of them, given at
 * least this many tasks to go on. Operations has no kinds of its own, so it is
 * only ever proposed or picked.
 */
export const PROFILE_MIN_TASKS = 20;
export const PROFILE_KINDS: Partial<Record<ProfileName, readonly TaskKind[]>> = {
  developer: ["code", "debug"],
  research: ["research", "review", "docs", "data"],
};

/** The profile the kinds of past tasks point to; null with too few tasks to say. */
export function profileFromKinds(kinds: readonly TaskKind[]): ProfileName | null {
  if (kinds.length < PROFILE_MIN_TASKS) return null;
  for (const [name, own] of Object.entries(PROFILE_KINDS) as [ProfileName, readonly TaskKind[]][])
    if (kinds.filter((k) => own.includes(k)).length * 2 >= kinds.length) return name;
  return "daily";
}

/** Whether a stored word names one of the profiles. */
export const isProfile = (name: unknown): name is ProfileName =>
  typeof name === "string" && Object.hasOwn(PROFILES, name);
