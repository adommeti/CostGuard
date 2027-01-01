import type { EngineInterface } from "claude-code";

import type {
  CacheStats,
  DayCost,
  Digest,
  LedgerRow,
  Offer,
  ProfileName,
  Score,
  Size,
  TaskKind,
  TodayBy,
  TodayPart,
} from "../types";
import {
  ENOUGH_EFFORT,
  isAbove,
  isProfile,
  PROFILES,
  SMALL_TASK_EFFORT,
  SUBAGENT_SHARE,
} from "./guidance";
import { costOf, guessNameOf, isKnown, ratioOf, type RawUsage } from "./pricing";

// ---------------------------------------------------------------- paths

/** The user's home folder, forward slashes. */
export async function homeOf($: EngineInterface): Promise<string> {
  const raw =
    (await $.env.get("USERPROFILE").catch(() => undefined)) ??
    (await $.env.get("HOME").catch(() => undefined)) ??
    "";
  return raw.replace(/\\/g, "/").replace(/\/+$/, "");
}

export async function dataDir($: EngineInterface): Promise<string> {
  return `${await homeOf($)}/.claude/cost-guard`;
}

/** Past this size a file that is added to is set aside and a fresh one started. */
const ROTATE_BYTES = 3_000_000;

/** How many times a line is tried against other writers before it is given up. */
const APPEND_TRIES = 6;

/**
 * Adds one line to a text file. The engine has no write that appends, so the
 * file is read and written back whole, on the condition that nobody has written
 * it meanwhile: two sessions finishing tasks together both keep their lines.
 * Past 3 MB the file is set aside under a name of its own, which says when, and
 * a fresh one is started. Nothing already written is put at risk for the sake
 * of the new line: where the file cannot be read, or other writers win every
 * try, the line is lost and this rejects.
 */
export async function appendLine($: EngineInterface, path: string, line: string): Promise<void> {
  let canSetAside = true;
  for (let tries = 0; tries < APPEND_TRIES; tries += 1) {
    const has = await $.fs.exists(path).catch(() => false);
    const st = has ? await $.fs.stat(path).catch(() => undefined) : undefined;
    if (st && st.size > ROTATE_BYTES && canSetAside) {
      // Tried once. If the file cannot be moved, it is added to where it is.
      canSetAside = false;
      const at = new Date(await $.clock.now()).toISOString().slice(0, 19).replace(/:/g, "-");
      const aside = path.replace(/(\.[a-z]+)?$/, `-${at}Z$1`);
      // Another session may be setting the same file aside this second. The name is
      // claimed first, which only one of them can do, so neither moves a fresh file
      // over the one just set aside.
      const claim = await $.fs.write(aside, "", { ifVersion: 0 }).catch(() => undefined);
      if (claim?.isSet) await $.fs.rename(path, aside).catch(() => undefined);
      continue;
    }
    const old = has ? String(await $.fs.read(path)) : "";
    const sep = old && !old.endsWith("\n") ? "\n" : "";
    const text = `${old}${sep}${line}\n`;
    const version = has ? st?.version : 0;
    if (version === undefined) {
      // The file reports no version, so there is nothing to make the write conditional on.
      await $.fs.write(path, text);
      return;
    }
    if ((await $.fs.write(path, text, { ifVersion: version })).isSet) return;
  }
  throw new Error("the file kept changing, so the line was not added");
}

/** Where a task finished on this day is logged: one ledger file a month. */
export const ledgerPathOf = (dir: string, day: string): string =>
  `${dir}/ledger-${day.slice(0, 7)}.jsonl`;

/** Where releases before the monthly files kept everything, and the one earlier file they kept beside it. */
const OLD_LEDGER = "ledger.jsonl";
/** One of those set aside when it grew large: named for the moment. */
const OLD_ASIDE = /^ledger-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ\.jsonl$/;
/** A month's ledger, or one of a month's set aside when it grew large: named for the month, then the moment. */
const MONTHLY = /^ledger-(\d{4}-\d\d)(?:-(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ))?\.jsonl$/;

/**
 * The names of the ledger's files, oldest first: what earlier releases left,
 * then each month, a month's files set aside before the one still being
 * written. With `since`, months that ended before that day are left out; the
 * earlier releases' files say nothing of their dates and are always given.
 */
async function ledgerNames(
  $: EngineInterface,
  dir: string,
  since?: string,
  isStrict = false,
): Promise<string[]> {
  // A reader makes do with what it can list. A prune must see every file or none.
  const listed = isStrict ? await $.fs.list(dir) : await $.fs.list(dir).catch(() => []);
  const names = listed.filter((f) => f.kind === "file").map((f) => f.name);
  const months = names
    .map((name) => ({ name, at: MONTHLY.exec(name) }))
    .filter((x) => x.at && (!since || x.at[1]! >= since.slice(0, 7)))
    .map((x) => ({ name: x.name, key: `${x.at![1]} ${x.at![2] ? `0${x.at![2]}` : "1"}` }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map((x) => x.name);
  return [
    `${OLD_LEDGER}.old`,
    ...names.filter((n) => OLD_ASIDE.test(n)).sort(),
    OLD_LEDGER,
    ...months,
  ];
}

/**
 * Every task on record, oldest first: each file of the ledger, read in one
 * place (ADR-010). `since` is for a reader that needs only recent tasks: months
 * that ended before that day are not read.
 */
export async function readLedger<T>($: EngineInterface, since?: string): Promise<T[]> {
  const dir = await dataDir($);
  let names = await ledgerNames($, dir, since);
  for (let tries = 0; ; tries += 1) {
    const rows: T[] = [];
    for (const name of names)
      rows.push(...(await readJsonLines<T>($, `${dir}/${name}`)).filter(isTaskRow));
    // Another session may have set a ledger aside, or started a new month, while this
    // was reading: its tasks are then in a file that was not on the list. Read again if so.
    const after = await ledgerNames($, dir, since);
    if (after.join() === names.join() || tries >= 2) return rows;
    names = after;
  }
}

/**
 * The day of the task a line of a ledger holds; null for a line that is no
 * task. A task has a day written as a date, a kind and a cost: a line with a
 * day and nothing else of a task is somebody's note, and is not ours to remove.
 */
function dayOfLine(line: string): string | null {
  try {
    const row: unknown = JSON.parse(line);
    return hasTaskMarks(row) ? row.day : null;
  } catch {
    return null;
  }
}

/** What marks a line as a task: a day written as a date, a kind and a cost. */
function hasTaskMarks(row: unknown): row is { day: string; kind: string; actual: number } {
  if (!row || typeof row !== "object") return false;
  const r = row as { day?: unknown; kind?: unknown; actual?: unknown };
  return (
    typeof r.day === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(r.day) &&
    typeof r.kind === "string" &&
    typeof r.actual === "number"
  );
}

/**
 * Whether a line of the ledger can be read as a task. The file is the person's,
 * and other tools may add lines to it: a report reads from a row its text, its
 * estimate and its limit with nothing to fall back on, so a line without them is
 * passed over, and left where it is.
 */
function isTaskRow(row: unknown): boolean {
  if (!hasTaskMarks(row)) return false;
  const r = row as { text?: unknown; p50?: unknown; p80?: unknown; limit?: unknown };
  return (
    typeof r.text === "string" &&
    typeof r.p50 === "number" &&
    typeof r.p80 === "number" &&
    (r.limit === null || typeof r.limit === "number")
  );
}

/**
 * Removes from the ledger every task from before a day, at the person's asking,
 * or with `isDry` only counts them. It removes nothing else, and risks nothing
 * else (ADR-010): each file is changed only on the condition that nobody has
 * written it since it was read, so a task logged while this runs is kept. A
 * file that reports no version cannot be changed on that condition and is left
 * alone. A file with nothing left is removed. `failed` counts files that could
 * not be read or changed and were left as they were. Rejects when the ledger's
 * folder cannot be listed, since a prune must see every file or none.
 */
export async function pruneLedger(
  $: EngineInterface,
  before: string,
  isDry: boolean,
): Promise<{ removed: number; kept: number; failed: number }> {
  const dir = await dataDir($);
  const sum = { removed: 0, kept: 0, failed: 0 };
  for (const name of await ledgerNames($, dir, undefined, true)) {
    const path = `${dir}/${name}`;
    let isDone = false;
    try {
      if (!(await $.fs.exists(path))) continue;
      for (let tries = 0; tries < APPEND_TRIES && !isDone; tries += 1) {
        const st = await $.fs.stat(path);
        const lines = String(await $.fs.read(path)).split("\n");
        // A line that is no task is never removed: nobody asked for that.
        const stay = lines.filter((line) => !((dayOfLine(line) ?? before) < before));
        const gone = lines.length - stay.length;
        if (gone > 0 && !isDry) {
          // With no version there is nothing to make the change conditional on.
          if (st.version === undefined) break;
          const isChanged = stay.some((line) => line.trim())
            ? (await $.fs.write(path, stay.join("\n"), { ifVersion: st.version })).isSet
            : (await $.fs.remove(path, { ifVersion: st.version })).isDeleted;
          // Written by someone else meanwhile: read it again and start over.
          if (!isChanged) continue;
        }
        sum.removed += gone;
        sum.kept += stay.filter((line) => dayOfLine(line) !== null).length;
        isDone = true;
      }
    } catch {
      // Left as it was.
    }
    if (!isDone) sum.failed += 1;
  }
  return sum;
}

async function readJsonLines<T>($: EngineInterface, path: string): Promise<T[]> {
  if (!(await $.fs.exists(path).catch(() => false))) return [];
  const text = String(await $.fs.read(path).catch(() => ""));
  const rows: T[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      // A line that is valid JSON and not a row, such as `null` or a number, is no task.
      const row: unknown = JSON.parse(line);
      if (row && typeof row === "object" && !Array.isArray(row)) rows.push(row as T);
    } catch {
      // a torn line: skip it
    }
  }
  return rows;
}

// ---------------------------------------------------------------- dates

/**
 * The day `n` days before the day of `ms`. Counted from noon, so that the hour a
 * change of clocks adds or takes away cannot skip a day or give one twice.
 */
export function dayBefore(ms: number, n: number): string {
  const noon = new Date(ms);
  noon.setHours(12, 0, 0, 0);
  return dayOf(noon.getTime() - n * 86_400_000);
}

export function dayOf(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------------------------------------------------------------- kinds

const KIND_WORDS: ReadonlyArray<readonly [TaskKind, RegExp]> = [
  ["debug", /\b(debug|bug|error|fail(s|ing|ed)?|crash|broken|exception|stack ?trace|fix)\b/i],
  ["review", /\b(review|audit|critique|check (my|the|this)|pr\b|pull request)\b/i],
  [
    "research",
    /\b(research|analy[sz]e|compare|investigate|why|explain|summari[sz]e|find out|market|competitor)\b/i,
  ],
  ["data", /\b(sql|query|dataset|csv|excel|xlsx|dashboard|chart|metrics?|report on)\b/i],
  ["docs", /\b(write|draft|document|readme|memo|email|spec|proposal|slides?|deck)\b/i],
  [
    "code",
    /\b(build|implement|create|add|refactor|code|function|class|api|feature|mod|plugin|script|test)\b/i,
  ],
];

export function kindOf(text: string): TaskKind {
  for (const [kind, pattern] of KIND_WORDS) if (pattern.test(text)) return kind;
  return "other";
}

// Starter figures (USD) used until there is enough local history.
const STARTER: Record<TaskKind, { p50: number; p80: number }> = {
  research: { p50: 0.6, p80: 1.8 },
  code: { p50: 1.2, p80: 3.5 },
  debug: { p50: 0.9, p80: 2.8 },
  review: { p50: 0.5, p80: 1.5 },
  docs: { p50: 0.4, p80: 1.2 },
  data: { p50: 0.8, p80: 2.4 },
  other: { p50: 0.3, p80: 1.0 },
};

// ---------------------------------------------------------------- history

export type Sample = {
  kind: TaskKind;
  usd: number;
  day: string;
  size?: Size;
  tier?: string;
  effort?: string;
  /** What the task spent reading the chat again, in dollars, and how many requests the main chat made. */
  reread?: number;
  steps?: number;
  /** On a subscription: the points of the plan's 5-hour limit used while the task ran. */
  win?: number;
};

/** The model family of a model id: haiku, sonnet, opus or fable. */
export function tierOf(model: string | null | undefined): string | undefined {
  const m = /haiku|sonnet|opus|fable|mythos/.exec((model ?? "").toLowerCase());
  return m ? (m[0] === "mythos" ? "fable" : m[0]) : undefined;
}

/** What a scan of past transcripts found, kept in $.store under `history`. */
export type History = {
  scannedAt: number;
  files: number;
  samples: Sample[];
  days: Record<string, number>;
  /** Models the scan priced as a guess. */
  unknown?: string[];
};

// Two stores, so that reading past chats again, or forgetting them, never
// touches what was learned from tasks Cost Guard tracked itself.
const LEARNED_KEY = "history";
const TRACKED_KEY = "samples";
const MAX_SAMPLES = 3000;

/** What the last scan of past chats found, or null. */
export async function loadLearned($: EngineInterface): Promise<History | null> {
  const v = (await $.store.get(LEARNED_KEY).catch(() => undefined)) as History | undefined;
  return v && Array.isArray(v.samples) && typeof v.days === "object" ? v : null;
}

/** Replaces what was learned from past chats. */
export async function saveHistory($: EngineInterface, h: History): Promise<void> {
  await $.store.set(LEARNED_KEY, { ...h, samples: h.samples.slice(-MAX_SAMPLES) });
}

/**
 * The finished tasks Cost Guard tracked itself, or null where the store could
 * not be read: that is not the same as none, and nothing is written on top of it.
 */
async function readTracked($: EngineInterface): Promise<Sample[] | null> {
  const got = await $.store.get(TRACKED_KEY).then(
    (v) => ({ v }),
    () => null,
  );
  if (!got) return null;
  const v = got.v;
  if (Array.isArray(v)) return v as Sample[];
  // Before 0.4.1 both kinds shared one list. Only a tracked task carries a size
  // or an effort, and with no scan yet every sample was tracked.
  const h = await loadLearned($);
  if (!h) return [];
  const isTracked = (s: Sample) => h.scannedAt === 0 || Boolean(s.size ?? s.effort);
  const tracked = h.samples.filter(isTracked);
  await $.store.set(TRACKED_KEY, tracked).catch(() => undefined);
  await $.store
    .set(LEARNED_KEY, { ...h, samples: h.samples.filter((s) => !isTracked(s)) })
    .catch(() => undefined);
  return tracked;
}

/** The finished tasks Cost Guard tracked itself, for a reader: ones that cannot be had read as none. */
export async function loadTracked($: EngineInterface): Promise<Sample[]> {
  return (await readTracked($)) ?? [];
}

/**
 * Everything estimates draw on: tracked tasks, and tasks learned from past
 * chats on days Cost Guard tracked nothing itself, so no task counts twice.
 */
export async function loadHistory($: EngineInterface): Promise<History | null> {
  const tracked = await loadTracked($);
  const h = await loadLearned($);
  if (!h && tracked.length === 0) return null;
  const days = new Set(tracked.map((s) => s.day));
  return {
    scannedAt: h?.scannedAt ?? 0,
    files: h?.files ?? 0,
    days: h?.days ?? {},
    samples: [...(h?.samples ?? []).filter((s) => !days.has(s.day)), ...tracked],
    ...(h?.unknown ? { unknown: h.unknown } : {}),
  };
}

/** Adds one finished task to the tracked samples, so estimates keep learning. */
export async function addSample($: EngineInterface, s: Sample, times = 1): Promise<void> {
  const tracked = await readTracked($);
  if (!tracked) return;
  const more = Array.from({ length: times }, () => s);
  await $.store.set(TRACKED_KEY, [...tracked, ...more].slice(-MAX_SAMPLES));
}

/** Takes back the latest sample of this kind and cost: the person said the task was a one-off. */
export async function dropSample(
  $: EngineInterface,
  kind: TaskKind,
  usd: number,
  day: string,
): Promise<void> {
  const tracked = await readTracked($);
  if (!tracked) return;
  const at = tracked.findLastIndex(
    (s) => s.kind === kind && s.day === day && Math.abs(s.usd - usd) < 0.00005,
  );
  if (at >= 0)
    await $.store.set(
      TRACKED_KEY,
      tracked.filter((_, i) => i !== at),
    );
}

type Row = {
  type?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  timestamp?: string;
  message?: { id?: string; model?: string; usage?: RawUsage; content?: unknown };
};

function promptText(row: Row): string | null {
  if (row.type !== "user" || row.isMeta || row.isSidechain) return null;
  const c = row.message?.content;
  let text = "";
  if (typeof c === "string") text = c;
  else if (Array.isArray(c)) {
    for (const b of c as Array<{ type?: string; text?: string }>) {
      if (b?.type === "tool_result") return null;
      if (b?.type === "text" && typeof b.text === "string") text += b.text;
    }
  }
  text = text.trim();
  if (!text || text.startsWith("<")) return null;
  return text;
}

const FOUR_MB = 4 * 1024 * 1024 - 1024;

async function readTail($: EngineInterface, path: string, size: number): Promise<string> {
  const offset = Math.max(0, size - FOUR_MB);
  const text = String(await $.fs.read(path, { offset, length: size - offset }));
  // A read that starts mid-file starts mid-line: drop the partial first line.
  return offset > 0 ? text.slice(text.indexOf("\n") + 1) : text;
}

/** The most chat files one reading of past chats opens. */
const MAX_FILES = 600;

/**
 * Reads this computer's Claude Code transcripts from the last `daysBack` days:
 * the cost of each task (a typed prompt and everything until the next one,
 * its subagents included) and the cost of each day. Nothing leaves the machine.
 */
export async function scanTranscripts(
  $: EngineInterface,
  daysBack = 30,
  // Told of each prompt found and when it was sent, for a caller that has a use for them.
  // Nothing this returns, and so nothing that is stored, holds prompt text.
  onPrompt?: (ms: number, text: string) => void,
): Promise<History> {
  const home = await homeOf($);
  const root = `${home}/.claude/projects`;
  const cutoff = (await $.clock.now()) - daysBack * 86_400_000;
  // `chat` names the main chat a file belongs to: a subagent's file sits in a folder named after it.
  const files: { path: string; size: number; at: number; isSub: boolean; chat: string }[] = [];

  for (const proj of await $.fs.list(root).catch(() => [])) {
    if (proj.kind !== "dir") continue;
    const dir = `${root}/${proj.name}`;
    for (const f of await $.fs.list(dir).catch(() => [])) {
      if (f.kind === "file" && f.name.endsWith(".jsonl") && f.mtimeMs >= cutoff)
        files.push({
          path: `${dir}/${f.name}`,
          size: f.size,
          at: f.mtimeMs,
          isSub: false,
          chat: `${dir}/${f.name.slice(0, -".jsonl".length)}`,
        });
      if (f.kind === "dir") {
        const sub = `${dir}/${f.name}/subagents`;
        for (const s of await $.fs.list(sub).catch(() => [])) {
          if (s.kind === "file" && s.name.endsWith(".jsonl") && s.mtimeMs >= cutoff)
            files.push({
              path: `${sub}/${s.name}`,
              size: s.size,
              at: s.mtimeMs,
              isSub: true,
              chat: `${dir}/${f.name}`,
            });
        }
      }
    }
  }
  // Where there are more files than are read, the chats used most recently are the ones
  // read, each with its subagents' files beside it.
  const usedAt = new Map<string, number>();
  for (const f of files) usedAt.set(f.chat, Math.max(usedAt.get(f.chat) ?? 0, f.at));
  files.sort(
    (a, b) =>
      usedAt.get(b.chat)! - usedAt.get(a.chat)! ||
      a.chat.localeCompare(b.chat) ||
      Number(a.isSub) - Number(b.isSub) ||
      b.at - a.at,
  );
  // Main chats are read before subagents' files, which add to the tasks found in them.
  const chosen = files.slice(0, MAX_FILES).sort((a, b) => Number(a.isSub) - Number(b.isSub));

  type Task = { startMs: number; kind: TaskKind; usd: number; day: string; tier?: string };
  // Main chats are read first, so a subagent's file finds its chat's tasks here.
  const chats = new Map<string, Task[]>();
  const days: Record<string, number> = {};
  const seen = new Set<string>();
  const unknown = new Set<string>();

  for (let i = 0; i < chosen.length; i += 1) {
    const f = chosen[i]!;
    let text = "";
    try {
      text = await readTail($, f.path, f.size);
    } catch {
      continue;
    }
    const tasks = chats.get(f.chat) ?? [];
    if (!f.isSub) chats.set(f.chat, tasks);
    for (const line of text.split("\n")) {
      if (!line) continue;
      let row: Row;
      try {
        row = JSON.parse(line) as Row;
      } catch {
        continue;
      }
      // A line that is valid JSON and no row, such as `null` or a number, says nothing.
      if (!row || typeof row !== "object") continue;
      const ms = row.timestamp ? Date.parse(row.timestamp) : NaN;
      if (!Number.isFinite(ms) || ms < cutoff) continue;
      const prompt = f.isSub ? null : promptText(row);
      if (prompt !== null) {
        onPrompt?.(ms, prompt);
        tasks.push({ startMs: ms, kind: kindOf(prompt), usd: 0, day: dayOf(ms) });
        continue;
      }
      if (row.type === "assistant" && row.message?.usage) {
        const id = row.message.id ?? "";
        if (id && seen.has(id)) continue;
        if (id) seen.add(id);
        const model = row.message.model ?? "";
        const usd = costOf(model, row.message.usage);
        // A guess either way: a model with no price here, or fast mode on one with no fast price.
        const isFast = row.message.usage.speed === "fast";
        if (usd > 0 && model && !isKnown(model, isFast)) unknown.add(guessNameOf(model, isFast));
        const day = dayOf(ms);
        days[day] = (days[day] ?? 0) + usd;
        // A subagent's request belongs to the task that was running when it was made.
        const task = f.isSub ? tasks.findLast((t) => t.startMs <= ms) : tasks.at(-1);
        if (task) {
          task.usd += usd;
          // The task's model family is the main chat's.
          if (!f.isSub) task.tier = tierOf(row.message.model) ?? task.tier;
        }
      }
    }
  }

  // Oldest first, whatever order the chats were read in: where only so many are kept,
  // it is the oldest that go.
  const samples: Sample[] = [...chats.values()]
    .flat()
    .filter((t) => t.usd > 0.0005)
    .sort((a, b) => a.startMs - b.startMs)
    .map((t) => ({
      kind: t.kind,
      usd: Math.round(t.usd * 10_000) / 10_000,
      day: t.day,
      ...(t.tier ? { tier: t.tier } : {}),
    }));

  for (const d of Object.keys(days)) days[d] = Math.round(days[d]! * 100) / 100;
  return {
    scannedAt: await $.clock.now(),
    files: chosen.length,
    samples,
    days,
    ...(unknown.size > 0 ? { unknown: [...unknown].slice(0, 10) } : {}),
  };
}

// ---------------------------------------------------------------- estimate

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A limit a little above the 80th percentile, rounded up to the next 50 cents. */
export function suggestLimit(p80: number): number {
  return Math.max(0.5, Math.ceil(p80 * 1.25 * 2) / 2);
}

/**
 * The limit a task is given when limits follow estimates: twice the 80th
 * percentile, rounded up to the next 50 cents. Twice, because a pause nobody
 * asked for should mean the task is far off its estimate, not a little over.
 */
export function autoLimitOf(p80: number): number {
  return Math.max(0.5, Math.ceil(p80 * 2 * 2) / 2);
}

/** What is known about a task beyond its words. */
export type Hint = {
  kind?: TaskKind;
  size?: Size | null;
  tier?: string | null;
  effort?: string | null;
  bias?: number;
  /** How long the chat is as the task starts, in tokens. */
  ctx?: number;
  /** What a list-price dollar is worth to this person. Starter figures are at list prices. */
  mult?: number;
  /** What one request pays to read the chat again as it now stands, in dollars. */
  reread?: number;
  /** The first day of the stretch estimates prefer to draw on. */
  since?: string;
  /** The profile in force, which says which mid-sized tasks are routine. */
  profile?: ProfileName;
  /** What the session pays to write to its prompt cache, as a multiple of the input price. */
  write?: number;
  /** A change of effort leaves the chat's prompt cache in use on the chat's model. */
  isEffortFree?: boolean;
};

// A person's work and prices change. Estimates draw on this many days of tasks
// when those days hold enough tasks to go on, and on every task otherwise.
const RECENT_DAYS = 90;
const RECENT_ENOUGH = 10;

/**
 * The first of the days estimates prefer to draw from: ninety dates, today among
 * them. Counted from noon, so a change of clocks cannot move it by a day.
 */
export const recentSince = (nowMs: number): string => dayBefore(nowMs, RECENT_DAYS - 1);

// How many requests the main chat makes for a task of each size, until this
// person's own tasks say. Judgement, as the starter figures are.
const STARTER_STEPS: Record<Size, number> = { small: 4, medium: 12, large: 30 };

const SIZE_FACTOR: Record<Size, number> = { small: 0.45, medium: 1, large: 2.4 };
// Starter figures assume an Opus-class model.
const TIER_FACTOR: Record<string, number> = { haiku: 0.05, sonnet: 0.5, opus: 1, fable: 2 };

export function estimate(
  text: string,
  h: History | null,
  askedLimit: number | null,
  hint: Hint = {},
): Offer {
  const kind = hint.kind ?? kindOf(text);
  const size = hint.size ?? null;
  const tier = hint.tier ?? null;
  const effort = hint.effort ?? null;
  const every = h?.samples ?? [];
  const since = hint.since;
  const recent = since ? every.filter((s) => s.day >= since) : every;
  const samples = recent.length >= RECENT_ENOUGH ? recent : every;
  // A past task's cost is taken without what it spent reading its own chat again:
  // that belonged to the chat it ran in, and this chat's is added below.
  const costs = (keep: (s: Sample) => boolean) =>
    samples
      .filter(keep)
      .map((s) => Math.max(0, s.usd - (s.reread ?? 0)))
      .sort((a, b) => a - b);
  const all = costs(() => true);

  // The closest match with at least five past tasks wins.
  type Match = (s: Sample) => boolean;
  const levels: { keep: Match; costs: number[]; label: string; hasSize: boolean }[] = [];
  const level = (keep: Match, label: string, hasSize: boolean) =>
    levels.push({ keep, costs: costs(keep), label, hasSize });
  if (size && tier && effort)
    level(
      (s) => s.kind === kind && s.size === size && s.tier === tier && s.effort === effort,
      `${size} ${kind} tasks on ${tier} at ${effort} effort`,
      true,
    );
  if (size && tier)
    level(
      (s) => s.kind === kind && s.size === size && s.tier === tier,
      `${size} ${kind} tasks on ${tier}`,
      true,
    );
  if (size) level((s) => s.kind === kind && s.size === size, `${size} ${kind} tasks`, true);
  level((s) => s.kind === kind, `${kind} tasks`, false);
  const hit = levels.find((l) => l.costs.length >= 5);

  // Without a size, a longer request usually means a bigger task.
  const words = text.split(/\s+/).filter(Boolean).length;
  const sizeFactor = size ? SIZE_FACTOR[size] : words > 120 ? 1.6 : words > 50 ? 1.25 : 1;
  const bias = Math.min(2, Math.max(0.5, hint.bias ?? 1));

  let p50: number;
  let p80: number;
  let basis: string;
  if (hit) {
    const f = hit.hasSize ? 1 : sizeFactor;
    p50 = quantile(hit.costs, 0.5) * f;
    p80 = quantile(hit.costs, 0.8) * f;
    basis = `${hit.costs.length} of your past ${hit.label}`;
  } else if (all.length >= 10) {
    // Too few tasks of this kind: scale the starter shape by your overall spend.
    // Both halves are then in the person's own dollars, so recent tasks do not correct them again.
    const ratio = quantile(all, 0.5) / STARTER.other.p50;
    p50 =
      (STARTER[kind].p50 * Math.min(Math.max(ratio, 0.2), 5) * 0.5 + quantile(all, 0.5) * 0.5) *
      sizeFactor;
    p80 = Math.max(p50 * 1.5, quantile(all, 0.8) * sizeFactor);
    basis = `${all.length} of your past tasks (few were ${kind})`;
  } else {
    // Starter figures are at list prices: bring them to what this person pays.
    const t = ((tier ? TIER_FACTOR[tier] : undefined) ?? 1) * (hint.mult ?? 1);
    p50 = STARTER[kind].p50 * sizeFactor * t * bias;
    p80 = STARTER[kind].p80 * sizeFactor * t * bias;
    basis = "starter figures (little local history yet)";
  }
  // Every request the main chat makes reads the whole chat again. Add that for the
  // chat as it now stands: once for each request this task is likely to make.
  const perStep = Math.max(0, hint.reread ?? 0);
  if (perStep > 0) {
    const known = hit
      ? samples
          .filter(hit.keep)
          .map((s) => s.steps ?? 0)
          .filter((n) => n > 0)
          .sort((a, b) => a - b)
      : [];
    // With no figures of the person's own, the 80% figure allows for half as many requests again.
    const guess = STARTER_STEPS[size ?? "medium"];
    p50 += (known.length >= 5 ? quantile(known, 0.5) : guess) * perStep;
    p80 += (known.length >= 5 ? quantile(known, 0.8) : guess * 1.5) * perStep;
    basis += ", with this chat's length counted";
  }
  p50 = round2(Math.max(0.01, p50));
  p80 = round2(Math.max(p50, p80));
  return { text, kind, p50, p80, basis, size, askedLimit, suggestedLimit: suggestLimit(p80) };
}

// A plan's limits, and what counts against them, change: only recent tasks say what a
// point is worth now. And a point is a whole percent, so one task says little.
const WINDOW_DAYS = 14;
const WINDOW_TASKS = 5;
const WINDOW_POINTS = 10;

/**
 * What one point of the plan's 5-hour limit has cost this person, in their own
 * dollars: what their recent tasks cost, over the points those tasks used. Null
 * with too little to go on. A task that used under half a point still counts
 * for its dollars, or the small tasks would be left out of the sum and a point
 * would look cheaper than it is.
 */
export function windowRateOf(samples: readonly Sample[], nowMs: number): number | null {
  const since = dayBefore(nowMs, WINDOW_DAYS - 1);
  const used = samples.filter(
    (s) => s.day >= since && typeof s.win === "number" && s.win >= 0 && s.usd > 0,
  );
  const points = used.reduce((sum, s) => sum + (s.win ?? 0), 0);
  if (used.length < WINDOW_TASKS || points < WINDOW_POINTS) return null;
  return used.reduce((sum, s) => sum + s.usd, 0) / points;
}

// ---------------------------------------------------------------- why the plan limit is going fast

// A false alarm is worse than silence, and the limit is read in whole percent: today needs
// this much on record, and so does each earlier day, before anything is said.
const DRAIN_DAYS = 14;
const DRAIN_DAYS_NEEDED = 5;
const DRAIN_DAY_POINTS = 5;
const DRAIN_TODAY_POINTS = 10;
const DRAIN_TODAY_TASKS = 3;
/** Today is going fast from this many times the usual points for a dollar. */
const DRAIN_TIMES = 1.5;
/** A share of today's work that is this much more than usual is named as what differs. */
const DRAIN_SHARE = 0.15;

/** What a set of tasks used of the plan limit, and what is known of how they were run. */
type Use = {
  usd: number;
  points: number;
  tasks: number;
  read: number;
  fresh: number;
  /** Dollars of tasks that recorded a breakdown, and of those the part subagents spent. */
  shared: number;
  bySubagents: number;
  reread: number;
  /** Dollars of tasks that recorded a model, and of those the part on Opus or Fable. */
  tiered: number;
  onLargest: number;
};

function useOf(rows: readonly LedgerRow[]): Use {
  const u: Use = {
    usd: 0,
    points: 0,
    tasks: 0,
    read: 0,
    fresh: 0,
    shared: 0,
    bySubagents: 0,
    reread: 0,
    tiered: 0,
    onLargest: 0,
  };
  for (const r of rows) {
    // Only tasks that recorded the limit say anything of it.
    if (typeof r.win !== "number" || r.win < 0 || !(r.actual > 0)) continue;
    u.usd += r.actual;
    u.points += r.win;
    u.tasks += 1;
    u.read += r.cacheRead ?? 0;
    u.fresh += (r.cacheWrite ?? 0) + (r.fresh ?? 0);
    if (r.subShare !== undefined) {
      u.shared += r.actual;
      u.bySubagents += r.actual * r.subShare;
    }
    u.reread += r.reread ?? 0;
    if (r.tier) {
      u.tiered += r.actual;
      if (modelOf(r) === "opus" || modelOf(r) === "fable") u.onLargest += r.actual;
    }
  }
  return u;
}

/**
 * Why the plan's 5-hour limit is going faster than usual today, in a paragraph;
 * null where it is not, or where too little is on record to say.
 *
 * Today's points of the limit for each dollar of work are set beside the middle
 * of the same figure over the earlier days of the last two weeks. Where today's
 * is well above, what differs in today's tasks is named, in the order it most
 * often explains it: input new to the prompt cache, subagents, re-reading long
 * chats, and the largest models. Where nothing differs, that is said too: what
 * happens outside this computer's sessions cannot be seen from here.
 */
export function drainOf(rows: readonly LedgerRow[], nowMs: number): string | null {
  const today = dayOf(nowMs);
  const now = useOf(rows.filter((r) => r.day === today));
  if (now.tasks < DRAIN_TODAY_TASKS || now.points < DRAIN_TODAY_POINTS) return null;
  const earlier = Array.from({ length: DRAIN_DAYS }, (_, i) => dayBefore(nowMs, i + 1));
  const days = earlier
    .map((day) => useOf(rows.filter((r) => r.day === day)))
    .filter((u) => u.points >= DRAIN_DAY_POINTS);
  if (days.length < DRAIN_DAYS_NEEDED) return null;
  const rates = days.map((u) => u.points / u.usd).sort((a, b) => a - b);
  const usual = quantile(rates, 0.5);
  const rate = now.points / now.usd;
  // Held to as it stands, and not as it is said to a tenth: 1.47 times is not 1.5. The
  // hair allowed is for what a computer makes of a sum that is exactly at the mark.
  const NEAR = 1e-9;
  if (!(usual > 0) || rate / usual < DRAIN_TIMES - NEAR) return null;
  const times = rate / usual;

  // What is usual for each share is taken over the same days as the usual rate, all
  // together: a day too thin to count towards one does not count towards the other.
  const before = days.reduce((sum, u) => {
    const all = { ...sum };
    for (const k of Object.keys(u) as (keyof Use)[]) all[k] += u[k];
    return all;
  }, useOf([]));
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const share = (part: number, whole: number) => (whole > 0 ? part / whole : null);
  const differs = (a: number | null, b: number | null, what: string): string[] =>
    a !== null && b !== null && a - b >= DRAIN_SHARE - NEAR
      ? [`${what.replace("{}", pct(a))}, against a usual ${pct(b)}`]
      : [];
  const causes = [
    ...differs(
      share(now.fresh, now.read + now.fresh),
      share(before.fresh, before.read + before.fresh),
      "{} of the input was new to the prompt cache",
    ),
    ...differs(
      share(now.bySubagents, now.shared),
      share(before.bySubagents, before.shared),
      "subagents were {} of the cost",
    ),
    ...differs(
      share(now.reread, now.usd),
      share(before.reread, before.usd),
      "re-reading long chats was {} of the cost",
    ),
    ...differs(
      share(now.onLargest, now.tiered),
      share(before.onLargest, before.tiered),
      "{} of the cost was on Opus or Fable",
    ),
  ];
  const why =
    causes.length > 0
      ? `What differs in today's tasks: ${causes.join("; ")}.`
      : "Nothing in today's tasks explains it: their use of the prompt cache, subagents, chat length and models are much as usual. Work in another session or on another device, or a change in what your plan counts, would look like this.";
  return `Today each dollar of work has used about ${times.toFixed(1)} times as much of your 5-hour plan limit as usual: ${rate.toFixed(1)} points a dollar against ${usual.toFixed(1)} over the last two weeks. ${why} These are rough figures, from readings in whole percent.`;
}

// ---------------------------------------------------------------- daily report

export function lastDays(days: Record<string, number>, todayMs: number, count: number): DayCost[] {
  const out: DayCost[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const day = dayBefore(todayMs, i);
    out.push({ day, usd: round2(days[day] ?? 0) });
  }
  return out;
}

export function sumDays(days: Record<string, number>, todayMs: number, count: number): number {
  return round2(lastDays(days, todayMs, count).reduce((s, d) => s + d.usd, 0));
}

// ---------------------------------------------------------------- scorecard

/** How good the estimates have been, over tasks that ran to their end. */
export function scoreOf(rows: readonly LedgerRow[]): Score {
  const done = rows.filter((r) => !r.isStopped && !r.isAborted && r.actual >= 0.01 && r.p50 > 0);
  const share = (list: readonly LedgerRow[]) =>
    list.length ? list.filter((r) => r.actual <= r.p80).length / list.length : 0;
  const ratios = done.map((r) => r.actual / r.p50).sort((a, b) => a - b);
  const kinds = [...new Set(done.map((r) => r.kind))];
  return {
    n: done.length,
    within: share(done),
    medianRatio: ratios.length ? Math.round(quantile(ratios, 0.5) * 100) / 100 : 1,
    recent: done.length >= 10 ? share(done.slice(-20)) : null,
    prior: done.length >= 40 ? share(done.slice(-40, -20)) : null,
    byKind: kinds
      .map((kind) => ({
        kind,
        n: done.filter((r) => r.kind === kind).length,
        within: share(done.filter((r) => r.kind === kind)),
      }))
      .sort((a, b) => b.n - a.n),
  };
}

// ---------------------------------------------------------------- weekly digest

/** The folder's own name: "billing" for "/Users/me/work/billing". */
export function projectName(path: string | undefined): string {
  const parts = (path ?? "").split(/[\\/]+/).filter(Boolean);
  return parts.at(-1) ?? "unknown";
}

/** Prompt-cache use over the last seven days' tasks. */
export function cacheOf(rows: readonly LedgerRow[], nowMs: number): CacheStats {
  const from = dayBefore(nowMs, 6);
  const out: CacheStats = { read: 0, write: 0, fresh: 0, saved: 0, premium: 0 };
  for (const r of rows) {
    if (r.day < from) continue;
    out.read += r.cacheRead ?? 0;
    out.write += r.cacheWrite ?? 0;
    out.fresh += r.fresh ?? 0;
    out.saved += r.saved ?? 0;
    out.premium += r.premium ?? 0;
  }
  return { ...out, saved: round2(out.saved), premium: round2(out.premium) };
}

/**
 * A small task, or a medium one of a kind that seldom needs the largest model.
 * Which kinds those are is the profile's to say.
 */
export function isRoutine(
  kind: TaskKind,
  size: Size | null | undefined,
  profile: ProfileName = "daily",
): boolean {
  const p = PROFILES[isProfile(profile) ? profile : "daily"];
  return size === "small" || (size === "medium" && p.routineMedium.includes(kind));
}

/** The model family a logged task ran on: "mixed" where it changed part-way, "unknown" where none was logged. */
export function modelOf(r: LedgerRow): string {
  if (!r.tier) return "unknown";
  return r.handed && tierOf(r.handed) !== r.tier ? "mixed" : r.tier;
}

/**
 * Where today's spend came from, for someone running more than one session:
 * the day's finished tasks by session, and by branch in the project the session
 * is in. A branch is how a worktree shows. Each list is given only where it
 * has two parts or more, and null is given where neither has.
 *
 * It is the ledger's view: a task still running, and what was spent outside
 * any task, is in the day's total and not here.
 */
export function todayByOf(
  rows: readonly LedgerRow[],
  day: string,
  session: string,
  project: string | null,
): TodayBy | null {
  const today = rows.filter((r) => r.day === day && r.actual > 0);
  // `keyOf` says which rows go together, and `nameOf` what the part is called.
  const parts = (
    of: readonly LedgerRow[],
    keyOf: (r: LedgerRow) => string,
    nameOf: (key: string) => string,
  ): TodayPart[] => {
    const keys = [...new Set(of.map(keyOf))];
    if (keys.length < 2) return [];
    return keys
      .map((key) => {
        const mine = of.filter((r) => keyOf(r) === key);
        const wins = mine.flatMap((r) => (typeof r.win === "number" ? [r.win] : []));
        return {
          name: nameOf(key),
          usd: round2(mine.reduce((n, r) => n + r.actual, 0)),
          win: wins.length > 0 ? wins.reduce((n, w) => n + w, 0) : null,
        };
      })
      .sort((a, b) => b.usd - a.usd);
  };
  const sessions = parts(
    // A line somebody edited may hold anything here: only a name is a session.
    today.filter((r) => typeof r.session === "string" && r.session !== ""),
    (r) => r.session ?? "",
    // An id is long and says nothing: its first eight characters tell two apart.
    (id) => (id === session ? "this session" : id.slice(0, 8)),
  );
  // A branch means something only inside its own repository.
  const here = project ? today.filter((r) => r.project === project) : [];
  const named = new Set(
    here.flatMap((r) => (typeof r.branch === "string" && r.branch ? [r.branch] : [])),
  );
  // Two branches by name make a split. A task with none recorded is then a part of it,
  // and is not a second branch by itself.
  const branches =
    named.size >= 2
      ? parts(
          here,
          (r) => (typeof r.branch === "string" && r.branch ? r.branch : NO_BRANCH),
          (name) => name,
        )
      : [];
  return sessions.length > 0 || branches.length > 0 ? { sessions, branches } : null;
}

/** The effort a logged task ran at: "mixed" where it changed part-way, "unknown" where none was logged. */
export function effortOf(r: LedgerRow): string {
  if (!r.effort) return "unknown";
  return r.effortTo && r.effortTo !== r.effort ? "mixed" : r.effort;
}

/** How tasks with no branch recorded are named beside those that have one. */
const NO_BRANCH = "none recorded";

/**
 * Where the money went over the seven days that end on the day of `nowMs`, and
 * the habits that would save the most. Savings are rough. `usd` writes a dollar
 * figure as the person's settings have it, which marks subscription dollars.
 */
export function digestOf(
  rows: readonly LedgerRow[],
  nowMs: number,
  usd: (n: number) => string,
  project: string | null = null,
  profile: ProfileName = "daily",
): Digest {
  const from = dayBefore(nowMs, 6);
  const to = dayOf(nowMs);
  // Set beside the two weeks before, so it is worked out from every row given, not the week's alone.
  const drain = drainOf(rows, nowMs);
  const week = rows.filter((r) => r.day >= from && r.day <= to && r.actual > 0);
  const sum = (list: readonly LedgerRow[]) => list.reduce((s, r) => s + r.actual, 0);
  const total = sum(week);
  const kinds = [...new Set(week.map((r) => r.kind))];
  // `kind` is what a profile knows a habit by, where it puts some first.
  const habits: { text: string; saves: number; kind?: string }[] = [];
  // The week's cost under each value of some property of a task, costliest first.
  const split = (of: (r: LedgerRow) => string) =>
    [...new Set(week.map(of))]
      .map((name) => ({ name, usd: round2(sum(week.filter((r) => of(r) === name))) }))
      .sort((a, b) => b.usd - a.usd);

  const first = PROFILES[isProfile(profile) ? profile : "daily"].first;
  const rank = (kind?: string) =>
    kind && first.includes(kind) ? first.indexOf(kind) : first.length;
  const here = project ? week.filter((r) => r.project === project) : [];
  const reread = week.reduce((s, r) => s + (r.reread ?? 0), 0);
  if (total > 0 && reread >= total * 0.15) {
    habits.push({
      text: `${usd(reread)} (${Math.round((reread / total) * 100)}% of the week) went on re-reading long chat history. Run /compact when a chat gets long, and start a fresh chat for a new topic.`,
      saves: reread * 0.5,
      kind: "reread",
    });
  }
  const pricey = week.filter(
    (r) =>
      // By the profile the task ran under: what was routine then is what could have been offered.
      isRoutine(r.kind, r.size, r.profile) &&
      (r.tier === "opus" || r.tier === "fable") &&
      !r.handed,
  );
  if (pricey.length > 0) {
    // On Sonnet a task costs about its price ratio less: half of Opus, a quarter of Fable.
    const saves = pricey.reduce(
      (s, r) => s + r.actual * (1 - 1 / Math.max(1, ratioOf(r.tier ?? "", "sonnet"))),
      0,
    );
    habits.push({
      text: `${pricey.length} routine tasks ran on Opus or Fable and cost ${usd(sum(pricey))}. Sonnet would likely have done them: switch with /model for routine work.`,
      saves,
      kind: "model",
    });
  }
  const tasks = (n: number, what = "task") => `${n} ${what}${n === 1 ? "" : "s"}`;
  // A task that was moved to a lower effort part-way has had this advice already.
  const eager = week.filter(
    (r) => r.size === "small" && isAbove(r.effort, SMALL_TASK_EFFORT) && !r.effortTo,
  );
  if (eager.length > 0) {
    habits.push({
      text: `${tasks(eager.length, "small task")} ran above ${SMALL_TASK_EFFORT} effort and cost ${usd(sum(eager))}. ${SMALL_TASK_EFFORT.charAt(0).toUpperCase()}${SMALL_TASK_EFFORT.slice(1)} effort is usually enough for a small task.`,
      saves: sum(eager) * 0.3,
      kind: "effort",
    });
  }
  const beyond = week.filter(
    (r) => r.size !== "small" && isAbove(r.effort, ENOUGH_EFFORT) && !r.effortTo,
  );
  if (beyond.length > 0) {
    // No figure: how much less it would have cost at a lower effort is not known.
    habits.push({
      text: `${tasks(beyond.length)} ran above ${ENOUGH_EFFORT} effort and cost ${usd(sum(beyond))}. Above ${ENOUGH_EFFORT}, more effort seldom changes the result and always costs more.`,
      saves: 0,
      kind: "effort",
    });
  }
  const shared = week.filter((r) => r.subShare !== undefined);
  const bySubagents = shared.reduce((s, r) => s + r.actual * (r.subShare ?? 0), 0);
  if (sum(shared) > 0 && bySubagents >= sum(shared) * SUBAGENT_SHARE) {
    habits.push({
      text: `Subagents were about ${Math.round((bySubagents / sum(shared)) * 100)}% of the ${usd(sum(shared))} that tasks with a breakdown cost. Each one starts with nothing cached, so give them narrow jobs and do small look-ups in the main chat.`,
      saves: 0,
    });
  }
  const vague = week.filter((r) => r.isVague);
  if (vague.length > 0) {
    habits.push({
      text: `${vague.length} prompts were vague about the goal or where to look, and cost ${usd(sum(vague))}. Naming the files and what "done" means cuts exploration.`,
      saves: sum(vague) * 0.2,
      kind: "vague",
    });
  }
  const paused = week.filter((r) => r.isStopped && (r.stoppedBy ?? "task") === "task").length;
  if (paused >= 3)
    habits.push({
      text: `${paused} tasks were stopped at their limit. If the limit is too low for your work, raise it with /spend set task.`,
      saves: 0,
    });

  return {
    total: round2(total),
    tasks: week.length,
    byKind: kinds
      .map((kind) => ({ kind, usd: round2(sum(week.filter((r) => r.kind === kind))) }))
      .sort((a, b) => b.usd - a.usd),
    byProject: week.some((r) => r.project)
      ? [...new Set(week.map((r) => projectName(r.project)))]
          .map((project) => ({
            project,
            usd: round2(sum(week.filter((r) => projectName(r.project) === project))),
          }))
          .sort((a, b) => b.usd - a.usd)
      : [],
    byModel: week.some((r) => r.tier)
      ? split(modelOf).map(({ name, usd: cost }) => ({ model: name, usd: cost }))
      : [],
    byEffort: week.some((r) => r.effort)
      ? split(effortOf).map(({ name, usd: cost }) => ({
          effort: name,
          usd: cost,
        }))
      : [],
    // A branch means something only inside its own repository, so this is for the
    // project the session is in and no other.
    byBranch: here.some((r) => r.branch)
      ? [...new Set(here.map((r) => r.branch ?? NO_BRANCH))]
          .map((branch) => ({
            branch,
            usd: round2(sum(here.filter((r) => (r.branch ?? NO_BRANCH) === branch))),
          }))
          .sort((a, b) => b.usd - a.usd)
      : [],
    project: project ? projectName(project) : null,
    top: [...week]
      .sort((a, b) => b.actual - a.actual)
      .slice(0, 3)
      .map((r) => ({
        text: r.text,
        usd: round2(r.actual),
        ...(r.project ? { project: projectName(r.project) } : {}),
      })),
    habits: habits
      // What the profile puts first, in its order, then by what each would save.
      .sort((a, b) => rank(a.kind) - rank(b.kind) || b.saves - a.saves)
      .slice(0, 3)
      .map((h) => ({ text: h.text, saves: round2(h.saves) })),
    ...(drain ? { drain } : {}),
  };
}
