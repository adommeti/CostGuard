/** A task kind, guessed from the words of the request. */
export type TaskKind = "research" | "code" | "debug" | "review" | "docs" | "data" | "other";

/** The four kinds of work Cost Guard has starting points for. "daily" is the one everyone starts on. */
export type ProfileName = "daily" | "developer" | "operations" | "research";

/** How big a task looks: minutes, a solid piece of work, or a long multi-step job. */
export type Size = "small" | "medium" | "large";

/** Which limit a task was stopped at, or "cancelled" when the person chose not to start it. */
export type StopCause =
  | "task"
  | "day"
  | "period"
  | "plan"
  | "steps"
  | "minutes"
  /** Stopped part-way, before a request that would have written the chat to a lapsed cache again. */
  | "cache"
  /** Stopped, with nothing asked, because the session had spent its away limit with nobody there. */
  | "away"
  /** Stopped at the question about how many subagents the task had started. */
  | "agents"
  | "cancelled";

/**
 * The budgets of one project. Each is kept with the day it was set, and counts
 * the project's spend from that day: a budget added later does not take in what
 * was spent under another.
 */
export type ProjectBudgets = {
  weekly: number | null;
  monthly: number | null;
  weeklyFrom?: string;
  monthlyFrom?: string;
};

/** The user's settings, kept across sessions. */
export type Config = {
  /** How cost is counted: list prices, list prices less a discount, or a subscription plan. */
  basis: "list" | "discount" | "subscription";
  discountPct: number;
  /** The limit every task gets unless one is given; null for none. */
  taskLimit: number | null;
  /**
   * `taskLimit` was chosen by the person. Where it was not, a task gets the
   * limit of the profile in force, and `taskLimit` is not looked at.
   */
  isTaskLimitSet: boolean;
  /** The profile used wherever a project has none of its own. */
  profile: ProfileName;
  /** How that profile came to be chosen; null where none has been. */
  profileBy: "hand" | "proposed" | "calculated" | null;
  /** Projects with a profile of their own, by folder, oldest first. */
  profiles: Record<string, ProfileName>;
  /** Each task's limit comes from its own estimate, in place of `taskLimit`. */
  autoLimit: boolean;
  /** A prompt estimated at or above this is asked about before its first request; null for never. */
  askAbove: number | null;
  dailyBudget: number | null;
  /**
   * What every cost is multiplied by to bring it closer to an invoice, after
   * any discount: 1.08 counts everything 8% higher. 1 for no correction. Set by
   * /spend reconcile. It is the person's own adjustment, not a bill.
   */
  correction: number;
  /**
   * Each change of the correction and the day it took effect, oldest first, so
   * that a month can be reconciled on top of the correction it was counted
   * under and never on top of one that came after.
   */
  correctionLog: { from: string; factor: number }[];
  /**
   * The kinds of tip the person has said always to. Cost Guard then acts on one
   * without asking, for an ordinary prompt, where it would have offered the tip.
   */
  rules: ("model" | "effort")[];
  /** The weekly budget and the monthly one; either, both or neither. */
  weekly: number | null;
  monthly: number | null;
  /**
   * Budgets for one project alone, by the path of its folder: a repository's
   * main folder for anything inside the repository. A project is here only
   * while it has a budget.
   */
  projects: Record<string, ProjectBudgets>;
  /** The shares of a daily or longer budget, in percent and rising, at which a notice is given. None for no notices. */
  warnAt: number[];
  /**
   * On a subscription: how much of the plan's 5-hour limit one task may use
   * before it pauses, in percentage points; null for no pause. API and
   * Enterprise use has no such limit, so it is ignored off a subscription.
   */
  windowShare: number | null;
  /**
   * A cheaper model for a kind of subagent, by the kind's name as it was typed:
   * `{ Explore: "haiku" }`. It only ever moves a subagent to a cheaper model
   * than it would have run on.
   */
  agentModels: Record<string, "haiku" | "sonnet">;
  /** The most subagents that may run at once; null for no limit of Cost Guard's own. */
  agentsAtOnce: number | null;
  /** How many subagents one task may start before it is asked whether to start more; null to ask nothing. */
  fanOut: number | null;
  /** The most model requests one task may make before it pauses and asks, subagents' included; null for no limit. */
  stepLimit: number | null;
  /** The most minutes one task may run before it pauses and asks; null for no limit. */
  minuteLimit: number | null;
  /** How many minutes a question that holds a task waits for an answer before the task is stopped; null to wait without limit. */
  unattendedMin: number | null;
  /**
   * What is done at a limit when nobody can answer, because the run has no
   * screen or the question waited its time out: the task is asked to wrap up,
   * carries on on Sonnet where the limit and the model allow it, or is stopped.
   */
  nobody: "wrapup" | "sonnet" | "stop";
  /**
   * What a session may spend with nobody there, in turns that started themselves
   * and in requests made outside any turn, before it is held until someone is
   * seen again; null for no such limit.
   */
  awayLimit: number | null;
  /** The band shows for tasks estimated at or above this. */
  alertUsd: number;
  emoji: boolean;
  /** A small model reads each prompt to judge its kind and size. */
  sizing: boolean;
  /** Ask one tap when an estimate was far off or a task was paused. */
  feedback: boolean;
  /** Show cost-saving tips: cheaper model or effort, context, prompt rewrites. */
  tips: boolean;
  /** Send a notice outside the terminal when a task waits at a limit or a budget is nearly spent. */
  notify: boolean;
  /**
   * Whether the ledger keeps the opening of each prompt and the path of the
   * project folder. Off: a task is logged by its kind and size, and its project
   * by the folder's own name.
   */
  prompts: boolean;
  /**
   * On a subscription: ask before a task whose estimate will not fit in what
   * is left of the plan's 5-hour limit.
   */
  fit: boolean;
};

/** What the pre-start estimate says about a task. */
export type Offer = {
  text: string;
  kind: TaskKind;
  p50: number;
  p80: number;
  basis: string;
  size: Size | null;
  /** The small model found the request unclear about its goal or scope. */
  isVague?: boolean;
  /**
   * A cheaper model that would do, and the likely cost on it. The cost counts
   * `reread`: what the new model would charge, once, to read the chat so far.
   */
  alt?: { model: string; p50: number; reread: number };
  /** A tighter wording of the request. */
  rewrite?: string;
  askedLimit: number | null;
  suggestedLimit: number;
  /** On a subscription, where it can be worked out: the estimate as a share of the plan's 5-hour limit. */
  window?: WindowShare;
};

/**
 * An estimate as points of the plan's 5-hour limit: the likely figure and the
 * 80% one, and how many points are left. A point is one percent of the limit.
 */
export type WindowShare = { lo: number; hi: number; left: number };

/** The task Cost Guard is watching right now. */
export type Active = {
  text: string;
  kind: TaskKind;
  p50: number;
  p80: number;
  limit: number | null;
  /** The limit came from the estimate and still follows it. False once a pause has shown it to the person. */
  isAutoLimit: boolean;
  /** The session's cost at list prices when the task started. */
  startUsd: number;
  startedAt: number;
  turnId: string | null;
  spent: number;
  lastStep: number;
  isStopped: boolean;
  /** The limit the task was stopped at, or null while it runs. */
  stoppedBy: StopCause | null;
  /** Started with /spend, not tracked silently. */
  isExplicit: boolean;
  /** The turn started itself: nobody had been seen since the turn before it began. */
  isSelf: boolean;
  /** On a subscription: where the plan's 5-hour limit stood, in percent, as the task started; null where it was not read. */
  winStart: number | null;
  /** When that limit was then due to reset, as the session gave it: a reading at the task's end is of the same window only if this still holds. */
  winResets: string | null;
  /** What a point of that limit has cost this person, in their dollars, as the task started; null with too little to go on. */
  winRate: number | null;
  /** The ask-first check has run for this task: it runs once, before the first request. */
  isAsked: boolean;
  /** A model the rest of the task was handed to, or null. */
  model: string | null;
  size: Size | null;
  /** The model family and effort the task runs at, once a request has shown them. */
  tier: string | null;
  effort: string | null;
  /** An effort level the rest of the task was moved to, or null. */
  effortTo: "low" | "medium" | "high" | null;
  isVague: boolean;
  /** The largest context a main-chat request of the task was answered over, in tokens. */
  ctx: number;
  /** What the task spent re-reading cached chat history, in dollars. */
  reread: number;
  /** What the main chat's last request spent re-reading it, where that was a large part of the request; else 0. */
  stepReread: number;
  /** The project folder the session was started in, or null when unknown. */
  project: string | null;
  /** The git branch checked out there when the task started; null outside a repository, with no branch checked out, or with prompts off. */
  branch: string | null;
  /** How full the plan's 5-hour limit was when the task started, in percent; null off a subscription or with no reading yet. */
  planStart: number | null;
  /** The last reading of that limit. A lower one means the window has reset. */
  planLast: number | null;
  /** The share of that limit one task was allowed when this one started, in percentage points; null for no pause. */
  planShare: number | null;
  /** How many percentage points the task may use before it pauses: the share, plus what was allowed at pauses. */
  planAllow: number | null;
  /** How many model requests the task may make before it pauses: the limit, plus what was allowed at pauses. Null for no limit. */
  stepAllow: number | null;
  /** How many minutes from its start the task may run before it pauses, which need not be whole. Null for no limit. */
  minuteAllow: number | null;
  /** Subagents started for the task: new ones, a workflow's and forks among them, and not ones resumed. */
  agents: number;
  /** How many it may start before it is asked: the setting, or what was allowed at the question. Null for any number. */
  agentAllow: number | null;
  /** At the question the person chose to start no more for this task: each later start is refused. */
  isFanOutShut: boolean;
  /** Model requests sent for the task, those not yet answered among them. `steps` counts the ones that came back. */
  sent: number;
  /** How many minutes a question about the task waited before the task was stopped for want of an answer; null where none did. */
  unanswered: number | null;
  /** A question about the task was closed, or could not be shown, without an answer. That counts as stop, and the stop says so. */
  isClosed: boolean;
  /** The profile in force as the task started. A change of profile waits for the next task. */
  profile: ProfileName;
  /** That profile is the project's own and not the one used everywhere else, so the band names it. */
  isOwnProfile: boolean;
  /** The standing rule that set this task's model or effort, until it is undone for the task; null where none did. */
  ruled: "model" | "effort" | null;
  /** Requests the main chat may still make to say where the task got to, once it has been told to wrap up; 0 otherwise. */
  wrapUp: number;
  /** The task was told to wrap up at its limit. */
  isWrapped: boolean;
  /** Input tokens across every request of the task, subagents included: read from the cache, written to it, and neither. */
  cacheRead: number;
  cacheWrite: number;
  fresh: number;
  /** What reading from the cache saved against uncached input, in dollars. */
  saved: number;
  /** What writing to the cache cost over uncached input, in dollars. */
  premium: number;
  /** Model requests made for the task, how many of them were a subagent's, and how many reported no token counts. */
  steps: number;
  subSteps: number;
  blindSteps: number;
  /** Output tokens across every request. */
  out: number;
  /**
   * Rough dollars priced from token counts, for working out shares only: all
   * requests, subagents' requests, and the costliest single request.
   */
  rough: number;
  subRough: number;
  topRough: number;
};

/** The finished task's summary, shown once. */
export type Done = {
  text: string;
  p50: number;
  actual: number;
  limit: number | null;
  isStopped: boolean;
  stoppedBy: StopCause | null;
};

export type DayCost = { day: string; usd: number };

export type LedgerRow = {
  at: string;
  day: string;
  text: string;
  kind: TaskKind;
  p50: number;
  p80: number;
  limit: number | null;
  actual: number;
  isStopped: boolean;
  /** The limit a stopped task was stopped at. Rows from before 0.4.1 have none: read them as "task". */
  stoppedBy?: StopCause;
  /** At its limit the task was told to say where it had got to, and stopped after that. */
  wrapped?: boolean;
  /** The turn was cut short, so its cost is not what the task would have cost. */
  isAborted?: boolean;
  isExplicit?: boolean;
  /** The turn started itself: no person had typed, pressed or answered since the turn before it began. */
  self?: true;
  /** How many subagents the task started, where it started any. */
  agents?: number;
  /** On a subscription: the points of the plan's 5-hour limit used while the task ran, where both ends were read. */
  win?: number;
  size?: Size;
  tier?: string;
  effort?: string;
  isVague?: boolean;
  ctx?: number;
  reread?: number;
  /** The model the task was handed to part-way, if any. */
  handed?: string;
  /** The effort level the task was moved to part-way, if any. */
  effortTo?: string;
  /** The project folder the session was started in. */
  project?: string;
  /** The git branch checked out there when the task started. */
  branch?: string;
  /** The profile the task ran under, where it was not Daily driver. */
  profile?: ProfileName;
  /** The id of the session the task ran in. */
  session?: string;
  cacheRead?: number;
  cacheWrite?: number;
  fresh?: number;
  saved?: number;
  premium?: number;
  /** Model requests made for the task, and how many were a subagent's. */
  steps?: number;
  subSteps?: number;
  /** Output tokens across every request. */
  out?: number;
  /** Rough shares of the task's cost, from 0 to 1: subagents' requests, and the costliest single request. */
  subShare?: number;
  topShare?: number;
};

/**
 * Spend by day in the user's dollars, and what each session had cost when last
 * counted. Session costs are at list prices once `unit` says so; before 0.4.1
 * they were in the cost basis of the time.
 */
export type Spend = {
  days: Record<string, number>;
  sess: Record<string, number>;
  unit?: "list";
  /** Spend by day for each project that has a budget, by its folder's path. None is kept for a project with no budget. */
  projects?: Record<string, Record<string, number>>;
};

/** One of a subscription plan's rate-limit windows. */
export type PlanLimit = { kind: string; percent: number; resetsAt: string | null };

/** Where one longer budget stands. */
export type PeriodTotal = {
  kind: "week" | "month";
  /** The folder of the project the budget is for; null for the budget over everything. */
  project: string | null;
  budget: number;
  /** Spend in the current week or month. */
  spent: number;
  /** Where the period is heading at this pace. */
  projected: number;
  /** The day the budget is reached at this pace, or null. */
  hitDay: string | null;
  /** What was left of the budget as the day began, over the days left, today among them. Null with none left. */
  safeToday: number | null;
};

/** Running totals for the band and the gates. */
export type Totals = {
  day: string;
  today: number;
  /** Each longer budget that is set: the week's before the month's. */
  periods: PeriodTotal[];
  /** The fullest plan window, on a subscription basis; null otherwise. */
  plan: PlanLimit | null;
  /**
   * What today can bear and still keep every longer budget: the least of what
   * each leaves for today. Null with no longer budget, or with none left of one.
   */
  safeToday: number | null;
  /** What a usual day costs: the middle of the days with any spend among the fourteen before today. Null with fewer than five. */
  usualDay: number | null;
};

/**
 * A task started from the offer view, waiting for the turn its own prompt
 * starts. It is known by its text, which is all a starting turn says of itself.
 * Several can wait at once, in the order they were started.
 */
export type Pending = {
  text: string;
  kind: TaskKind;
  p50: number;
  p80: number;
  size: Size | null;
  isVague: boolean;
  limit: number | null;
  /** The model it is to start on, where that was chosen, or null. */
  model: string | null;
  /** A turn was running when it was started, so prompts sent before its own go first. */
  isBehind: boolean;
};

/**
 * What a session has spent with nobody there, and whether it is held for it.
 * A person is seen in a prompt they typed or sent from Remote Control, a
 * `/spend` command, an answer to one of Cost Guard's questions, and a press of
 * the button that starts a task.
 */
export type Away = {
  /**
   * A prompt has been seen coming in, with where it came from. Until one has,
   * nothing says who starts a turn, and none is taken to have started itself.
   */
  isKnown: boolean;
  /** A person has been seen since the main chat's last turn began, so the next turn is theirs. */
  isSeen: boolean;
  /** When a person was last seen, in milliseconds; where none has been, when this was first kept. */
  since: number;
  /** Spent with nobody there since then, at list prices. */
  usd: number;
  /** What the last request added to that, which the next is taken to cost. */
  lastStep: number;
  /**
   * The session's cost when `usd` was last brought up to date. Null while
   * nothing is being counted: a turn of the person's own is running, or they
   * have just been seen and no turn has started or ended since.
   */
  mark: number | null;
  /** This session's own limit, from `/spend away`: an amount, "off" for none, or null for the setting. */
  own: number | "off" | null;
  /** When the session was held, or null while it is not. */
  heldAt: number | null;
  /** Turns that started themselves and made a request, and those stopped before their first, since a person was last seen. */
  turns: number;
  stopped: number;
};

/**
 * Today's answers to budget questions, and the once-a-day notes already given.
 * Kept in the session's state and, for the other sessions, in the plugin store.
 */
export type Gate = {
  day: string;
  dayExtra: number;
  isDayIgnored: boolean;
  /** The longer budgets the person chose to carry on past today, each by its key: "week", or "week@<folder>" for a project's. */
  carriedOn: string[];
  warned: string[];
};

/**
 * The main chat's last request: its model and effort, and `ctx`, how long the
 * chat was at it, in tokens: what a change of model, or a lapsed cache, would
 * have to read again.
 */
export type Last = {
  model: string;
  effort: string | null;
  ctx: number;
  /** When that request came back; null before one has. */
  at: number | null;
  /** How many of the chat's tokens were in the prompt cache at that request: read from it or written to it. */
  cached: number;
  /**
   * The share of what the session writes to the cache that lasts five minutes,
   * the rest lasting an hour: as its writes last said, from 0 to 1. Null where
   * none has named a lifetime.
   */
  fiveShare: number | null;
  /** The model as the provider named it in that request's usage, which is what prices are kept by; null before one has come back. */
  priced: string | null;
};

/** A one-tap question about a finished task, shown in the band. */
export type Nudge = {
  why: "over" | "under" | "paused";
  actual: number;
  p50: number;
  kind: TaskKind;
  day: string;
  /**
   * What the task was learned with, where each is known: its size, model family
   * and effort, what it spent reading the chat again, and the main chat's requests.
   */
  learned: { size?: Size; tier?: string; effort?: string; reread?: number; steps?: number };
};

/** A cost-saving tip shown in the band. Info tips only inform; the others offer a switch. */
export type Tip = {
  kind: "model" | "effort" | "compact" | "cache";
  /** For an effort tip, the level it offers. */
  effortTo?: "medium" | "high";
  text: string;
  turnId: string | null;
  isInfo: boolean;
  /** A note that a standing rule acted on the task, which one press undoes for that task. */
  isRule?: boolean;
};

/** The last seven days: where the money went and what would save the most. */
export type Digest = {
  total: number;
  tasks: number;
  byKind: { kind: TaskKind; usd: number }[];
  /** By the name of the project folder; empty when no task recorded one. */
  byProject: { project: string; usd: number }[];
  /** By model family; "mixed" for a task that changed model part-way. Empty when no task recorded one. */
  byModel: { model: string; usd: number }[];
  /** By effort level; empty when no task recorded one. */
  byEffort: { effort: string; usd: number }[];
  /** By git branch, for the project the session is in alone; empty when none of its tasks recorded one. */
  byBranch: { branch: string; usd: number }[];
  /** The name of that project's folder, for the heading; null when the session's project is not known. */
  project: string | null;
  top: { text: string; usd: number; project?: string }[];
  habits: { text: string; saves: number }[];
  /** On a subscription: why the plan's 5-hour limit is going faster than usual today, where it is. */
  drain?: string;
};

/** How good the estimates have been. */
export type Score = {
  n: number;
  /** Share of tasks that cost no more than the 80% figure. */
  within: number;
  /** Median of actual cost over the likely (p50) estimate; 1 is spot on. */
  medianRatio: number;
  /** `within` over the latest 20 tasks and the 20 before them; null with too few. */
  recent: number | null;
  prior: number | null;
  byKind: { kind: TaskKind; n: number; within: number }[];
};

/** The last seven days of prompt-cache use. Dollar figures are rough and cover only models the price table knows. */
export type CacheStats = {
  read: number;
  write: number;
  fresh: number;
  saved: number;
  premium: number;
};

/** The dashboard's figures. */
export type Report = {
  days: DayCost[];
  today: number;
  last7: number;
  last30: number;
  source: string;
  tasks: LedgerRow[];
  score: Score;
  digest: Digest;
  cache: CacheStats;
  /** Models priced as a guess because the price table does not know them. */
  unpriced: string[];
  /** Today's finished tasks by session and by branch, where there is more than one of either. */
  todayBy?: TodayBy;
};

/** One part of today's spend: a session's, or a branch's. `win` is the points of the 5-hour plan limit its tasks recorded, or null where none did. */
export type TodayPart = { name: string; usd: number; win: number | null };

/** Today's finished tasks split by session, and by branch in the project the session is in. A list with fewer than two parts is empty. */
export type TodayBy = { sessions: TodayPart[]; branches: TodayPart[] };

export type Panel =
  | { view: "home"; days: DayCost[] }
  | { view: "offer"; offer: Offer; askConsent: boolean }
  | { view: "done"; done: Done }
  | { view: "report"; report: Report }
  | { view: "note"; text: string };

declare module "claude-code" {
  interface PluginState {
    "cost-guard": {
      panel: Shaped<Panel | null>;
      active: Shaped<Active | null>;
      pending: Shaped<Pending[] | null>;
      totals: Shaped<Totals | null>;
      gate: Shaped<Gate | null>;
      away: Shaped<Away | null>;
      last: Shaped<Last | null>;
      nudge: Shaped<Nudge | null>;
      tip: Shaped<Tip | null>;
    };
  }
}
