import { expect, test } from "claude-code/testing";

import { PROFILES } from "./guidance";
import { dayBefore, drainOf, windowRateOf } from "./history";

const PANE = {
  plugin: "cost-guard",
  component: "Pane",
  requestId: "cost-guard",
  props: {
    title: "Cost Guard",
    isFocused: false,
    bodyColumns: 60,
    placement: "dock",
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const;

// A /spend run as a test types it: the engine fills in where it came from.
const spend = (args: string) => ({ command: "spend", args }) as never;

const BAND = {
  plugin: "cost-guard",
  component: "AbovePrompt",
  requestId: "band",
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: true,
    maxRows: 5,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 5 },
    view: {},
  },
} as const;

/** Stands in for the engine: a cost that tests move, a store, and an answer to each question. */
function world(on: any, answers: string[] = []) {
  const w = {
    stepUsd: 1.2,
    usage: null as unknown,
    usd: 0,
    modelCalls: 0,
    models: [] as string[],
    efforts: [] as unknown[],
    options: [] as string[][],
    asked: [] as string[],
    store: {} as Record<string, unknown>,
    toasts: [] as string[],
    opened: [] as any[],
    notes: [] as string[],
    rateLimits: [] as unknown[],
    /** What Claude Code says of the main chat's prompt cache; null where it says nothing. */
    promptCache: null as null | object,
    /** The surfaces the session draws on: none in a run with no screen, where nobody can be asked. */
    surfaces: ["terminal"] as string[],
    /** The surfaces cannot be read. */
    failSurfaces: false,
    root: "/Users/me/work/billing",
    /** The repository the session's folder belongs to, where it is in one: its main folder. */
    repo: null as null | string,
    /** The time, which a test can move. */
    now: 1_764_000_000_000,
    /** The pane cannot be opened. */
    failOpen: false,
    /** The pane opens and no surface draws it, as in a session with no screen. */
    isUnplaced: false,
    /** A store key that cannot be written. */
    failSet: null as null | string,
    /** A store key that cannot be read. */
    failGet: null as null | string,
    /** Every store key read, in order. */
    reads: [] as string[],
    /** The session's cost cannot be read. */
    failUsage: false,
    /** What another session does just before a write of this one's lands. */
    beforeSet: null as null | ((key: string) => void),
    /** Timers the mod has set, each with the time it falls due. */
    timers: [] as { at: number; fire: () => void }[],
    /** Moves the clock on, and lets every timer that has fallen due fire. */
    async pass(ms: number) {
      w.now += ms;
      const due = w.timers.filter((t) => t.at <= w.now);
      w.timers = w.timers.filter((t) => t.at > w.now);
      for (const t of due) t.fire();
      await settle();
    },
    /** Nobody is there: a question is left open, and no answer ever comes. */
    isAway: false,
    /** While set, a model request does not come back until this settles. */
    hold: null as null | Promise<void>,
    /** How many times each store key has been written, as the engine's versions count. */
    versions: {} as Record<string, number>,
    /** What another session does, once, just after this one has read a store key with its version. */
    afterVersionedGet: null as null | (() => void),
    /** Writes a store key as another session would. */
    put(key: string, value: unknown) {
      w.versions[key] = versionOf(key) + 1;
      w.store[key] = value;
    },
    /** Something that happens while a question is open, before it is answered. */
    whileAsked: null as null | (() => Promise<void>),
    /** A prompt the mod sends is refused. */
    dropSubmit: false,
    /** Every prompt the mod has sent. */
    submitted: [] as { text: string; wait?: boolean }[],
  };
  // A key a test set directly stands at version 1; one never set, at 0.
  const versionOf = (key: string): number =>
    w.versions[key] ?? (w.store[key] === undefined ? 0 : 1);
  on("command.register", () => ({ value: { command: "spend" } }));
  on("ui.open", (_: unknown, e: any) => {
    if (w.failOpen) throw new Error("the pane cannot be opened");
    w.opened.push(e);
    return { value: { isPlaced: !w.isUnplaced } };
  });
  on("ui.status", () => ({ value: undefined }));
  on("ui.notify", (_: unknown, e: any) => {
    w.notes.push(String(e.text ?? ""));
    return { value: { isShown: true } as never };
  });
  on("session.root", () => ({ value: w.root }));
  on("session.repo", () => ({
    value: w.repo ? { root: w.repo, remote: null, internal: false, name: null } : null,
  }));
  on("ui.toast", (_: unknown, e: any) => {
    w.toasts.push(String(e.text ?? ""));
    return { value: undefined };
  });
  on("tool.call", (_: unknown, e: any) => {
    if (e.tool !== "AskUserQuestion") return { result: {} };
    const question = String(e.questions?.[0]?.question ?? "");
    w.asked.push(question);
    w.options.push((e.questions?.[0]?.options ?? []).map((o: any) => String(o.label)));
    const answer = () => {
      const a = answers.shift();
      if (a === undefined) return { deny: "dismissed" };
      return { result: { questions: e.questions, answers: { [question]: a } } };
    };
    if (w.isAway) return new Promise<never>(() => {});
    return w.whileAsked ? w.whileAsked().then(answer) : answer();
  });
  on("clock.now", () => ({ value: w.now }));
  on(
    "clock.after",
    (_: unknown, e: any) =>
      new Promise<{ value: undefined }>((resolve) => {
        w.timers.push({ at: w.now + Number(e.ms), fire: () => resolve({ value: undefined }) });
      }),
  );
  on("session.id", () => ({ value: "s1" }));
  on("session.surfaces", () => {
    if (w.failSurfaces) throw new Error("the surfaces cannot be read");
    return { value: w.surfaces as never };
  });
  on("session.usage", () => {
    if (w.failUsage) throw new Error("the session's cost cannot be read");
    return usageNow();
  });
  const usageNow = () => ({
    value: {
      startedAt: 0,
      context: { window: 1 },
      rateLimits: w.rateLimits as never,
      cost: { usd: w.usd },
      ...(w.promptCache ? { promptCache: w.promptCache as never } : {}),
    },
  });
  on("store.get", (_: unknown, e: any) => {
    w.reads.push(String(e.key));
    if (e.key === w.failGet) throw new Error("the store cannot be read");
    if (!e.isVersioned) return { value: w.store[e.key] };
    const read = { value: w.store[e.key], version: versionOf(e.key) };
    const then = w.afterVersionedGet;
    w.afterVersionedGet = null;
    then?.();
    return read;
  });
  on("store.set", (_: unknown, e: any) => {
    if (e.key === w.failSet) throw new Error("the store cannot be written");
    w.beforeSet?.(e.key);
    const at = versionOf(e.key);
    if (e.ifVersion !== undefined && e.ifVersion !== at)
      return { value: { isSet: false, version: at } };
    w.versions[e.key] = at + 1;
    w.store[e.key] = e.value;
    return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: at + 1 } };
  });
  on("store.delete", (_: unknown, e: any) => {
    delete w.store[e.key];
    return { value: undefined };
  });
  on("prompt.submit", (_: unknown, e: any) => {
    w.submitted.push({ text: String(e.text), wait: e.wait });
    return w.dropSubmit ? { drop: "refused" } : { text: e.text };
  });
  on("turn.start", (_: unknown, e: any) => ({ turnId: e.turnId }));
  on("turn.complete", (_: unknown, e: any) => ({ text: e.answer }));
  on("turn.step", async function* (_: unknown, e: any) {
    w.modelCalls += 1;
    w.models.push(e.model);
    w.efforts.push(e.effort);
    if (w.hold) await w.hold;
    w.usd += w.stepUsd; // each model request costs $1.20 unless a test says otherwise
    return {
      turnId: e.turnId,
      index: e.index,
      answer: "ok",
      toolUses: [],
      stopReason: "tool_use" as const,
      usage: w.usage,
    };
  });
  return w;
}

async function step($: any, index: number, turnId = "t1"): Promise<string> {
  let text = "";
  for await (const c of $.turn.step({ turnId, index, model: "opus", messageCount: 1 })) {
    if (c.kind === "text") text += c.text;
  }
  return text;
}

test("/spend <task> shows an estimate with start buttons", async ($, on) => {
  world(on);
  const out = await $.command.run(spend("$3 fix the failing login test"));
  expect(out.text).toContain("Estimate for this debug task");
  for (const surface of ["terminal", "desktop"] as const) {
    const ui = await $.ui.mount({ ...PANE, surface });
    expect((await ui.find({ type: "Text", text: /Likely about/ }))?.text).toContain("$");
    expect(await ui.find({ type: "Button", key: "limit" })).toBeTruthy();
    await ui.unmount();
  }
});

test("every prompt is tracked with the default $5 limit, and the pause asks first", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // $1.20 a request: after 4 requests $4.80 is spent, so the 5th would pass $5.
  for (let i = 0; i < 4; i += 1) expect(await step($, i)).toBe("");
  const fifth = await step($, 4);
  expect(w.modelCalls).toBe(4);
  expect(w.asked.length).toBe(1);
  expect(w.asked[0]).toContain("$5.00 limit");
  expect(fifth).toContain("Cost Guard paused this task");
  // Stopped stays stopped, with no second question.
  expect(await step($, 5)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(1);
});

test('"Add $1" lets the task continue in place', async ($, on) => {
  const w = world(on, ["Add $1"]);
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  await step($, 0);
  await step($, 1); // $2.40 of $3: the next would pass it
  expect(await step($, 2)).toBe(""); // asked, $1 added, request sent
  expect(w.asked.length).toBe(1);
  expect(w.modelCalls).toBe(3);
  await ui.unmount();
});

test('"Finish on Sonnet" hands the rest of the task to Sonnet', async ($, on) => {
  const w = world(on, ["Finish on Sonnet (+$1.50)"]);
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  await step($, 0);
  await step($, 1);
  await step($, 2);
  expect(w.models).toEqual(["opus", "opus", "sonnet"]);
  await ui.unmount();
});

test("a daily budget pauses and asks, and the band shows the task", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 2, taskLimit: null, alertUsd: 1 };
  await $.turn.start({ turnId: "t1", text: "research the market" });
  await step($, 0); // today $1.20
  // Another request like that one would make $2.40, over $2: paused before it is sent.
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("daily budget");
  expect(w.modelCalls).toBe(1);

  const ui = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /\$1\.20/ })).toBeTruthy();
  await ui.unmount();
});

test("finishing a task logs it and counts it into today", async ($, on) => {
  const w = world(on);
  let written = "";
  on("fs.exists", () => ({ value: false }));
  on("fs.write", (_: unknown, e: any) => {
    written = String(e.text ?? e.content ?? "");
    return { value: undefined };
  });
  on("env.get", () => ({ value: "C:\\Users\\me" }));
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  await $.turn.complete({
    turnId: "t1",
    answer: "done",
    durationMs: 5,
    isAborted: false,
    reason: "answer",
  });
  expect(written).toContain('"actual":1.2');
  expect((w.store.spend as any).days["2025-11-24"]).toBe(1.2);
});

test("/spend opens the home pane with budgets, and the dashboard draws", async ($, on) => {
  const w = world(on);
  on("fs.exists", () => ({ value: false }));
  on("env.get", () => ({ value: "C:\\Users\\me" }));
  w.store.config = { dailyBudget: 25, period: { kind: "week", usd: 100 }, emoji: true };
  w.store.spend = { days: { "2025-11-24": 6.1, "2025-11-23": 3 }, sess: { s1: 0 } };
  await $.command.run(spend(""));
  for (const surface of ["terminal", "desktop"] as const) {
    const ui = await $.ui.mount({ ...PANE, surface });
    expect(await ui.find({ type: "Text", text: /Today \$6\.10/ })).toBeTruthy();
    expect(await ui.find({ type: "Text", text: /This week/ })).toBeTruthy();
    await ui.unmount();
  }
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /Daily cost/ })).toBeTruthy();
  await ui.unmount();
});

const USAGE = {
  input_tokens: 1,
  output_tokens: 1,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
};
const settle = async () => {
  for (let i = 0; i < 200; i += 1) await Promise.resolve();
};

test("the small model sizes a task, for /spend and for tracked prompts", async ($, on) => {
  world(on);
  on("model.complete", () => ({ value: { isAnswered: true, text: "code large", usage: USAGE } }));
  // Starter figure for a code task is $1.20; large is 2.4 times that.
  const out = await $.command.run(spend("rework the billing module end to end"));
  expect(out.text).toContain("code task");
  expect(out.text).toContain("$2.88");

  await $.turn.start({ turnId: "t9", text: "please look into why the nightly job is slow" });
  await settle();
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /large code task/ })).toBeTruthy();
  await ui.unmount();
});

test("a far-off estimate asks one tap, the answer teaches, and the scorecard shows", async ($, on) => {
  const w = world(on);
  let ledger = "";
  on("fs.exists", () => ({ value: ledger !== "" }));
  on("fs.read", () => ({ value: ledger }));
  on("fs.stat", () => ({
    value: { kind: "file" as const, size: ledger.length, mtimeMs: 0, isLink: false },
  }));
  on("fs.write", (_: unknown, e: any) => {
    ledger = String(e.text ?? e.content ?? "");
    return { value: undefined };
  });
  on("env.get", () => ({ value: "C:\\Users\\me" }));
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" }); // debug: likely $0.90, 80% under $2.80
  for (let i = 0; i < 5; i += 1) await step($, i); // costs $6.00
  await $.turn.complete({
    turnId: "t1",
    answer: "done",
    durationMs: 5,
    isAborted: false,
    reason: "answer",
  });

  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /Last task cost \$6\.00/ })).toBeTruthy();
  await band.press({ key: "fb-off" });
  await band.unmount();
  // "Estimate was off": the task now counts three times.
  expect((w.store.samples as any).filter((s: any) => s.usd === 6).length).toBe(3);
  expect((w.store.calib as any).ratios.length).toBe(1);

  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /Estimate accuracy/ })).toBeTruthy();
  await ui.unmount();
});

test("a routine, vague /spend task offers Sonnet and a tighter prompt", async ($, on) => {
  const w = world(on);
  on("model.complete", (_: unknown, e: any) => ({
    value: String(e.system ?? "").includes("tighten")
      ? {
          isAnswered: true,
          text: "Write a half-page note in docs/notes.md summarising [topic]; done when it lists three key points.",
          usage: USAGE,
        }
      : { isAnswered: true, text: "docs small vague", usage: USAGE },
  }));
  // A first turn shows that the chat runs on Opus.
  await $.turn.start({ turnId: "t0", text: "hello there, how are you" });
  await step($, 0, "t0");
  await $.turn.complete({
    turnId: "t0",
    answer: "hi",
    durationMs: 5,
    isAborted: false,
    reason: "answer",
  });

  await $.command.run(spend("write something about the thing"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /Sonnet would cost about/ })).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /docs\/notes\.md/ })).toBeTruthy();
  expect(await ui.find({ type: "Button", key: "rw-use" })).toBeTruthy();
  await ui.press({ key: "alt" });
  await ui.unmount();

  await $.turn.start({ turnId: "t1", text: "write something about the thing" });
  await step($, 0);
  expect(w.models.at(-1)).toBe("sonnet");
  expect((w.store.tips as any).model.yes).toBe(1);
});

test("a task that mostly re-reads a long chat gets a /compact tip, and the week digest names the habit", async ($, on) => {
  const w = world(on);
  let ledger = "";
  on("fs.exists", () => ({ value: ledger !== "" }));
  on("fs.read", () => ({ value: ledger }));
  on("fs.stat", () => ({
    value: { kind: "file" as const, size: ledger.length, mtimeMs: 0, isLink: false },
  }));
  on("fs.write", (_: unknown, e: any) => {
    ledger = String(e.text ?? e.content ?? "");
    return { value: undefined };
  });
  on("env.get", () => ({ value: "C:\\Users\\me" }));
  w.store.config = { taskLimit: null, alertUsd: 0.05 };
  w.stepUsd = 0.05;
  // 200k tokens read from the cache at Opus 5.5's $0.20 a million: $0.04 of a $0.05 request.
  w.usage = {
    input_tokens: 1000,
    output_tokens: 100,
    cache_read_input_tokens: 200_000,
    cache_creation_input_tokens: 0,
    model: "claude-opus-5-5",
  };
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  await $.turn.complete({
    turnId: "t1",
    answer: "done",
    durationMs: 5,
    isAborted: false,
    reason: "answer",
  });
  expect(ledger).toContain('"reread":0.04');

  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /re-reading 201k tokens/ })).toBeTruthy();
  await band.press({ key: "tip-no" });
  await band.unmount();

  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /This week/ })).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /re-reading long chat history/ })).toBeTruthy();
  await ui.unmount();
});

test("/spend set changes one setting", async ($, on) => {
  const w = world(on);
  const out = await $.command.run(spend("set daily 25"));
  expect(out.text).toContain("daily $25.00");
  expect((w.store.config as any).dailyBudget).toBe(25);
});

test("subagents asking for Opus run on Sonnet", async ($, on) => {
  let model: string | undefined;
  on("agent.spawn", (_, e) => {
    model = e.model;
    return { model: e.model ?? "x", agentId: "a1" };
  });
  await $.agent.spawn({
    prompt: "look around",
    description: "look",
    subagentType: "general-purpose",
    model: "opus",
  } as never);
  expect(model).toBe("sonnet");
});

// ---------------------------------------------------------------- 0.4.1: figures and learning

const NOW = 1_764_000_000_000;
const finish = ($: any, turnId = "t1", isAborted = false) =>
  $.turn.complete({
    turnId,
    answer: "done",
    durationMs: 5,
    isAborted,
    reason: isAborted ? "aborted" : "answer",
  } as never);

/** Lets work the hooks started without waiting (sizing, a scan of past chats) run to its end. */
async function until(isDone: () => boolean): Promise<void> {
  for (let i = 0; i < 50 && !isDone(); i += 1) await settle();
  await settle();
}

/** A ledger kept in memory, and a home folder. */
function disk(on: any) {
  // `name` is the month's file the ledger was last written as.
  const d = { ledger: "", name: "" };
  // The one file kept is the ledger for the month. Nothing else is there to be read.
  const isLedger = (e: any) => /\/ledger-\d{4}-\d\d\.jsonl$/.test(String(e.path));
  on("fs.exists", (_: unknown, e: any) => ({ value: isLedger(e) && d.ledger !== "" }));
  on("fs.read", (_: unknown, e: any) => ({ value: isLedger(e) ? d.ledger : "" }));
  on("fs.stat", () => ({
    value: { kind: "file" as const, size: d.ledger.length, mtimeMs: 0, isLink: false },
  }));
  on("fs.list", () => ({
    value: d.name
      ? [{ kind: "file" as const, name: d.name, size: d.ledger.length, mtimeMs: 0, isLink: false }]
      : [],
  }));
  on("fs.write", (_: unknown, e: any) => {
    if (!isLedger(e)) return { value: undefined };
    d.ledger = String(e.text ?? e.content ?? "");
    d.name = String(e.path).slice(String(e.path).lastIndexOf("/") + 1);
    return { value: undefined };
  });
  on("env.get", () => ({ value: "/Users/me" }));
  return d;
}

/** One model request made by a subagent while the main task is running. */
async function subStep($: any, model: string, effort?: string): Promise<void> {
  const e = { turnId: "sub1", index: 0, model, effort, messageCount: 1, agentId: "a1" };
  for await (const c of $.turn.step(e as never)) void c;
}

test("a hand-off to Sonnet stays in the main chat, and the next pause offers Add $5", async ($, on) => {
  const w = world(on, ["Finish on Sonnet (+$1.50)", "Add $5", "Add $5"]);
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  await step($, 0);
  await step($, 1);
  await step($, 2); // handed to Sonnet: limit $4.50, spent $3.60
  await subStep($, "haiku"); // 3.60 + 1.20 passes 4.50: asks, $5 added
  expect(w.models).toEqual(["opus", "opus", "sonnet", "haiku"]);
  // The task is on a cheap model now, so "Finish on Sonnet" is not offered again.
  expect(w.options[1]).toEqual(["Add $1", "Wrap up", "Add $5", "Stop the task"]);
  await ui.unmount();
});

test("an accepted effort tip leaves a subagent's effort alone", async ($, on) => {
  const w = world(on);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "code small clear", usage: USAGE },
  }));
  w.store.config = { alertUsd: 0.01 };
  w.stepUsd = 0.1;
  // A first turn shows that the chat runs on Sonnet at max effort.
  const first = { turnId: "t0", index: 0, model: "sonnet", effort: "max", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  let band = await $.ui.mount({ ...BAND, surface: "terminal" });
  for (let i = 0; i < 50 && !(await band.find({ type: "Button", key: "tip-yes" })); i += 1) {
    await band.unmount();
    await settle();
    band = await $.ui.mount({ ...BAND, surface: "terminal" });
  }
  await band.press({ key: "tip-yes" }); // "Use medium effort"
  await band.unmount();
  await subStep($, "sonnet", "low");
  expect(w.efforts.at(-1)).toBe("low");
  const next = { turnId: "t1", index: 0, model: "sonnet", effort: "max", messageCount: 1 };
  for await (const c of $.turn.step(next as never)) void c;
  expect(w.efforts.at(-1)).toBe("medium");
});

test("changing the cost basis mid-session does not count the session twice", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 5; i += 1) await step($, i); // $6.00 at list prices
  expect((w.store.spend as any).days["2025-11-24"]).toBe(6);
  await $.command.run(spend("set discount 50"));
  // What was counted stays as counted; nothing new was spent.
  expect((w.store.spend as any).days["2025-11-24"]).toBe(6);
  await step($, 5); // $1.20 at list prices is $0.60 at half price
  expect((w.store.spend as any).days["2025-11-24"]).toBe(6.6);
  // The running task is restated in the new basis: $7.20 at list is $3.60.
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /^\$3\.60/ })).toBeTruthy();
  await band.unmount();
});

test("session costs stored before 0.4.1 are read as dollars in the cost basis", async ($, on) => {
  const w = world(on);
  // $10 at list prices had been counted as $5 at a 50% discount.
  w.store.config = { basis: "discount", discountPct: 50, taskLimit: null };
  w.store.spend = { days: { "2025-11-24": 5 }, sess: { s1: 5 } };
  w.usd = 10;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $1.20 more at list prices: $0.60
  expect((w.store.spend as any).days["2025-11-24"]).toBe(5.6);
  expect((w.store.spend as any).sess.s1).toBe(11.2);
});

test("/spend learn and /spend forget leave what was learned from tracked tasks", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  await finish($);
  expect((w.store.samples as any).length).toBe(1);
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  expect((w.store.history as any).scannedAt).toBe(NOW);
  expect((w.store.samples as any).length).toBe(1);
  await $.command.run(spend("forget"));
  expect(w.store.history).toBe(undefined);
  expect((w.store.samples as any).length).toBe(1);
});

test("history stored before 0.4.1 is split into tracked and learned samples", async ($, on) => {
  const w = world(on);
  w.store.history = {
    scannedAt: 5,
    files: 1,
    days: {},
    samples: [
      { kind: "code", usd: 1, day: "2025-11-01", tier: "opus" }, // from a past chat
      { kind: "code", usd: 2, day: "2025-11-02", tier: "opus", size: "small" }, // tracked
    ],
  };
  await $.command.run(spend("forget"));
  expect(w.store.history).toBe(undefined);
  expect((w.store.samples as any).map((s: any) => s.usd)).toEqual([2]);
});

test("a task learned from past chats includes what its subagents cost", async ($, on) => {
  const w = world(on);
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join("\n");
  // 100k input tokens on Opus 5.5 at $4 a million: $0.40.
  const main = lines([
    { type: "user", timestamp: at(9000), message: { content: "tidy the parser module" } },
    {
      type: "assistant",
      timestamp: at(8000),
      message: { id: "m1", model: "claude-opus-5-5", usage: { input_tokens: 100_000 } },
    },
  ]);
  // 1M input tokens on Sonnet 5.5 at $2 a million: $2.00.
  const side = lines([
    {
      type: "assistant",
      timestamp: at(7000),
      isSidechain: true,
      message: { id: "m2", model: "claude-sonnet-5-5", usage: { input_tokens: 1_000_000 } },
    },
  ]);
  const entry = (kind: "file" | "dir", name: string, size = 0) => ({
    kind,
    name,
    size,
    mtimeMs: NOW,
    isLink: false,
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.list", (_: unknown, e: any) => {
    const p = String(e.path);
    if (p.endsWith("/projects")) return { value: [entry("dir", "proj")] };
    if (p.endsWith("/projects/proj"))
      return { value: [entry("file", "s1.jsonl", main.length), entry("dir", "s1")] };
    if (p.endsWith("/s1/subagents")) return { value: [entry("file", "a.jsonl", side.length)] };
    return { value: [] };
  });
  on("fs.read", (_: unknown, e: any) => ({
    value: String(e.path).includes("subagents") ? side : main,
  }));
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  const h = w.store.history as any;
  expect(h.samples.length).toBe(1);
  expect(h.samples[0].usd).toBe(2.4);
  expect(h.samples[0].tier).toBe("opus"); // the model of the main chat, not the subagent
  expect(h.days["2025-11-24"]).toBe(2.4);
});

test("four raises that are not enough pause the task", async ($, on) => {
  const w = world(on, ["Add $1", "Add $1", "Add $1", "Add $1"]);
  w.stepUsd = 6;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $6 spent against the $5 default
  // The next request would make $12. Four times $1 brings the limit to $9: still passed.
  expect(await step($, 1)).toContain("Cost Guard paused this task");
  expect(w.asked.length).toBe(4);
  expect(w.modelCalls).toBe(1);
});

test("a stop at the daily budget is recorded as that, not as a task limit", async ($, on) => {
  const w = world(on, ["Stop"]);
  const d = disk(on);
  w.store.config = { dailyBudget: 2, taskLimit: 5, alertUsd: 1 };
  await $.turn.start({ turnId: "t1", text: "research the market" });
  await step($, 0);
  await step($, 1); // today $2.40, over $2
  await step($, 2);
  await finish($);
  expect(d.ledger).toContain('"isStopped":true');
  expect(d.ledger).toContain('"stoppedBy":"day"');
  // No question about the task limit: it was not the limit in the way.
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "fb-low" })).toBeFalsy();
  await band.unmount();
});

test("a turn that was cut short is logged but not learned from", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  await finish($, "t1", true);
  expect(d.ledger).toContain('"actual":1.2');
  expect(d.ledger).toContain('"isAborted":true');
  expect(w.store.samples).toBe(undefined);
  expect(w.store.calib).toBe(undefined);
});

// ---------------------------------------------------------------- 0.5.0: reporting and reach

/** Files kept in memory by path, and a home folder. */
function folder(on: any, start: Record<string, string> = {}) {
  const f = { ...start } as Record<string, string>;
  on("fs.exists", (_: unknown, e: any) => ({ value: f[e.path] !== undefined }));
  on("fs.read", (_: unknown, e: any) => ({ value: f[e.path] ?? "" }));
  on("fs.stat", (_: unknown, e: any) => {
    // A path with files beneath it is a folder. One that is not there at all cannot be looked at.
    const isDir = Object.keys(f).some((p) => p.startsWith(`${e.path}/`));
    if (!isDir && f[e.path] === undefined) throw new Error("no such file");
    return {
      value: {
        kind: isDir ? ("dir" as const) : ("file" as const),
        size: (f[e.path] ?? "").length,
        mtimeMs: 0,
        isLink: false,
      },
    };
  });
  on("fs.write", (_: unknown, e: any) => {
    f[e.path] = String(e.text ?? e.content ?? "");
    return { value: undefined };
  });
  on("fs.list", (_: unknown, e: any) => ({
    value: Object.keys(f)
      .filter((p) => p.slice(0, p.lastIndexOf("/")) === e.path)
      .map((p) => ({
        kind: "file" as const,
        name: p.slice(p.lastIndexOf("/") + 1),
        size: f[p]!.length,
        mtimeMs: 0,
        isLink: false,
      })),
  }));
  on("fs.remove", (_: unknown, e: any) => {
    delete f[e.path];
    return { value: undefined };
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("process.run", () => ({ value: { code: 0, stdout: "", stderr: "" } as never }));
  return f;
}
const DATA = "/Users/me/.claude/cost-guard";
/** Where a task finished on the tests' day is logged: the ledger for November 2025. */
const MONTH = `${DATA}/ledger-2025-11.jsonl`;

test("a task is logged with its project, and the week is shown by project", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  await finish($);
  expect(f[MONTH]).toContain('"project":"/Users/me/work/billing"');
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  // Only the folder's own name is shown.
  expect(await ui.find({ type: "Text", text: /By project: billing \$1\.20/ })).toBeTruthy();
  await ui.unmount();
});

test("the report says how much input came from the cache and what that saved", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.store.config = { taskLimit: null };
  // 200k of 250k input tokens read from the cache: 80%.
  // Read at Opus 5.5's $0.20 a million where uncached input is $4: 0.2 x 3.80 = $0.76 saved.
  // 100k written to the cache at a quarter over $4 a million: 0.1 x 1.00 = $0.10 extra.
  w.usage = {
    input_tokens: 50_000,
    output_tokens: 100,
    cache_read_input_tokens: 200_000,
    cache_creation_input_tokens: 100_000,
    model: "claude-opus-5-5",
  };
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  await finish($);
  expect(f[MONTH]).toContain('"saved":0.76');
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({ type: "Text", text: /57% of input was read from the cache/ }),
  ).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /saved about \$0\.76/ })).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /writing it cost about \$0\.10/ })).toBeTruthy();
  await ui.unmount();
});

test("on a subscription, a plan limit at 80% is said once; at list prices, never", async ($, on) => {
  const w = world(on);
  w.stepUsd = 0.1;
  w.rateLimits = [
    { kind: "five_hour", percentUsed: 85, resetsAt: "2025-11-24T18:00:00.000Z" },
    { kind: "seven_day", percentUsed: 40, resetsAt: "2025-11-28T00:00:00.000Z" },
  ];
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(w.toasts.filter((t) => t.includes("plan limit")).length).toBe(0);
  w.store.config = { basis: "subscription" };
  await step($, 1);
  await step($, 2);
  const said = w.toasts.filter((t) => t.includes("plan limit"));
  expect(said.length).toBe(1);
  expect(said[0]).toContain("5-hour plan limit is 85% used");
});

test("/spend export csv and json write files other tools can read", async ($, on) => {
  const w = world(on);
  const row = (text: string) =>
    JSON.stringify({
      at: "2025-11-24T10:00:00.000Z",
      day: "2025-11-24",
      text,
      kind: "code",
      p50: 1.2,
      p80: 3.5,
      limit: 5,
      actual: 2.4,
      isStopped: false,
    });
  // A prompt that would run as a formula in a spreadsheet, with a comma and quotes.
  const f = folder(on, { [`${DATA}/ledger.jsonl`]: `${row('=HYPERLINK("x"), then tidy')}\n` });
  w.store.spend = { days: { "2025-11-24": 2.4 }, sess: {} };
  const csv = await $.command.run(spend("export csv"));
  expect(csv.text).toContain("tasks.csv");
  const tasks = f[`${DATA}/tasks.csv`] ?? "";
  expect(tasks.split("\n")[0]).toContain("day,project,kind");
  expect(tasks).toContain(`"'=HYPERLINK(""x""), then tidy"`);
  expect(f[`${DATA}/days.csv`]).toContain("2025-11-24,2.4");
  await $.command.run(spend("export json"));
  const out = JSON.parse(f[`${DATA}/export.json`] ?? "{}");
  expect(out.schema).toBe(1);
  expect(out.tasks.length).toBe(1);
  expect(out.days[0]).toEqual({ day: "2025-11-24", usd: 2.4 });
});

// The harness has no session to start, so the call ends in an error after the hook has done its work.
const start = ($: any) => $.session.start({ cwd: "/Users/me/work/billing" }).catch(() => undefined);

test("a prices file corrects a rate, and a bad one is set aside", async ($, on) => {
  const w = world(on);
  // Opus 5.5 at double the built-in rates: the same cache read now saves 0.2 x 7.60 = $1.52.
  const f = folder(on, {
    [`${DATA}/prices.json`]: JSON.stringify({
      models: { "opus-5-5": { input: 8, output: 40, cacheRead: 0.4 } },
    }),
  });
  w.store.config = { taskLimit: null };
  w.usage = {
    input_tokens: 50_000,
    output_tokens: 100,
    cache_read_input_tokens: 200_000,
    cache_creation_input_tokens: 0,
    model: "claude-opus-5-5",
  };
  await start($);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  await finish($);
  expect(f[MONTH]).toContain('"saved":1.52');
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /your own prices file/ })).toBeTruthy();
  await ui.unmount();

  f[`${DATA}/prices.json`] = "{ not json";
  await start($);
  expect(w.toasts.some((t) => t.includes("prices.json could not be read"))).toBe(true);
  await $.turn.start({ turnId: "t2", text: "carry on with the refactor" });
  await step($, 0, "t2");
  await finish($, "t2");
  expect(f[MONTH]).toContain('"saved":0.76'); // built-in rates again
});

test("a model the price table does not know is named in the report", async ($, on) => {
  const w = world(on);
  const ts = new Date(NOW - 5000).toISOString();
  const main = [
    { type: "user", timestamp: ts, message: { content: "tidy the parser module" } },
    {
      type: "assistant",
      timestamp: ts,
      message: { id: "m1", model: "mystery-9", usage: { input_tokens: 100_000 } },
    },
  ]
    .map((r) => JSON.stringify(r))
    .join("\n");
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", (_: unknown, e: any) => {
    const entry = (kind: "file" | "dir", name: string, size = 0) => ({
      kind,
      name,
      size,
      mtimeMs: NOW,
      isLink: false,
    });
    const p = String(e.path);
    if (p.endsWith("/projects")) return { value: [entry("dir", "proj")] };
    if (p.endsWith("/projects/proj")) return { value: [entry("file", "s1.jsonl", main.length)] };
    return { value: [] };
  });
  on("fs.read", () => ({ value: main }));
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  expect((w.store.history as any).unknown).toEqual(["mystery-9"]);
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /mystery-9/ })).toBeTruthy();
  await ui.unmount();
});

test("with notify on, a pause sends a notice outside the terminal; off, it does not", async ($, on) => {
  const w = world(on, ["Add $5", "Add $5"]);
  w.stepUsd = 3;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // 3 + 3 passes the $5 default: asks
  expect(w.asked.length).toBe(1);
  expect(w.notes.length).toBe(0);
  const out = await $.command.run(spend("set notify on"));
  expect(out.text).toContain("Saved");
  await step($, 2);
  await step($, 3); // 9 + 3 passes $10: asks again
  expect(w.asked.length).toBe(2);
  expect(w.notes.length).toBe(1);
  expect(w.notes[0]).toContain("waiting");
  expect(w.notes[0]).toContain("$10.00 limit");
});

// ---------------------------------------------------------------- 0.5.1: a pane you can press

test("the pane asks for the keyboard, and every button in it has a key", async ($, on) => {
  const w = world(on);
  await $.command.run(spend(""));
  // Without focus, nothing in a terminal pane can be pressed.
  expect(w.opened.at(-1).focus).toBe(true);
  expect(w.opened.at(-1).closeOnEscape).toBe(true);
  const home = await $.ui.mount({ ...PANE, surface: "terminal" });
  for (const [key, hotkey] of [
    ["report", "d"],
    ["export", "w"],
    ["close", "c"],
  ]) {
    const b = await home.find({ type: "Button", key });
    expect(b?.props.hotkey).toBe(hotkey);
    expect(b?.text).toContain(`(${hotkey})`); // the terminal shows no key unless the label names it
  }
  await home.unmount();

  await $.command.run(spend("$3 build a small script"));
  const offer = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect((await offer.find({ type: "Button", key: "limit" }))?.props.hotkey).toBe("s");
  expect((await offer.find({ type: "Button", key: "nolimit" }))?.props.hotkey).toBe("n");
  expect((await offer.find({ type: "Button", key: "cancel" }))?.props.hotkey).toBe("c");
  await offer.unmount();
});

// ---------------------------------------------------------------- 0.5.2: estimates and settings

test("an estimate blended from the person's own tasks is not corrected a second time", async ($, on) => {
  const w = world(on);
  // Recent tasks ran at twice their estimates. Starter figures are corrected by that: debug $0.90 x 2.
  w.store.calib = { ratios: [2, 2, 2, 2, 2] };
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $1.80");
  // Ten past tasks at $0.30, none of them debug: the estimate is now half the debug starter
  // figure ($0.90) and half the person's own median ($0.30), which is $0.60 and already theirs.
  w.store.samples = Array.from({ length: 10 }, () => ({
    kind: "research",
    usd: 0.3,
    day: "2025-11-20",
  }));
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $0.60");
});

test('"Task ran away" takes nothing out of what was learned', async ($, on) => {
  const w = world(on, ["Stop the task"]);
  disk(on);
  w.store.config = { taskLimit: 3 };
  // Another code task that happened to cost $2.40 today.
  w.store.samples = [{ kind: "code", usd: 2.4, day: "2025-11-24" }];
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $2.40 of $3: the next would pass it
  await step($, 2); // asked, and stopped
  await finish($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  await band.press({ key: "fb-ran" });
  await band.unmount();
  // A paused task was never a sample, so it has none to take back.
  expect((w.store.samples as any).length).toBe(1);
});

test('"Bigger than usual" takes back that task, not another kind that cost the same', async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" }); // debug: 80% figure $2.80
  for (let i = 0; i < 5; i += 1) await step($, i); // $6.00
  await finish($);
  // Another session finishes a research task at the same cost before the question is answered.
  w.store.samples = [
    ...(w.store.samples as any[]),
    { kind: "research", usd: 6, day: "2025-11-24" },
  ];
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  await band.press({ key: "fb-one" });
  await band.unmount();
  expect((w.store.samples as any).map((s: any) => s.kind)).toEqual(["research"]);
});

test('"Estimate was off" repeats the task as it was learned: size, model and effort', async ($, on) => {
  const w = world(on);
  disk(on);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "debug small clear", usage: USAGE },
  }));
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the failing login test" });
  await settle();
  // A small debug task: 80% figure $2.80 x 0.45 = $1.26. Five requests cost $6.00.
  for (let i = 0; i < 5; i += 1) {
    const e = { turnId: "t1", index: i, model: "opus", effort: "high", messageCount: 1 };
    for await (const c of $.turn.step(e as never)) void c;
  }
  await finish($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  await band.press({ key: "fb-off" });
  await band.unmount();
  const one = {
    kind: "debug",
    usd: 6,
    day: "2025-11-24",
    size: "small",
    tier: "opus",
    effort: "high",
    steps: 5, // the main chat's five requests, kept from 0.6.0
  };
  expect(w.store.samples).toEqual([one, one, one]);
});

test("a task started on Sonnet is learned as a Sonnet task", async ($, on) => {
  const w = world(on);
  disk(on);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "docs small clear", usage: USAGE },
  }));
  // A first request shows that the chat runs on Opus.
  const first = { turnId: "t0", index: 0, model: "opus", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
  await $.command.run(spend("write a short note about the release"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "alt" }); // "Start on Sonnet"
  await ui.unmount();
  await $.turn.start({ turnId: "t1", text: "write a short note about the release" });
  await step($, 0); // the chat asks for Opus; the request goes out on Sonnet
  await finish($);
  expect(w.models.at(-1)).toBe("sonnet");
  expect((w.store.samples as any).at(-1).tier).toBe("sonnet");
});

test("a task that changed model part-way is learned under neither model", async ($, on) => {
  const w = world(on, ["Finish on Sonnet (+$1.50)"]);
  const d = disk(on);
  w.store.config = { taskLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  await step($, 0);
  await step($, 1);
  await step($, 2); // asked at $2.40 of $3: the rest runs on Sonnet
  await finish($);
  expect(w.models).toEqual(["opus", "opus", "sonnet"]);
  // Two requests on Opus and one on Sonnet cost what neither model alone would have.
  const learned = (w.store.samples as any).at(-1);
  expect(learned.usd).toBe(3.6);
  expect(learned.tier).toBe(undefined);
  // The log still says where it started and where it went.
  expect(d.ledger).toContain('"tier":"opus"');
  expect(d.ledger).toContain('"handed":"sonnet"');
});

test("a task that changed effort part-way is learned under neither effort", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "code small clear", usage: USAGE },
  }));
  w.store.config = { alertUsd: 0.01 };
  w.stepUsd = 0.1;
  const main = (index: number) => ({
    turnId: "t1",
    index,
    model: "sonnet",
    effort: "max",
    messageCount: 1,
  });
  // A first request shows that the chat runs on Sonnet at max effort.
  const first = { turnId: "t0", index: 0, model: "sonnet", effort: "max", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  for await (const c of $.turn.step(main(0) as never)) void c; // sent at max effort
  let band = await $.ui.mount({ ...BAND, surface: "terminal" });
  for (let i = 0; i < 50 && !(await band.find({ type: "Button", key: "tip-yes" })); i += 1) {
    await band.unmount();
    await settle();
    band = await $.ui.mount({ ...BAND, surface: "terminal" });
  }
  await band.press({ key: "tip-yes" }); // "Use medium effort"
  await band.unmount();
  for await (const c of $.turn.step(main(1) as never)) void c; // sent at medium effort
  await finish($);
  expect(w.efforts).toEqual(["max", "max", "medium"]);
  expect((w.store.samples as any).at(-1).effort).toBe(undefined);
  // The log says where it started and where it went, as it does for a change of model.
  expect(d.ledger).toContain('"effort":"max"');
  expect(d.ledger).toContain('"effortTo":"medium"');
});

test("turning off the longer budget that is not set leaves the other alone", async ($, on) => {
  const w = world(on);
  await $.command.run(spend("set monthly 400"));
  const out = await $.command.run(spend("set weekly off"));
  expect(out.text).toContain("No weekly budget is set");
  expect((w.store.config as any).monthly).toBe(400);
  await $.command.run(spend("set monthly off"));
  expect((w.store.config as any).monthly).toBe(null);
});

test("an on/off setting takes only on or off", async ($, on) => {
  const w = world(on);
  await $.command.run(spend("set emoji on"));
  const out = await $.command.run(spend("set emoji banana"));
  expect(out.text).toContain("on or off");
  expect((w.store.config as any).emoji).toBe(true);
  await $.command.run(spend("set emoji off"));
  expect((w.store.config as any).emoji).toBe(false);
});

test("the welcome says how cost is counted and whether there is a task limit", async ($, on) => {
  const w = world(on);
  folder(on);
  w.store.config = { basis: "subscription", taskLimit: null };
  await start($);
  const hello = w.toasts.find((t) => t.startsWith("Cost Guard is on")) ?? "";
  expect(hello).toContain("subscription");
  expect(hello).toContain("no task limit");
});

// ---------------------------------------------------------------- 0.6.0: limits that follow the estimate

test("on auto, a small task is paused well before $5", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "docs small clear", usage: USAGE },
  }));
  w.store.config = { autoLimit: true };
  await $.turn.start({ turnId: "t1", text: "write a short note about the release" });
  await settle();
  // A small docs task: 80% figure $1.20 x 0.45 = $0.54. Twice that is $1.08, and the
  // next 50 cents up is $1.50.
  expect(await step($, 0)).toBe("");
  expect(await step($, 1)).toContain("Cost Guard paused"); // $1.20 spent: another would pass $1.50
  expect(w.asked[0]).toContain("$1.50 limit");
  expect(w.modelCalls).toBe(1);
});

test("on auto, a large task is given room past $5", async ($, on) => {
  const w = world(on);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "code large clear", usage: USAGE },
  }));
  w.store.config = { autoLimit: true };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  await settle();
  // A large code task: 80% figure $3.50 x 2.4 = $8.40. Twice that is $16.80: a $17.00 limit.
  for (let i = 0; i < 6; i += 1) expect(await step($, i)).toBe(""); // $7.20 and no question
  expect(w.asked.length).toBe(0);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$17\.00/ })).toBeTruthy();
  await band.unmount();
});

test("on auto, a limit the person raised stands when the task is sized later", async ($, on) => {
  const w = world(on, ["7"]);
  // The small model's reply is held back until the test lets it go.
  let reply: (v: any) => void = () => undefined;
  on(
    "model.complete",
    () =>
      new Promise<any>((resolve) => {
        reply = resolve;
      }),
  );
  w.store.config = { autoLimit: true };
  w.stepUsd = 3;
  // Unsized, a code task's 80% figure is $3.50: a $7.00 limit.
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $6.00 spent
  await step($, 2); // another $3.00 would pass $7.00: asked, and $7.00 added to make $14.00
  expect(w.asked[0]).toContain("$7.00 limit");
  // The small model now says the task is small, which alone would mean a $3.50 limit.
  reply({ value: { isAnswered: true, text: "code small clear", usage: USAGE } });
  await settle();
  await $.command.run(spend(""));
  const pane = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await pane.find({ type: "Text", text: /small code task/ })).toBeTruthy(); // the reading landed
  await pane.unmount();
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$14\.00/ })).toBeTruthy();
  await band.unmount();
});

test("on auto, an answer at a pause applies to the limit the question showed", async ($, on) => {
  const w = world(on, ["7"]);
  let reply: (v: any) => void = () => undefined;
  on(
    "model.complete",
    () =>
      new Promise<any>((resolve) => {
        reply = resolve;
      }),
  );
  w.store.config = { autoLimit: true };
  w.stepUsd = 3;
  // While the question is open, the small model says the task is large, which alone
  // would mean a $17.00 limit.
  let isSizedWhileAsked = false;
  w.whileAsked = async () => {
    reply({ value: { isAnswered: true, text: "code large clear", usage: USAGE } });
    for (let i = 0; i < 50 && !isSizedWhileAsked; i += 1) {
      await settle();
      await $.command.run(spend(""));
      const pane = await $.ui.mount({ ...PANE, surface: "terminal" });
      isSizedWhileAsked = Boolean(await pane.find({ type: "Text", text: /large code task/ }));
      await pane.unmount();
    }
  };
  await $.turn.start({ turnId: "t1", text: "add a small helper" }); // unsized: a $7.00 limit
  await step($, 0);
  await step($, 1); // $6.00 spent
  await step($, 2); // asked about the $7.00 limit, and doubled
  expect(w.asked[0]).toContain("$7.00 limit");
  expect(isSizedWhileAsked).toBe(true); // the reading landed before the answer
  // Twice the $7.00 that was shown, not twice a $17.00 nobody saw.
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$14\.00/ })).toBeTruthy();
  await band.unmount();
});

test("a fixed limit is not replaced when another session turns auto on during sizing", async ($, on) => {
  const w = world(on);
  let reply: (v: any) => void = () => undefined;
  on(
    "model.complete",
    () =>
      new Promise<any>((resolve) => {
        reply = resolve;
      }),
  );
  // A fixed $7.00 limit, which is also what auto would give an unsized code task.
  w.store.config = { taskLimit: 7 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  w.store.config = { taskLimit: 7, autoLimit: true }; // changed from another session
  reply({ value: { isAnswered: true, text: "code large clear", usage: USAGE } });
  await settle();
  await step($, 0);
  // The task started under the fixed limit and keeps it.
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$7\.00/ })).toBeTruthy();
  await band.unmount();
});

test("/spend set task auto turns automatic limits on, and an amount turns them off", async ($, on) => {
  const w = world(on);
  const out = await $.command.run(spend("set task auto"));
  expect(out.text).toContain("Task limit auto");
  expect((w.store.config as any).autoLimit).toBe(true);
  const back = await $.command.run(spend("set task 8"));
  expect(back.text).toContain("Task limit $8.00");
  expect((w.store.config as any).autoLimit).toBe(false);
  expect((w.store.config as any).taskLimit).toBe(8);
});

test("on auto, raising limits does not suggest a higher fixed limit", async ($, on) => {
  const w = world(on, ["Add $1", "Add $1", "Add $1"]);
  w.store.config = { autoLimit: true };
  await $.turn.start({ turnId: "t1", text: "add a small helper" }); // a $7.00 limit, as above
  // $1.20 a request: the 6th would pass $7.00, the 7th $8.00, the 8th $9.00.
  for (let i = 0; i < 8; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(3);
  // There is no one limit to raise: each task's limit comes from its own estimate.
  expect(w.toasts.some((t) => t.includes("Tasks keep reaching"))).toBe(false);
});

// ---------------------------------------------------------------- 0.6.0: a running task's limit

test("/spend limit raises the running task's limit, so it is not paused", async ($, on) => {
  const w = world(on);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // $4.80 of the $5 default
  const out = await $.command.run(spend("limit 10"));
  expect(out.text).toContain("now $10.00");
  expect(await step($, 4)).toBe(""); // would have been asked about $5
  expect(w.asked.length).toBe(0);
  expect(w.modelCalls).toBe(5);
});

test("/spend limit lowers the running task's limit, so it pauses sooner", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $2.40 spent
  await $.command.run(spend("limit $3"));
  expect(await step($, 2)).toContain("Cost Guard paused"); // another $1.20 would pass $3
  expect(w.asked[0]).toContain("$3.00 limit");
});

test("/spend limit off takes the limit away from the running task only", async ($, on) => {
  const w = world(on);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i);
  expect((await $.command.run(spend("limit off"))).text).toContain("no limit");
  for (let i = 4; i < 8; i += 1) expect(await step($, i)).toBe(""); // $9.60 and no question
  expect(w.asked.length).toBe(0);
  expect(w.store.config).toBe(undefined); // the default is as it was
});

test("/spend limit with no task says so, and other words after it are a task to estimate", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("limit 10"))).text).toContain("No task is being watched");
  const out = await $.command.run(spend("limit the retries in the http client"));
  expect(out.text).toContain("Estimate for this");
});

test("a limit set with /spend limit stands when the task is sized later", async ($, on) => {
  const w = world(on);
  let reply: (v: any) => void = () => undefined;
  on(
    "model.complete",
    () =>
      new Promise<any>((resolve) => {
        reply = resolve;
      }),
  );
  w.store.config = { autoLimit: true };
  await $.turn.start({ turnId: "t1", text: "add a small helper" }); // unsized: a $7.00 limit
  await $.command.run(spend("limit 12"));
  // The small model now says the task is large, which alone would mean a $17.00 limit.
  reply({ value: { isAnswered: true, text: "code large clear", usage: USAGE } });
  await settle();
  await $.command.run(spend(""));
  const pane = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await pane.find({ type: "Text", text: /large code task/ })).toBeTruthy(); // the reading landed
  await pane.unmount();
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$12\.00/ })).toBeTruthy();
  await band.unmount();
});

test("raising a running limit by hand counts toward suggesting a higher default", async ($, on) => {
  const w = world(on);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (const amount of ["6", "7", "8"]) await $.command.run(spend(`limit ${amount}`));
  expect(w.toasts.some((t) => t.includes("Tasks keep reaching the $5.00 limit"))).toBe(true);
});

test("/spend set task applies to a tracked task that is running", async ($, on) => {
  const w = world(on);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // $4.80 of the $5 default
  await $.command.run(spend("set task 10"));
  expect(await step($, 4)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("/spend set task leaves a /spend task the limit that was chosen for it", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await ui.unmount();
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  await step($, 0);
  await step($, 1); // $2.40 of $3
  await $.command.run(spend("set task 10"));
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("$3.00 limit");
});

test("/spend limit 0 is refused, and the task keeps its limit", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // $4.80 of the $5 default
  expect((await $.command.run(spend("limit 0"))).text).toContain("above zero");
  // Zero is not "off": the task is still asked about its $5 limit.
  expect(await step($, 4)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("$5.00 limit");
});

test("a default changed in /spend setup reaches a tracked task that is running", async ($, on) => {
  const w = world(on, [
    "API or Enterprise at list prices",
    "$10",
    "No daily budget",
    "No longer budget",
  ]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // $4.80 of the $5 default
  await $.command.run(spend("setup"));
  expect((w.store.config as any).taskLimit).toBe(10);
  expect(await step($, 4)).toBe(""); // would have been asked about $5
  expect(w.modelCalls).toBe(5);
});

// ---------------------------------------------------------------- 0.6.0: the week by model and effort

/** A ledger line for today, with whatever the test says about it. */
const logged = (more: object) =>
  JSON.stringify({
    at: "2025-11-24T10:00:00.000Z",
    day: "2025-11-24",
    text: "tidy the parser",
    kind: "code",
    p50: 1.2,
    p80: 3.5,
    limit: 5,
    isStopped: false,
    ...more,
  });

const WEEK = [
  logged({ actual: 2.4, tier: "opus", effort: "high" }),
  logged({ actual: 1.2, tier: "sonnet", effort: "medium" }),
  // Started on Opus and finished on Sonnet: it belongs to neither.
  logged({ actual: 3.6, tier: "opus", handed: "sonnet", effort: "high" }),
  // Logged before model and effort were recorded.
  logged({ actual: 0.6 }),
].join("\n");

test("the report shows the week by model and by effort", async ($, on) => {
  world(on);
  folder(on, { [`${DATA}/ledger.jsonl`]: `${WEEK}\n` });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({
      type: "Text",
      text: /By model: mixed \$3\.60, opus \$2\.40, sonnet \$1\.20, unknown \$0\.60/,
    }),
  ).toBeTruthy();
  // High effort: $2.40 + $3.60.
  expect(
    await ui.find({
      type: "Text",
      text: /By effort: high \$6\.00, medium \$1\.20, unknown \$0\.60/,
    }),
  ).toBeTruthy();
  await ui.unmount();
});

test("the exported dashboard shows the week by model and by effort", async ($, on) => {
  world(on);
  const f = folder(on, { [`${DATA}/ledger.jsonl`]: `${WEEK}\n` });
  await $.command.run(spend("export"));
  const html = f[`${DATA}/dashboard.html`] ?? "";
  expect(html).toContain("By model: mixed $3.60, opus $2.40, sonnet $1.20, unknown $0.60.");
  expect(html).toContain("By effort: high $6.00, medium $1.20, unknown $0.60.");
});

test("a task that changed effort part-way is counted as mixed in the week by effort", async ($, on) => {
  world(on);
  const rows = [
    logged({ actual: 2.4, tier: "sonnet", effort: "max" }),
    // Started at max and moved to medium: its cost belongs to neither.
    logged({ actual: 0.3, tier: "sonnet", effort: "max", effortTo: "medium" }),
  ].join("\n");
  folder(on, { [`${DATA}/ledger.jsonl`]: `${rows}\n` });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({ type: "Text", text: /By effort: max \$2\.40, mixed \$0\.30/ }),
  ).toBeTruthy();
  await ui.unmount();
});

test("a week of tasks logged without a model shows no split by model", async ($, on) => {
  world(on);
  folder(on, { [`${DATA}/ledger.jsonl`]: `${logged({ actual: 0.6 })}\n` });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /This week/ })).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /By model/ })).toBeFalsy();
  expect(await ui.find({ type: "Text", text: /By effort/ })).toBeFalsy();
  await ui.unmount();
});

test("a task is logged with the session it ran in", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  await finish($);
  expect(f[MONTH]).toContain('"session":"s1"');
  await $.command.run(spend("export json"));
  expect(JSON.parse(f[`${DATA}/export.json`] ?? "{}").tasks[0].session).toBe("s1");
});

// ---------------------------------------------------------------- 0.6.0: last week, said once

// The clock stands at Monday 2025-11-24, so last week ran from 11-17 to 11-23.

test("on a week's first session, last week's cost and its best saving are said once", async ($, on) => {
  const w = world(on);
  w.store.welcomed = true;
  const rows = [
    // Two small tasks on Opus last week. Sonnet costs half as much, so each could have saved $1.20.
    logged({ day: "2025-11-18", actual: 2.4, tier: "opus", size: "small" }),
    logged({ day: "2025-11-20", actual: 2.4, tier: "opus", size: "small" }),
    logged({ day: "2025-11-10", actual: 5 }), // the week before
    logged({ day: "2025-11-24", actual: 9 }), // this week
  ].join("\n");
  folder(on, { [`${DATA}/ledger.jsonl`]: `${rows}\n` });
  await start($);
  const said = () => w.toasts.filter((t) => t.includes("last week"));
  expect(said().length).toBe(1);
  expect(said()[0]).toContain("last week cost $4.80 over 2 tasks");
  // The habit is named in the notice itself: the report covers the last seven days, not last week.
  expect(said()[0]).toContain("2 routine tasks ran on Opus or Fable and cost $4.80");
  expect(said()[0]).toContain("About $2.40 a week.");
  await start($); // a second session in the same week
  expect(said().length).toBe(1);
});

test("with tips off nothing is said about last week, and turning them on says it", async ($, on) => {
  const w = world(on);
  w.store.welcomed = true;
  w.store.config = { tips: false };
  folder(on, {
    [`${DATA}/ledger.jsonl`]: `${logged({ day: "2025-11-20", actual: 2.4 })}\n`,
  });
  await start($);
  expect(w.toasts.some((t) => t.includes("last week"))).toBe(false);
  w.store.config = { tips: true };
  await start($);
  // No habit stood out, so the notice only points to the report.
  expect(w.toasts.filter((t) => t.includes("last week"))).toEqual([
    "Cost Guard: last week cost $2.40 over 1 task. /spend report shows the last seven days.",
  ]);
});

test("a week with nothing spent is not announced", async ($, on) => {
  const w = world(on);
  w.store.welcomed = true;
  folder(on, { [`${DATA}/ledger.jsonl`]: `${logged({ day: "2025-11-24", actual: 9 })}\n` });
  await start($);
  expect(w.toasts.some((t) => t.includes("last week"))).toBe(false);
});

test("if the week cannot be marked as said, nothing is said", async ($, on) => {
  const w = world(on);
  w.store.welcomed = true;
  w.failSet = "digestSaid";
  folder(on, {
    [`${DATA}/ledger.jsonl`]: `${logged({ day: "2025-11-20", actual: 2.4 })}\n`,
  });
  await start($);
  // Said now, it would be said again at every session.
  expect(w.toasts.some((t) => t.includes("last week"))).toBe(false);
});

// ---------------------------------------------------------------- 0.6.0: plan limits, on a subscription

/** The 5-hour plan limit as the session would report it. */
const fiveHour = (percentUsed: number) => [
  { kind: "five_hour", percentUsed, resetsAt: "2025-11-24T18:00:00.000Z" },
];

test("/spend set plan says whether there is a subscription, with its limits, or not", async ($, on) => {
  const w = world(on);
  const basis = () => (w.store.config as any).basis;
  expect((await $.command.run(spend("set plan subscription"))).text).toContain("subscription");
  expect(basis()).toBe("subscription");
  await $.command.run(spend("set plan api"));
  expect(basis()).toBe("list");
  // With a discount on record, API use is counted at list prices less the discount.
  await $.command.run(spend("set discount 20"));
  await $.command.run(spend("set plan subscription"));
  await $.command.run(spend("set plan enterprise"));
  expect(basis()).toBe("discount");
  expect((await $.command.run(spend("set plan banana"))).text).toContain('"subscription" or "api"');
  expect(basis()).toBe("discount");
});

test("on a subscription, a task that has used its share of the 5-hour limit pauses and asks", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  const f = folder(on);
  w.store.config = { basis: "subscription", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.turn.start({ turnId: "t1", text: "add a small helper" }); // the limit stands at 40%
  await step($, 0);
  w.rateLimits = fiveHour(55); // 15 points used by this task
  expect(await step($, 1)).toBe("");
  w.rateLimits = fiveHour(61); // 21 points: past its 20
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("about 21% of your 5-hour plan limit");
  expect(w.asked[0]).toContain("now 61% used");
  expect(w.options[0]).toEqual([
    "Allow another 20%",
    "Wrap up",
    "Finish on Sonnet",
    "Stop the task",
  ]);
  expect(w.modelCalls).toBe(2);
  await finish($);
  expect(f[MONTH]).toContain('"stoppedBy":"plan"');
  await $.command.run(spend("export csv"));
  expect(f[`${DATA}/tasks.csv`]).toContain("paused at plan limit");
});

test('"Allow another 20%" lets the task carry on to twice its share', async ($, on) => {
  const w = world(on, ["Allow another 20%"]);
  w.store.config = { basis: "subscription", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.rateLimits = fiveHour(61);
  expect(await step($, 1)).toBe(""); // asked at 21 points, allowed 40
  w.rateLimits = fiveHour(79); // 39 points
  expect(await step($, 2)).toBe("");
  expect(w.asked.length).toBe(1);
  w.rateLimits = fiveHour(80); // 40 points: asked again, and nobody answers
  expect(await step($, 3)).toContain("Cost Guard paused");
  expect(w.asked[1]).toContain("past the 40% allowed");
});

test('"Finish on Sonnet" at a plan pause hands the rest of the task to Sonnet', async ($, on) => {
  const w = world(on, ["Finish on Sonnet"]);
  w.store.config = { basis: "subscription", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.rateLimits = fiveHour(61);
  await step($, 1);
  expect(w.models).toEqual(["opus", "sonnet"]);
});

test("a task started with /spend is held to its share of the plan limit too", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { basis: "subscription", windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.command.run(spend("build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "nolimit" });
  await ui.unmount();
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  await step($, 0);
  w.rateLimits = fiveHour(60);
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("5-hour plan limit");
});

test("a task counts from the new window when the 5-hour limit resets under it", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { basis: "subscription", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(90);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.rateLimits = fiveHour(3); // the window has reset
  await step($, 1);
  w.rateLimits = fiveHour(22); // 19 points since the reset
  expect(await step($, 2)).toBe("");
  expect(w.asked.length).toBe(0);
  w.rateLimits = fiveHour(30); // 27 points since the reset
  expect(await step($, 3)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("about 27% of your 5-hour plan limit");
});

test("without a subscription, no plan limit pauses a task", async ($, on) => {
  const w = world(on);
  // A share is on record from an earlier subscription. API and Enterprise use has no such limit.
  w.store.config = { basis: "list", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.rateLimits = fiveHour(95);
  expect(await step($, 1)).toBe("");
  expect(w.asked.length).toBe(0);
  await finish($);
  // The same when the plan is changed while a task is running.
  await $.command.run(spend("set plan subscription"));
  w.rateLimits = fiveHour(10);
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  await $.command.run(spend("set plan api"));
  w.rateLimits = fiveHour(60);
  expect(await step($, 1, "t2")).toBe("");
  expect(w.asked.length).toBe(0);
});

test("/spend set window sets a task's share of the 5-hour limit, and says when it does not apply", async ($, on) => {
  const w = world(on);
  const out = await $.command.run(spend("set window 25"));
  expect((w.store.config as any).windowShare).toBe(25);
  expect(out.text).toContain("/spend set plan subscription"); // at API prices it has nothing to act on
  await $.command.run(spend("set plan subscription"));
  const on2 = await $.command.run(spend("set window 30"));
  expect(on2.text).toContain("a task may use 30% of the 5-hour plan limit");
  await $.command.run(spend("set window off"));
  expect((w.store.config as any).windowShare).toBe(null);
});

test("setup asks a subscriber about the 5-hour limit", async ($, on) => {
  const w = world(on, ["Subscription plan", "20%", "$5", "No daily budget", "No longer budget"]);
  const out = await $.command.run(spend("setup"));
  expect(out.text).toContain("Saved");
  // The five about paying and limits, and the one about a profile that ends every setup.
  expect(w.asked.length).toBe(6);
  expect(w.asked[1]).toContain("5-hour usage limit");
  expect((w.store.config as any).basis).toBe("subscription");
  expect((w.store.config as any).windowShare).toBe(20);
  expect((w.store.config as any).taskLimit).toBe(5);
});

test("a reset is noticed even when the new window opens above where the task started", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { basis: "subscription", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(5);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.rateLimits = fiveHour(19);
  expect(await step($, 1)).toBe("");
  w.rateLimits = fiveHour(8); // lower than the last reading: the window has reset
  expect(await step($, 2)).toBe("");
  w.rateLimits = fiveHour(25); // 17 points since the reset, though 20 above the start
  expect(await step($, 3)).toBe("");
  w.rateLimits = fiveHour(28); // 20 points since the reset
  expect(await step($, 4)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("about 20% of your 5-hour plan limit");
});

test("a plan pause offers the share the task started with, whatever the setting is now", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { basis: "subscription", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await $.command.run(spend("set window 80")); // for the next task
  w.rateLimits = fiveHour(61);
  await step($, 1);
  expect(w.options[0]?.[0]).toBe("Allow another 20%");
});

test("a discount dropped in setup does not come back with /spend set plan api", async ($, on) => {
  const w = world(on, [
    "API or Enterprise at list prices",
    "$5",
    "No daily budget",
    "No longer budget",
  ]);
  await $.command.run(spend("set discount 20"));
  await $.command.run(spend("setup"));
  expect((w.store.config as any).basis).toBe("list");
  await $.command.run(spend("set plan subscription"));
  await $.command.run(spend("set plan api"));
  // Counting at 80% again would understate everything spent.
  expect((w.store.config as any).basis).toBe("list");
});

/** One request by the main chat on a given model. */
async function mainStep($: any, index: number, model: string): Promise<void> {
  for await (const c of $.turn.step({ turnId: "t1", index, model, messageCount: 1 } as never))
    void c;
}

test("a subagent on Opus reaching a limit does not offer to move a Haiku chat up to Sonnet", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { taskLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await mainStep($, 0, "haiku");
  await mainStep($, 1, "haiku"); // $2.40 of $3
  await subStep($, "opus"); // the subagent's request is the one that meets the limit
  expect(w.options[0]).toEqual(["Add $1", "Wrap up", "Add $5", "Stop the task"]);
});

test("the same holds at a plan pause", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { basis: "subscription", taskLimit: null, windowShare: 20 };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await mainStep($, 0, "haiku");
  w.rateLimits = fiveHour(61);
  await subStep($, "opus");
  expect(w.options[0]).toEqual(["Allow another 20%", "Wrap up", "Stop the task"]);
});

// ---------------------------------------------------------------- 0.6.0: when a plan limit will be full

// The clock stands at 16:00 UTC. A 5-hour window that resets at 18:00 began at 13:00,
// so three of its five hours have gone.

/** A time as the mod prints one for today: hours and minutes on this computer's clock. */
const clockTime = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
};

test("the pane says when the 5-hour limit will be full at the pace so far", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "subscription" };
  // 80% in three hours is full in 3h45m: 16:45, before the reset at 18:00.
  w.rateLimits = fiveHour(80);
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  const line = (await ui.find({ type: "Text", text: /Plan limits used/ }))?.text ?? "";
  expect(line).toContain(`full about ${clockTime("2025-11-24T16:45:00.000Z")} at this pace`);
  await ui.unmount();
});

test("nothing is said about pace when the limit will last until it resets", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "subscription" };
  // 40% in three hours would take seven and a half: the window resets first.
  w.rateLimits = fiveHour(40);
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  const line = (await ui.find({ type: "Text", text: /Plan limits used/ }))?.text ?? "";
  expect(line).toContain("5-hour 40%");
  expect(line).not.toContain("at this pace");
  await ui.unmount();
});

test("nothing is said about pace in the first tenth of a window", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "subscription" };
  // Ten minutes into a window that resets at 20:50: 30% so far says little about the rest.
  w.rateLimits = [{ kind: "five_hour", percentUsed: 30, resetsAt: "2025-11-24T20:50:00.000Z" }];
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  const line = (await ui.find({ type: "Text", text: /Plan limits used/ }))?.text ?? "";
  expect(line).not.toContain("at this pace");
  await ui.unmount();
});

test("the weekly limit gets a forecast too, and the 80% notice carries it", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "subscription" };
  w.stepUsd = 0.1;
  // Half the week gone and 85% used: full well before the reset on 11-28.
  w.rateLimits = [{ kind: "seven_day", percentUsed: 85, resetsAt: "2025-11-28T04:00:00.000Z" }];
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  const said = w.toasts.find((t) => t.includes("plan limit")) ?? "";
  expect(said).toContain("weekly plan limit is 85% used");
  expect(said).toContain("at this pace");
});

// ---------------------------------------------------------------- 0.6.0: asking before an expensive task starts

const sizedAs = (on: any, text: string) =>
  on("model.complete", () => ({ value: { isAnswered: true, text, usage: USAGE } }));

test("a prompt estimated above the ask-first amount is asked about before its first request", async ($, on) => {
  const w = world(on, ["Start with a $10.50 limit"]);
  sizedAs(on, "code large clear");
  w.store.config = { askAbove: 2 };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  // No waiting here for the small model: the first request does that itself.
  expect(await step($, 0)).toBe("");
  // A large code task: likely $1.20 x 2.4 = $2.88, 80% figure $8.40, suggested limit $10.50.
  expect(w.asked[0]).toContain("large code task");
  expect(w.asked[0]).toContain("about $2.88");
  expect(w.options[0]).toEqual(["Start with a $10.50 limit", "Start with no limit", "Cancel"]);
  expect(w.modelCalls).toBe(1);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$10\.50/ })).toBeTruthy();
  await band.unmount();
  // Asked once: the next request goes without a second question.
  expect(await step($, 1)).toBe("");
  expect(w.asked.length).toBe(1);
});

test("a prompt estimated below the ask-first amount starts as it always did", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs small clear");
  w.store.config = { askAbove: 2 };
  await $.turn.start({ turnId: "t1", text: "write a short note about the release" });
  expect(await step($, 0)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("with ask-first off, nothing is asked however large the task looks", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code large clear");
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  expect(await step($, 0)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("cancelling at the ask-first question spends nothing and is not a task-limit pause", async ($, on) => {
  const w = world(on, ["Cancel"]);
  disk(on);
  sizedAs(on, "code large clear");
  w.store.config = { askAbove: 2 };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  const out = await step($, 0);
  expect(out).toContain("did not start this task");
  expect(w.modelCalls).toBe(0);
  expect(await step($, 1)).toContain("did not start this task"); // it stays cancelled
  await finish($);
  // Nothing to ask about a limit: the task never ran.
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "fb-low" })).toBeFalsy();
  await band.unmount();
});

test('"Start with no limit" at the ask-first question lets the task run without one', async ($, on) => {
  const w = world(on, ["Start with no limit"]);
  sizedAs(on, "code large clear");
  w.store.config = { askAbove: 2 };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  for (let i = 0; i < 8; i += 1) expect(await step($, i)).toBe(""); // $9.60 and no pause
  expect(w.asked.length).toBe(1);
});

test("a typed amount at the ask-first question is the task's limit", async ($, on) => {
  const w = world(on, ["8"]);
  sizedAs(on, "code large clear");
  w.store.config = { askAbove: 2 };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  expect(await step($, 0)).toBe("");
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$8\.00/ })).toBeTruthy();
  await band.unmount();
});

test("the ask-first question offers Sonnet for a routine task on Opus", async ($, on) => {
  const w = world(on, ["Start on Sonnet, about $0.20 ($1.50 limit)"]);
  sizedAs(on, "docs medium clear");
  w.store.config = { askAbove: 0.3 };
  // A first request shows that the chat runs on Opus.
  const first = { turnId: "t0", index: 0, model: "opus", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await step($, 0);
  // A medium docs task: likely $0.40, 80% figure $1.20, and a quarter over that is a $1.50 limit.
  // Sonnet costs half of Opus: about $0.20.
  expect(w.options[0]).toEqual([
    "Start with a $1.50 limit",
    "Start on Sonnet, about $0.20 ($1.50 limit)",
    "Start with no limit",
    "Cancel",
  ]);
  expect(w.models.at(-1)).toBe("sonnet");
});

test("a task started with /spend is not asked a second time", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code large clear");
  w.store.config = { askAbove: 2 };
  await $.command.run(spend("rework the billing module end to end"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await ui.unmount();
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  expect(await step($, 0)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("/spend set ask sets the amount, and off removes it", async ($, on) => {
  const w = world(on);
  const out = await $.command.run(spend("set ask 10"));
  expect(out.text).toContain("asks first from $10.00");
  expect((w.store.config as any).askAbove).toBe(10);
  await $.command.run(spend("set ask off"));
  expect((w.store.config as any).askAbove).toBe(null);
});

test("the ask-first estimate is for the model the request is on, not the last one used", async ($, on) => {
  const w = world(on, ["Cancel"]);
  sizedAs(on, "code large clear");
  w.store.config = { askAbove: 2 };
  // The last request this chat made was on Sonnet. The person has since moved to Opus.
  const earlier = { turnId: "t0", index: 0, model: "sonnet", messageCount: 1 };
  for await (const c of $.turn.step(earlier as never)) void c;
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  await mainStep($, 0, "opus");
  // On Sonnet this task is likely $1.44, under the $2 asked from. On Opus it is $2.88.
  expect(w.asked.length).toBe(1);
  expect(w.asked[0]).toContain("about $2.88");
});

test("turning ask-first on during a task does not ask whether to start it", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code large clear");
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  await settle();
  await step($, 0); // the task has started, and spent $1.20
  await $.command.run(spend("set ask 2"));
  expect(await step($, 1)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("a typed amount that starts with a point is cents, and a negative one is not an amount", async ($, on) => {
  const w = world(on, [".50", "-5"]);
  sizedAs(on, "code large clear");
  w.store.config = { askAbove: 2 };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  await step($, 0);
  let band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /of \$0\.50/ })).toBeTruthy(); // not $50.00
  await band.unmount();
  await finish($);
  await $.turn.start({ turnId: "t2", text: "rework the billing module end to end" });
  // "-5" is no limit to start with: the task is not started.
  expect(await step($, 0, "t2")).toContain("did not start this task");
  expect((await $.command.run(spend("set ask .50"))).text).toContain("asks first from $0.50");
});

test("a Sonnet offer answered at the ask-first question is not offered again in the band", async ($, on) => {
  const w = world(on, ["Start on Sonnet, about $0.20 ($1.50 limit)"]);
  sizedAs(on, "docs medium clear");
  // Low enough that the band's own Sonnet tip would be raised for this task too.
  w.store.config = { askAbove: 0.3, alertUsd: 0.3 };
  const first = { turnId: "t0", index: 0, model: "opus", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await step($, 0);
  expect(w.models.at(-1)).toBe("sonnet");
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-yes" })).toBeFalsy();
  await band.unmount();
  expect((w.store.tips as any).model).toEqual({ yes: 1, no: 0 });
});

// ---------------------------------------------------------------- 0.6.0: where a task's money went

test("/spend why says where the last task's money went", async ($, on) => {
  const w = world(on);
  folder(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the failing login test" });
  // Two requests by the main chat on Opus 5.5: 100k new input tokens at $4 a million is $0.40 each.
  w.usage = {
    input_tokens: 100_000,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
    model: "claude-opus-5-5",
  };
  await step($, 0);
  await step($, 1);
  // One request by a subagent on Sonnet 5.5: 600k read from the cache at $0.10 a million is
  // $0.06, 400k new at $2 is $0.80, and 20k of output at $10 is $0.20: $1.06.
  w.usage = {
    input_tokens: 400_000,
    output_tokens: 20_000,
    cache_read_input_tokens: 600_000,
    cache_creation_input_tokens: 0,
    model: "claude-sonnet-5-5",
  };
  await subStep($, "sonnet");
  await finish($);
  const out = (await $.command.run(spend("why"))).text;
  expect(out).toContain("fix the failing login test");
  // The total is the session's figure: three requests at $1.20.
  expect(out).toContain("$3.60 over 3 requests");
  // By price, the subagent's request was $1.06 of $1.86: 57%. It was also the costliest request.
  expect(out).toContain("1 by a subagent, about 57% of the cost");
  expect(out).toContain("costliest request was about 57%");
  // Input tokens: 600k from the cache and 600k new, of 1.2M.
  expect(out).toContain("50% read from the cache");
  expect(out).toContain("20k tokens of output");
  // The context figure is the main chat's: 100k tokens, not the subagent's million.
  expect(out).toContain("Largest context in the main chat: 100k tokens");
});

test("/spend why gives no shares when a request did not report its tokens", async ($, on) => {
  const w = world(on);
  folder(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the failing login test" });
  await step($, 0); // the main chat's request reports no usage
  w.usage = {
    input_tokens: 400_000,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
    model: "claude-sonnet-5-5",
  };
  await subStep($, "sonnet");
  await finish($);
  const out = (await $.command.run(spend("why"))).text;
  expect(out).toContain("$2.40 over 2 requests, 1 by a subagent.");
  // Priced from the one request that reported, the subagent would look like all of the cost.
  expect(out).not.toContain("of the cost");
  expect(out).not.toContain("costliest request");
});

test("/spend why with nothing finished says so, and more words after it are a task to estimate", async ($, on) => {
  world(on);
  folder(on);
  expect((await $.command.run(spend("why"))).text).toContain("No finished task");
  const out = await $.command.run(spend("why does the nightly build fail"));
  expect(out.text).toContain("Estimate for this");
});

test("/spend why about a task logged before 0.6.0 gives its cost and says there is no breakdown", async ($, on) => {
  world(on);
  folder(on, { [`${DATA}/ledger.jsonl`]: `${logged({ actual: 2.4, tier: "opus" })}\n` });
  const out = (await $.command.run(spend("why"))).text;
  expect(out).toContain("tidy the parser");
  expect(out).toContain("$2.40");
  expect(out).toContain("no breakdown was recorded");
});

// ---------------------------------------------------------------- 0.6.0: prices for the current models

test("past chats on the current models are priced at their own rates", async ($, on) => {
  const w = world(on);
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  // Each prompt is followed by one reply, so each is a task of its own.
  const turn = (ago: number, model: string, usage: object) => [
    { type: "user", timestamp: at(ago), message: { content: "tidy the parser module" } },
    { type: "assistant", timestamp: at(ago - 100), message: { id: `m${ago}`, model, usage } },
  ];
  const main = [
    // Opus 5.6: 100k input at $4 a million. The older Opus row would say $0.50.
    ...turn(9000, "claude-opus-5-6", { input_tokens: 100_000 }),
    // Sonnet 5.6: 1M read from the cache at $0.10 a million.
    ...turn(8000, "claude-sonnet-5-6", { cache_read_input_tokens: 1_000_000 }),
    // Haiku 5.5, a prompt over 100k tokens: 200k input at the higher $0.50 a million.
    ...turn(7000, "claude-haiku-5-5", { input_tokens: 200_000 }),
    // Haiku 5.5, a prompt under 100k tokens: 50k input at $0.10 a million.
    ...turn(6000, "claude-haiku-5-5", { input_tokens: 50_000 }),
    // Fable 5.1: 1M read from the cache at $0.25 a million, not the $1.00 of the first Fable.
    ...turn(5000, "claude-fable-5-1", { cache_read_input_tokens: 1_000_000 }),
  ]
    .map((r) => JSON.stringify(r))
    .join("\n");
  const entry = (kind: "file" | "dir", name: string, size = 0) => ({
    kind,
    name,
    size,
    mtimeMs: NOW,
    isLink: false,
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", (_: unknown, e: any) => {
    const p = String(e.path);
    if (p.endsWith("/projects")) return { value: [entry("dir", "proj")] };
    if (p.endsWith("/projects/proj")) return { value: [entry("file", "s1.jsonl", main.length)] };
    return { value: [] };
  });
  on("fs.read", () => ({ value: main }));
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  const h = w.store.history as any;
  expect(h.samples.map((x: any) => x.usd)).toEqual([0.4, 0.1, 0.1, 0.005, 0.25]);
  expect(h.unknown).toBe(undefined); // every one of them is in the table
});

// ---------------------------------------------------------------- 0.6.0: tips for the current models

/** One request by the main chat that shows its model, its effort, and how long the chat already is. */
async function chatSoFar(
  $: any,
  w: any,
  model: string,
  effort: string | undefined,
  tokens: number,
) {
  const before = w.usage;
  // The chat's history, read from the cache.
  w.usage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: tokens,
    cache_creation_input_tokens: 0,
    model,
  };
  const e = { turnId: "t0", index: 0, model, effort, messageCount: 1 };
  for await (const c of $.turn.step(e as never)) void c;
  w.usage = before;
}

/** The tip in the band, once the small model's reading has had time to arrive. */
async function tipSoon($: any, key = "tip-yes") {
  for (let i = 0; i < 50; i += 1) {
    const band = await $.ui.mount({ ...BAND, surface: "terminal" });
    const b = await band.find({ type: "Button", key });
    const text = (await band.find({ type: "Text", text: /Tip:/ }))?.text ?? "";
    await band.unmount();
    if (b) return { label: String(b.text ?? ""), text };
    await settle();
  }
  return null;
}

test("the Sonnet tip counts what re-reading the chat on Sonnet would cost", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3 };
  // A short chat on Opus 5.6: 20k tokens. Sonnet would read them afresh and write them to its
  // own cache at $2.50 a million, where Opus read them from its cache at $0.20: 20k x $2.30 = $0.05.
  await chatSoFar($, w, "claude-opus-5-6", undefined, 20_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  const tip = await tipSoon($);
  // A medium docs task is likely $0.40 on Opus, and twelve requests reading 20k tokens at
  // $0.20 a million add $0.05: $0.45. Sonnet is half that, $0.23, and the $0.05 to switch.
  expect(tip?.text).toContain("Sonnet would cost about $0.28 instead of $0.45");
  expect(tip?.text).toContain("$0.05 to re-read this chat");
});

test("no Sonnet tip is made when re-reading a long chat would cost more than it saves", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3 };
  // 400k tokens of chat: 400k x $2.30 a million is $0.92 to save $0.20.
  await chatSoFar($, w, "claude-opus-5-6", undefined, 400_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await settle();
  expect(await tipSoon($)).toBe(null);
  // Nor is it offered when the task is priced first.
  await $.command.run(spend("write the release notes for this version"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Button", key: "limit" })).toBeTruthy();
  expect(await ui.find({ type: "Button", key: "alt" })).toBeFalsy();
  await ui.unmount();
});

test("a small task at high effort is offered medium", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01 };
  w.stepUsd = 0.1;
  await chatSoFar($, w, "claude-sonnet-5-6", "high", 0);
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  const tip = await tipSoon($);
  expect(tip?.label).toContain("Use medium effort");
  expect(tip?.text).toContain("at high effort");
});

test("a mid-sized task above high effort is offered high, and taking it sends high", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code medium clear");
  w.store.config = { alertUsd: 0.01 };
  w.stepUsd = 0.1;
  await chatSoFar($, w, "claude-sonnet-5-6", "max", 0);
  await $.turn.start({ turnId: "t1", text: "rework the parser to handle nested blocks" });
  const tip = await tipSoon($);
  expect(tip?.label).toContain("Use high effort");
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  await band.press({ key: "tip-yes" });
  await band.unmount();
  const next = {
    turnId: "t1",
    index: 0,
    model: "claude-sonnet-5-6",
    effort: "max",
    messageCount: 1,
  };
  for await (const c of $.turn.step(next as never)) void c;
  expect(w.efforts.at(-1)).toBe("high");
});

test("a large task is left at the effort it was given", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code large clear");
  w.store.config = { alertUsd: 0.01 };
  await chatSoFar($, w, "claude-sonnet-5-6", "max", 0);
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  await settle();
  expect(await tipSoon($)).toBe(null);
});

test("no effort tip is made on a long chat, where the change could cost the cache", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01 };
  // The first Sonnet 5 keeps a cache for each effort level. 400k tokens written to the cache
  // again at $2.50 a million, less the $0.20 a read would have cost, is $0.92. The task
  // itself is likely $0.27.
  await chatSoFar($, w, "claude-sonnet-5", "max", 400_000);
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  await settle();
  expect(await tipSoon($)).toBe(null);
});

test("the week's habits follow the same effort advice, and name what subagents cost", async ($, on) => {
  world(on);
  const rows = [
    // A small task at high effort: medium would have done.
    logged({ actual: 2, size: "small", tier: "sonnet", effort: "high" }),
    // A large task at max effort: above high seldom pays.
    logged({ actual: 6, size: "large", tier: "fable", effort: "max" }),
    // A task that was mostly its subagents: 80% of $4.
    logged({ actual: 4, size: "medium", tier: "sonnet", effort: "medium", subShare: 0.8 }),
  ].join("\n");
  folder(on, { [`${DATA}/ledger.jsonl`]: `${rows}\n` });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({ type: "Text", text: /1 small task ran above medium effort and cost \$2\.00/ }),
  ).toBeTruthy();
  expect(
    await ui.find({ type: "Text", text: /1 task ran above high effort and cost \$6\.00/ }),
  ).toBeTruthy();
  // The first two tasks reported no share, so only the third counts: $3.20 of its $4.00.
  expect(
    await ui.find({ type: "Text", text: /Subagents were about 80% of the \$4\.00/ }),
  ).toBeTruthy();
  await ui.unmount();
});

test("/spend help says which models the tips and prices were written for", async ($, on) => {
  world(on);
  const out = (await $.command.run(spend("help"))).text;
  expect(out).toContain("2026-12-28");
  expect(out).toContain("Opus 5.6, Sonnet 5.6, Haiku 5.5 and Fable 5.2");
});

test("a starter estimate is in what the person pays, not at list prices", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "discount", discountPct: 50 };
  // The debug starter figure is $0.90 at list prices: $0.45 at half price.
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $0.45");
});

test("with a discount, the Sonnet tip is still judged in what the person pays", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.1, basis: "discount", discountPct: 50 };
  // 400k tokens of chat on Opus 5.6, at half price. The task is likely $0.20 and twelve
  // requests re-reading the chat at $0.04 each: $0.68. On Sonnet that halves to $0.34, and
  // reading the chat again once is 400k x $2.30 a million x 0.5 = $0.46: $0.80, no saving.
  await chatSoFar($, w, "claude-opus-5-6", undefined, 400_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await settle();
  expect(await tipSoon($)).toBe(null);
});

test("a switch is priced at a model's higher rate for a long prompt", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code medium clear");
  w.store.config = { alertUsd: 0.01 };
  // Five past tasks of this kind on Haiku at max effort cost $0.50 each, so this one is likely
  // $0.50, and an effort change may cost the cache up to a tenth of that: $0.05.
  w.store.samples = Array.from({ length: 5 }, () => ({
    kind: "code",
    usd: 0.5,
    day: "2025-11-20",
    size: "medium",
    tier: "haiku",
    effort: "max",
  }));
  // An earlier Haiku, which keeps a cache for each effort level. A family is priced at its
  // current model's rates, and 200k tokens is over Haiku 5.5's 100k step: written again at
  // $0.625 a million, less the $0.05 a read would have cost, is $0.115. At the short-prompt
  // rates it would be $0.023.
  await chatSoFar($, w, "claude-haiku-4-5", "max", 200_000);
  await $.turn.start({ turnId: "t1", text: "rework the parser to handle nested blocks" });
  await settle();
  expect(await tipSoon($)).toBe(null);
});

test("a switch tip is withdrawn when the chat grows past the point where it pays", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3 };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 20_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  expect((await tipSoon($))?.label).toContain("Use Sonnet"); // on 20k tokens it pays
  // The task's next request reads a great deal in: the chat is now 400k tokens.
  w.usage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 400_000,
    cache_creation_input_tokens: 0,
    model: "claude-opus-5-6",
  };
  await mainStep($, 0, "claude-opus-5-6");
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-yes" })).toBeFalsy();
  await band.unmount();
});

// ---------------------------------------------------------------- 0.6.0: what a long chat costs, as it happens

/** A main-chat request on Opus 5.6 that reads this much of the chat from the cache. */
const rereading = (tokens: number) => ({
  input_tokens: 1000,
  output_tokens: 100,
  cache_read_input_tokens: tokens,
  cache_creation_input_tokens: 0,
  model: "claude-opus-5-6",
});

test("the band says what re-reading the chat costs at each step, when that is most of a step", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05, tips: false };
  w.stepUsd = 0.1;
  // 400k tokens read from the cache at $0.20 a million: $0.08 of a $0.10 request.
  w.usage = rereading(400_000);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(
    await band.find({ type: "Text", text: /re-reading the chat costs about \$0\.08 a step/ }),
  ).toBeTruthy();
  await band.unmount();
});

test("the band says nothing of re-reading when it is a small part of a step", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05, tips: false };
  w.stepUsd = 0.5;
  // The same $0.08 of re-reading, in a request that also wrote 20k tokens of output at $20 a
  // million. By its own tokens the request is $0.08 + $0.004 + $0.40: re-reading is a sixth.
  w.usage = { ...rereading(400_000), output_tokens: 20_000 };
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /\$0\.50/ })).toBeTruthy(); // the task is showing
  expect(await band.find({ type: "Text", text: /re-reading the chat costs/ })).toBeFalsy();
  await band.unmount();
});

test("the /compact note comes while the task is still running, and once", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05 };
  w.stepUsd = 0.1;
  w.usage = rereading(400_000);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  // Not finished yet, and the note is already there: $0.08 of the $0.10 so far.
  let band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(
    await band.find({ type: "Text", text: /\$0\.08 of this task so far \(80%\).*401k tokens/ }),
  ).toBeTruthy();
  await band.press({ key: "tip-no" });
  await band.unmount();
  await step($, 1);
  await finish($);
  // Acknowledged once today: it is not raised again when the task ends.
  band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /re-reading \d+k tokens/ })).toBeFalsy();
  await band.unmount();
});

test("re-reading is judged against the request's own cost, not what else was spent meanwhile", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05, tips: false };
  // The session's cost rises by $0.50 while this request runs, most of it a subagent's.
  // By its own tokens the request is $0.086, and $0.08 of that is re-reading.
  w.stepUsd = 0.5;
  w.usage = rereading(400_000);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(
    await band.find({ type: "Text", text: /re-reading the chat costs about \$0\.08 a step/ }),
  ).toBeTruthy();
  await band.unmount();
});

test("the re-reading figure goes when the main chat's next request reports no tokens", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05, tips: false };
  w.stepUsd = 0.1;
  w.usage = rereading(400_000);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  w.usage = null;
  await subStep($, "sonnet"); // a subagent's request says nothing about the main chat: the figure stays
  let band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /re-reading the chat costs/ })).toBeTruthy();
  await band.unmount();
  await step($, 1); // the main chat's own request, with nothing reported
  band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /re-reading the chat costs/ })).toBeFalsy();
  await band.unmount();
});

test("a /compact note left unanswered is reworded when its task ends", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05 };
  w.stepUsd = 0.1;
  w.usage = rereading(400_000);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  await step($, 1); // $0.16 of $0.20 by the end
  await finish($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /\$0\.16 of that task \(80%\)/ })).toBeTruthy();
  expect(await band.find({ type: "Text", text: /so far/ })).toBeFalsy();
  await band.unmount();
});

// ---------------------------------------------------------------- 0.6.0: estimates that know the chat's length

test("an estimate in a long chat counts what reading the chat again will cost", async ($, on) => {
  const w = world(on);
  // The same task, priced in a fresh chat: the debug starter figure.
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $0.90");
  // Then in a chat of 400k tokens on Opus 5.6. Each request reads it from the cache at $0.20 a
  // million: $0.08. With no size to go on, a task is taken to make twelve requests: $0.96 more.
  await chatSoFar($, w, "claude-opus-5-6", undefined, 400_000);
  const out = (await $.command.run(spend("fix the failing login test"))).text;
  expect(out).toContain("about $1.86");
  // With no history of its own, the 80% figure allows for half as many requests again:
  // $2.80 and eighteen at $0.08.
  expect(out).toContain("under $4.24");
  expect(out).toContain("this chat's length counted");
});

test("past tasks are learned net of re-reading, so a long chat then does not inflate a short one now", async ($, on) => {
  const w = world(on);
  sizedAs(on, "debug small clear");
  // Five small debug tasks on Opus that cost $2.00 each in a long chat: $1.20 of each was
  // re-reading, over ten requests. The work itself was $0.80.
  w.store.samples = Array.from({ length: 5 }, () => ({
    kind: "debug",
    usd: 2,
    day: "2025-11-20",
    size: "small",
    tier: "opus",
    reread: 1.2,
    steps: 10,
  }));
  await chatSoFar($, w, "claude-opus-5-6", undefined, 0);
  // In a fresh chat there is nothing to read again.
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $0.80");
  // In a chat of 400k tokens, ten requests at $0.08 each: $0.80 more.
  await chatSoFar($, w, "claude-opus-5-6", undefined, 400_000);
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $1.60");
});

test("a finished task is learned with what it spent re-reading and how many requests it made", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null };
  w.stepUsd = 0.1;
  w.usage = rereading(400_000); // $0.08 of re-reading a request
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  await step($, 1);
  await subStep($, "sonnet"); // a subagent's request reads nothing of the main chat
  await finish($);
  const learned = (w.store.samples as any).at(-1);
  expect(learned.steps).toBe(2);
  expect(learned.reread).toBe(0.16);
});

test("estimates go by the last ninety days when those hold enough tasks", async ($, on) => {
  const w = world(on);
  const task = (usd: number, day: string) => ({ kind: "debug", usd, day });
  // Ten debug tasks this month at $1.00, and fifteen from the spring at $10.00. Taken
  // together their median would be $10.00.
  w.store.samples = [
    ...Array.from({ length: 15 }, () => task(10, "2025-05-01")),
    ...Array.from({ length: 10 }, () => task(1, "2025-11-10")),
  ];
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $1.00");
  // Ninety days means ninety dates, today among them: from 2025-08-27. Ten tasks on the day
  // before that are not recent, so every task counts and the median is $10.00.
  w.store.samples = [
    ...Array.from({ length: 15 }, () => task(10, "2025-05-01")),
    ...Array.from({ length: 10 }, () => task(1, "2025-08-26")),
  ];
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $10.00");
  // With only four recent tasks there is too little to go on, and every task counts.
  w.store.samples = [
    ...Array.from({ length: 15 }, () => task(10, "2025-05-01")),
    ...Array.from({ length: 4 }, () => task(1, "2025-11-10")),
  ];
  expect((await $.command.run(spend("fix the failing login test"))).text).toContain("about $10.00");
});

test("an offer priced again after learning from past chats still counts this chat's length", async ($, on) => {
  const w = world(on);
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", () => ({ value: [] }));
  await chatSoFar($, w, "claude-opus-5-6", undefined, 400_000);
  await $.command.run(spend("fix the failing login test"));
  let ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect((await ui.find({ type: "Text", text: /Likely about/ }))?.text).toContain("$1.86");
  await ui.press({ key: "learn" }); // "Yes, learn from my chats"
  await ui.unmount();
  await until(() => w.store.history !== undefined);
  await settle();
  ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  // Nothing was found in past chats, so the figure is the one it was.
  expect((await ui.find({ type: "Text", text: /Likely about/ }))?.text).toContain("$1.86");
  await ui.unmount();
});

test("a task is sized for the chat as it was when the task started", async ($, on) => {
  const w = world(on);
  let reply: (v: any) => void = () => undefined;
  on(
    "model.complete",
    () =>
      new Promise<any>((resolve) => {
        reply = resolve;
      }),
  );
  w.store.config = { taskLimit: null };
  // A fresh chat. The task's own first request then reads 400k tokens in.
  await $.turn.start({ turnId: "t1", text: "fix the failing login test" });
  w.usage = rereading(400_000);
  await mainStep($, 0, "claude-opus-5-6");
  // The small model's reading arrives after that request.
  reply({ value: { isAnswered: true, text: "debug small clear", usage: USAGE } });
  await settle();
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  // A small debug task in a fresh chat: $0.90 x 0.45. Not that and four requests at $0.08.
  expect(await ui.find({ type: "Text", text: /Estimate \$0\.41 · small debug task/ })).toBeTruthy();
  await ui.unmount();
});

// ---------------------------------------------------------------- 0.6.0: small defects

const DAY = 86_400_000;

test("a tip that arrives after its task has ended is not shown", async ($, on) => {
  const w = world(on);
  let reply: (v: any) => void = () => undefined;
  on(
    "model.complete",
    () =>
      new Promise<any>((resolve) => {
        reply = resolve;
      }),
  );
  w.store.config = { alertUsd: 0.3 };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 0);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await step($, 0);
  await finish($);
  // The small model answers only now: a routine task on Opus, which would earn a Sonnet tip.
  reply({ value: { isAnswered: true, text: "docs medium clear", usage: USAGE } });
  // Give the late reading every chance to land before looking.
  for (let i = 0; i < 5; i += 1) {
    await settle();
    await $.command.run(spend("help"));
  }
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-yes" })).toBeFalsy();
  await band.unmount();
});

test("/spend learn can be run again after a run that could not open the pane", async ($, on) => {
  const w = world(on);
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", () => ({ value: [] }));
  w.failOpen = true;
  await $.command.run(spend("learn"));
  await settle();
  w.failOpen = false;
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  expect((w.store.history as any)?.scannedAt).toBe(NOW);
});

test("the home pane keeps its last seven days after a /spend task starts", async ($, on) => {
  const w = world(on);
  w.store.spend = { days: { "2025-11-24": 6.1, "2025-11-23": 3 }, sess: { s1: 0 } };
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await ui.unmount();
  const home = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await home.find({ type: "Text", text: /last 7 days/ })).toBeTruthy();
  await home.unmount();
});

test("the weekly budget's 80% notice is given once in the week, not once a day", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, period: { kind: "week", usd: 10 } };
  w.stepUsd = 4.2;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $8.40 of $10 this week
  await finish($);
  const said = () => w.toasts.filter((t) => t.includes("This week")).length;
  expect(said()).toBe(1);
  // The next day, still the same week and still between 80% and the budget.
  w.now += DAY;
  w.stepUsd = 0.1;
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  expect(said()).toBe(1);
});

test("a plan window's 80% notice is given once for the window, not once a day", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "subscription", taskLimit: null };
  w.stepUsd = 0.1;
  w.rateLimits = [{ kind: "seven_day", percentUsed: 85, resetsAt: "2025-11-28T04:00:00.000Z" }];
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await finish($);
  const said = () => w.toasts.filter((t) => t.includes("plan limit")).length;
  expect(said()).toBe(1);
  // The next day, the same window, reported with its reset a few seconds off.
  w.now += DAY;
  w.rateLimits = [{ kind: "seven_day", percentUsed: 88, resetsAt: "2025-11-28T04:00:07.000Z" }];
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  expect(said()).toBe(1);
  // A new window is a new notice.
  w.now += 6 * DAY;
  w.rateLimits = [{ kind: "seven_day", percentUsed: 81, resetsAt: "2025-12-05T04:00:00.000Z" }];
  await $.turn.start({ turnId: "t3", text: "add a small helper" });
  await step($, 0, "t3");
  expect(said()).toBe(2);
});

// This one bites only where clocks change. In a zone that keeps one time all year it passes
// either way; run the suite with TZ=America/New_York to see it fail without the fix.
test("the last seven days are seven different days across a change of clocks", async ($, on) => {
  const w = world(on);
  // 04:30 UTC on 2026-03-09 is half past midnight in New York, the night after clocks went forward.
  w.now = Date.UTC(2026, 2, 9, 4, 30);
  // A dollar a day, and five on the 8th, the short day. Stepping back 24 hours at a time
  // from half past midnight lands on the 7th and misses it.
  const days: Record<string, number> = {};
  for (let d = 1; d <= 9; d += 1) days[`2026-03-0${d}`] = d === 8 ? 5 : 1;
  w.store.spend = { days, sess: { s1: 0 } };
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  // The 3rd to the 9th: six days at $1.00 and the 8th at $5.00.
  expect(await ui.find({ type: "Text", text: /last 7 days · \$11\.00/ })).toBeTruthy();
  await ui.unmount();
});

test("lines in the ledger that are not tasks are passed over", async ($, on) => {
  world(on);
  const lines = ["null", "42", '"a string"', "[1, 2]", logged({ actual: 2.4, tier: "opus" })];
  folder(on, { [`${DATA}/ledger.jsonl`]: `${lines.join("\n")}\n` });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /\$2\.40 over 1 tasks/ })).toBeTruthy();
  await ui.unmount();
});

test("a setting that cannot be saved is reported, not thrown", async ($, on) => {
  const w = world(on);
  w.failSet = "config";
  const out = await $.command.run(spend("set daily 25"));
  expect(out.text).toContain("could not be saved");
});

test("/spend forget does not say it is done when it could not be", async ($, on) => {
  const w = world(on);
  w.store.consent = "yes";
  w.store.history = { scannedAt: 5, files: 1, days: {}, samples: [] };
  w.failSet = "consent";
  const out = (await $.command.run(spend("forget"))).text;
  // The choice was not recorded, so nothing may be claimed about what is kept.
  expect(out).toContain("could not");
  expect(out).not.toContain("is deleted");
});

test("/spend learn reads nothing when the permission could not be recorded", async ($, on) => {
  const w = world(on);
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", () => ({ value: [] }));
  w.failSet = "consent";
  const out = (await $.command.run(spend("learn"))).text;
  expect(out).toContain("were not read");
  await settle();
  expect(w.store.history).toBe(undefined);
});

test("a plan window with no reset time is noticed once a day, not once for ever", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "subscription", taskLimit: null };
  w.stepUsd = 0.1;
  w.rateLimits = [{ kind: "five_hour", percentUsed: 85 }];
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1);
  await finish($);
  const said = () => w.toasts.filter((t) => t.includes("plan limit")).length;
  expect(said()).toBe(1);
  // With nothing to tell one window from the next, the day stands in for it.
  w.now += DAY;
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  expect(said()).toBe(2);
});

// ---------------------------------------------------------------- 0.6.0: tasks, answers and past chats

test("the first task of a session is estimated for the model the session is set to", async ($, on) => {
  world(on);
  // No request has been made yet, so only the session can say what it runs on.
  on("session.model", () => ({ value: "claude-sonnet-5-6" }));
  const out = await $.command.run(spend("add a small helper"));
  // A code task starts at $1.20 on Opus; Sonnet is half of that.
  expect(out.text).toContain("about $0.60");
});

test("past chats are read newest first, each with its subagents", async ($, on) => {
  const w = world(on);
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join("\n");
  // 100k input tokens on Opus 5.5 at $4 a million: $0.40.
  const main = lines([
    { type: "user", timestamp: at(9000), message: { content: "tidy the parser module" } },
    {
      type: "assistant",
      timestamp: at(8000),
      message: { id: "m1", model: "claude-opus-5-5", usage: { input_tokens: 100_000 } },
    },
  ]);
  // 1M input tokens on Sonnet 5.5 at $2 a million: $2.00.
  const side = lines([
    {
      type: "assistant",
      timestamp: at(7000),
      isSidechain: true,
      message: { id: "m2", model: "claude-sonnet-5-5", usage: { input_tokens: 1_000_000 } },
    },
  ]);
  const entry = (kind: "file" | "dir", name: string, size = 0, mtimeMs = 0) => ({
    kind,
    name,
    size,
    mtimeMs,
    isLink: false,
  });
  // 601 chats, listed oldest first. Only the newest, listed last, holds anything.
  const chats = Array.from({ length: 601 }, (_, i) =>
    entry("file", `s${i}.jsonl`, i === 600 ? main.length : 1, NOW - (601 - i) * 60_000),
  );
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.list", (_: unknown, e: any) => {
    const p = String(e.path);
    if (p.endsWith("/projects")) return { value: [entry("dir", "proj")] };
    if (p.endsWith("/projects/proj")) return { value: [...chats, entry("dir", "s600")] };
    if (p.endsWith("/s600/subagents"))
      return { value: [entry("file", "a.jsonl", side.length, NOW - 30_000)] };
    return { value: [] };
  });
  on("fs.read", (_: unknown, e: any) => {
    const p = String(e.path);
    return { value: p.includes("subagents") ? side : p.endsWith("/s600.jsonl") ? main : "" };
  });
  await $.command.run(spend("learn"));
  // Six hundred files take longer to read than one.
  for (let i = 0; i < 40 && w.store.history === undefined; i += 1)
    await until(() => w.store.history !== undefined);
  const h = w.store.history as any;
  // The newest chat's task, with what its subagent cost: $0.40 + $2.00.
  expect(h.samples.length).toBe(1);
  expect(h.samples[0].usd).toBe(2.4);
});

test("a /spend task whose prompt was refused does not hand its limit to the next prompt", async ($, on) => {
  const w = world(on);
  w.dropSubmit = true;
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await ui.unmount();
  expect(w.toasts.some((t) => t.includes("could not be sent"))).toBe(true);
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  // The $5 default, not the $3 that was asked for a task that never started.
  for (let i = 0; i < 4; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("a prompt typed in place of a /spend task does not take its limit", async ($, on) => {
  const w = world(on);
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await ui.unmount();
  // Nothing was running, so the task's own prompt should have started the next turn.
  await $.turn.start({ turnId: "t1", text: "what does this repository do" });
  for (let i = 0; i < 4; i += 1) expect(await step($, i)).toBe(""); // the $5 default
  await finish($);
  // The task is not kept waiting for a later prompt either.
  await $.turn.start({ turnId: "t2", text: "build a small script" });
  for (let i = 0; i < 4; i += 1) expect(await step($, i, "t2")).toBe("");
  expect(w.asked.length).toBe(0);
});

test("a /spend task started while another runs waits for its own turn", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  const d = disk(on);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $2.40 on the running task
  await $.command.run(spend("$3 build a small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" }); // its prompt waits behind the running turn
  await ui.unmount();
  await step($, 2);
  await finish($);
  // The running task kept its tracking: all three requests are on its line.
  expect(d.ledger).toContain('"text":"add a small helper"');
  expect(d.ledger).toContain('"actual":3.6');
  // A prompt typed earlier goes first. The task is still waiting after it.
  w.stepUsd = 0.1;
  await $.turn.start({ turnId: "tq", text: "what does this repository do" });
  await step($, 0, "tq");
  await finish($, "tq");
  w.stepUsd = 1.2;
  await $.turn.start({ turnId: "t2", text: "build a small script" });
  // Counted from its own start: $2.40 after two requests, and a third would pass $3.
  expect(await step($, 0, "t2")).toBe("");
  expect(await step($, 1, "t2")).toBe("");
  expect(await step($, 2, "t2")).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("$3.00 limit");
});

test("a subagent that asks to inherit an Opus chat's model runs on Sonnet", async ($, on) => {
  let model: string | undefined;
  on("agent.spawn", (_, e) => {
    model = e.model;
    return { model: e.model ?? "x", agentId: "a1" };
  });
  await $.agent.spawn({
    prompt: "look around",
    description: "look",
    subagentType: "general-purpose",
    model: "inherit",
    parentModel: "claude-opus-5-6",
  } as never);
  expect(model).toBe("sonnet");
});

test("a subagent that asks to inherit a Sonnet chat's model is left alone", async ($, on) => {
  let model: string | undefined;
  on("agent.spawn", (_, e) => {
    model = e.model;
    return { model: e.model ?? "x", agentId: "a1" };
  });
  await $.agent.spawn({
    prompt: "look around",
    description: "look",
    subagentType: "general-purpose",
    model: "inherit",
    parentModel: "claude-sonnet-5-6",
  } as never);
  expect(model).toBe("inherit");
});

test("a typed answer that only mentions a number does not raise the limit", async ($, on) => {
  const w = world(on, ["stop after 2 more steps"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // $4.80 of the $5 default
  expect(await step($, 4)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(4);
});

test("a typed answer is not taken for a button it starts like", async ($, on) => {
  const w = world(on, ["Double-check the plan before going on"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i);
  expect(await step($, 4)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(4);
});

test('a typed "add 3" adds three dollars', async ($, on) => {
  const w = world(on, ["add 3"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // $4.80 of the $5 default
  expect(await step($, 4)).toBe(""); // $8 now: $6.00 spent
  expect(await step($, 5)).toBe(""); // $7.20
  // A seventh request would make $8.40. Nobody answers the second question.
  expect(await step($, 6)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(6);
});

test("a typed answer about the plan that names none leaves how costs are figured", async ($, on) => {
  const w = world(on, [
    "not sure, a discount maybe",
    "20%",
    "$5",
    "No daily budget",
    "No longer budget",
  ]);
  w.store.config = { basis: "subscription" };
  await $.command.run(spend("setup"));
  expect((w.store.config as any).basis).toBe("subscription");
});

test("a /spend task is known by its words, whatever the spacing around them", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.command.run(spend("$3 build a  small script"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await ui.unmount();
  await $.turn.start({ turnId: "t1", text: " build a small script\n" });
  await step($, 0);
  await step($, 1); // $2.40 of $3: the next would pass it
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("$3.00 limit");
});

/** Presses "Start with a limit" on the offer that /spend has just shown. */
async function pressStart($: any): Promise<void> {
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  await ui.press({ key: "limit" });
  await ui.unmount();
}

test("a prompt that only contains a waiting task's words does not take its limit", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await $.command.run(spend("$3 run the tests"));
  await pressStart($);
  await finish($);
  // Sent before the task's own prompt, and not the task.
  await $.turn.start({ turnId: "tq", text: "do not run the tests yet" });
  for (let i = 0; i < 3; i += 1) expect(await step($, i, "tq")).toBe(""); // $3.60 of the $5 default
  expect(w.asked.length).toBe(0);
  await finish($, "tq");
  await $.turn.start({ turnId: "t2", text: "run the tests" });
  await step($, 0, "t2");
  await step($, 1, "t2");
  expect(await step($, 2, "t2")).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("$3.00 limit");
});

test("two /spend tasks started behind a running one each keep their own limit", async ($, on) => {
  const w = world(on, ["Stop the task", "Stop the task"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await $.command.run(spend("$3 build a small script"));
  await pressStart($);
  await $.command.run(spend("$2 write the changelog"));
  await pressStart($);
  await finish($);
  await $.turn.start({ turnId: "t2", text: "build a small script" });
  await step($, 0, "t2");
  await step($, 1, "t2"); // $2.40 of $3
  expect(await step($, 2, "t2")).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("$3.00 limit");
  await finish($, "t2");
  await $.turn.start({ turnId: "t3", text: "write the changelog" });
  await step($, 0, "t3"); // $1.20 of $2: the next would pass it
  expect(await step($, 1, "t3")).toContain("Cost Guard paused");
  expect(w.asked[1]).toContain("$2.00 limit");
});

test("/spend stop leaves a task that is waiting for its turn", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await $.command.run(spend("$3 build a small script"));
  await pressStart($);
  await $.command.run(spend("stop")); // stops watching the task that is running
  await finish($);
  await $.turn.start({ turnId: "t2", text: "build a small script" });
  await step($, 0, "t2");
  await step($, 1, "t2");
  expect(await step($, 2, "t2")).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("$3.00 limit");
});

test("what past chats taught is kept oldest first, so a cap drops the oldest", async ($, on) => {
  const w = world(on);
  const lines = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join("\n");
  // One task in each chat: 100k input tokens on Opus 5.5 is $0.40, and 200k is $0.80.
  const chat = (id: string, agoMs: number, tokens: number) =>
    lines([
      {
        type: "user",
        timestamp: new Date(NOW - agoMs).toISOString(),
        message: { content: "tidy the parser module" },
      },
      {
        type: "assistant",
        timestamp: new Date(NOW - agoMs + 1000).toISOString(),
        message: { id, model: "claude-opus-5-5", usage: { input_tokens: tokens } },
      },
    ]);
  const older = chat("m1", 3 * 3_600_000, 100_000);
  const newer = chat("m2", 3_600_000, 200_000);
  const entry = (name: string, size: number, mtimeMs: number) => ({
    kind: "file" as const,
    name,
    size,
    mtimeMs,
    isLink: false,
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.list", (_: unknown, e: any) => {
    const p = String(e.path);
    if (p.endsWith("/projects"))
      return { value: [{ kind: "dir", name: "proj", size: 0, mtimeMs: 0, isLink: false }] };
    if (p.endsWith("/projects/proj"))
      return {
        value: [
          entry("old.jsonl", older.length, NOW - 3 * 3_600_000),
          entry("new.jsonl", newer.length, NOW - 3_600_000),
        ],
      };
    return { value: [] };
  });
  on("fs.read", (_: unknown, e: any) => ({
    value: String(e.path).endsWith("/new.jsonl") ? newer : older,
  }));
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  expect((w.store.history as any).samples.map((s: any) => s.usd)).toEqual([0.4, 0.8]);
});

// ---------------------------------------------------------------- 0.6.0: the ledger kept whole

/**
 * Files that carry a version, as the engine's do, so a write can be made on the
 * condition that nobody else has written meanwhile.
 */
function versioned(on: any, start: Record<string, string> = {}) {
  let tick = 0;
  const d = {
    f: {} as Record<string, string>,
    v: {} as Record<string, number>,
    /** A path that cannot be read. */
    failRead: null as null | string,
    /** What another session does, once, just after this one has read a file. */
    afterRead: null as null | (() => void),
    /** What another session does, once, just before this one reads a file. */
    beforeRead: null as null | (() => void),
    /** What another session does, once, just after this one has looked at a file's size. */
    afterStat: null as null | (() => void),
    put(path: string, text: string) {
      d.f[path] = text;
      d.v[path] = tick += 1;
    },
  };
  for (const [path, text] of Object.entries(start)) d.put(path, text);
  const entry = (path: string) => ({
    kind: "file" as const,
    name: path.slice(path.lastIndexOf("/") + 1),
    size: d.f[path]!.length,
    mtimeMs: 0,
    isLink: false,
  });
  on("fs.exists", (_: unknown, e: any) => ({ value: d.f[e.path] !== undefined }));
  on("fs.read", (_: unknown, e: any) => {
    if (e.path === d.failRead) throw new Error("the file cannot be read");
    const first = d.beforeRead;
    d.beforeRead = null;
    first?.();
    const text = d.f[e.path] ?? "";
    const then = d.afterRead;
    d.afterRead = null;
    then?.();
    return { value: text };
  });
  on("fs.stat", (_: unknown, e: any) => {
    const value = { ...entry(e.path), version: d.v[e.path] };
    const then = d.afterStat;
    d.afterStat = null;
    then?.();
    return { value };
  });
  on("fs.write", (_: unknown, e: any) => {
    const at = d.v[e.path] ?? 0;
    if (e.ifVersion === undefined) {
      d.put(e.path, String(e.text ?? ""));
      return { value: undefined };
    }
    if (e.ifVersion !== at) return { value: { isSet: false, version: at } };
    d.put(e.path, String(e.text ?? ""));
    return { value: { isSet: true, version: d.v[e.path] } };
  });
  on("fs.rename", (_: unknown, e: any) => {
    d.put(e.to, d.f[e.from]!);
    delete d.f[e.from];
    delete d.v[e.from];
    return { value: undefined };
  });
  on("fs.remove", (_: unknown, e: any) => {
    const at = d.v[e.path] ?? 0;
    if (e.ifVersion !== undefined && e.ifVersion !== at)
      return { value: { isDeleted: false, version: at } };
    delete d.f[e.path];
    delete d.v[e.path];
    return { value: e.ifVersion === undefined ? undefined : { isDeleted: true, version: 0 } };
  });
  on("fs.list", (_: unknown, e: any) => ({
    value: Object.keys(d.f)
      .filter((p) => p.slice(0, p.lastIndexOf("/")) === e.path)
      .map(entry),
  }));
  on("env.get", () => ({ value: "/Users/me" }));
  on("process.run", () => ({ value: { code: 0, stdout: "", stderr: "" } as never }));
  return d;
}
const LEDGER = MONTH;
/** Where releases before 0.6.0 kept everything, and the one earlier file they kept. */
const OLD_LEDGER = `${DATA}/ledger.jsonl`;

/** One task from start to finish: a single request at $1.20. */
async function oneTask($: any): Promise<void> {
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  await finish($);
}

test("a ledger that cannot be read is left as it is", async ($, on) => {
  const w = world(on);
  const before = `${logged({ actual: 2.4 })}\n`;
  const d = versioned(on, { [LEDGER]: before });
  w.store.config = { taskLimit: null };
  d.failRead = LEDGER;
  await oneTask($);
  // The new task's line is lost. Every line before it is not.
  expect(d.f[LEDGER]).toBe(before);
});

test("two sessions finishing tasks together both keep their lines", async ($, on) => {
  const w = world(on);
  const first = `${logged({ actual: 2.4 })}\n`;
  const d = versioned(on, { [LEDGER]: first });
  w.store.config = { taskLimit: null };
  // Another session adds its line between this one's read and its write.
  const theirs = `${logged({ actual: 7.7, text: "the other session's task" })}\n`;
  d.afterRead = () => d.put(LEDGER, first + theirs);
  await oneTask($);
  const lines = d.f[LEDGER]!.trim().split("\n");
  expect(lines.length).toBe(3);
  expect(d.f[LEDGER]).toContain("the other session's task");
  expect(lines[2]).toContain('"text":"fix the bug"');
});

test("a ledger past 3 MB is set aside under a name of its own, and an earlier one is kept", async ($, on) => {
  const w = world(on);
  const earliest = `${logged({ actual: 1, text: "from long ago" })}\n`;
  const big = `${logged({ actual: 2, text: "x".repeat(3_000_001) })}\n`;
  const d = versioned(on, { [`${OLD_LEDGER}.old`]: earliest, [LEDGER]: big });
  w.store.config = { taskLimit: null };
  await oneTask($);
  expect(d.f[`${OLD_LEDGER}.old`]).toBe(earliest);
  // Named for when it was set aside: 2025-11-24 at 16:00 UTC.
  expect(d.f[`${DATA}/ledger-2025-11-2025-11-24T16-00-00Z.jsonl`]).toBe(big);
  expect(d.f[LEDGER]!.trim().split("\n").length).toBe(1);
  expect(d.f[LEDGER]).toContain('"text":"fix the bug"');
});

test("the report and the export count tasks from ledgers that were set aside", async ($, on) => {
  world(on);
  const d = versioned(on, {
    [`${OLD_LEDGER}.old`]: `${logged({ actual: 1, tier: "opus" })}\n`,
    [`${DATA}/ledger-2025-11-20T10-00-00Z.jsonl`]: `${logged({ actual: 2, tier: "opus" })}\n`,
    [LEDGER]: `${logged({ actual: 2.4, tier: "opus" })}\n`,
  });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  // $1.00 + $2.00 + $2.40.
  expect(await ui.find({ type: "Text", text: /\$5\.40 over 3 tasks/ })).toBeTruthy();
  await ui.unmount();
  await $.command.run(spend("export json"));
  const tasks = JSON.parse(d.f[`${DATA}/export.json`]!).tasks;
  // Oldest first: the earliest file, then the one set aside, then the ledger.
  expect(tasks.map((t: any) => t.actual)).toEqual([1, 2, 2.4]);
});

test("/spend why finds the last task when the ledger has just been set aside", async ($, on) => {
  world(on);
  versioned(on, {
    [`${DATA}/ledger-2025-11-20T10-00-00Z.jsonl`]: `${logged({ actual: 2, text: "the task before the move" })}\n`,
  });
  const out = (await $.command.run(spend("why"))).text;
  expect(out).toContain("the task before the move");
});

test("two sessions setting a large ledger aside in the same second keep all of it", async ($, on) => {
  const w = world(on);
  const big = `${logged({ actual: 2, text: "x".repeat(3_000_001) })}\n`;
  const d = versioned(on, { [LEDGER]: big });
  w.store.config = { taskLimit: null };
  const aside = `${DATA}/ledger-2025-11-2025-11-24T16-00-00Z.jsonl`;
  const theirs = `${logged({ actual: 7.7, text: "the other session's task" })}\n`;
  // Both sessions saw the ledger was large. The other one moves it first and starts a fresh one.
  d.afterStat = () => {
    d.put(aside, big);
    d.put(LEDGER, theirs);
  };
  await oneTask($);
  expect(d.f[aside]).toBe(big);
  expect(d.f[LEDGER]).toContain("the other session's task");
  expect(d.f[LEDGER]).toContain('"text":"fix the bug"');
});

test("a line that keeps losing to other writers is given up, not written over theirs", async ($, on) => {
  const w = world(on);
  const d = versioned(on, { [LEDGER]: `${logged({ actual: 2.4 })}\n` });
  w.store.config = { taskLimit: null };
  // Another session adds a line after every read this one makes.
  let theirs = 0;
  const busy = () => {
    theirs += 1;
    d.put(LEDGER, `${d.f[LEDGER]}${logged({ actual: theirs, text: `their task ${theirs}` })}\n`);
    d.afterRead = busy;
  };
  d.afterRead = busy;
  await oneTask($);
  d.afterRead = null;
  // Every line they wrote is there. This session's own is not.
  for (let i = 1; i <= theirs; i += 1) expect(d.f[LEDGER]).toContain(`their task ${i}"`);
  expect(d.f[LEDGER]).not.toContain('"text":"fix the bug"');
});

test("a file that only looks like a ledger set aside is not counted", async ($, on) => {
  world(on);
  versioned(on, {
    [`${DATA}/ledger-backup.jsonl`]: `${logged({ actual: 9, tier: "opus" })}\n`,
    [LEDGER]: `${logged({ actual: 2.4, tier: "opus" })}\n`,
  });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /\$2\.40 over 1 tasks/ })).toBeTruthy();
  await ui.unmount();
});

test("a ledger set aside while a report is being read is still counted", async ($, on) => {
  world(on);
  const earlier = `${logged({ actual: 2, tier: "opus" })}\n`;
  const d = versioned(on, { [LEDGER]: earlier });
  // Another session sets the ledger aside after the folder was listed, before the ledger is read.
  d.beforeRead = () => {
    d.put(`${DATA}/ledger-2025-11-24T16-00-00Z.jsonl`, earlier);
    d.put(LEDGER, `${logged({ actual: 2.4, tier: "opus" })}\n`);
  };
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  // $2.00 in the file set aside and $2.40 in the fresh ledger.
  expect(await ui.find({ type: "Text", text: /\$4\.40 over 2 tasks/ })).toBeTruthy();
  await ui.unmount();
});

test("a task that could not be written to the ledger is said so", async ($, on) => {
  const w = world(on);
  const d = versioned(on, { [LEDGER]: `${logged({ actual: 2.4 })}\n` });
  w.store.config = { taskLimit: null };
  d.failRead = LEDGER;
  await oneTask($);
  expect(w.toasts.some((t) => t.includes("could not add that task to its ledger"))).toBe(true);
});

// ---------------------------------------------------------------- 0.6.0: what is shown agrees with what is written

test("on a subscription the exported dashboard and the week's habits mark dollars as approximate", async ($, on) => {
  const w = world(on);
  w.store.config = { basis: "subscription" };
  // $3.00 of a $4.00 week went on re-reading long chats: 75%.
  const f = folder(on, { [`${DATA}/ledger.jsonl`]: `${logged({ actual: 4, reread: 3 })}\n` });
  await $.command.run(spend("export"));
  const html = f[`${DATA}/dashboard.html`] ?? "";
  expect(html).toContain("<title>Cost Guard dashboard</title>");
  expect(html).toContain("<h1>Cost Guard dashboard</h1>");
  expect(html).toContain("≈$4.00 over 1 tasks");
  expect(html).toContain("≈$3.00 (75% of the week)");
  // No dollar figure anywhere on the page goes without the mark.
  expect(html).not.toMatch(/[^≈]\$\d/);
});

test("/spend help says how old the price table is", async ($, on) => {
  world(on);
  const out = (await $.command.run(spend("help"))).text;
  expect(out).toMatch(/Prices are from \d{4}-\d\d-\d\d\./);
});

// ---------------------------------------------------------------- 0.7.0: tip controls

/** A chat on Opus, and a small model that calls every request a small, vague piece of writing. */
async function routineOnOpus($: any, on: any): Promise<void> {
  on("model.complete", (_: unknown, e: any) => ({
    value: String(e.system ?? "").includes("tighten")
      ? { isAnswered: true, text: "Write a half-page note in docs/notes.md.", usage: USAGE }
      : { isAnswered: true, text: "docs small vague", usage: USAGE },
  }));
  const first = { turnId: "t0", index: 0, model: "opus", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
}

/** What the offer for a routine, vague task holds: the Sonnet offer, and the rewrite. */
async function offered($: any): Promise<{ sonnet: boolean; rewrite: boolean }> {
  await $.command.run(spend("write something about the thing"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  const sonnet = Boolean(await ui.find({ type: "Text", text: /Sonnet would cost about/ }));
  const rewrite = Boolean(await ui.find({ type: "Button", key: "rw-use" }));
  await ui.unmount();
  return { sonnet, rewrite };
}

test("/spend tips lists each kind with what was done with it", async ($, on) => {
  const w = world(on);
  w.store.tips = { model: { yes: 2, no: 1 }, effort: { yes: 0, no: 3 } };
  const out = (await $.command.run(spend("tips"))).text;
  expect(out).toMatch(/model .*taken 2, declined 1 · shown/);
  expect(out).toMatch(/effort .*taken 0, declined 3 · muted/);
  expect(out).toMatch(/rewrite .*taken 0, declined 0 · shown/);
  // The two notes are not offers: there is nothing to take or decline.
  expect(out).toMatch(/compact .*· shown/);
  expect(out).toMatch(/cache .*· shown/);
});

test("/spend tips reset brings back a tip that muted itself", async ($, on) => {
  const w = world(on);
  await routineOnOpus($, on);
  w.store.tips = { model: { yes: 0, no: 3 } };
  expect((await offered($)).sonnet).toBe(false);
  const out = (await $.command.run(spend("tips reset model"))).text;
  expect(out).toContain("model");
  expect((await offered($)).sonnet).toBe(true);
  expect((await $.command.run(spend("tips"))).text).toMatch(/model .*taken 0, declined 0 · shown/);
});

test("/spend tips off stops one kind of tip and leaves the others", async ($, on) => {
  world(on);
  await routineOnOpus($, on);
  expect(await offered($)).toEqual({ sonnet: true, rewrite: true });
  await $.command.run(spend("tips off model"));
  expect(await offered($)).toEqual({ sonnet: false, rewrite: true });
  expect((await $.command.run(spend("tips"))).text).toMatch(/model .*· off/);
  // And back again.
  await $.command.run(spend("tips reset model"));
  expect(await offered($)).toEqual({ sonnet: true, rewrite: true });
});

test("/spend tips off compact stops the note about a long chat", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05 };
  w.stepUsd = 0.05;
  // 200k tokens read from the cache at Opus 5.6's $0.20 a million: $0.04 of a $0.05 request.
  w.usage = rereading(200_000);
  await $.command.run(spend("tips off compact"));
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  await finish($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /re-reading/ })).toBeFalsy();
  await band.unmount();
});

test("/spend tips names the kinds when given one it does not know", async ($, on) => {
  world(on);
  const out = (await $.command.run(spend("tips reset sonnet"))).text;
  expect(out).toContain("model, effort, rewrite, compact or cache");
  expect((await $.command.run(spend("tips off"))).text).toContain("model, effort, rewrite");
});

test('a task that begins with the word "tips" is still a task', async ($, on) => {
  world(on);
  const out = (await $.command.run(spend("tips for speaking at a conference"))).text;
  expect(out).toContain("Estimate for this");
});

/** A request deep in a chat that wrote the whole chat to the cache again: the cache had lapsed. */
async function lapsedStep($: any): Promise<void> {
  const e = { turnId: "t1", index: 0, model: "opus", messageCount: 8 };
  for await (const c of $.turn.step(e as never)) void c;
}
// 100k tokens, all of them written to the cache afresh, on Opus 5.6.
const LAPSED = {
  input_tokens: 0,
  output_tokens: 100,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 100_000,
  model: "claude-opus-5-6",
};

test("a lapsed prompt cache is noted, with what it cost", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.usage = LAPSED;
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await lapsedStep($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  // Written at $5.00 a million where reading would have been $0.20: 0.1 x 4.80 = $0.48 extra.
  expect(
    await band.find({ type: "Text", text: /cache had lapsed.*about \$0\.48 extra/ }),
  ).toBeTruthy();
  await band.unmount();
});

test("/spend tips off cache stops the note about a lapsed cache", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.usage = LAPSED;
  await $.command.run(spend("tips off cache"));
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await lapsedStep($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /cache had lapsed/ })).toBeFalsy();
  await band.unmount();
});

test("tip settings that cannot be read are not written over", async ($, on) => {
  const w = world(on);
  const before = { model: { yes: 2, no: 1 }, effort: { yes: 0, no: 0, isOff: true } };
  w.store.tips = before;
  w.failGet = "tips";
  const out = (await $.command.run(spend("tips off cache"))).text;
  expect(out).toContain("could not be read");
  expect(w.store.tips).toEqual(before);
  expect((await $.command.run(spend("tips"))).text).toContain("could not be read");
});

test("turning a kind of tip off takes down one that is showing", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.usage = LAPSED;
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await lapsedStep($);
  let band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /cache had lapsed/ })).toBeTruthy();
  await band.unmount();
  await $.command.run(spend("tips off cache"));
  band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /cache had lapsed/ })).toBeFalsy();
  await band.unmount();
});

test('"/spend tips on gardening" is a task, not a setting', async ($, on) => {
  const w = world(on);
  w.store.tips = { cache: { yes: 0, no: 0, isOff: true } };
  expect((await $.command.run(spend("tips on gardening"))).text).toContain("Estimate for this");
  // Nor does "on" quietly change a setting.
  expect((await $.command.run(spend("tips on cache"))).text).toContain("Estimate for this");
  expect((w.store.tips as any).cache.isOff).toBe(true);
});

// ---------------------------------------------------------------- 0.7.0: the report as text

/** The sample week on record, with the same $7.80 counted into today. */
function weekOnRecord(w: any, on: any): void {
  folder(on, { [`${DATA}/ledger.jsonl`]: `${WEEK}\n` });
  w.store.spend = { days: { "2025-11-24": 7.8 }, sess: { s1: 0 } };
}

test("/spend report text gives the report as text, and opens no pane", async ($, on) => {
  const w = world(on);
  weekOnRecord(w, on);
  const out = (await $.command.run(spend("report text"))).text;
  expect(out).toContain("Today $7.80 · last 7 days $7.80 · last 30 days $7.80");
  // $2.40 + $1.20 + $3.60 + $0.60.
  expect(out).toContain("This week: $7.80 over 4 tasks");
  expect(out).toContain("By kind: code $7.80");
  expect(out).toContain("By model: mixed $3.60, opus $2.40, sonnet $1.20, unknown $0.60");
  expect(out).toContain("By effort: high $6.00, medium $1.20, unknown $0.60");
  // Three of the four cost no more than their $3.50 figure.
  expect(out).toContain("75% of 4 tasks cost no more than the 80% figure");
  expect(out).toContain("Every figure is an estimate");
  expect(w.opened.length).toBe(0);
});

test("where no pane can be drawn, /spend and /spend report answer in text", async ($, on) => {
  const w = world(on);
  weekOnRecord(w, on);
  w.isUnplaced = true;
  expect((await $.command.run(spend("report"))).text).toContain("This week: $7.80 over 4 tasks");
  expect((await $.command.run(spend(""))).text).toContain("Today $7.80 · last 7 days $7.80");
});

test("where the pane cannot be opened at all, /spend report still answers", async ($, on) => {
  const w = world(on);
  weekOnRecord(w, on);
  w.store.config = { basis: "subscription" };
  w.failOpen = true;
  // On a subscription the text marks its dollars, as the pane does.
  expect((await $.command.run(spend("report"))).text).toContain("This week: ≈$7.80 over 4 tasks");
  expect((await $.command.run(spend(""))).text).toContain("Today ≈$7.80");
});

test("the report as text says so when nothing is on record", async ($, on) => {
  world(on);
  folder(on);
  const out = (await $.command.run(spend("report text"))).text;
  expect(out).toContain("Today $0.00");
  expect(out).toContain("No tasks recorded in the last seven days.");
});

// ---------------------------------------------------------------- 0.7.0: safe to spend today

/** The home pane's line about what today can bear, or nothing. */
async function safeLine($: any): Promise<string> {
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  const line = (await ui.find({ type: "Text", text: /Safe to spend today/ }))?.text ?? "";
  await ui.unmount();
  return line;
}

test("the home pane says what can be spent today and still keep the longer budget", async ($, on) => {
  const w = world(on);
  // Wednesday. $30 of a $70 week went on Monday and Tuesday.
  w.now += 2 * DAY;
  w.store.config = { taskLimit: null, period: { kind: "week", usd: 70 } };
  w.store.spend = { days: { "2025-11-24": 20, "2025-11-25": 10 }, sess: { s1: 0 } };
  // $40 is left for five days, today among them: $8.00 a day.
  expect(await safeLine($)).toContain("Safe to spend today: $8.00");
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $2.40 today
  expect(await safeLine($)).toContain("Safe to spend today: $8.00, $5.60 of it left");
  for (let i = 2; i < 7; i += 1) await step($, i); // $8.40 today
  expect(await safeLine($)).toContain("Safe to spend today: $8.00, passed by $0.40");
});

test("nothing is said to be safe once the longer budget is spent, or where there is none", async ($, on) => {
  const w = world(on);
  w.now += 2 * DAY;
  w.store.spend = { days: { "2025-11-24": 50, "2025-11-25": 30 }, sess: { s1: 0 } };
  expect(await safeLine($)).toBe("");
  w.store.config = { period: { kind: "week", usd: 70 } };
  expect(await safeLine($)).toBe("");
});

/** Spend on six of the fourteen days before today: $2, $4, $6, $8, $10 and $12. The middle is $7. */
const USUAL_DAYS = {
  "2025-11-12": 2,
  "2025-11-14": 4,
  "2025-11-17": 6,
  "2025-11-19": 8,
  "2025-11-21": 10,
  "2025-11-23": 12,
};
const unusual = (w: any) => w.toasts.filter((t: string) => t.includes("usual day"));

test("a day that passes twice a usual one is noticed, once", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.store.spend = { days: { ...USUAL_DAYS }, sess: { s1: 0 } };
  w.stepUsd = 5;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $10: not yet twice $7
  expect(unusual(w).length).toBe(0);
  await step($, 2); // $15
  expect(unusual(w)).toEqual([
    "Cost Guard: today is at about $15.00, more than twice a usual day for you (about $7.00).",
  ]);
  await step($, 3);
  expect(unusual(w).length).toBe(1);
});

test("with few days to go by, or tips off, no day is called unusual", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  // Four days with spend are too few to say what is usual.
  const { "2025-11-12": _a, "2025-11-14": _b, ...four } = USUAL_DAYS;
  w.store.spend = { days: { ...four }, sess: { s1: 0 } };
  w.stepUsd = 50;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(unusual(w).length).toBe(0);
  await finish($);
  // Six days, and the notices turned off.
  w.store.spend = { ...(w.store.spend as any), days: { ...USUAL_DAYS, "2025-11-24": 50 } };
  w.store.config = { taskLimit: null, tips: false };
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  expect(unusual(w).length).toBe(0);
});

test("a day already called unusual is not called so again in another session", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.store.spend = { days: { ...USUAL_DAYS }, sess: { s1: 0 } };
  // Another session said it earlier today.
  w.store.noticed = { unusual: "2025-11-24" };
  w.stepUsd = 20;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(unusual(w).length).toBe(0);
  // The next day it can be said again, and the day it was said for is kept.
  w.now += DAY;
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  expect(unusual(w).length).toBe(1);
  expect((w.store.noticed as any).unusual).toBe("2025-11-25");
});

test("after the clocks go forward, a month still counts today", async ($, on) => {
  const w = world(on);
  // 10 March 2026, two days after the clocks went forward in New York. This fails
  // without its fix only in a zone that changes its clocks in the month.
  w.now = Date.parse("2026-03-10T16:00:00Z");
  w.store.config = { taskLimit: null, period: { kind: "month", usd: 400 } };
  w.store.spend = { days: { "2026-03-09": 10 }, sess: { s1: 0 } };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $2.40 today
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /This month \$12\.40 of \$400\.00/ })).toBeTruthy();
  // $390 was left as the day began, for the 22 days from the 10th to the 31st: $17.73.
  expect(await ui.find({ type: "Text", text: /Safe to spend today: \$17\.73/ })).toBeTruthy();
  await ui.unmount();
});

// ---------------------------------------------------------------- 0.7.0: limits for a task left to run

const dailyNotices = (w: any) =>
  w.toasts.filter((t: string) => t.includes("of the $10.00 daily budget"));

test("the daily budget's 80% notice is given once a day, whichever session sees it", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, dailyBudget: 10 };
  w.stepUsd = 4;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $4.00: under 80%
  expect(dailyNotices(w).length).toBe(0);
  await step($, 1); // $8.00: at 80%
  expect(dailyNotices(w)).toEqual(["Cost Guard: today is at $8.00 of the $10.00 daily budget."]);
  // Kept where every session reads it, not with this one.
  expect((w.store.noticed as any).day).toBe("2025-11-24");
});

test("a daily notice another session gave today is not given again", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, dailyBudget: 10 };
  w.store.noticed = { day: "2025-11-24" };
  w.stepUsd = 8;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $8.00
  expect(dailyNotices(w).length).toBe(0);
  await finish($);
  // The next day starts from nothing, and reaches 80% again.
  w.now += DAY;
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  expect(dailyNotices(w).length).toBe(1);
});

test("two sessions reaching 80% of the day together give the notice once", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, dailyBudget: 10 };
  w.stepUsd = 8;
  // The other session marks the notice as given between this one's read and its write.
  w.afterVersionedGet = () => w.put("noticed", { day: "2025-11-24" });
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(dailyNotices(w).length).toBe(0);
});

test("a notice marked while another session marks a different one keeps both marks", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, dailyBudget: 10 };
  w.stepUsd = 8;
  // The other session has just given the week's notice.
  w.afterVersionedGet = () => w.put("noticed", { period: "week:2025-11-24" });
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(dailyNotices(w).length).toBe(1);
  expect(w.store.noticed).toEqual({
    period: "week:2025-11-24",
    day: "2025-11-24",
    dayPct: 80,
  });
});

const MINUTE = 60_000;

test("a task pauses after the requests it is allowed, and asks", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  const d = disk(on);
  w.store.config = { taskLimit: null, stepLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 3; i += 1) expect(await step($, i)).toBe("");
  expect(await step($, 3)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(3);
  expect(w.asked[0]).toContain("has made 3 model requests, the most allowed for one task");
  expect(w.options[0]).toEqual(["Allow another 3 requests", "Wrap up", "Stop the task"]);
  await finish($);
  expect(d.ledger).toContain('"stoppedBy":"steps"');
});

test('"Allow another 3 requests" lets the task carry on in place, for that many', async ($, on) => {
  const w = world(on, ["Allow another 3 requests"]);
  w.store.config = { taskLimit: null, stepLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 6; i += 1) expect(await step($, i)).toBe(""); // asked before the fourth
  // Six made. Nobody answers the second question.
  expect(await step($, 6)).toContain("Cost Guard paused this task");
  expect(w.asked.length).toBe(2);
  expect(w.modelCalls).toBe(6);
});

test("a subagent's requests count toward the task's, and a typed number allows that many more", async ($, on) => {
  const w = world(on, ["5"]);
  w.store.config = { taskLimit: null, stepLimit: 2 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await subStep($, "sonnet"); // two requests made
  for (let i = 1; i < 6; i += 1) expect(await step($, i)).toBe(""); // asked once, then five more
  expect(w.asked.length).toBe(1);
  expect(await step($, 6)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(7);
});

test("a task pauses after the minutes it is allowed, and asks", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  const d = disk(on);
  w.store.config = { taskLimit: null, minuteLimit: 30 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.now += 29 * MINUTE;
  expect(await step($, 1)).toBe("");
  w.now += 2 * MINUTE; // 31 minutes since it started
  expect(await step($, 2)).toContain("Cost Guard paused this task");
  expect(w.asked[0]).toContain("has run for 31 minutes, past the 30 allowed for one task");
  expect(w.options[0]).toEqual(["Allow another 30 minutes", "Wrap up", "Stop the task"]);
  await finish($);
  expect(d.ledger).toContain('"stoppedBy":"minutes"');
});

test("time spent waiting for an answer is not taken out of the minutes allowed", async ($, on) => {
  const w = world(on, ["Allow another 30 minutes"]);
  w.store.config = { taskLimit: null, minuteLimit: 30 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.now += 31 * MINUTE;
  // The question waits two hours for its answer.
  w.whileAsked = async () => {
    w.now += 120 * MINUTE;
  };
  expect(await step($, 1)).toBe("");
  w.whileAsked = null;
  w.now += 29 * MINUTE;
  expect(await step($, 2)).toBe(""); // 29 of the 30 more
  w.now += 2 * MINUTE;
  expect(await step($, 3)).toContain("Cost Guard paused this task");
  expect(w.asked.length).toBe(2);
});

test("/spend set steps and minutes save, show in the settings, and turn off", async ($, on) => {
  const w = world(on);
  let out = (await $.command.run(spend("set steps 60"))).text;
  expect(out).toContain("60 requests a task");
  out = (await $.command.run(spend("set minutes 30"))).text;
  expect(out).toContain("60 requests a task");
  expect(out).toContain("30 minutes a task");
  expect((w.store.config as any).stepLimit).toBe(60);
  expect((w.store.config as any).minuteLimit).toBe(30);
  out = (await $.command.run(spend("set steps off"))).text;
  expect(out).not.toContain("requests a task");
  expect((w.store.config as any).stepLimit).toBe(null);
  // A count is a whole number above zero.
  expect((await $.command.run(spend("set steps 0"))).text).toContain("whole number");
  expect((await $.command.run(spend("set minutes 2.5"))).text).toContain("whole number");
  expect((w.store.config as any).minuteLimit).toBe(30);
});

test("a step limit set while a task runs reaches that task", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1);
  await $.command.run(spend("set steps 2"));
  expect(await step($, 2)).toContain("Cost Guard paused this task");
  expect(w.asked[0]).toContain("has made 2 model requests");
});

test("the exported dashboard says which limit a task was paused at", async ($, on) => {
  world(on);
  const rows = [
    logged({ actual: 1, isStopped: true, stoppedBy: "steps", text: "looped" }),
    logged({ actual: 2, isStopped: true, stoppedBy: "minutes", text: "ran long" }),
  ];
  const f = folder(on, { [`${DATA}/ledger.jsonl`]: `${rows.join("\n")}\n` });
  await $.command.run(spend("export"));
  const html = f[`${DATA}/dashboard.html`] ?? "";
  expect(html).toContain("paused at request limit");
  expect(html).toContain("paused at time limit");
});

test("a request still in flight counts toward the requests a task is allowed", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { taskLimit: null, stepLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1);
  // Two subagents ask at once. The first is the third request, and has not come back.
  let release = () => {};
  w.hold = new Promise<void>((done) => (release = done));
  const first = subStep($, "sonnet");
  await settle();
  const second = subStep($, "sonnet");
  await settle();
  release();
  w.hold = null;
  await Promise.all([first, second]);
  expect(w.asked.length).toBe(1);
  expect(w.modelCalls).toBe(3);
});

test("changing the minutes allowed leaves requests already allowed at a pause", async ($, on) => {
  const w = world(on, ["Allow another 3 requests"]);
  w.store.config = { taskLimit: null, stepLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // asked before the fourth: six allowed now
  await $.command.run(spend("set minutes 30"));
  expect(await step($, 4)).toBe("");
  expect(w.asked.length).toBe(1);
});

test("a minute allowed at a pause is a minute, not the rest of this one and the next", async ($, on) => {
  const w = world(on, ["1"]);
  w.store.config = { taskLimit: null, minuteLimit: 30 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.now += 30 * MINUTE + 1000; // answered one second past the half hour
  expect(await step($, 1)).toBe("");
  w.now += 59_000; // 59 seconds of the minute
  expect(await step($, 2)).toBe("");
  w.now += 2000; // a second past it
  expect(await step($, 3)).toContain("Cost Guard paused this task");
});

test("a count that is not written as a whole number is not half-read", async ($, on) => {
  const w = world(on);
  expect((await $.command.run(spend("set steps 1,000"))).text).toContain("whole number");
  expect((await $.command.run(spend("set minutes 1e2"))).text).toContain("whole number");
  expect((await $.command.run(spend("set steps 60 or so"))).text).toContain("whole number");
  expect(w.store.config).toBe(undefined);
});

// ---------------------------------------------------------------- 0.7.0: amounts read whole

test("an amount is read whole or not at all", async ($, on) => {
  const w = world(on);
  // A comma or a letter in it: not read for the number it begins with.
  for (const typed of ["daily 1,000", "task 2.5k", "weekly 1 000", "ask 10 or so", "alert 1,5"])
    expect((await $.command.run(spend(`set ${typed}`))).text).toContain("plain number");
  expect((await $.command.run(spend("set discount 12,5"))).text).toContain("percentage");
  expect(w.store.config).toBe(undefined);
});

test("amounts written the usual ways are still read", async ($, on) => {
  const w = world(on);
  await $.command.run(spend("set daily $25"));
  await $.command.run(spend("set task 7.50$"));
  await $.command.run(spend("set ask .50"));
  await $.command.run(spend("set window 20%"));
  await $.command.run(spend("set discount 15%"));
  const c = w.store.config as any;
  expect([c.dailyBudget, c.taskLimit, c.askAbove, c.windowShare, c.discountPct]).toEqual([
    25, 7.5, 0.5, 20, 15,
  ]);
  await $.command.run(spend("set daily off"));
  expect((w.store.config as any).dailyBudget).toBe(null);
});

test("in setup, an amount typed with a comma changes nothing, and a longer budget is still read", async ($, on) => {
  const w = world(on, ["API or Enterprise at list prices", "$5", "1,000", "150 week"]);
  w.store.config = { dailyBudget: 40 };
  await $.command.run(spend("setup"));
  const c = w.store.config as any;
  expect(c.dailyBudget).toBe(40); // not $1
  expect(c.weekly).toBe(150);
});

test("in setup, a discount that cannot be read leaves how costs are figured", async ($, on) => {
  const w = world(on, [
    "API or Enterprise with a discount",
    "12,5",
    "$5",
    "No daily budget",
    "No longer budget",
  ]);
  await $.command.run(spend("setup"));
  const c = w.store.config as any;
  expect(c.basis).toBe("list");
  expect(c.discountPct).toBe(0);
});

test("a period named after an amount is read only where a longer budget is asked for", async ($, on) => {
  const w = world(on);
  expect((await $.command.run(spend("set daily 150 week"))).text).toContain("plain number");
  expect((await $.command.run(spend("set weekly 400 month"))).text).toContain("plain number");
  expect(w.store.config).toBe(undefined);
});

test("in setup, a discount of nothing ends a discount", async ($, on) => {
  const w = world(on, [
    "API or Enterprise with a discount",
    "0%",
    "$5",
    "No daily budget",
    "No longer budget",
  ]);
  w.store.config = { basis: "discount", discountPct: 20 };
  await $.command.run(spend("setup"));
  const c = w.store.config as any;
  expect(c.basis).toBe("list");
  expect(c.discountPct).toBe(0);
});

// ---------------------------------------------------------------- 0.7.0: questions nobody answers

/** A task at its $5 limit, its question open, and nobody there to answer it. */
async function leftWaiting($: any, w: any): Promise<{ fifth: Promise<string> }> {
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i); // $4.80 of the $5 default
  w.isAway = true;
  // Handed back inside an object: a promise returned bare would be waited for here.
  const fifth = step($, 4);
  // Until the question is open, and whatever timer goes with it is set.
  for (let i = 0; i < 50 && w.asked.length === 0; i += 1) await settle();
  await settle();
  return { fifth };
}

test("a pause question nobody answers stops the task after an hour, where that is the choice", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  w.store.config = { nobody: "stop" };
  const { fifth } = await leftWaiting($, w);
  expect(w.asked.length).toBe(1);
  await w.pass(59 * MINUTE);
  expect(w.modelCalls).toBe(4);
  expect(w.toasts.some((t) => t.includes("nobody answered"))).toBe(false);
  await w.pass(MINUTE);
  const text = await fifth;
  expect(text).toContain("went unanswered for 60 minutes");
  // The question may still be on the screen. It is said to do nothing now.
  expect(text).toContain("no longer does anything");
  expect(w.modelCalls).toBe(4);
  expect(w.toasts.filter((t) => t.includes("nobody answered")).length).toBe(1);
  await finish($);
  expect(d.ledger).toContain('"isStopped":true');
  expect(d.ledger).toContain('"stoppedBy":"task"');
});

test("with notify on, a task stopped for want of an answer sends a notice", async ($, on) => {
  const w = world(on);
  w.store.config = { notify: true };
  const { fifth } = await leftWaiting($, w);
  await w.pass(60 * MINUTE);
  await fifth;
  expect(w.notes.some((n) => n.includes("nobody answered"))).toBe(true);
});

test("/spend set unattended changes how long a question waits, and off waits without limit", async ($, on) => {
  const w = world(on);
  // What is done once the wait is over is another setting: here, the task is stopped.
  w.store.config = { nobody: "stop" };
  expect((await $.command.run(spend("set unattended 10"))).text).toContain(
    "a question waits 10 minutes for an answer",
  );
  let { fifth } = await leftWaiting($, w);
  await w.pass(10 * MINUTE);
  expect(await fifth).toContain("went unanswered for 10 minutes");
  await finish($);

  w.isAway = false;
  expect((await $.command.run(spend("set unattended off"))).text).not.toContain("question waits");
  expect((w.store.config as any).unattendedMin).toBe(null);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i);
  w.isAway = true;
  let isDone = false;
  fifth = step($, 4).then((t) => {
    isDone = true;
    return t;
  });
  // The question is open before the clock moves, or a timer set late would be missed.
  for (let i = 0; i < 20 && w.asked.length < 2; i += 1) await settle();
  expect(w.asked.length).toBe(2);
  await w.pass(24 * 60 * MINUTE);
  // Given every chance to end, it has not: a day on, the question still holds the task.
  await until(() => isDone);
  expect(isDone).toBe(false);
  expect((await $.command.run(spend("set unattended 2.5"))).text).toContain("whole number");
});

test("an answer given in time is acted on, and the wait is forgotten", async ($, on) => {
  const w = world(on, ["Add $5"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i);
  // Answered after half an hour.
  w.whileAsked = () => w.pass(30 * MINUTE);
  expect(await step($, 4)).toBe("");
  w.whileAsked = null;
  // The hour comes round with no question open: nothing is stopped.
  await w.pass(45 * MINUTE);
  expect(w.toasts.some((t) => t.includes("nobody answered"))).toBe(false);
  expect(w.modelCalls).toBe(5);
});

test("a question before a task starts, left unanswered, does not start the task", async ($, on) => {
  const w = world(on);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "code large clear", usage: USAGE },
  }));
  w.store.config = { askAbove: 0.5 };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  w.isAway = true;
  const first = step($, 0);
  for (let i = 0; i < 20 && w.asked.length === 0; i += 1) await settle();
  expect(w.asked.length).toBe(1);
  await w.pass(60 * MINUTE);
  expect(await first).toContain("Cost Guard did not start this task");
  expect(w.modelCalls).toBe(0);
});

// ---------------------------------------------------------------- 0.7.0: wrap up

/** A task at its $5 limit: four requests made, and the next would pass it. */
async function atItsLimit($: any): Promise<void> {
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i);
}

test('"Wrap up" asks for a summary, allows two more requests from the main chat, and stops', async ($, on) => {
  const w = world(on, ["Wrap up"]);
  const d = disk(on);
  await atItsLimit($);
  expect(await step($, 4)).toBe(""); // the request that was held goes
  expect(w.options[0]).toEqual(["Add $1", "Wrap up", "Finish on Sonnet (+$2.50)", "Stop the task"]);
  // The instruction goes into the turn that is running, not after it.
  expect(w.submitted.length).toBe(1);
  expect(w.submitted[0]!.text).toContain("summary");
  expect(w.submitted[0]!.wait).toBe(false);
  expect(await step($, 5)).toBe(""); // the one that carries the instruction
  expect(await step($, 6)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(6);
  expect(w.asked.length).toBe(1);
  await finish($);
  expect(d.ledger).toContain('"stoppedBy":"task"');
  expect(d.ledger).toContain('"wrapped":true');
  expect(d.ledger).toContain('"actual":7.2');
});

test("a task that ends by itself after Wrap up is still logged as stopped at its limit", async ($, on) => {
  const w = world(on, ["Wrap up"]);
  const d = disk(on);
  await atItsLimit($);
  await step($, 4);
  await finish($); // the model summarised and ended the turn
  expect(d.ledger).toContain('"isStopped":true');
  expect(d.ledger).toContain('"wrapped":true');
  // A stopped task teaches nothing.
  expect(w.store.samples).toBe(undefined);
});

test("while a task wraps up, a subagent's request does not go", async ($, on) => {
  const w = world(on, ["Wrap up"]);
  await atItsLimit($);
  await step($, 4);
  await subStep($, "sonnet");
  expect(w.modelCalls).toBe(5);
  expect(await step($, 5)).toBe(""); // the main chat still has its second request
  expect(w.modelCalls).toBe(6);
  expect(w.asked.length).toBe(1);
});

test("when the instruction cannot be sent, Wrap up stops the task and says why", async ($, on) => {
  const w = world(on, ["Wrap up"]);
  await atItsLimit($);
  w.dropSubmit = true;
  expect(await step($, 4)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(4);
  expect(w.toasts.some((t) => t.includes("could not ask for a summary"))).toBe(true);
});

test("Wrap up is offered at the limit on requests, and logged under that limit", async ($, on) => {
  const w = world(on, ["Wrap up"]);
  const d = disk(on);
  w.store.config = { taskLimit: null, stepLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 5; i += 1) expect(await step($, i)).toBe(""); // three, then two to wrap up
  expect(await step($, 5)).toContain("Cost Guard paused this task");
  await finish($);
  expect(d.ledger).toContain('"stoppedBy":"steps"');
  expect(d.ledger).toContain('"wrapped":true');
});

test("the exported dashboard says a task wrapped up at its limit", async ($, on) => {
  world(on);
  const row = logged({ actual: 6, isStopped: true, stoppedBy: "task", wrapped: true });
  const f = folder(on, { [`${DATA}/ledger.jsonl`]: `${row}\n` });
  await $.command.run(spend("export"));
  expect(f[`${DATA}/dashboard.html`] ?? "").toContain("paused at limit, wrapped up");
});

/** A subagent's request raises the question at t1's limit; t1 ends and t2 starts before it is answered. */
async function answeredTooLate($: any, w: any): Promise<void> {
  await atItsLimit($);
  w.whileAsked = async () => {
    await finish($);
    await $.turn.start({ turnId: "t2", text: "fix the bug" });
  };
  await subStep($, "sonnet");
  w.whileAsked = null;
}

test("Wrap up, answered after its task has ended, touches no other task", async ($, on) => {
  const w = world(on, ["Wrap up"]);
  await answeredTooLate($, w);
  expect(w.submitted.length).toBe(0);
  expect(w.modelCalls).toBe(4); // the subagent's request did not go
  // The task that is running now has its own limit, and all of it.
  for (let i = 0; i < 4; i += 1) expect(await step($, i, "t2")).toBe("");
  expect(w.asked.length).toBe(1);
});

test('"Stop the task", answered after its task has ended, stops no other task', async ($, on) => {
  const w = world(on, ["Stop the task", "Stop the task"]);
  await answeredTooLate($, w);
  expect(w.modelCalls).toBe(4); // the subagent's request did not go
  // The task now running is not stopped: $4.80 goes, and the next request is asked about.
  for (let i = 0; i < 4; i += 1) expect(await step($, i, "t2")).toBe("");
  expect(await step($, 4, "t2")).toContain("Cost Guard paused this task");
  expect(w.asked[1]).toContain("$5.00 limit");
});

test('"Add $1", answered after its task has ended, raises no other task\'s limit', async ($, on) => {
  const w = world(on, ["Add $1", "Stop the task"]);
  await answeredTooLate($, w);
  // The subagent's request goes, and is the running task's to pay for: $1.20.
  expect(w.modelCalls).toBe(5);
  for (let i = 0; i < 3; i += 1) expect(await step($, i, "t2")).toBe(""); // $4.80
  // Asked about its own $5.00, not a limit a dollar higher.
  expect(await step($, 3, "t2")).toContain("Cost Guard paused this task");
  expect(w.asked[1]).toContain("$5.00 limit");
});

// ---------------------------------------------------------------- 0.7.0: no prompt text kept

test("with prompts off, the ledger keeps no prompt text and only the project folder's name", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  w.store.config = { taskLimit: null, prompts: false };
  await $.turn.start({ turnId: "t1", text: "fix the login bug for the Acme contract" });
  await step($, 0);
  await finish($);
  expect(d.ledger).not.toContain("Acme");
  expect(d.ledger).not.toContain("login");
  // What it was, in place of what was asked.
  expect(d.ledger).toContain('"text":"debug task"');
  // "/Users/me/work/billing" could name a client. The folder's own name does not show the path.
  expect(d.ledger).toContain('"project":"billing"');
  expect(d.ledger).not.toContain("/Users/me");
});

test("with prompts off, a sized task is logged by its size and kind, and the receipt names it so", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  on("model.complete", () => ({
    value: { isAnswered: true, text: "code small clear", usage: USAGE },
  }));
  w.store.config = { taskLimit: null, prompts: false };
  await $.turn.start({ turnId: "t1", text: "rename the helper in the payroll module" });
  await settle();
  await step($, 0);
  await finish($);
  expect(d.ledger).toContain('"text":"small code task"');
  expect((await $.command.run(spend("why"))).text).toContain("Last task: small code task");
});

test("/spend set prompts off says what it does not reach back to, and leaves rows already written", async ($, on) => {
  const w = world(on);
  const before = `${logged({ actual: 2.4, text: "an earlier prompt" })}\n`;
  const f = folder(on, { [`${DATA}/ledger.jsonl`]: before });
  const out = (await $.command.run(spend("set prompts off"))).text;
  expect(out).toContain("no prompt text is kept");
  expect(out).toContain("Rows already written are left as they are");
  expect((w.store.config as any).prompts).toBe(false);
  expect(f[`${DATA}/ledger.jsonl`]).toBe(before);
  // And back on, nothing is said about old rows.
  expect((await $.command.run(spend("set prompts on"))).text).not.toContain("already written");
});

test("prompt text is kept unless it is turned off", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the login bug" });
  await step($, 0);
  await finish($);
  expect(d.ledger).toContain('"text":"fix the login bug"');
  expect(d.ledger).toContain('"project":"/Users/me/work/billing"');
});

test("where the settings cannot be read, no prompt text is kept", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  w.store.config = { taskLimit: null, prompts: false };
  await $.turn.start({ turnId: "t1", text: "fix the login bug for the Acme contract" });
  await step($, 0);
  // The person turned prompts off. Whether they did cannot be seen just now.
  w.failGet = "config";
  await finish($);
  expect(d.ledger).toContain('"actual":1.2');
  expect(d.ledger).not.toContain("Acme");
  expect(d.ledger).not.toContain("/Users/me");
});

test("setup changes what it asks about, and leaves a setting changed while it was open", async ($, on) => {
  const w = world(on, [
    "API or Enterprise at list prices",
    "$10",
    "No daily budget",
    "No longer budget",
  ]);
  w.store.config = { alertUsd: 2 };
  // While setup's first question is open, another session turns prompts off.
  let isFirst = true;
  w.whileAsked = async () => {
    if (isFirst) w.put("config", { alertUsd: 2, prompts: false });
    isFirst = false;
  };
  await $.command.run(spend("setup"));
  const c = w.store.config as any;
  expect(c.taskLimit).toBe(10); // what setup was asked to change
  expect(c.prompts).toBe(false); // what it was not
  expect(c.alertUsd).toBe(2);
});

// ---------------------------------------------------------------- 0.7.0: spend by branch

const ROOT = "/Users/me/work/billing";
/** One task from start to finish, and the line it left in the ledger. */
async function loggedTask($: any, f: Record<string, string>): Promise<string> {
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  await finish($);
  return f[MONTH] ?? "";
}

test("a task is logged with the branch that was checked out when it started", async ($, on) => {
  const w = world(on);
  const f = folder(on, { [`${ROOT}/.git/HEAD`]: "ref: refs/heads/feat/login\n" });
  w.store.config = { taskLimit: null };
  expect(await loggedTask($, f)).toContain('"branch":"feat/login"');
});

test("in a worktree, the branch is read from where the worktree says its git folder is", async ($, on) => {
  const w = world(on);
  const f = folder(on, {
    [`${ROOT}/.git`]: "gitdir: /Users/me/work/main/.git/worktrees/billing\n",
    "/Users/me/work/main/.git/worktrees/billing/HEAD": "ref: refs/heads/fix/totals\n",
  });
  w.store.config = { taskLimit: null };
  expect(await loggedTask($, f)).toContain('"branch":"fix/totals"');
});

test("no branch is logged outside a repository, or with no branch checked out", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  const f = folder(on);
  const bare = await loggedTask($, f);
  expect(bare).toContain('"actual":1.2');
  expect(bare).not.toContain('"branch"');
  // A commit checked out by its hash: there is no branch to name.
  f[`${ROOT}/.git/HEAD`] = "4b825dc642cb6eb9a060e54bf8d69288fbee4904\n";
  await $.turn.start({ turnId: "t2", text: "fix the bug" });
  await step($, 0, "t2");
  await finish($, "t2");
  expect(f[MONTH]).not.toContain('"branch"');
});

test("with prompts off, no branch is logged", async ($, on) => {
  const w = world(on);
  const f = folder(on, { [`${ROOT}/.git/HEAD`]: "ref: refs/heads/acme-contract\n" });
  w.store.config = { taskLimit: null, prompts: false };
  expect(await loggedTask($, f)).not.toContain("acme");
});

test("the report shows the week by branch, for the project the session is in", async ($, on) => {
  world(on);
  const rows = [
    logged({ actual: 2, project: ROOT, branch: "feat/login" }),
    logged({ actual: 1, project: ROOT, branch: "main" }),
    logged({ actual: 0.5, project: ROOT, branch: "feat/login" }),
    // Another project's branch, and a task with none recorded.
    logged({ actual: 5, project: "/Users/me/work/site", branch: "redesign" }),
    logged({ actual: 0.25, project: ROOT }),
  ];
  const f = folder(on, { [`${DATA}/ledger.jsonl`]: `${rows.join("\n")}\n` });
  // $2.00 + $0.50 on the feature branch, $1.00 on main, and $0.25 with none.
  const line = "By branch in billing: feat/login $2.50, main $1.00, none recorded $0.25";
  expect((await $.command.run(spend("report text"))).text).toContain(line);
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({ type: "Text", text: /By branch in billing: feat\/login \$2\.50/ }),
  ).toBeTruthy();
  await ui.unmount();
  await $.command.run(spend("export"));
  expect(f[`${DATA}/dashboard.html`] ?? "").toContain(`${line}.`);
  await $.command.run(spend("export csv"));
  const csv = (f[`${DATA}/tasks.csv`] ?? "").split("\n");
  // The branch keeps its place, after the text. A column added since comes after it.
  expect(csv[0]).toContain(",text,branch,");
  expect(csv[0]!.split(",").indexOf("branch")).toBe(13);
  expect(csv[1]).toContain(',"feat/login",');
});

test("where the settings cannot be read as a task starts, the branch is not read", async ($, on) => {
  const w = world(on);
  const f = folder(on, { [`${ROOT}/.git/HEAD`]: "ref: refs/heads/acme-contract\n" });
  // Whether prompts are off cannot be seen as the task starts. By the time it ends, it can.
  w.failGet = "config";
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  w.failGet = null;
  await step($, 0);
  await finish($);
  expect(f[MONTH]).toContain('"actual":1.2');
  expect(f[MONTH]).not.toContain("acme");
});

test("a git file too large to be what it should be is not read for a branch", async ($, on) => {
  const w = world(on);
  // One line, as it should be, and far longer than any branch's name.
  const f = folder(on, { [`${ROOT}/.git/HEAD`]: `ref: refs/heads/${"x".repeat(5000)}\n` });
  w.store.config = { taskLimit: null };
  expect(await loggedTask($, f)).not.toContain('"branch"');
});

// ---------------------------------------------------------------- 0.7.0: a ledger a month, and pruning

test("a finished task is written to the ledger for its month, and a new month starts a new file", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.store.config = { taskLimit: null };
  await loggedTask($, f);
  expect(f[MONTH]).toContain('"day":"2025-11-24"');
  expect(f[OLD_LEDGER]).toBe(undefined);
  // Ten days on it is December.
  w.now += 10 * DAY;
  await $.turn.start({ turnId: "t2", text: "fix the bug" });
  await step($, 0, "t2");
  await finish($, "t2");
  expect(f[`${DATA}/ledger-2025-12.jsonl`]).toContain('"day":"2025-12-04"');
  expect(f[MONTH]!.trim().split("\n").length).toBe(1);
});

test("a ledger from before the monthly files is left where it is, and still counted", async ($, on) => {
  const w = world(on);
  const before = `${logged({ actual: 2, tier: "opus" })}\n`;
  const f = folder(on, { [OLD_LEDGER]: before });
  w.store.config = { taskLimit: null };
  await loggedTask($, f);
  expect(f[OLD_LEDGER]).toBe(before);
  // $2.00 from before and $1.20 now.
  expect((await $.command.run(spend("report text"))).text).toContain(
    "This week: $3.20 over 2 tasks",
  );
});

/** Ledgers holding five tasks: three from long ago, and two recent. One file mixes both. */
const mixedLedgers = () => ({
  [OLD_LEDGER]: `${logged({ day: "2025-08-01", actual: 1 })}\n`,
  [`${DATA}/ledger-2025-09.jsonl`]: `${logged({ day: "2025-09-10", actual: 2 })}\n`,
  [`${DATA}/ledger-2025-10.jsonl`]: `${[
    logged({ day: "2025-10-01", actual: 3 }),
    logged({ day: "2025-10-28", actual: 4 }),
  ].join("\n")}\n`,
  [MONTH]: `${logged({ day: "2025-11-20", actual: 5 })}\nnot a task\n`,
});

test("/spend prune asks, then removes tasks older than the days given and nothing else", async ($, on) => {
  const w = world(on, ["Remove them"]);
  const f = versioned(on, mixedLedgers()).f;
  const out = (await $.command.run(spend("prune 30"))).text;
  // Thirty days before 24 November is 25 October.
  expect(w.asked[0]).toContain("3 tasks from before 2025-10-25");
  expect(w.options[0]).toEqual(["Remove them", "Keep them"]);
  expect(out).toContain("Removed 3 tasks");
  expect(out).toContain("2 are kept");
  // Files with nothing left are gone. The one that mixed old and new keeps its new line.
  expect(f[OLD_LEDGER]).toBe(undefined);
  expect(f[`${DATA}/ledger-2025-09.jsonl`]).toBe(undefined);
  expect(f[`${DATA}/ledger-2025-10.jsonl`]).toBe(`${logged({ day: "2025-10-28", actual: 4 })}\n`);
  // A file with nothing to remove is not touched, down to the line that is no task.
  expect(f[MONTH]).toBe(mixedLedgers()[MONTH]);
});

test("/spend prune removes nothing when the answer is no, or there is none", async ($, on) => {
  const w = world(on, ["Keep them"]);
  const f = versioned(on, mixedLedgers()).f;
  expect((await $.command.run(spend("prune 30"))).text).toContain("Nothing was removed");
  // The second time nobody answers.
  expect((await $.command.run(spend("prune 30"))).text).toContain("Nothing was removed");
  expect(w.asked.length).toBe(2);
  expect(f).toEqual(mixedLedgers());
});

test("/spend prune says so when nothing is old enough, and asks nothing", async ($, on) => {
  const w = world(on, ["Remove them"]);
  const f = versioned(on, mixedLedgers()).f;
  expect((await $.command.run(spend("prune 365"))).text).toContain(
    "No tasks are older than 365 days",
  );
  expect(w.asked.length).toBe(0);
  expect(f).toEqual(mixedLedgers());
});

test("/spend prune needs a whole number of days, and other words after prune are a task", async ($, on) => {
  const w = world(on, ["Remove them"]);
  const f = versioned(on, mixedLedgers()).f;
  // A number of days too large to be a date would otherwise match every task there is.
  for (const typed of ["prune", "prune 0", "prune 1,000", "prune ninety", "prune 999999999"])
    expect((await $.command.run(spend(typed))).text).toContain("whole number of days");
  expect((await $.command.run(spend("prune the dead feature flags"))).text).toContain(
    "Estimate for this",
  );
  expect(w.asked.length).toBe(0);
  expect(f).toEqual(mixedLedgers());
});

test("a task logged while old ones are being removed is kept", async ($, on) => {
  const w = world(on, ["Remove them"]);
  const old = logged({ day: "2025-10-01", actual: 3 });
  const kept = logged({ day: "2025-10-28", actual: 4 });
  const path = `${DATA}/ledger-2025-10.jsonl`;
  const d = versioned(on, { [path]: `${old}\n${kept}\n` });
  // Another session adds a line after the file was read to be pruned, before it is written back.
  const theirs = logged({ day: "2025-11-24", actual: 7.7, text: "the other session's task" });
  let reads = 0;
  w.whileAsked = async () => {
    d.afterRead = () => {
      reads += 1;
      d.put(path, `${d.f[path]}${theirs}\n`);
    };
  };
  await $.command.run(spend("prune 30"));
  expect(reads).toBe(1);
  expect(d.f[path]).toBe(`${kept}\n${theirs}\n`);
});

test("a line that has a day and is no task is not pruned", async ($, on) => {
  world(on, ["Remove them"]);
  const note = '{"day":"2025-01-01","note":"imported from the old machine"}';
  const blank = '{"day":"","actual":1,"kind":"code"}';
  const path = `${DATA}/ledger-2025-01.jsonl`;
  const old = logged({ day: "2025-01-05", actual: 3 });
  const f = versioned(on, { [path]: `${note}\n${blank}\n${old}\n` }).f;
  expect((await $.command.run(spend("prune 30"))).text).toContain("Removed 1 task ");
  expect(f[path]).toBe(`${note}\n${blank}\n`);
});

test("a ledger that cannot be written on a condition is not pruned", async ($, on) => {
  const w = world(on, ["Remove them"]);
  // This folder's files carry no version, so a write cannot be made to depend on one.
  const f = folder(on, mixedLedgers());
  const out = (await $.command.run(spend("prune 30"))).text;
  expect(out).toContain("could not be changed");
  expect(out).toContain("Removed 0 tasks");
  expect(f).toEqual(mixedLedgers());
  expect(w.asked.length).toBe(1);
});

test("with a ledger that cannot be read, nothing is asked and nothing is removed", async ($, on) => {
  const w = world(on, ["Remove them"]);
  const d = versioned(on, mixedLedgers());
  d.failRead = `${DATA}/ledger-2025-09.jsonl`;
  const out = (await $.command.run(spend("prune 30"))).text;
  // The count to confirm would leave that file out: no question is put on a partial count.
  expect(out).toContain("could not be read");
  expect(out).toContain("nothing was removed");
  expect(w.asked.length).toBe(0);
  expect(d.f).toEqual(mixedLedgers());
});

// ---------------------------------------------------------------- 0.7.0: a weekly and a monthly budget together

/** Wednesday 26 November, with $49 spent this week and $149 this month. */
function midWeek(w: any): void {
  w.now += 2 * DAY;
  w.store.spend = {
    days: { "2025-11-10": 100, "2025-11-24": 30, "2025-11-25": 19 },
    sess: { s1: 0 },
  };
}

test("a weekly and a monthly budget can both be set, and the settings show both", async ($, on) => {
  const w = world(on);
  await $.command.run(spend("set weekly 50"));
  const out = (await $.command.run(spend("set monthly 400"))).text;
  expect(out).toContain("$50.00 a week and $400.00 a month");
  const c = w.store.config as any;
  expect([c.weekly, c.monthly]).toEqual([50, 400]);
  // Turning one off leaves the other.
  await $.command.run(spend("set weekly off"));
  expect([(w.store.config as any).weekly, (w.store.config as any).monthly]).toEqual([null, 400]);
});

test("a task pauses at the weekly budget while the monthly one has room", async ($, on) => {
  const w = world(on, ["Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 50, monthly: 400 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $50.20 this week
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("spend this week is about $50.20, at the $50.00 weekly budget");
});

test("a task pauses at the monthly budget while the weekly one has room", async ($, on) => {
  const w = world(on, ["Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 500, monthly: 150 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $150.20 this month
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("spend this month is about $150.20, at the $150.00 monthly budget");
});

test("carrying on past the weekly budget still stops at the monthly one", async ($, on) => {
  const w = world(on, ["Carry on today", "Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 50, monthly: 150 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(2);
  expect(w.asked[0]).toContain("weekly budget");
  expect(w.asked[1]).toContain("monthly budget");
});

test("a longer budget stored before both could be set still loads, and is stored the new way", async ($, on) => {
  const w = world(on);
  w.store.config = { period: { kind: "month", usd: 400 } };
  const out = (await $.command.run(spend("set weekly 50"))).text;
  expect(out).toContain("$50.00 a week and $400.00 a month");
  const c = w.store.config as any;
  expect([c.weekly, c.monthly]).toEqual([50, 400]);
  expect("period" in c).toBe(false);
});

test("the home pane shows each longer budget, and the tighter of what they leave for today", async ($, on) => {
  const w = world(on);
  w.now += 2 * DAY;
  w.store.config = { weekly: 70, monthly: 400 };
  w.store.spend = { days: { "2025-11-24": 20, "2025-11-25": 10 }, sess: { s1: 0 } };
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /This week \$30\.00 of \$70\.00/ })).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /This month \$30\.00 of \$400\.00/ })).toBeTruthy();
  // The week leaves $40 for five days, $8.00 a day. The month leaves $370 for the same five, $74.00.
  expect(await ui.find({ type: "Text", text: /Safe to spend today: \$8\.00/ })).toBeTruthy();
  await ui.unmount();
});

const budgetNotices = (w: any) => w.toasts.filter((t: string) => t.includes("daily budget"));

test("/spend set warn chooses the shares of a budget at which a notice is given", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, dailyBudget: 10 };
  expect((await $.command.run(spend("set warn 50,80"))).text).toContain("notices at 50% and 80%");
  expect((w.store.config as any).warnAt).toEqual([50, 80]);
  w.stepUsd = 3;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $3.00: 30%
  expect(budgetNotices(w).length).toBe(0);
  await step($, 1); // $6.00: past 50%
  expect(budgetNotices(w).length).toBe(1);
  await step($, 2); // $9.00: past 80%
  expect(budgetNotices(w).length).toBe(2);
  expect((w.store.noticed as any).dayPct).toBe(80);
});

test("a budget that passes two shares at once gives one notice, and warn off gives none", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, dailyBudget: 10, warnAt: [50, 80] };
  w.stepUsd = 9;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $9.00 in one request: past both
  expect(budgetNotices(w).length).toBe(1);
  await finish($);
  w.now += DAY;
  expect((await $.command.run(spend("set warn off"))).text).toContain("no notices");
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  expect(budgetNotices(w).length).toBe(1);
});

test("/spend set warn takes whole shares between 1 and 99", async ($, on) => {
  const w = world(on);
  for (const typed of ["warn 150", "warn half", "warn 0", "warn 12.5", "warn 100"])
    expect((await $.command.run(spend(`set ${typed}`))).text).toContain("shares");
  expect(w.store.config).toBe(undefined);
  // Given in any order, with spaces or commas.
  await $.command.run(spend("set warn 90 50, 75"));
  expect((w.store.config as any).warnAt).toEqual([50, 75, 90]);
  // And with the sign people write a share with.
  await $.command.run(spend("set warn 50%, 80%"));
  expect((w.store.config as any).warnAt).toEqual([50, 80]);
});

test("a weekly budget lowered in another session is the one the next request is held to", async ($, on) => {
  const w = world(on, ["Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 100 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $50.20 this week, of $100
  // Another session halves the budget.
  w.put("config", { taskLimit: null, weekly: 50 });
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("at the $50.00 weekly budget");
});

test("a notice is given when spend lands exactly on a chosen share", async ($, on) => {
  const w = world(on);
  // 90% of $1.10 is $0.99, which a computer works out as a hair more.
  w.store.config = { taskLimit: null, dailyBudget: 1.1, warnAt: [90] };
  w.stepUsd = 0.99;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(w.toasts.filter((t) => t.includes("daily budget")).length).toBe(1);
});

// ---------------------------------------------------------------- 0.8.0: yesterday, said the next morning

/** Tuesday 25 November, with Monday's tasks on record and nothing to say of last week. */
function tuesdayAfter(w: any, on: any, mondayUsd: number, rows: string[]): void {
  w.now += DAY;
  w.store.welcomed = true;
  w.store.spend = { days: { "2025-11-24": mondayUsd }, sess: {} };
  folder(on, rows.length ? { [MONTH]: `${rows.join("\n")}\n` } : {});
}
const yesterdays = (w: any) => w.toasts.filter((t: string) => t.includes("yesterday"));

test("on a day's first session, what yesterday cost is said once", async ($, on) => {
  const w = world(on);
  tuesdayAfter(w, on, 3.6, [
    logged({ day: "2025-11-24", actual: 2.4 }),
    logged({ day: "2025-11-24", actual: 1.2 }),
  ]);
  await start($);
  expect(yesterdays(w)).toEqual(["Cost Guard: yesterday cost $3.60 over 2 tasks."]);
  await start($); // a second session the same day
  expect(yesterdays(w).length).toBe(1);
  // The next day has a yesterday with nothing spent.
  w.now += DAY;
  await start($);
  expect(yesterdays(w).length).toBe(1);
});

test("a cheap yesterday is not announced, nor any with tips off", async ($, on) => {
  const w = world(on);
  // Under the $1 at which the band would have shown.
  tuesdayAfter(w, on, 0.6, [logged({ day: "2025-11-24", actual: 0.6 })]);
  await start($);
  expect(yesterdays(w).length).toBe(0);
  w.store.spend = { days: { "2025-11-24": 3.6 }, sess: {} };
  w.store.config = { tips: false };
  await start($);
  expect(yesterdays(w).length).toBe(0);
});

test("yesterday's cost is said without a count where its tasks are no longer on record", async ($, on) => {
  const w = world(on);
  tuesdayAfter(w, on, 3.6, []);
  await start($);
  expect(yesterdays(w)).toEqual(["Cost Guard: yesterday cost $3.60."]);
});

test("on a Monday that has last week to tell, yesterday is not told as well", async ($, on) => {
  const w = world(on);
  w.store.welcomed = true;
  w.store.spend = { days: { "2025-11-23": 9 }, sess: {} };
  folder(on, { [OLD_LEDGER]: `${logged({ day: "2025-11-23", actual: 9 })}\n` });
  await start($);
  expect(w.toasts.filter((t) => t.includes("last week")).length).toBe(1);
  expect(yesterdays(w).length).toBe(0);
  // Nor on a second session that Monday, when last week has been told already.
  await start($);
  expect(yesterdays(w).length).toBe(0);
});

test("yesterday's cost is said without a count when the tasks on record do not add up to it", async ($, on) => {
  const w = world(on);
  // $6.00 was spent on Monday, and the one task that finished that day cost $2.40 of it:
  // the rest belongs to a task that ran past midnight.
  tuesdayAfter(w, on, 6, [logged({ day: "2025-11-24", actual: 2.4 })]);
  await start($);
  expect(yesterdays(w)).toEqual(["Cost Guard: yesterday cost $6.00."]);
});

// ---------------------------------------------------------------- 0.8.0: a lapsed cache, asked about first

/** A request that wrote a 600k-token chat to the cache, for five minutes or for an hour. */
const wrote = (lifetime: "5m" | "1h", tokens = 600_000) => ({
  input_tokens: 0,
  output_tokens: 100,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: tokens,
  ephemeral_5m_input_tokens: lifetime === "5m" ? tokens : 0,
  ephemeral_1h_input_tokens: lifetime === "1h" ? tokens : 0,
  model: "claude-opus-5-6",
});

/** A long chat whose last request was some minutes ago, and a new prompt in it. */
async function backAfter($: any, w: any, minutes: number, usage: object = wrote("5m")) {
  w.store.config = { taskLimit: null, ...(w.store.config as object) };
  w.usage = usage;
  await $.turn.start({ turnId: "t0", text: "carry on with the refactor" });
  await step($, 0, "t0");
  await finish($, "t0");
  w.now += minutes * MINUTE;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
}
const lapseAsked = (w: any) => w.asked.filter((q: string) => q.includes("prompt cache"));

test("coming back to a long chat after its cache has lapsed, the cost is asked about before it is paid", async ($, on) => {
  const w = world(on, ["Send it"]);
  await backAfter($, w, 6);
  // Deep in the chat, and writing all of it again: the request the note after the fact is for.
  await lapsedStep($);
  expect(lapseAsked(w).length).toBe(1);
  expect(lapseAsked(w)[0]).toContain("6 minutes ago");
  expect(lapseAsked(w)[0]).toContain("lasts 5");
  // 600k tokens written at Opus 5.6's $5.00 a million where reading them would be $0.20: 0.6 x 4.80.
  expect(lapseAsked(w)[0]).toContain("about $2.88 more");
  expect(w.options.at(-1)).toEqual(["Send it", "Stop, and compact first"]);
  expect(w.modelCalls).toBe(2);
  // Asked once: the task's next request is not asked about, and no note repeats it after.
  expect(await step($, 1)).toBe("");
  expect(lapseAsked(w).length).toBe(1);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /cache had lapsed/ })).toBeFalsy();
  await band.unmount();
});

test("choosing to compact first sends nothing", async ($, on) => {
  const w = world(on, ["Stop, and compact first"]);
  await backAfter($, w, 6);
  expect(await step($, 0)).toContain("Cost Guard did not start this task");
  expect(w.modelCalls).toBe(1);
  expect(w.toasts.some((t) => t.includes("/compact"))).toBe(true);
});

test("inside the cache's lifetime nothing is asked", async ($, on) => {
  const w = world(on);
  await backAfter($, w, 4);
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("on the hour-long cache the question waits an hour, and prices the dearer write", async ($, on) => {
  const w = world(on, ["Send it"]);
  await backAfter($, w, 6, wrote("1h"));
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
  await finish($);
  w.now += 61 * MINUTE;
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  expect(await step($, 0, "t2")).toBe("");
  expect(lapseAsked(w).length).toBe(1);
  expect(lapseAsked(w)[0]).toContain("lasts 60");
  // An hour-long write is twice the input price, $8.00 a million: 0.6 x 7.80.
  expect(lapseAsked(w)[0]).toContain("about $4.68 more");
});

test("a lapse that would cost under a dollar is not asked about", async ($, on) => {
  const w = world(on);
  // 100k tokens: 0.1 x 4.80 is $0.48.
  await backAfter($, w, 6, wrote("5m", 100_000));
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("the question is not asked with that kind of tip turned off", async ($, on) => {
  const w = world(on);
  await $.command.run(spend("tips off cache"));
  await backAfter($, w, 6);
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("the question is not asked where the cache's lifetime was never reported", async ($, on) => {
  const w = world(on);
  // A request that names no lifetime for what it wrote: nothing is known of when it lapses.
  const { ephemeral_5m_input_tokens: _a, ephemeral_1h_input_tokens: _b, ...unnamed } = wrote("5m");
  await backAfter($, w, 6, unnamed);
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("where part of the chat is cached for five minutes and part for an hour, each lapses in its own time", async ($, on) => {
  const w = world(on, ["Send it"]);
  // Half of what was written lasts five minutes and half an hour.
  const mixed = {
    ...wrote("5m"),
    ephemeral_5m_input_tokens: 300_000,
    ephemeral_1h_input_tokens: 300_000,
  };
  await backAfter($, w, 6, mixed);
  expect(await step($, 0)).toBe("");
  // Only the five-minute half has lapsed: 0.3 x 4.80.
  expect(lapseAsked(w).length).toBe(1);
  expect(lapseAsked(w)[0]).toContain("about $1.44 more");
  expect(lapseAsked(w)[0]).toContain("lasts 5");
});

test("input that was never cached is not counted as lost with the cache", async ($, on) => {
  const w = world(on);
  // 200k tokens sent plain and 100k written to the cache: only the 100k can lapse, 0.1 x 4.80.
  await backAfter($, w, 6, { ...wrote("5m", 100_000), input_tokens: 200_000 });
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

// ---------------------------------------------------------------- 0.8.0: a correction from an invoice

/** October 2025 on record: $60 on the 5th and $40 on the 20th. */
const october = (w: any) => {
  w.store.spend = { days: { "2025-10-05": 60, "2025-10-20": 40 }, sess: { s1: 0 } };
};

test("/spend reconcile sets what was counted beside an invoice, and offers the correction", async ($, on) => {
  const w = world(on, ["Count 8% more from now on"]);
  const d = disk(on);
  october(w);
  w.store.config = { taskLimit: null };
  const out = (await $.command.run(spend("reconcile 2025-10 108"))).text;
  expect(w.asked[0]).toContain("counted $100.00 for 2025-10");
  expect(w.asked[0]).toContain("invoice of $108.00 is 8% more");
  // Spend on another computer would make the correction wrong, and is said before it is taken.
  expect(w.asked[0]).toContain("another computer");
  expect(w.options[0]).toEqual(["Count 8% more from now on", "Leave it as it is"]);
  expect((w.store.config as any).correction).toBe(1.08);
  expect(out).toContain("corrected by +8% to match an invoice");
  // A $1.20 request now counts as $1.296.
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await finish($);
  expect(d.ledger).toContain('"actual":1.296');
});

test("a correction is not made when it is declined, and /spend reconcile off removes one", async ($, on) => {
  const w = world(on, ["Leave it as it is"]);
  october(w);
  expect((await $.command.run(spend("reconcile 2025-10 108"))).text).toContain(
    "Nothing was changed",
  );
  // Nobody answers the second time.
  expect((await $.command.run(spend("reconcile 2025-10 108"))).text).toContain(
    "Nothing was changed",
  );
  expect(w.store.config).toBe(undefined);
  w.store.config = { correction: 0.9 };
  const out = (await $.command.run(spend("reconcile off"))).text;
  expect(out).toContain("correction is removed");
  expect((w.store.config as any).correction).toBe(1);
  expect(out).not.toContain("corrected by");
});

test("an invoice far from what was counted is not taken for a correction", async ($, on) => {
  const w = world(on, ["Count 200% more from now on"]);
  october(w);
  const out = (await $.command.run(spend("reconcile 2025-10 300"))).text;
  expect(out).toContain("3.0 times what was counted");
  expect(w.asked.length).toBe(0);
  expect(w.store.config).toBe(undefined);
});

test("/spend reconcile says why when there is nothing to set an invoice beside", async ($, on) => {
  const w = world(on, ["Count 8% more from now on"]);
  october(w);
  expect((await $.command.run(spend("reconcile"))).text).toContain(
    "/spend reconcile 2026-11 412.50",
  );
  // Nothing was counted in September, this month is not over, and an amount is read whole.
  expect((await $.command.run(spend("reconcile 2025-09 50"))).text).toContain("counted nothing");
  expect((await $.command.run(spend("reconcile 2025-11 50"))).text).toContain("not over");
  expect((await $.command.run(spend("reconcile 2025-10 1,080"))).text).toContain("plain number");
  // An invoice that already matches leaves nothing to correct.
  expect((await $.command.run(spend("reconcile 2025-10 100.40"))).text).toContain("already");
  w.store.config = { basis: "subscription" };
  expect((await $.command.run(spend("reconcile 2025-10 108"))).text).toContain("subscription");
  expect(w.asked.length).toBe(0);
});

test("a correction is taken with a discount, not in place of it", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  // Half price, then a tenth more: $1.20 at list is $0.60, and $0.66 corrected.
  w.store.config = { taskLimit: null, basis: "discount", discountPct: 50, correction: 1.1 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await finish($);
  expect(d.ledger).toContain('"actual":0.66');
});

test("a task that begins with the word reconcile is still a task", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("reconcile the two ledgers by hand"))).text).toContain(
    "Estimate for this",
  );
});

test("a correction does not carry over to a subscription", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  w.store.config = { taskLimit: null, basis: "subscription", correction: 1.5 };
  expect((await $.command.run(spend("set alert 1"))).text).not.toContain("corrected");
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await finish($);
  expect(d.ledger).toContain('"actual":1.2');
});

test("reconciling the same month again does not add to the correction", async ($, on) => {
  const w = world(on, ["Count 8% more from now on"]);
  october(w);
  await $.command.run(spend("reconcile 2025-10 108"));
  expect((w.store.config as any).correction).toBe(1.08);
  // October was counted before any correction, so the same invoice gives the same answer.
  const out = (await $.command.run(spend("reconcile 2025-10 108"))).text;
  expect(out).toContain("already the correction");
  expect((w.store.config as any).correction).toBe(1.08);
  expect(w.asked.length).toBe(1);
});

test("a later month is reconciled on top of the correction it was counted under", async ($, on) => {
  const w = world(on, ["Count 8% more from now on", "Count 5% more from now on"]);
  october(w);
  await $.command.run(spend("reconcile 2025-10 108")); // on 24 November: 1.08 from here
  // December is counted at 1.08, and its invoice is still 5% over what was counted.
  w.now += 60 * DAY; // 23 January
  w.store.spend = { days: { "2025-12-10": 200 }, sess: { s1: 0 } };
  await $.command.run(spend("reconcile 2025-12 210"));
  // 1.08 x 1.05.
  expect((w.store.config as any).correction).toBe(1.134);
});

test("a month counted partly before a correction and partly after is not reconciled", async ($, on) => {
  const w = world(on, ["Count 8% more from now on", "Count 5% more from now on"]);
  october(w);
  await $.command.run(spend("reconcile 2025-10 108")); // takes effect on 24 November
  w.now += 30 * DAY; // 24 December
  w.store.spend = { days: { "2025-11-10": 100, "2025-11-28": 100 }, sess: { s1: 0 } };
  const out = (await $.command.run(spend("reconcile 2025-11 210"))).text;
  expect(out).toContain("changed during 2025-11");
  expect((w.store.config as any).correction).toBe(1.08);
  expect(w.asked.length).toBe(1);
});

test("a month whose first days are no longer kept is not reconciled", async ($, on) => {
  const w = world(on, ["Count 25% more from now on"]);
  // Daily totals are kept for 120 days: from 28 July, on 24 November. July is only part there.
  w.store.spend = { days: { "2025-07-30": 80 }, sess: { s1: 0 } };
  const out = (await $.command.run(spend("reconcile 2025-07 100"))).text;
  expect(out).toContain("no longer holds all of 2025-07");
  expect(w.asked.length).toBe(0);
});

test('"/spend reconcile off" with more after it is a task, and removes nothing', async ($, on) => {
  const w = world(on);
  w.store.config = { correction: 1.08 };
  expect((await $.command.run(spend("reconcile off balances"))).text).toContain(
    "Estimate for this",
  );
  expect((w.store.config as any).correction).toBe(1.08);
});

// ---------------------------------------------------------------- 0.8.0: subagent controls

/** Stands in for the engine starting a subagent: what it was started on, and how many were. */
function spawns(on: any, running: object[] = []) {
  const s = {
    models: [] as (string | undefined)[],
    running: running as object[],
    /** While set, a subagent does not finish starting until this settles. */
    hold: null as null | Promise<void>,
  };
  on("agent.spawn", async (_: unknown, e: any) => {
    s.models.push(e.model);
    const id = `a${s.models.length}`;
    // As the engine does: the new one is on the list from the moment it starts to start.
    s.running = [...s.running, { ...agent("pending", id), type: e.subagentType }];
    if (s.hold) await s.hold;
    s.running = s.running.map((x: any) => (x.id === id ? { ...x, status: "running" } : x));
    return { model: e.model ?? "x", agentId: id };
  });
  on("agent.list", () => ({ value: s.running }));
  return s;
}
const agent = (status: string, id = "r1") => ({
  id,
  description: "look",
  type: "general-purpose",
  status,
  kind: "local_agent",
});
/** Starts a subagent of a kind, asking for a model or none, under a chat on Sonnet unless said. */
const spawn = ($: any, subagentType: string, model?: string, parentModel = "claude-sonnet-5-6") =>
  $.agent.spawn({
    prompt: "look around",
    description: "look",
    subagentType,
    model,
    parentModel,
  } as never);

test("a kind of subagent can be given a cheaper model, and others are left alone", async ($, on) => {
  const w = world(on);
  const s = spawns(on);
  const out = (await $.command.run(spend("set agent Explore haiku"))).text;
  expect(out).toContain("Explore subagents on haiku");
  expect((w.store.config as any).agentModels).toEqual({ Explore: "haiku" });
  await spawn($, "Explore");
  await spawn($, "general-purpose");
  expect(s.models).toEqual(["haiku", undefined]);
  // And taken away again.
  await $.command.run(spend("set agent Explore off"));
  await spawn($, "Explore");
  expect(s.models.at(-1)).toBe(undefined);
});

test("a model set for a kind of subagent never raises one", async ($, on) => {
  world(on);
  const s = spawns(on);
  await $.command.run(spend("set agent general-purpose sonnet"));
  // It asked for Haiku, which is cheaper than what the setting names.
  await spawn($, "general-purpose", "haiku");
  // Under a chat on Haiku, asking for nothing is asking for Haiku.
  await spawn($, "general-purpose", undefined, "claude-haiku-5-5");
  // Under a chat on Opus it would have run on Opus: Sonnet by the cap, and by the setting.
  await spawn($, "general-purpose", undefined, "claude-opus-5-6");
  expect(s.models).toEqual(["haiku", undefined, "sonnet"]);
});

test("/spend set agent takes a kind and haiku, sonnet or off", async ($, on) => {
  const w = world(on);
  for (const typed of ["agent", "agent Explore", "agent Explore opus", "agent Explore haiku fast"])
    expect((await $.command.run(spend(`set ${typed}`))).text).toContain("haiku or sonnet");
  expect(w.store.config).toBe(undefined);
});

test("no more subagents are started at once than the number allowed", async ($, on) => {
  const w = world(on);
  const s = spawns(on, [agent("running", "r1"), agent("completed", "r2")]);
  expect((await $.command.run(spend("set agents 2"))).text).toContain("2 subagents at once");
  // One is running, and one that has finished does not count: a second may start.
  const second = await spawn($, "general-purpose");
  expect(second.deny).toBe(undefined);
  // Two running now: the third is refused, and told why.
  const third = await spawn($, "general-purpose");
  expect(third.deny).toContain("2 subagents are already running");
  expect(s.models.length).toBe(1);
  await $.command.run(spend("set agents off"));
  expect((await spawn($, "general-purpose")).deny).toBe(undefined);
  expect((w.store.config as any).agentsAtOnce).toBe(null);
  expect(s.models.length).toBe(2);
});

test("subagents started in the same moment are counted against the number allowed together", async ($, on) => {
  world(on);
  const s = spawns(on, [agent("running")]);
  await $.command.run(spend("set agents 2"));
  let release = () => {};
  s.hold = new Promise<void>((done) => (release = done));
  // Two ask at once, with one running and room for one more.
  const first = spawn($, "general-purpose");
  await settle();
  const second = spawn($, "general-purpose");
  await settle();
  release();
  const got = await Promise.all([first, second]);
  expect(got.filter((r: any) => r.deny !== undefined).length).toBe(1);
  expect(s.models.length).toBe(1);
});

test("the number of subagents at once is a whole number, and a fork is never refused", async ($, on) => {
  const w = world(on);
  spawns(on, [agent("running"), agent("running", "r2")]);
  expect((await $.command.run(spend("set agents 2.5"))).text).toContain("whole number");
  expect(w.store.config).toBe(undefined);
  await $.command.run(spend("set agents 1"));
  // A fork carries on the chat's own work; it is not one more helper.
  expect((await spawn($, "fork")).deny).toBe(undefined);
});

test("a subagent that is still starting is counted once, not twice", async ($, on) => {
  world(on);
  const s = spawns(on, [agent("running")]);
  await $.command.run(spend("set agents 3"));
  let release = () => {};
  s.hold = new Promise<void>((done) => (release = done));
  // One running and room for two more: both of these may start.
  const first = spawn($, "general-purpose");
  await settle();
  const second = spawn($, "general-purpose");
  await settle();
  release();
  s.hold = null;
  const got = await Promise.all([first, second]);
  expect(got.filter((r: any) => r.deny !== undefined).length).toBe(0);
  // And that is the three: a fourth is refused.
  expect((await spawn($, "general-purpose")).deny).toContain("3 subagents are already running");
});

test("a model in the settings that is neither haiku nor sonnet is not used", async ($, on) => {
  const w = world(on);
  const s = spawns(on);
  // Written into the settings by hand: nothing Cost Guard itself would save.
  w.store.config = { agentModels: { Explore: "claude-opus-5-6", Plan: "gpt" } };
  await spawn($, "Explore", undefined, "claude-opus-5-6");
  await spawn($, "Plan");
  // The cap on Opus still holds for the first, and the second is left alone.
  expect(s.models).toEqual(["sonnet", undefined]);
});

// ---------------------------------------------------------------- 0.8.0: a budget for a project

test("a budget set for a project pauses in that project and in no other", async ($, on) => {
  const w = world(on, ["Stop"]);
  const out = (await $.command.run(spend("set weekly 3 here"))).text;
  expect(out).toContain("in billing: $3.00 a week");
  // Kept with the day it was set, from which its spend is counted.
  expect((w.store.config as any).projects).toEqual({
    "/Users/me/work/billing": { weekly: 3, monthly: null, weeklyFrom: "2025-11-24" },
  });
  w.store.config = { ...(w.store.config as object), taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 2; i += 1) expect(await step($, i)).toBe(""); // $2.40 in billing
  // A third request like those would make $3.60: paused before it is sent.
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain(
    "spend this week in billing is about $2.40 of the $3.00 weekly budget for billing",
  );
  await finish($);
  // A session in another project spends past that amount without a word.
  w.root = "/Users/me/work/site";
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) expect(await step($, i, "t2")).toBe("");
  expect(w.asked.length).toBe(1);
  await finish($, "t2");
  // And what was spent there is not counted against billing: back in it, the total is as it was left.
  w.root = "/Users/me/work/billing";
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({ type: "Text", text: /This week in billing \$2\.40 of \$3\.00/ }),
  ).toBeTruthy();
  await ui.unmount();
});

test("a project's budget and the overall one are each held to, and shown, by themselves", async ($, on) => {
  const w = world(on, ["Carry on today"]);
  w.store.config = {
    taskLimit: null,
    weekly: 100,
    projects: { "/Users/me/work/billing": { weekly: 3, monthly: null } },
  };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 3; i += 1) await step($, i);
  // Carrying on past the project's budget for today leaves the overall one in force.
  expect(await step($, 3)).toBe("");
  expect(w.asked.length).toBe(1);
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /This week \$4\.80 of \$100\.00/ })).toBeTruthy();
  expect(
    await ui.find({ type: "Text", text: /This week in billing \$4\.80 of \$3\.00/ }),
  ).toBeTruthy();
  await ui.unmount();
});

test("a worktree or a subfolder of a repository counts as the repository's project", async ($, on) => {
  const w = world(on, ["Stop"]);
  // The session is in a worktree. Its repository's main folder is the project.
  w.root = "/Users/me/work/billing-wt";
  w.repo = "/Users/me/work/billing";
  const f = folder(on, {
    "/Users/me/work/billing-wt/.git": "gitdir: /Users/me/work/billing/.git/worktrees/wt\n",
    "/Users/me/work/billing/.git/worktrees/wt/HEAD": "ref: refs/heads/fix/totals\n",
  });
  await $.command.run(spend("set weekly 3 here"));
  expect(Object.keys((w.store.config as any).projects)).toEqual(["/Users/me/work/billing"]);
  w.store.config = { ...(w.store.config as object), taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  for (let i = 0; i < 3; i += 1) await step($, i);
  expect(await step($, 3)).toContain("Cost Guard paused");
  await finish($);
  // Logged under the repository, with the branch the worktree itself is on.
  expect(f[MONTH]).toContain('"project":"/Users/me/work/billing"');
  expect(f[MONTH]).toContain('"branch":"fix/totals"');
});

test("a project's budget is taken away by itself, and no folder is recorded where none has a budget", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await finish($);
  // Nothing has a budget, so spend is counted by day alone.
  expect((w.store.spend as any).projects).toBe(undefined);
  await $.command.run(spend("set weekly 100"));
  await $.command.run(spend("set monthly 40 here"));
  await $.command.run(spend("set weekly 9 here"));
  await $.command.run(spend("set weekly off here"));
  const c = w.store.config as any;
  expect(c.weekly).toBe(100);
  expect(c.projects["/Users/me/work/billing"]).toEqual({
    weekly: null,
    monthly: 40,
    monthlyFrom: "2025-11-24",
  });
  // With its last budget gone, the project is no longer in the settings.
  const out = (await $.command.run(spend("set monthly off here"))).text;
  expect((w.store.config as any).projects).toEqual({});
  expect(out).not.toContain("in billing");
});

/** The home pane's line for the project's budget this week. */
async function billingWeek($: any): Promise<string> {
  await $.command.run(spend(""));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  const line = (await ui.find({ type: "Text", text: /This week in billing/ }))?.text ?? "";
  await ui.unmount();
  return line;
}
const BILLING = "/Users/me/work/billing";

test("settings that cannot be read for a moment do not lose what a project has spent", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, projects: { [BILLING]: { weekly: 100, monthly: null } } };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $2.40 in billing
  w.failGet = "config";
  await step($, 2); // counted into the day, with no project to count it under
  w.failGet = null;
  await step($, 3);
  // The $2.40 from before is still there, with the $1.20 since.
  expect(await billingWeek($)).toContain("This week in billing $3.60 of $100.00");
});

test("taking away a project's last budget takes away what was kept for it", async ($, on) => {
  const w = world(on, ["Carry on today"]);
  w.store.config = { taskLimit: null, projects: { [BILLING]: { weekly: 3, monthly: null } } };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 3; i += 1) await step($, i); // $3.60, past 80% on the way
  await finish($);
  expect(Object.keys((w.store.noticed as any).periods)).toEqual([`week@${BILLING}`]);
  await $.command.run(spend("set weekly off here"));
  // Neither its spend nor the mark of its notice is kept, and with them its folder's path.
  expect((w.store.spend as any).projects).toBe(undefined);
  expect((w.store.noticed as any).periods).toEqual({});
  // Set again, it starts from nothing.
  await $.command.run(spend("set weekly 3 here"));
  expect(await billingWeek($)).toContain("This week in billing $0.00 of $3.00");
});

test("a second budget for a project does not count what was spent before it was set", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  await $.command.run(spend("set monthly 100 here"));
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 3; i += 1) await step($, i); // $3.60 on Monday
  await finish($);
  w.now += DAY;
  // A weekly budget from Tuesday: Monday's $3.60 is the month's, not this one's.
  await $.command.run(spend("set weekly 3 here"));
  expect(await billingWeek($)).toContain("This week in billing $0.00 of $3.00");
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  expect(await step($, 0, "t2")).toBe("");
  expect(w.asked.length).toBe(0);
});

// ---------------------------------------------------------------- 0.8.0: standing rules

/** A short chat on Opus 5.6, and a prompt the small model calls a medium piece of writing: routine. */
async function routinePrompt($: any, w: any, on: any, more: object = {}): Promise<void> {
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3, ...more };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 20_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
}

test("a tip taken three times offers Always, and Always makes it a rule", async ($, on) => {
  const w = world(on);
  w.store.tips = { model: { yes: 3, no: 0 } };
  await routinePrompt($, w, on);
  expect(await tipSoon($, "tip-always")).toBeTruthy();
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  await band.press({ key: "tip-always" });
  await band.unmount();
  expect((w.store.config as any).rules).toEqual(["model"]);
  expect(w.toasts.some((t) => t.includes("/spend rules"))).toBe(true);
  // It is also a yes to this tip: the task goes to Sonnet.
  await step($, 0);
  expect(w.models.at(-1)).toBe("sonnet");
  expect((w.store.tips as any).model.yes).toBe(4);
});

test("Always is not offered for a tip taken fewer than three times", async ($, on) => {
  const w = world(on);
  w.store.tips = { model: { yes: 2, no: 0 } };
  await routinePrompt($, w, on);
  expect(await tipSoon($)).toBeTruthy();
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-always" })).toBeFalsy();
  await band.unmount();
});

test("with the rule, a routine task starts on Sonnet without a press, and one press undoes it", async ($, on) => {
  const w = world(on);
  await routinePrompt($, w, on, { rules: ["model"] });
  // No waiting here for the small model: the first request does that itself.
  await step($, 0);
  expect(w.models.at(-1)).toBe("sonnet");
  let band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /on Sonnet by your standing rule/ })).toBeTruthy();
  await band.press({ key: "tip-undo" });
  await band.unmount();
  await step($, 1);
  expect(w.models.at(-1)).toBe("opus");
  band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-undo" })).toBeFalsy();
  await band.unmount();
  // A rule acting is not a tip taken or declined.
  expect(w.store.tips).toBe(undefined);
});

test("the rule is not applied where the chat is too long for the switch to pay", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3, rules: ["model"] };
  // 400k tokens of chat: reading them afresh on Sonnet costs more than the task would save.
  await chatSoFar($, w, "claude-opus-5-6", undefined, 400_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await step($, 0);
  expect(w.models.at(-1)).toBe("opus");
});

test("the rule leaves a task that is not routine on the chat's model", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code large clear");
  w.store.config = { alertUsd: 0.3, taskLimit: null, rules: ["model"] };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 20_000);
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  await step($, 0);
  expect(w.models.at(-1)).toBe("opus");
});

test("with sizing off a rule has nothing to go by, and holds nothing up", async ($, on) => {
  const w = world(on);
  w.store.config = { sizing: false, rules: ["model"] };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 20_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await step($, 0);
  expect(w.models.at(-1)).toBe("opus");
});

test("a rule for effort starts a small task at medium effort", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01, rules: ["effort"] };
  w.stepUsd = 0.1;
  // The chat runs on Sonnet at max effort.
  const first = { turnId: "t0", index: 0, model: "sonnet", effort: "max", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  const next = { turnId: "t1", index: 0, model: "sonnet", effort: "max", messageCount: 1 };
  for await (const c of $.turn.step(next as never)) void c;
  expect(w.efforts.at(-1)).toBe("medium");
});

test("/spend rules lists the rules, and turns one on or off", async ($, on) => {
  const w = world(on);
  let out = (await $.command.run(spend("rules"))).text;
  expect(out).toMatch(/model .*· off/);
  expect(out).toMatch(/effort .*· off/);
  await $.command.run(spend("rules on model"));
  expect((w.store.config as any).rules).toEqual(["model"]);
  out = (await $.command.run(spend("rules"))).text;
  expect(out).toMatch(/model .*· on/);
  await $.command.run(spend("rules off model"));
  expect((w.store.config as any).rules).toEqual([]);
  // Other words after "rules" are a task.
  expect((await $.command.run(spend("rules on gardening"))).text).toContain("Estimate for this");
  expect((await $.command.run(spend("rules of engagement for the review"))).text).toContain(
    "Estimate for this",
  );
});

test("a rule never raises a model: a chat moved to Haiku is left on Haiku", async ($, on) => {
  const w = world(on);
  await routinePrompt($, w, on, { rules: ["model"] });
  // The chat's last request was on Opus. The person has since moved it to Haiku.
  const first = { turnId: "t1", index: 0, model: "haiku", messageCount: 1 };
  for await (const c of $.turn.step(first as never)) void c;
  expect(w.models.at(-1)).toBe("haiku");
});

test("a rule never raises effort: a chat moved to low effort is left there", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01, rules: ["effort"] };
  w.stepUsd = 0.1;
  const before = { turnId: "t0", index: 0, model: "sonnet", effort: "max", messageCount: 1 };
  for await (const c of $.turn.step(before as never)) void c;
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  // Moved to low effort since: medium would be more, not less.
  const next = { turnId: "t1", index: 0, model: "sonnet", effort: "low", messageCount: 1 };
  for await (const c of $.turn.step(next as never)) void c;
  expect(w.efforts.at(-1)).toBe("low");
});

test("with a rule on, a prompt the small model sizes above the ask-first amount is still asked about", async ($, on) => {
  const w = world(on, ["Start with no limit"]);
  sizedAs(on, "code large clear");
  // By its words alone this is a $1.20 task. The small model says it is large.
  w.store.config = { askAbove: 2, rules: ["model"] };
  await $.turn.start({ turnId: "t1", text: "rework the billing module end to end" });
  await step($, 0);
  expect(w.asked.length).toBe(1);
  expect(w.asked[0]).toContain("large code task");
});

test("a rule's note and its Undo outlast the question before the task starts", async ($, on) => {
  const w = world(on, ["Start with no limit"]);
  await routinePrompt($, w, on, { rules: ["model"], askAbove: 0.1 });
  await step($, 0);
  expect(w.asked.length).toBe(1);
  // Asked about at Sonnet's price, with no second offer of Sonnet.
  expect(w.options[0]!.some((o) => o.includes("Sonnet"))).toBe(false);
  expect(w.models.at(-1)).toBe("sonnet");
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-undo" })).toBeTruthy();
  await band.unmount();
});

test("a rule does not act for a kind of tip that is turned off", async ($, on) => {
  const w = world(on);
  // As /spend tips off model leaves it.
  w.store.tips = { model: { yes: 3, no: 0, isOff: true } };
  await routinePrompt($, w, on, { rules: ["model"] });
  await step($, 0);
  expect(w.models.at(-1)).toBe("opus");
});

test("a rule's note goes when its task ends", async ($, on) => {
  const w = world(on);
  await routinePrompt($, w, on, { rules: ["model"] });
  await step($, 0);
  await finish($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /standing rule/ })).toBeFalsy();
  expect(await band.find({ type: "Button", key: "tip-undo" })).toBeFalsy();
  await band.unmount();
});

test("a rule that is settled while another question is open still acts on the first request", async ($, on) => {
  const w = world(on, ["Send it"]);
  sizedAs(on, "docs medium clear");
  w.store.config = { taskLimit: null, alertUsd: 0.1, rules: ["model"] };
  // A 60k-token chat whose cache has lapsed: asked about first, and the reading arrives meanwhile.
  w.usage = wrote("5m", 60_000);
  await $.turn.start({ turnId: "t0", text: "carry on with the refactor" });
  await step($, 0, "t0");
  await finish($, "t0");
  w.now += 6 * MINUTE;
  w.usage = null;
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  w.whileAsked = async () => {
    for (let i = 0; i < 20; i += 1) await settle();
  };
  await step($, 0);
  expect(lapseAsked(w).length).toBe(1);
  expect(w.models.at(-1)).toBe("sonnet");
});

// ---------------------------------------------------------------- 0.8.0: a cache that lapses part-way

/** A task whose first request wrote a 600k-token chat to the five-minute cache. */
async function longChatTask($: any, w: any, more: object = {}): Promise<void> {
  w.store.config = { taskLimit: null, ...more };
  w.usage = wrote("5m");
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
}

test("a cache that lapses part-way through a task is asked about before the request that pays", async ($, on) => {
  const w = world(on, ["Send it"]);
  await longChatTask($, w);
  expect(lapseAsked(w).length).toBe(0);
  // A command ran for six minutes. The chat's cache lasted five.
  w.now += 6 * MINUTE;
  expect(await step($, 1)).toBe("");
  expect(lapseAsked(w).length).toBe(1);
  expect(lapseAsked(w)[0]).toContain("about $2.88 more");
  expect(w.modelCalls).toBe(2);
  // Sent, and warm again: the next request is not asked about.
  expect(await step($, 2)).toBe("");
  expect(lapseAsked(w).length).toBe(1);
});

test("stopping to compact part-way is logged as that, and the stop says what to do", async ($, on) => {
  const w = world(on, ["Stop, and compact first"]);
  const d = disk(on);
  await longChatTask($, w);
  w.now += 6 * MINUTE;
  const text = await step($, 1);
  expect(text).toContain("Cost Guard stopped this task");
  expect(text).toContain("/compact");
  expect(w.modelCalls).toBe(1);
  await finish($);
  expect(d.ledger).toContain('"stoppedBy":"cache"');
});

test("a limit question left waiting past the cache's lifetime is followed by the question about the cache", async ($, on) => {
  const w = world(on, ["Add $5", "Stop, and compact first"]);
  // The $5 default limit.
  await longChatTask($, w, { taskLimit: 5 });
  for (let i = 1; i < 4; i += 1) await step($, i); // $4.80
  // The question at the limit waits six minutes for its answer.
  w.whileAsked = async () => {
    w.now += 6 * MINUTE;
    w.whileAsked = null;
  };
  const text = await step($, 4);
  // Five dollars were added, and then the request would have cost $2.88 more than that allows for.
  expect(w.asked.length).toBe(2);
  expect(w.asked[1]).toContain("prompt cache has lapsed");
  expect(text).toContain("/compact");
  expect(w.modelCalls).toBe(4);
});

test("a task that is wrapping up is not asked about the cache", async ($, on) => {
  const w = world(on, ["Wrap up"]);
  await longChatTask($, w, { taskLimit: 5 });
  for (let i = 1; i < 4; i += 1) await step($, i);
  w.whileAsked = async () => {
    w.now += 6 * MINUTE;
    w.whileAsked = null;
  };
  // Its last requests were asked for, whatever they cost.
  expect(await step($, 4)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("a task stopped because its question was closed says that is why", async ($, on) => {
  const w = world(on);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i);
  // Nobody picks an answer: the question is closed.
  expect(await step($, 4)).toContain("closed without an answer");
  expect(w.modelCalls).toBe(4);
});

test("a task stopped by choosing Stop does not say its question was closed", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) await step($, i);
  const text = await step($, 4);
  expect(text).toContain("Cost Guard paused this task");
  expect(text).not.toContain("closed without an answer");
  expect(w.asked.length).toBe(1);
});

test("time spent at the cache question is counted against the minutes a task may run", async ($, on) => {
  const w = world(on, ["Send it", "Stop the task"]);
  await longChatTask($, w, { minuteLimit: 30 });
  // Twenty-nine minutes in, the cache has long lapsed. The question about it waits three more.
  w.now += 29 * MINUTE;
  w.whileAsked = async () => {
    w.now += 3 * MINUTE;
    w.whileAsked = null;
  };
  const text = await step($, 1);
  expect(w.asked.length).toBe(2);
  expect(w.asked[0]).toContain("prompt cache has lapsed");
  // Thirty-two minutes now: past the thirty allowed, and asked about before anything is sent.
  expect(w.asked[1]).toContain("has run for 32 minutes");
  expect(text).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(1);
});

// ---------------------------------------------------------------- profiles

/** How many $1.20 requests of a tracked task go through before its limit asks. */
async function requestsBeforeAsked($: any, w: any): Promise<number> {
  // Setup asks questions of its own before the task starts.
  const before = w.asked.length;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 9; i += 1) {
    await step($, i);
    if (w.asked.length > before) return i;
  }
  return 9;
}

test("Daily driver is what everyone had before there were profiles", async ($, on) => {
  const w = world(on);
  const daily = PROFILES.daily;
  expect(daily.taskLimit).toBe(5);
  // A medium task is routine unless it is code or debugging.
  expect([...daily.routineMedium].sort()).toEqual(["data", "docs", "other", "research", "review"]);
  expect(daily.first).toEqual([]);
  // And with nothing chosen it is the profile in force: $4.80 after four requests, of $5.
  expect(await requestsBeforeAsked($, w)).toBe(4);
});

test("/spend profile operations gives the next task Operations' $3 limit", async ($, on) => {
  const w = world(on);
  const out = (await $.command.run(spend("profile operations"))).text;
  expect(out).toContain("Operations");
  expect((w.store.config as any).profile).toBe("operations");
  expect((w.store.config as any).profileBy).toBe("hand");
  // $2.40 after two requests: the third would pass $3.
  expect(await requestsBeforeAsked($, w)).toBe(2);
});

test("on Research a task gets an $8 limit", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "research" };
  // $7.20 after six requests: the seventh would pass $8.
  expect(await requestsBeforeAsked($, w)).toBe(6);
});

test("a task limit set by hand wins over the profile's", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "research" };
  await $.command.run(spend("set task 5"));
  expect(await requestsBeforeAsked($, w)).toBe(4);
});

test("a limit other than $5 stored before profiles is taken as set by hand", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "operations", taskLimit: 8 };
  expect(await requestsBeforeAsked($, w)).toBe(6);
});

test("a $5 limit stored before profiles is not taken as set by hand", async ($, on) => {
  const w = world(on);
  // Every setting was stored then, so the $5 everyone started with says nothing of a choice.
  w.store.config = { profile: "research", taskLimit: 5 };
  expect(await requestsBeforeAsked($, w)).toBe(6);
});

test("/spend set task profile gives the limit back to the profile", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "operations", taskLimit: 12 };
  const out = (await $.command.run(spend("set task profile"))).text;
  expect(out).toContain("Task limit $3.00 (Operations profile)");
  expect(await requestsBeforeAsked($, w)).toBe(2);
});

test("a limit answered in setup is one set by hand", async ($, on) => {
  const w = world(on, [
    "API or Enterprise at list prices",
    "$5",
    "No daily budget",
    "No longer budget",
  ]);
  w.store.config = { profile: "research" };
  await $.command.run(spend("setup"));
  expect(await requestsBeforeAsked($, w)).toBe(4);
});

test("a profile set for one project applies there", async ($, on) => {
  const w = world(on);
  const out = (await $.command.run(spend("profile operations here"))).text;
  expect(out).toContain("billing");
  expect((w.store.config as any).profiles).toEqual({ [BILLING]: "operations" });
  expect((w.store.config as any).profile).toBe("daily");
  expect(await requestsBeforeAsked($, w)).toBe(2);
});

test("a profile set for one project does not apply in another", async ($, on) => {
  const w = world(on);
  w.store.config = { profiles: { [BILLING]: "operations" } };
  // The name begins the same way, and it is another folder.
  w.root = "/Users/me/work/billing-archive";
  expect(await requestsBeforeAsked($, w)).toBe(4);
});

test("a folder below one with its own profile uses the nearest above it", async ($, on) => {
  const w = world(on);
  w.store.config = { profiles: { "/Users/me/work": "research", [BILLING]: "operations" } };
  w.root = `${BILLING}/api`;
  expect(await requestsBeforeAsked($, w)).toBe(2);
});

test("/spend profile clear here takes a project's own profile away", async ($, on) => {
  const w = world(on);
  w.store.config = { profiles: { [BILLING]: "operations", "/Users/me/work/site": "research" } };
  const out = (await $.command.run(spend("profile clear here"))).text;
  expect(out).toContain("Daily driver");
  expect((w.store.config as any).profiles).toEqual({ "/Users/me/work/site": "research" });
  expect(await requestsBeforeAsked($, w)).toBe(4);
});

test("no more than fifty projects keep a profile of their own, and the oldest goes first", async ($, on) => {
  const w = world(on);
  w.store.config = {
    profiles: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`/p/${i}`, "research"])),
  };
  await $.command.run(spend("profile operations here"));
  const kept = Object.keys((w.store.config as any).profiles);
  expect(kept.length).toBe(50);
  expect(kept).not.toContain("/p/0");
  expect(kept).toContain("/p/1");
  expect(kept.at(-1)).toBe(BILLING);
});

test("a change of profile waits for the next task", async ($, on) => {
  const w = world(on);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1);
  await $.command.run(spend("profile operations"));
  // $2.40 spent, and still under the $5 the task started with.
  await step($, 2);
  await step($, 3);
  expect(w.asked.length).toBe(0);
});

test("/spend profile says which profile is in force, how it was chosen and what it sets", async ($, on) => {
  const w = world(on);
  const before = (await $.command.run(spend("profile"))).text;
  expect(before).toContain("Daily driver");
  expect(before).toContain("the one everyone starts on");
  expect(before).toContain("$5.00");
  for (const name of ["Developer", "Operations", "Research"]) expect(before).toContain(name);
  w.store.config = { profile: "operations", profileBy: "hand", taskLimit: 12 };
  const after = (await $.command.run(spend("profile"))).text;
  expect(after).toContain("Operations, chosen by hand");
  // The profile's own limit is given, and that a limit set by hand is used in its place.
  expect(after).toContain("$3.00");
  expect(after).toContain("$12.00 you set by hand");
});

test("/spend profile shows a project's own profile where it has one", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "developer", profiles: { [BILLING]: "research" } };
  const out = (await $.command.run(spend("profile"))).text;
  expect(out).toContain("Research, set for billing");
  expect(out).toContain("Everywhere else: Developer");
});

test("words after /spend profile that name no profile are a task", async ($, on) => {
  const w = world(on);
  const out = (await $.command.run(spend("profile the slow endpoint"))).text;
  expect(out).toContain("Estimate for this");
  expect(w.store.config).toBe(undefined);
});

test("a profile in the settings that is none of the four is Daily driver", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "wizard", profiles: { [BILLING]: "sorcerer" } };
  expect(await requestsBeforeAsked($, w)).toBe(4);
});

/** Whether a prompt the small model reads this way is offered Sonnet on an Opus chat. */
async function sonnetOffered($: any, w: any, on: any, reading: string, profile: string) {
  sizedAs(on, reading);
  w.store.config = { alertUsd: 0.3, taskLimit: null, profile };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 20_000);
  await $.turn.start({ turnId: "t1", text: "look into how the release went" });
  await settle();
  return (await tipSoon($))?.text.includes("Sonnet would cost") ?? false;
}

test("on Daily driver a medium research task is offered Sonnet", async ($, on) => {
  expect(await sonnetOffered($, world(on), on, "research medium clear", "daily")).toBe(true);
});

test("on Developer a medium research task is not offered Sonnet", async ($, on) => {
  expect(await sonnetOffered($, world(on), on, "research medium clear", "developer")).toBe(false);
});

test("on Developer a medium docs task is still offered Sonnet", async ($, on) => {
  expect(await sonnetOffered($, world(on), on, "docs medium clear", "developer")).toBe(true);
});

test("on Daily driver a medium code task is not offered Sonnet", async ($, on) => {
  expect(await sonnetOffered($, world(on), on, "code medium clear", "daily")).toBe(false);
});

test("on Operations a medium code task is offered Sonnet", async ($, on) => {
  expect(await sonnetOffered($, world(on), on, "code medium clear", "operations")).toBe(true);
});

test("on Research a medium docs task is not offered Sonnet, and a small one is", async ($, on) => {
  expect(await sonnetOffered($, world(on), on, "docs medium clear", "research")).toBe(false);
});

test("on Research a small task is offered Sonnet", async ($, on) => {
  expect(await sonnetOffered($, world(on), on, "code small clear", "research")).toBe(true);
});

test("a standing rule follows the profile on what is routine", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3, rules: ["model"], profile: "research" };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 20_000);
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  await step($, 0);
  expect(w.models.at(-1)).toBe("opus");
});

/** The tip offered for a small code task on Opus at xhigh effort: both a cheaper model and a lower effort fit. */
async function smallAtXhigh($: any, w: any, on: any, profile: string) {
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01, profile };
  w.stepUsd = 0.1;
  await chatSoFar($, w, "claude-opus-5-6", "xhigh", 0);
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  return tipSoon($);
}

test("where Sonnet and a lower effort both fit, Daily driver offers Sonnet", async ($, on) => {
  const tip = await smallAtXhigh($, world(on), on, "daily");
  expect(tip?.text).toContain("Sonnet would cost");
});

test("where Sonnet and a lower effort both fit, Developer offers the effort first", async ($, on) => {
  const tip = await smallAtXhigh($, world(on), on, "developer");
  expect(tip?.label).toContain("Use medium effort");
});

/** A week where moving routine work to Sonnet would save more than compacting would. */
const TWO_HABITS = [
  // A small docs task on Opus: routine, and Sonnet would have halved its $2.00.
  logged({ actual: 2, kind: "docs", size: "small", tier: "opus" }),
  // $1.00 of this one's $2.00 went on re-reading the chat: a quarter of the week, half of it to be saved.
  logged({ actual: 2, kind: "code", size: "large", tier: "sonnet", reread: 1 }),
].join("\n");

async function habitsInOrder($: any): Promise<string[]> {
  const out = (await $.command.run(spend("report text"))).text;
  return out.split("\n").filter((l: string) => l.startsWith("Habit:"));
}

test("the week's habits are in order of what they would save", async ($, on) => {
  world(on);
  folder(on, { [`${DATA}/ledger.jsonl`]: `${TWO_HABITS}\n` });
  const habits = await habitsInOrder($);
  expect(habits[0]).toContain("routine task");
  expect(habits[1]).toContain("re-reading long chat history");
});

test("on Research the habit about long chats is put first", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "research" };
  folder(on, { [`${DATA}/ledger.jsonl`]: `${TWO_HABITS}\n` });
  const habits = await habitsInOrder($);
  expect(habits[0]).toContain("re-reading long chat history");
  expect(habits[1]).toContain("routine task");
});

test("the week counts a task as routine by the profile it ran under", async ($, on) => {
  world(on);
  const rows = [
    // A medium code task is routine on Operations, and on no other profile.
    logged({ actual: 2, kind: "code", size: "medium", tier: "opus", profile: "operations" }),
    logged({ actual: 3, kind: "code", size: "medium", tier: "opus" }),
  ].join("\n");
  folder(on, { [`${DATA}/ledger.jsonl`]: `${rows}\n` });
  const habits = await habitsInOrder($);
  expect(habits.join("\n")).toContain("1 routine tasks ran on Opus or Fable and cost $2.00");
});

test("a task's row says which profile it ran under, unless it was Daily driver", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  w.store.config = { profile: "operations", taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await finish($);
  expect(d.ledger).toContain('"profile":"operations"');
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t2", text: "add another helper" });
  await step($, 0, "t2");
  await finish($, "t2");
  expect(d.ledger.trim().split("\n").at(-1)).not.toContain('"profile"');
});

/** The band's line for a task that is running. */
async function bandLine($: any): Promise<string> {
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  const text = (await band.find({ type: "Text", text: /est \$/ }))?.text ?? "";
  await band.unmount();
  return String(text);
}

test("the band names the profile where the project's is not the one used everywhere else", async ($, on) => {
  const w = world(on);
  w.store.config = { alertUsd: 0.05, profiles: { [BILLING]: "research" } };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(await bandLine($)).toContain("Research profile");
});

test("the band does not name the profile that is used everywhere", async ($, on) => {
  const w = world(on);
  w.store.config = { alertUsd: 0.05, profile: "research" };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  const line = await bandLine($);
  expect(line).toContain("est $");
  expect(line).not.toContain("profile");
});

test("the settings say whose limit a task gets", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "operations" };
  expect((await $.command.run(spend("set daily 25"))).text).toContain(
    "Task limit $3.00 (Operations profile)",
  );
  // On Daily driver, and with a limit set by hand, the limit is given as it always was.
  expect((await $.command.run(spend("set task 4"))).text).toContain("Task limit $4.00 ·");
  w.store.config = {};
  expect((await $.command.run(spend("set daily 25"))).text).toContain("Task limit $5.00 ·");
});

test("a limit that keeps being raised is named as the profile has it", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "operations" };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (const amount of ["4", "5", "6"]) await $.command.run(spend(`limit ${amount}`));
  expect(
    w.toasts.some((t) =>
      t.includes("Tasks keep reaching the $3.00 limit. Raise it with /spend set task 6"),
    ),
  ).toBe(true);
});

test("a limit given back to the profile reaches the running task as its own profile has it", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "operations", taskLimit: 12 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1);
  // The profile used everywhere changes, which waits for the next task. This one began on Operations.
  await $.command.run(spend("profile research"));
  await $.command.run(spend("set task profile"));
  // $2.40 spent: a third request would pass Operations' $3, though not Research's $8.
  await step($, 2);
  expect(w.asked.length).toBe(1);
});

test("a profile set for the top of the disk reaches the folders below it", async ($, on) => {
  const w = world(on);
  // The folder's name already ends in the separator a folder below it begins with.
  w.store.config = { profiles: { "/": "operations" } };
  expect(await requestsBeforeAsked($, w)).toBe(2);
});

test("a profile set for a drive reaches the folders below it", async ($, on) => {
  const w = world(on);
  w.store.config = { profiles: { "C:\\": "operations" } };
  w.root = "C:\\work\\billing";
  expect(await requestsBeforeAsked($, w)).toBe(2);
});

const lowLimitToasts = (w: any) =>
  w.toasts.filter((t: string) => t.includes("Tasks keep reaching"));

test("a limit that keeps being raised is named as the task's own profile has it", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "operations" };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // The profile used everywhere changes while the task runs. The task began with Operations' $3.
  await $.command.run(spend("profile research"));
  for (const amount of ["4", "5", "6"]) await $.command.run(spend(`limit ${amount}`));
  expect(lowLimitToasts(w)).toEqual([
    "Tasks keep reaching the $3.00 limit. Raise it with /spend set task 6.",
  ]);
});

test("limits raised under one profile are not counted with those raised under another", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { profile: "operations" };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (const amount of ["4", "5"]) await $.command.run(spend(`limit ${amount}`));
  await finish($);
  await $.command.run(spend("profile research"));
  await $.turn.start({ turnId: "t2", text: "add another helper" });
  // The first time a task has outgrown $8: two that outgrew $3 say nothing of it.
  await $.command.run(spend("limit 9"));
  expect(lowLimitToasts(w)).toEqual([]);
  for (const amount of ["10", "11"]) await $.command.run(spend(`limit ${amount}`));
  expect(lowLimitToasts(w)).toEqual([
    "Tasks keep reaching the $8.00 limit. Raise it with /spend set task 16.",
  ]);
});

// ---------------------------------------------------------------- choosing a profile

/**
 * Past chats holding these prompts, oldest first, each answered by one request that
 * cost a cent. `calls` gathers what is sent to the small model, which answers `reply`.
 */
function pastPrompts(
  on: any,
  prompts: string[],
  reply: string | null = "research",
  // The person's own prices file, where a test needs the small model to be dear.
  prices: object | null = null,
) {
  const calls: any[] = [];
  const at = (i: number) => new Date(NOW - (prompts.length - i) * 60_000).toISOString();
  const chat = prompts
    .flatMap((text, i) => [
      { type: "user", timestamp: at(i), message: { content: text } },
      {
        type: "assistant",
        timestamp: at(i),
        // 2,500 input tokens on Opus 5.5 at $4 a million: a cent.
        message: { id: `m${i}`, model: "claude-opus-5-5", usage: { input_tokens: 2500 } },
      },
    ])
    .map((r) => JSON.stringify(r))
    .join("\n");
  const entry = (kind: "file" | "dir", name: string, size = 0) => ({
    kind,
    name,
    size,
    mtimeMs: NOW,
    isLink: false,
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.list", (_: unknown, e: any) => {
    const p = String(e.path);
    if (p.endsWith("/projects")) return { value: [entry("dir", "proj")] };
    if (p.endsWith("/projects/proj")) return { value: [entry("file", "s1.jsonl", chat.length)] };
    return { value: [] };
  });
  const isPrices = (e: any) => String(e.path).endsWith("/prices.json");
  on("fs.exists", (_: unknown, e: any) => ({ value: prices !== null && isPrices(e) }));
  on("fs.read", (_: unknown, e: any) => ({ value: isPrices(e) ? JSON.stringify(prices) : chat }));
  on("model.complete", (_: unknown, e: any) => {
    calls.push(e);
    if (reply === null) throw new Error("the small model cannot be reached");
    return { value: { isAnswered: true, text: reply, usage: USAGE } };
  });
  return calls;
}

/** Twenty-four past prompts: eighteen about research and six about code. */
const MOSTLY_RESEARCH = [
  ...Array.from({ length: 18 }, (_, i) => `investigate how supplier ${i} prices its plans`),
  ...Array.from({ length: 6 }, (_, i) => `add a helper for case ${i}`),
];

const PROPOSE = "Propose one from my past prompts";

async function learned($: any, w: any): Promise<void> {
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  await settle();
}

test("after /spend learn, a profile proposed by the small model is kept on one press", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  const calls = pastPrompts(on, MOSTLY_RESEARCH, "research");
  await learned($, w);
  await until(() => (w.store.config as any)?.profile === "research");
  expect(w.asked[0]).toContain("How should one be chosen?");
  // What proposing sends is said before it is sent.
  expect(w.asked[0]).toContain("200 of your past prompts");
  expect(w.options[0]).toEqual([PROPOSE, "Pick by hand", "Stay on Daily driver"]);
  expect(calls.length).toBe(1);
  // The reason is counted here from the tasks found: 18 of 24 were research, 6 code.
  expect(w.asked[1]).toContain("Proposed profile: Research");
  expect(w.asked[1]).toContain("75% of your past tasks were research, 25% code");
  expect(w.options[1]).toEqual(["Keep Research", "Daily driver", "Developer", "Operations"]);
  expect((w.store.config as any).profile).toBe("research");
  expect((w.store.config as any).profileBy).toBe("proposed");
});

test("nothing is sent to the small model unless a proposal is asked for", async ($, on) => {
  const w = world(on, ["Pick by hand", "Operations"]);
  const calls = pastPrompts(on, MOSTLY_RESEARCH);
  await learned($, w);
  await until(() => (w.store.config as any)?.profile === "operations");
  expect(calls.length).toBe(0);
  expect(w.options[1]).toEqual(["Daily driver", "Developer", "Operations", "Research"]);
  expect((w.store.config as any).profile).toBe("operations");
  expect((w.store.config as any).profileBy).toBe("hand");
});

test("a proposal sends the openings of the most recent prompts, and no more", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  // 250 prompts, oldest first, each some 500 characters long and beginning with its own number.
  const long = Array.from({ length: 250 }, (_, i) => `investigate case ${i} ${"x".repeat(480)}`);
  const calls = pastPrompts(on, long, "research");
  await learned($, w);
  await until(() => calls.length > 0);
  const sent = String(calls[0].prompt);
  const openings = sent.split("\n").filter((l: string) => l.startsWith("- investigate"));
  // The 200 most recent, numbers 50 to 249, each cut to 400 characters after its dash.
  expect(openings.length).toBe(200);
  expect(Math.max(...openings.map((l: string) => l.length))).toBe(402);
  expect(sent).toContain("case 249 ");
  expect(sent).toContain("case 50 ");
  expect(sent).not.toContain("case 49 ");
  // None of it is kept.
  expect(JSON.stringify(w.store)).not.toContain("investigate");
});

test("a profile question left open does not stop past chats being read again", async ($, on) => {
  const w = world(on);
  pastPrompts(on, MOSTLY_RESEARCH);
  w.isAway = true;
  await learned($, w);
  await until(() => w.asked.length === 1);
  w.store.history = undefined;
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  expect(w.store.history).not.toBe(undefined);
});

test("a reply that names no profile is not used: one is worked out from the tasks found", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  pastPrompts(on, MOSTLY_RESEARCH, "You seem to be a wizard <b>of sorts</b>");
  await learned($, w);
  await until(() => (w.store.config as any)?.profile === "research");
  // Research, review, docs and data are 18 of the 24: over half.
  expect(w.asked[1]).toContain("Proposed profile: Research");
  // Nothing the model said reaches the screen.
  expect(w.asked.join(" ")).not.toContain("wizard");
  expect((w.store.config as any).profileBy).toBe("calculated");
});

test("a reply that names two profiles is not used", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  pastPrompts(on, MOSTLY_RESEARCH, "developer or operations");
  await learned($, w);
  await until(() => (w.store.config as any)?.profile === "research");
  expect((w.store.config as any).profileBy).toBe("calculated");
});

test("where the small model cannot be reached and code is most of the work, Developer is worked out", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Developer"]);
  const mostlyCode = [
    ...Array.from({ length: 15 }, (_, i) => `add a helper for case ${i}`),
    ...Array.from({ length: 5 }, (_, i) => `investigate supplier ${i}`),
  ];
  pastPrompts(on, mostlyCode, null);
  await learned($, w);
  await until(() => (w.store.config as any)?.profile === "developer");
  expect(w.asked[1]).toContain("75% of your past tasks were code, 25% research");
  expect((w.store.config as any).profileBy).toBe("calculated");
});

test("with fewer than twenty past tasks and no usable reply, the profile stays Daily driver", async ($, on) => {
  const w = world(on, [PROPOSE]);
  pastPrompts(on, MOSTLY_RESEARCH.slice(0, 19), null);
  await learned($, w);
  await until(() => w.toasts.some((t) => t.includes("too few past tasks")));
  expect(w.toasts.some((t) => t.includes("too few past tasks"))).toBe(true);
  expect(w.asked.length).toBe(1);
  expect((w.store.config as any)?.profile ?? "daily").toBe("daily");
});

test("another profile picked at the proposal is one chosen by hand", async ($, on) => {
  const w = world(on, [PROPOSE, "Developer"]);
  pastPrompts(on, MOSTLY_RESEARCH, "research");
  await learned($, w);
  await until(() => (w.store.config as any)?.profile === "developer");
  expect((w.store.config as any).profile).toBe("developer");
  expect((w.store.config as any).profileBy).toBe("hand");
});

test("staying on Daily driver is a choice, and is not asked about again", async ($, on) => {
  const w = world(on, ["Stay on Daily driver"]);
  pastPrompts(on, MOSTLY_RESEARCH);
  await learned($, w);
  await until(() => (w.store.config as any)?.profileBy === "hand");
  expect((w.store.config as any).profile).toBe("daily");
  expect((w.store.config as any).profileBy).toBe("hand");
  w.store.history = undefined;
  await learned($, w);
  expect(w.asked.length).toBe(1);
});

test("a profile question that is closed changes nothing, and is asked at the next /spend learn", async ($, on) => {
  const w = world(on);
  pastPrompts(on, MOSTLY_RESEARCH);
  await learned($, w);
  await until(() => w.asked.length === 1);
  expect((w.store.config as any)?.profileBy ?? null).toBe(null);
  w.store.history = undefined;
  await learned($, w);
  await until(() => w.asked.length === 2);
  expect(w.asked.length).toBe(2);
});

test("with no past prompts found, a proposal is not offered", async ($, on) => {
  const w = world(on, ["Stay on Daily driver"]);
  pastPrompts(on, []);
  await learned($, w);
  await until(() => w.asked.length === 1);
  expect(w.options[0]).toEqual(["Pick by hand", "Stay on Daily driver"]);
});

test("setup ends by asking which profile, and a pick there is one chosen by hand", async ($, on) => {
  const w = world(on, [
    "API or Enterprise at list prices",
    "$10",
    "No daily budget",
    "No longer budget",
    "Operations",
  ]);
  const out = (await $.command.run(spend("setup"))).text;
  expect(w.asked[4]).toContain("profile");
  expect(w.asked[4]).toContain("/spend learn");
  expect(w.options[4]).toEqual(["Daily driver", "Developer", "Operations", "Research"]);
  expect((w.store.config as any).profile).toBe("operations");
  expect((w.store.config as any).profileBy).toBe("hand");
  // The limit answered a moment before is the person's, and is not the profile's $3.
  expect(out).toContain("Task limit $10.00 ·");
});

test("setup's profile question left unanswered keeps the profile and saves the rest", async ($, on) => {
  const w = world(on, ["API or Enterprise at list prices", "$10", "$25", "No longer budget"]);
  w.store.config = { profile: "research", profileBy: "hand" };
  const out = (await $.command.run(spend("setup"))).text;
  expect(out).toContain("Saved.");
  expect((w.store.config as any).dailyBudget).toBe(25);
  expect((w.store.config as any).profile).toBe("research");
});

test("/spend forget puts a profile that came from past chats back to Daily driver", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "research", profileBy: "proposed" };
  const out = (await $.command.run(spend("forget"))).text;
  expect(out).toContain("Daily driver");
  expect((w.store.config as any).profile).toBe("daily");
  expect((w.store.config as any).profileBy).toBe(null);
});

test("/spend forget leaves a profile that was chosen by hand", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "research", profileBy: "hand" };
  const out = (await $.command.run(spend("forget"))).text;
  expect(out).not.toContain("Daily driver");
  expect((w.store.config as any).profile).toBe("research");
});

const profileNotices = (w: any) => w.toasts.filter((t: string) => t.includes("/spend profile"));

test("someone who had Cost Guard before profiles is told of them once", async ($, on) => {
  const w = world(on);
  w.store.welcomed = true;
  await start($);
  expect(profileNotices(w).length).toBe(1);
  await start($);
  expect(profileNotices(w).length).toBe(1);
});

test("someone new is welcomed, and not also told that profiles are new", async ($, on) => {
  const w = world(on);
  await start($);
  await start($);
  expect(w.toasts.some((t) => t.includes("Cost Guard is on"))).toBe(true);
  expect(profileNotices(w).length).toBe(0);
});

test("someone who has already chosen a profile is not told they exist", async ($, on) => {
  const w = world(on);
  w.store.welcomed = true;
  w.store.config = { profile: "research", profileBy: "hand" };
  await start($);
  expect(profileNotices(w).length).toBe(0);
});

test("the question about a proposal says whose prompts go where", async ($, on) => {
  const w = world(on, ["Stay on Daily driver"]);
  pastPrompts(on, MOSTLY_RESEARCH);
  await learned($, w);
  await until(() => w.asked.length === 1);
  // Past chats are read from every project, and may have gone to another provider when first sent.
  expect(w.asked[0]).toContain("from every project");
  expect(w.asked[0]).toContain("to the provider this session uses");
});

test("what follows the first 400 characters of a prompt is not sent, however it is spaced", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  const spaced = `investigate the outage${" ".repeat(450)}the password is hunter2`;
  const calls = pastPrompts(on, [...MOSTLY_RESEARCH, spaced], "research");
  await learned($, w);
  await until(() => calls.length > 0);
  expect(String(calls[0].prompt)).toContain("investigate the outage");
  expect(String(calls[0].prompt)).not.toContain("hunter2");
});

test("/spend forget while the profile question is open means nothing is sent", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  const calls = pastPrompts(on, MOSTLY_RESEARCH, "research");
  let asked = 0;
  w.whileAsked = async () => {
    asked += 1;
    if (asked === 1) await $.command.run(spend("forget"));
  };
  await learned($, w);
  await until(() => w.toasts.some((t) => t.includes("no longer has your permission")));
  expect(calls.length).toBe(0);
  expect(w.asked.length).toBe(1);
  expect((w.store.config as any)?.profileBy ?? null).toBe(null);
});

test("/spend forget while a proposal is shown means it is not kept", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  pastPrompts(on, MOSTLY_RESEARCH, "research");
  let asked = 0;
  w.whileAsked = async () => {
    asked += 1;
    if (asked === 2) await $.command.run(spend("forget"));
  };
  await learned($, w);
  await until(() => w.toasts.some((t) => t.includes("no longer has your permission")));
  expect(w.asked.length).toBe(2);
  expect((w.store.config as any)?.profile ?? "daily").toBe("daily");
  expect((w.store.config as any)?.profileBy ?? null).toBe(null);
});

test("/spend forget says so when a profile from past chats could not be put back", async ($, on) => {
  const w = world(on);
  w.store.config = { profile: "research", profileBy: "proposed" };
  w.failSet = "config";
  const out = (await $.command.run(spend("forget"))).text;
  expect(out).toContain("could not finish");
  expect(out).toContain("profile");
  expect((w.store.config as any).profile).toBe("research");
});

test("a profile picked in setup is kept whole, whatever was chosen elsewhere meanwhile", async ($, on) => {
  const w = world(on, [
    "API or Enterprise at list prices",
    "$10",
    "No daily budget",
    "No longer budget",
    "Daily driver",
  ]);
  // While setup's last question is open, another session keeps a proposed Research.
  let asked = 0;
  w.whileAsked = async () => {
    asked += 1;
    if (asked === 5) w.put("config", { profile: "research", profileBy: "proposed" });
  };
  await $.command.run(spend("setup"));
  expect((w.store.config as any).profile).toBe("daily");
  expect((w.store.config as any).profileBy).toBe("hand");
});

/** Sixty past prompts, oldest first, each 400 characters long and beginning with its own number. */
const SIXTY_LONG = Array.from({ length: 60 }, (_, i) =>
  `investigate case ${i} ${"x".repeat(400)}`.slice(0, 400),
);

test("a proposal that would cost more than three cents sends fewer prompts, the most recent", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  // The person's own prices put Haiku at $2 a million tokens in, $10 out.
  const calls = pastPrompts(on, SIXTY_LONG, "research", {
    models: { haiku: { input: 2, output: 10 } },
  });
  await start($);
  await learned($, w);
  await until(() => calls.length > 0);
  const sent = String(calls[0].prompt) + String(calls[0].system);
  const openings = String(calls[0].prompt)
    .split("\n")
    .filter((l: string) => l.startsWith("- investigate"));
  // All sixty would be 24,000 characters. Counted as a token each, which errs high, three
  // cents buys 15,000 at $2 a million, less the 20 tokens of reply at $10.
  expect(openings.length).toBeLessThan(60);
  expect(openings.length).toBeGreaterThan(20);
  expect((sent.length * 2 + 20 * 10) / 1_000_000).toBeLessThanOrEqual(0.03);
  expect(sent).toContain("case 59 ");
  expect(sent).not.toContain("case 0 ");
});

test("where not even one prompt can be sent for three cents, none is, and the tasks found decide", async ($, on) => {
  const w = world(on, [PROPOSE, "Keep Research"]);
  // At $100 a million tokens, three cents buys 300: fewer than the instructions alone.
  const calls = pastPrompts(on, MOSTLY_RESEARCH, "research", {
    models: { haiku: { input: 100, output: 500 } },
  });
  await start($);
  await learned($, w);
  await until(() => (w.store.config as any)?.profile === "research");
  expect(calls.length).toBe(0);
  expect((w.store.config as any).profileBy).toBe("calculated");
});

// ---------------------------------------------------------------- after 0.8.1: figures kept through a failed read

test("a forget while past chats are being read leaves nothing learned from them", async ($, on) => {
  const w = world(on);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  // The reading waits here, as it does on a disk with many chats.
  on("fs.list", async () => {
    await held;
    return { value: [] };
  });
  await $.command.run(spend("learn"));
  await settle();
  expect((await $.command.run(spend("forget"))).text).toContain("is deleted");
  release();
  await until(() => w.store.history !== undefined);
  // The reading finished after the forget, and kept nothing.
  expect(w.store.history).toBe(undefined);
  expect(w.store.consent).toBe("no");
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /Nothing from them was kept/ })).toBeTruthy();
  await ui.unmount();
});

test("a forget that could not be put on record still stops a reading under way from being kept", async ($, on) => {
  const w = world(on);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", async () => {
    await held;
    return { value: [] };
  });
  await $.command.run(spend("learn"));
  await settle();
  // The permission still reads as given: only that a forget was asked for says otherwise.
  w.failSet = "consent";
  expect((await $.command.run(spend("forget"))).text).toContain("could not");
  w.failSet = null;
  release();
  await until(() => w.store.history !== undefined);
  expect(w.store.consent).toBe("yes");
  expect(w.store.history).toBe(undefined);
});

test("a forget in another session that lands as the reading is saved still leaves nothing kept", async ($, on) => {
  const w = world(on);
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", () => ({ value: [] }));
  // The other session takes the permission back and deletes, after this one has looked
  // at the permission and before its save lands.
  w.beforeSet = (key) => {
    if (key !== "history") return;
    w.beforeSet = null;
    w.put("consent", "no");
    delete w.store.history;
  };
  await $.command.run(spend("learn"));
  await until(() => w.beforeSet === null);
  await settle();
  expect(w.store.history).toBe(undefined);
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /Nothing from them was kept/ })).toBeTruthy();
  await ui.unmount();
});

test("a reading that cannot check the permission when it ends keeps nothing, and does not call that a forget", async ($, on) => {
  const w = world(on);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", async () => {
    await held;
    return { value: [] };
  });
  await $.command.run(spend("learn"));
  await settle();
  w.failGet = "consent";
  release();
  await until(() => w.store.history !== undefined);
  w.failGet = null;
  expect(w.store.history).toBe(undefined);
  expect(w.store.consent).toBe("yes");
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /could not be checked/ })).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /asked Cost Guard to forget/ })).toBeFalsy();
  await ui.unmount();
});

test("a forget in another session stops a reading under way here from being kept", async ($, on) => {
  const w = world(on);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", async () => {
    await held;
    return { value: [] };
  });
  await $.command.run(spend("learn"));
  await settle();
  // The other session's forget is seen here only as the permission it took back.
  w.put("consent", "no");
  release();
  await until(() => w.store.history !== undefined);
  expect(w.store.history).toBe(undefined);
});

test("spend that cannot be read for a moment is not written over", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.store.spend = { days: { "2025-11-23": 7, "2025-11-22": 3 }, sess: {}, unit: "list" };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  w.failGet = "spend";
  await step($, 0); // $1.20, which cannot be counted while the store cannot be read
  w.failGet = null;
  await step($, 1); // both requests are counted now: $2.40
  const days = (w.store.spend as any).days;
  expect(days["2025-11-23"]).toBe(7);
  expect(days["2025-11-22"]).toBe(3);
  expect(days["2025-11-24"]).toBe(2.4);
});

test("a session whose cost cannot be read for a moment is not counted twice", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  // Kept as releases before 0.4.1 kept it: $1.20 counted for this session, and no unit.
  w.usd = 1.2;
  w.store.spend = { days: { "2025-11-24": 1.2 }, sess: { s1: 1.2 } };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  w.failUsage = true;
  await step($, 0); // the session stands at $2.40, which cannot be read
  w.failUsage = false;
  await step($, 1); // $3.60 in all: $2.40 more than was counted before
  expect((w.store.spend as any).days["2025-11-24"]).toBe(3.6);
});

test("settings that cannot be read are not saved over with the defaults", async ($, on) => {
  const w = world(on);
  const kept = { taskLimit: null, weekly: 50, dailyBudget: 20 };
  w.store.config = { ...kept };
  w.failGet = "config";
  const out = (await $.command.run(spend("set daily 25"))).text;
  w.failGet = null;
  expect(out).toContain("could not be saved");
  expect(w.store.config).toEqual(kept);
});

test("what tasks have taught is not replaced when it cannot be read as a task finishes", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null };
  const kept = [1, 2, 3].map((n) => ({
    kind: "code",
    usd: n,
    day: `2025-11-2${n}`,
    size: "small",
  }));
  w.store.samples = [...kept];
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  w.failGet = "samples";
  await finish($);
  w.failGet = null;
  expect(w.store.samples).toEqual(kept);
});

test("a ledger line that is an object and no task is passed over by every report", async ($, on) => {
  world(on);
  const lines = ['{"note":"mine"}', logged({ actual: 2.4, tier: "opus" }), '{"note":"last"}'];
  const f = folder(on, { [MONTH]: `${lines.join("\n")}\n` });
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /\$2\.40 over 1 tasks/ })).toBeTruthy();
  await ui.unmount();
  expect((await $.command.run(spend("why"))).text).toContain("tidy the parser");
  expect((await $.command.run(spend("report text"))).text).toContain("$2.40 over 1 tasks");
  await $.command.run(spend("export"));
  expect(f[`${DATA}/dashboard.html`]).toContain("tidy the parser");
  // The lines that are not tasks are somebody's, and are still there.
  expect(f[MONTH]).toContain('{"note":"mine"}');
});

test("a line of a past chat that is not an object does not end the reading", async ($, on) => {
  const w = world(on);
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  // 100k input tokens on Opus 5.5 at $4 a million: $0.40.
  const main = [
    "null",
    JSON.stringify({
      type: "user",
      timestamp: at(9000),
      message: { content: "tidy the parser module" },
    }),
    "7",
    JSON.stringify({
      type: "assistant",
      timestamp: at(8000),
      message: { id: "m1", model: "claude-opus-5-5", usage: { input_tokens: 100_000 } },
    }),
  ].join("\n");
  const entry = (kind: "file" | "dir", name: string, size = 0) => ({
    kind,
    name,
    size,
    mtimeMs: NOW,
    isLink: false,
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.list", (_: unknown, e: any) => {
    const p = String(e.path);
    if (p.endsWith("/projects")) return { value: [entry("dir", "proj")] };
    if (p.endsWith("/projects/proj")) return { value: [entry("file", "s1.jsonl", main.length)] };
    return { value: [] };
  });
  on("fs.read", () => ({ value: main }));
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  const h = w.store.history as any;
  expect(h?.samples.length).toBe(1);
  expect(h?.samples[0].usd).toBe(0.4);
});

// ---------------------------------------------------------------- after 0.8.1: budgets pause before they are passed

test("a daily budget pauses before the request that would pass it", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // today $1.20 of $2.00
  // Another request like the last would make $2.40.
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(1);
  expect(w.asked[0]).toContain(
    "today's spend is about $1.20 of the $2.00 daily budget, and the next step would pass it",
  );
  expect((w.store.spend as any).days["2025-11-24"]).toBe(1.2);
});

test("a task well inside every budget is asked nothing", async ($, on) => {
  const w = world(on);
  midWeek(w);
  w.store.config = { dailyBudget: 40, weekly: 100, monthly: 400, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // $19 today, $49 this week and $149 this month before it; $3.60 more by the end.
  for (let i = 0; i < 3; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(0);
  expect(w.modelCalls).toBe(3);
});

test("a request that would land exactly on the daily budget is paused before it is sent", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 2.4, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $1.20, and $1.20 more would make $2.40 exactly
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(1);
});

test("a request that would land exactly on a budget is paused whatever a computer makes of the sum", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 1, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  w.stepUsd = 0.4;
  expect(await step($, 0)).toBe(""); // $0.40
  w.stepUsd = 0.3;
  expect(await step($, 1)).toBe(""); // $0.70, the last request having cost $0.30
  // $0.70 and $0.30 are $1.00, which a computer adds up to a hair less.
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(2);
});

test("a project whose only budget is stored as zero has no budget, and nothing is kept of its spend", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, projects: { [BILLING]: { weekly: 0, monthly: null } } };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 3; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(0);
  expect((w.store.spend as any).days["2025-11-24"]).toBe(3.6);
  // No folder's path is recorded for a project with no budget.
  expect((w.store.spend as any).projects).toBe(undefined);
});

test("the weekly budget pauses before the request that would pass it", async ($, on) => {
  const w = world(on, ["Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 52, monthly: 400 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $50.20 this week
  expect(await step($, 1)).toBe(""); // $51.40, and the next would make $52.60
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(2);
  expect(w.asked[0]).toContain(
    "spend this week is about $51.40 of the $52.00 weekly budget, and the next step would pass it",
  );
});

test("the monthly budget pauses before the request that would pass it", async ($, on) => {
  const w = world(on, ["Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 500, monthly: 152 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $150.20 this month
  expect(await step($, 1)).toBe(""); // $151.40, and the next would make $152.60
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(2);
  expect(w.asked[0]).toContain(
    "spend this month is about $151.40 of the $152.00 monthly budget, and the next step would pass it",
  );
});

test("a project's budget pauses before the request that would pass it", async ($, on) => {
  const w = world(on, ["Stop"]);
  await $.command.run(spend("set weekly 3 here"));
  w.store.config = { ...(w.store.config as object), taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $1.20 in billing
  expect(await step($, 1)).toBe(""); // $2.40, and the next would make $3.60
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(2);
  expect(w.asked[0]).toContain(
    "spend this week in billing is about $2.40 of the $3.00 weekly budget for billing, and the next step would pass it",
  );
});

test("a request dearer than the one before can still pass a budget, and the pause then says so", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 3, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $1.20
  // The next is taken to cost $1.20 too, which fits. It costs $2.50.
  w.stepUsd = 2.5;
  expect(await step($, 1)).toBe(""); // $3.70 today
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(2);
  expect(w.asked[0]).toContain("today's spend is about $3.70, at the $3.00 daily budget");
});

test('"Add $5 to today" before the budget is passed lets the request through', async ($, on) => {
  const w = world(on, ["Add $5 to today"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(await step($, 1)).toBe(""); // asked, $5 added to today's $2, request sent
  expect(w.asked.length).toBe(1);
  expect(await step($, 2)).toBe(""); // $2.40 spent and $1.20 more is well inside $7
  expect(w.asked.length).toBe(1);
  expect(w.modelCalls).toBe(3);
});

test("a budget stored as zero is no budget, and pauses nothing", async ($, on) => {
  const w = world(on);
  w.store.config = { dailyBudget: 0, weekly: 0, monthly: 0, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 3; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("the first request after midnight is held to a weekly budget already passed", async ($, on) => {
  const w = world(on, ["Carry on today", "Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 50 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $50.20 this week
  expect(await step($, 1)).toBe(""); // asked, and carried on for the day
  expect(w.asked.length).toBe(1);
  // Midnight passes with the task still running. The answer was for yesterday.
  w.now += DAY;
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(2);
  expect(w.modelCalls).toBe(2);
});

test("what another session spent between turns is counted before the next turn's first request", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 5, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $1.20 today
  await finish($);
  // Another session spends $4.80 more today.
  const s = w.store.spend as any;
  w.put("spend", { ...s, days: { ...s.days, "2025-11-24": 6 }, sess: { ...s.sess, s2: 4.8 } });
  await $.turn.start({ turnId: "t2", text: "add another helper" });
  expect(await step($, 0, "t2")).toContain("Cost Guard paused");
  expect(w.modelCalls).toBe(1);
  expect(w.asked[0]).toContain("today's spend is about $6.00, at the $5.00 daily budget");
});

// ---------------------------------------------------------------- after 0.8.1: a key beside a subscription

/** A key as one might be set in a shell. Nothing Cost Guard says or keeps may hold it. */
const KEY = "sk-ant-test-0123456789abcdef";

/** The shell's variables by name: a home folder, and an API key while `key` is set. */
function shell(on: any, key?: string) {
  const sh = { key };
  on("env.get", (_: unknown, e: any) => ({
    value: e.name === "ANTHROPIC_API_KEY" ? sh.key : e.name === "HOME" ? "/Users/me" : undefined,
  }));
  return sh;
}

const keyNotes = (w: any) => w.toasts.filter((t: string) => t.includes("API key"));

test("a key in the shell is not remarked on where costs are counted at API prices", async ($, on) => {
  const w = world(on);
  shell(on, KEY);
  w.store.welcomed = true;
  w.store.config = { basis: "list" };
  await start($);
  expect(keyNotes(w).length).toBe(0);
  expect((await $.command.run(spend("set plan api"))).text).not.toContain("API key");
});

test("a subscription with no key in the shell is not remarked on", async ($, on) => {
  const w = world(on);
  const sh = shell(on);
  w.store.welcomed = true;
  w.store.config = { basis: "subscription" };
  await start($);
  // Nor is a variable that is set to nothing.
  sh.key = "  ";
  await start($);
  expect(keyNotes(w).length).toBe(0);
});

test("a key in the shell beside a subscription is said once, in whichever session sees it", async ($, on) => {
  const w = world(on);
  shell(on, KEY);
  w.store.welcomed = true;
  w.store.config = { basis: "subscription" };
  await start($);
  expect(keyNotes(w)).toEqual([
    "Cost Guard: your plan is set to subscription, but an API key is set in this shell (ANTHROPIC_API_KEY). Work here may be billed to that key, not your plan. /status shows which is in use; if you pay by key, run /spend set plan api.",
  ]);
  // A second session that day, or the next, finds it said.
  await start($);
  w.now += DAY;
  await start($);
  expect(keyNotes(w).length).toBe(1);
});

test("a key that goes away and comes back is said again", async ($, on) => {
  const w = world(on);
  const sh = shell(on, KEY);
  w.store.welcomed = true;
  w.store.config = { basis: "subscription" };
  await start($);
  sh.key = undefined;
  await start($);
  expect(keyNotes(w).length).toBe(1);
  sh.key = KEY;
  await start($);
  expect(keyNotes(w).length).toBe(2);
});

test("/spend set plan subscription with a key in the shell says so in its reply, and it is not said again", async ($, on) => {
  const w = world(on);
  const sh = shell(on, KEY);
  w.store.welcomed = true;
  const out = (await $.command.run(spend("set plan subscription"))).text;
  expect(out).toContain("Saved.");
  expect(out).toContain("an API key is set in this shell (ANTHROPIC_API_KEY)");
  await start($);
  expect(keyNotes(w).length).toBe(0);
  // Set again with the key still there, it has been said.
  expect((await $.command.run(spend("set plan subscription"))).text).not.toContain("API key");
  // A plan changed to pay by key and back again is a subscription beside a key anew.
  await $.command.run(spend("set plan api"));
  expect((await $.command.run(spend("set plan subscription"))).text).toContain(
    "an API key is set in this shell",
  );
  // With no key there, the reply has nothing to add.
  sh.key = undefined;
  expect((await $.command.run(spend("set plan subscription"))).text).not.toContain("API key");
});

test("what the key holds is in nothing Cost Guard says or keeps", async ($, on) => {
  const w = world(on, ["Stop"]);
  shell(on, KEY);
  let written = "";
  on("fs.exists", () => ({ value: false }));
  on("fs.write", (_: unknown, e: any) => {
    written += String(e.text ?? e.content ?? "");
    return { value: undefined };
  });
  w.store.welcomed = true;
  w.store.config = { basis: "subscription", dailyBudget: 2, taskLimit: null, notify: true };
  await start($);
  const said = (await $.command.run(spend("set plan subscription"))).text;
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // paused at the daily budget, with a question and a notice
  await finish($);
  expect(keyNotes(w).length).toBe(1);
  expect(written).toContain('"actual":1.2');
  const everything = [
    said,
    written,
    JSON.stringify(w.store),
    ...w.toasts,
    ...w.asked,
    ...w.notes,
    ...w.submitted.map((p) => p.text),
  ].join("\n");
  expect(everything).not.toContain(KEY);
  expect(everything).not.toContain("sk-ant");
});

test("where the shell's variables cannot be read, nothing is said of a key", async ($, on) => {
  const w = world(on);
  on("env.get", () => {
    throw new Error("the shell cannot be read");
  });
  w.store.welcomed = true;
  w.store.config = { basis: "subscription" };
  await start($);
  expect(keyNotes(w).length).toBe(0);
  expect((await $.command.run(spend("set plan subscription"))).text).not.toContain("API key");
});

// ---------------------------------------------------------------- after 0.9.0: answers that hold for the day in every session

const TODAY = "2025-11-24";

/** Today's answers to budget questions, as a session leaves them in the store. */
const answered = (more: object = {}, day = TODAY) => ({
  day,
  dayExtra: 0,
  isDayIgnored: false,
  carriedOn: [],
  warned: [],
  ...more,
});

test('"Ignore the budget today" is kept where every session reads it', async ($, on) => {
  const w = world(on, ["Ignore the budget today"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(await step($, 1)).toBe("");
  expect(w.store.gate).toEqual(answered({ isDayIgnored: true }));
});

test("a daily budget ignored for today in another session is not asked about here", async ($, on) => {
  const w = world(on);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  w.put("gate", answered({ isDayIgnored: true }));
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 3; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(0);
  expect(w.modelCalls).toBe(3);
});

test("what another session added to today's budget counts here", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  // $5 added to the $2 budget elsewhere: $7 for today.
  w.put("gate", answered({ dayExtra: 5 }));
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // Five requests make $6.00, and a sixth would make $7.20.
  for (let i = 0; i < 5; i += 1) expect(await step($, i)).toBe("");
  expect(await step($, 5)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(1);
  expect(w.asked[0]).toContain("today's spend is about $6.00 of the $7.00 daily budget");
});

test("carrying on past the weekly budget in another session holds here, and the monthly one still asks", async ($, on) => {
  const w = world(on, ["Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 50, monthly: 150 };
  w.put("gate", answered({ carriedOn: ["week"] }, "2025-11-26"));
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $50.20 this week, $150.20 this month
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(1);
  expect(w.asked[0]).toContain("monthly budget");
});

test("an answer given in another session yesterday does not hold today", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  w.put("gate", answered({ isDayIgnored: true }, "2025-11-23"));
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(1);
});

test("an answer here is kept beside one another session gives at the same moment", async ($, on) => {
  const w = world(on, ["Ignore the budget today"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  // Another session records its own answer between this one's read of the store and its write.
  w.whileAsked = async () => {
    w.afterVersionedGet = () => w.put("gate", answered({ carriedOn: ["week"] }));
  };
  expect(await step($, 1)).toBe("");
  expect(w.store.gate).toEqual(answered({ isDayIgnored: true, carriedOn: ["week"] }));
});

test("the same amount added to today in two sessions at once is added once", async ($, on) => {
  const w = world(on, ["Add $5 to today", "Stop"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  // Both sessions were asked about the $2 budget. The other one's $5 lands first.
  w.whileAsked = async () => {
    w.whileAsked = null;
    w.put("gate", answered({ dayExtra: 5 }));
  };
  expect(await step($, 1)).toBe("");
  expect((w.store.gate as any).dayExtra).toBe(5);
  // $7 for today, not $12: $6.00 spent after five requests, and a sixth would pass it.
  for (let i = 2; i < 5; i += 1) expect(await step($, i)).toBe("");
  expect(await step($, 5)).toContain("Cost Guard paused");
  expect(w.asked[1]).toContain("of the $7.00 daily budget");
});

test("an amount added to today after another session's is added to it", async ($, on) => {
  const w = world(on, ["Add $5 to today"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  w.put("gate", answered({ dayExtra: 3 }));
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // $5 for today as this session finds it: four requests make $4.80, and a fifth would pass it.
  for (let i = 0; i < 4; i += 1) expect(await step($, i)).toBe("");
  expect(await step($, 4)).toBe("");
  expect(w.asked[0]).toContain("of the $5.00 daily budget");
  expect((w.store.gate as any).dayExtra).toBe(8);
});

test("an answer that cannot be kept for other sessions still holds in this one", async ($, on) => {
  const w = world(on, ["Ignore the budget today"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  w.failSet = "gate";
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(1);
  expect(w.store.gate).toBe(undefined);
});

test("where other sessions' answers cannot be read, a budget still asks, and the answer holds here", async ($, on) => {
  const w = world(on, ["Ignore the budget today"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  w.store.gate = answered({ isDayIgnored: true });
  w.failGet = "gate";
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 4; i += 1) expect(await step($, i)).toBe("");
  expect(w.asked.length).toBe(1);
});

test("stored answers in a form Cost Guard does not know are not taken as answers", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  w.put("gate", {
    day: TODAY,
    dayExtra: "lots",
    isDayIgnored: "yes",
    carriedOn: "week",
    warned: 3,
  });
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("of the $2.00 daily budget");
});

test("the budget questions say that the answer holds in every session", async ($, on) => {
  const w = world(on, ["Ignore the budget today", "Carry on today"]);
  w.store.config = { dailyBudget: 2, weekly: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  expect(await step($, 1)).toBe("");
  expect(w.asked.length).toBe(2);
  expect(w.asked[0]).toContain("daily budget");
  expect(w.asked[0]).toContain("in every session");
  expect(w.asked[1]).toContain("weekly budget");
  expect(w.asked[1]).toContain("in every session");
});

test("the /compact note said in another session today is not said again here", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05 };
  w.put("gate", answered({ warned: ["compact"] }));
  w.stepUsd = 0.1;
  w.usage = rereading(400_000);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /\$0\.10/ })).toBeTruthy(); // the task is showing
  expect(await band.find({ type: "Text", text: /re-reading \d+k tokens/ })).toBeFalsy();
  await band.unmount();
});

test("the /compact note said here is recorded for other sessions", async ($, on) => {
  const w = world(on);
  disk(on);
  w.store.config = { taskLimit: null, alertUsd: 0.05 };
  w.stepUsd = 0.1;
  w.usage = rereading(400_000);
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /re-reading \d+k tokens/ })).toBeTruthy();
  await band.unmount();
  expect(w.store.gate).toEqual(answered({ warned: ["compact"] }));
});

test("the note about a lapsed cache is said in one session a day", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.put("gate", answered({ warned: ["cache"] }));
  w.usage = LAPSED;
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await lapsedStep($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Text", text: /cache had lapsed/ })).toBeFalsy();
  await band.unmount();
});

test("the note about a lapsed cache said here is recorded for other sessions", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.usage = LAPSED;
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await lapsedStep($);
  expect((w.store.gate as any)?.warned).toEqual(["cache"]);
});

test("an answer given after midnight to a question asked before it is no answer for the new day", async ($, on) => {
  const w = world(on, ["Ignore the budget today", "Stop"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $1.20 on the 24th
  // The question is about the 24th. Midnight passes before it is answered.
  w.whileAsked = async () => {
    w.whileAsked = null;
    w.now += DAY;
  };
  expect(await step($, 1)).toBe(""); // the 25th has spent nothing yet
  expect(w.store.gate).toBe(undefined);
  // $1.20 on the 25th, and another would pass its $2: asked about for itself.
  expect(await step($, 2)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(2);
});

test("carrying on, answered after midnight, is asked again for the new day", async ($, on) => {
  const w = world(on, ["Carry on today", "Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 50 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $50.20 this week
  w.whileAsked = async () => {
    w.whileAsked = null;
    w.now += DAY; // Thursday, in the same week
  };
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(2);
  expect(w.store.gate).toBe(undefined);
});

test("an answer does not replace a later day's answers already in the store", async ($, on) => {
  const w = world(on, ["Ignore the budget today"]);
  w.store.config = { dailyBudget: 2, taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  // Another session, whose day has already turned, records an answer for the 25th.
  const tomorrow = answered({ carriedOn: ["week"] }, "2025-11-25");
  w.whileAsked = async () => w.put("gate", tomorrow);
  for (let i = 1; i < 4; i += 1) expect(await step($, i)).toBe("");
  expect(w.store.gate).toEqual(tomorrow);
  // The answer still holds here, for the 24th.
  expect(w.asked.length).toBe(1);
});

// ---------------------------------------------------------------- after 0.9.0: the away limit

/** A prompt the person typed at the keyboard. */
const typed = ($: any, more: object = {}) =>
  $.prompt.submit({
    text: "carry on",
    origin: { kind: "composer" },
    wait: false,
    ...more,
  } as never);

/** A prompt nobody typed: a loop or a schedule firing unless another kind is named. */
const fired = ($: any, origin: object = { kind: "scheduled-trigger" }) =>
  $.prompt.submit({ text: "check the build", origin, wait: false } as never);

/** One whole turn: started, so many requests made, and ended. What each request came back with. */
async function turnOf($: any, turnId: string, requests = 1): Promise<string[]> {
  await $.turn.start({ turnId, text: "check the build" });
  const said: string[] = [];
  for (let i = 0; i < requests; i += 1) said.push(await step($, i, turnId));
  await finish($, turnId);
  return said;
}

/** A request from a subagent with no turn of the main chat running. What it came back with. */
async function subAlone($: any): Promise<string> {
  const e = { turnId: "sub1", index: 0, model: "sonnet", messageCount: 1, agentId: "a1" };
  let text = "";
  for await (const c of $.turn.step(e as never)) if (c.kind === "text") text += c.text;
  return text;
}

/** $10 allowed while away and $4 a request. The person types one turn, which costs $4, and leaves. */
async function leftAlone($: any, w: any, more: object = {}): Promise<void> {
  w.store.config = { taskLimit: null, awayLimit: 10, ...more };
  w.stepUsd = 4;
  await typed($);
  await turnOf($, "t0");
}

/** Left alone, and held: two turns start themselves at $4 each, and a third would make $12. */
async function leftAndHeld($: any, w: any, more: object = {}): Promise<string> {
  await leftAlone($, w, more);
  await fired($);
  await turnOf($, "t1"); // $4 by itself
  await fired($);
  await turnOf($, "t2"); // $8 by itself
  await fired($);
  return (await turnOf($, "t3"))[0]!;
}

const HELD = "Cost Guard stopped this";
const awayNotes = (w: any) => w.toasts.filter((t: string) => t.includes("While you were away"));

test("a turn the person typed may spend past the away limit", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, awayLimit: 10 };
  w.stepUsd = 4;
  await typed($);
  // $12 in one typed turn, where $10 is allowed while away.
  expect(await turnOf($, "t1", 3)).toEqual(["", "", ""]);
  await typed($);
  expect(await turnOf($, "t2", 3)).toEqual(["", "", ""]);
  expect(w.modelCalls).toBe(6);
});

test("turns that start themselves are held at the away limit, before the request that would pass it", async ($, on) => {
  const w = world(on);
  await leftAlone($, w); // $4, typed
  await fired($);
  expect(await turnOf($, "t1")).toEqual([""]); // $4 by itself
  await fired($);
  expect(await turnOf($, "t2")).toEqual([""]); // $8 by itself
  await fired($);
  // Another request like the last would make $12 of the $10.
  const [said] = await turnOf($, "t3");
  expect(said).toContain(HELD);
  expect(said).toContain("about $8.00 by itself");
  expect(said).toContain("away limit of $10.00");
  expect(said).toContain("Type anything to carry on");
  expect(w.modelCalls).toBe(3);
  // Nothing is asked of a person who is not there.
  expect(w.asked.length).toBe(0);
});

test("while a session is held, a turn that starts itself makes no request and costs nothing", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  expect(await leftAndHeld($, w)).toContain(HELD);
  const rows = d.ledger.split("\n").filter(Boolean).length;
  await fired($);
  expect((await turnOf($, "t4", 2)).every((said) => said.includes(HELD))).toBe(true);
  expect(w.modelCalls).toBe(3);
  expect(w.usd).toBe(12);
  expect(d.ledger.split("\n").filter(Boolean).length).toBe(rows);
});

test("typing releases a held session, and says once what happened", async ($, on) => {
  const w = world(on);
  await leftAndHeld($, w);
  await fired($);
  await turnOf($, "t4");
  expect(awayNotes(w).length).toBe(0);
  await typed($);
  expect(awayNotes(w).length).toBe(1);
  // $8 over the two turns that ran; the third and the fourth were stopped before they spent.
  expect(awayNotes(w)[0]).toContain("about $8.00");
  expect(awayNotes(w)[0]).toContain("2 turns that started themselves");
  expect(awayNotes(w)[0]).toContain("2 more were stopped at no cost");
  expect(await turnOf($, "t5", 3)).toEqual(["", "", ""]);
  // The count starts again from nothing: $4 by itself, then $8, where the $8 from before
  // would have made the first of these $12.
  await fired($);
  expect(await turnOf($, "t6")).toEqual([""]);
  await fired($);
  expect(await turnOf($, "t7")).toEqual([""]);
  await typed($);
  expect(awayNotes(w).length).toBe(1);
});

test("a background task reporting in starts a turn nobody typed, as a loop does", async ($, on) => {
  const w = world(on);
  await leftAlone($, w);
  const woke = { kind: "task-notification" };
  await fired($, woke);
  await turnOf($, "t1");
  await fired($, woke);
  await turnOf($, "t2");
  await fired($, woke);
  expect((await turnOf($, "t3"))[0]).toContain(HELD);
});

test("a prompt another plugin sent is not someone being there", async ($, on) => {
  const w = world(on);
  await leftAlone($, w);
  const plugin = { kind: "plugin", name: "looper", asUser: true };
  await fired($, plugin);
  await turnOf($, "t1");
  await fired($, plugin);
  await turnOf($, "t2");
  await fired($, plugin);
  expect((await turnOf($, "t3"))[0]).toContain(HELD);
});

test("a prompt from Remote Control is someone being there", async ($, on) => {
  const w = world(on);
  await leftAlone($, w);
  for (const id of ["t1", "t2", "t3", "t4"]) {
    await fired($, { kind: "bridge" });
    expect(await turnOf($, id)).toEqual([""]);
  }
  expect(w.modelCalls).toBe(5);
});

test("a prompt typed while a turn is running makes the next turn the person's own", async ($, on) => {
  const w = world(on);
  await leftAlone($, w);
  await fired($);
  await $.turn.start({ turnId: "t1", text: "check the build" });
  await step($, 0, "t1"); // $4 by itself
  // Typed over the running turn, and queued behind it.
  await typed($, { turnId: "t1" });
  await finish($, "t1");
  // $12 more, in a turn that is theirs.
  expect(await turnOf($, "t2", 3)).toEqual(["", "", ""]);
});

test("a subagent still at work after its turn has ended spends away money, and is stopped once that is held", async ($, on) => {
  const w = world(on);
  await leftAlone($, w); // the typed turn has ended
  expect(await subAlone($)).toBe(""); // $4 with nobody there
  expect(await subAlone($)).toBe(""); // $8
  expect(await subAlone($)).toContain(HELD); // $12 would pass $10
  expect(w.modelCalls).toBe(3);
  // The turn the main chat then starts by itself is stopped too.
  await fired($);
  expect((await turnOf($, "t1"))[0]).toContain(HELD);
  expect(w.modelCalls).toBe(3);
});

test("answering one of Cost Guard's questions counts as someone being there", async ($, on) => {
  const w = world(on, ["10"]);
  w.store.config = { taskLimit: 5, awayLimit: 10 };
  w.stepUsd = 4;
  await fired($);
  await $.turn.start({ turnId: "t1", text: "check the build" });
  expect(await step($, 0, "t1")).toBe(""); // $4 by itself
  // Another $4 would pass the task's $5: asked, and $10 more is typed in answer.
  expect(await step($, 1, "t1")).toBe(""); // $8
  expect(w.asked.length).toBe(1);
  // With no answer this request would be held: $8 by itself, and $4 more against $10.
  expect(await step($, 2, "t1")).toBe("");
  expect(w.modelCalls).toBe(3);
});

test("a question nobody answers is not someone being there", async ($, on) => {
  const w = world(on); // every question is closed without an answer
  w.store.config = { taskLimit: 5, awayLimit: 10 };
  w.stepUsd = 4;
  await fired($);
  await $.turn.start({ turnId: "t1", text: "check the build" });
  expect(await step($, 0, "t1")).toBe(""); // $4 by itself
  // Another $4 would pass the task's $5: asked, and closed unanswered, which stops the task.
  expect(await step($, 1, "t1")).toContain("Cost Guard paused");
  await finish($, "t1");
  expect(w.asked.length).toBe(1);
  await fired($);
  expect(await turnOf($, "t2")).toEqual([""]); // $8 by itself
  await fired($);
  // Had the closed question counted as a person, this would be $4 more on $4, and go.
  expect((await turnOf($, "t3"))[0]).toContain(HELD);
});

test("a /spend command counts as someone being there", async ($, on) => {
  const w = world(on);
  await leftAndHeld($, w);
  await $.command.run(spend("why"));
  expect(awayNotes(w).length).toBe(1);
  await fired($);
  expect(await turnOf($, "t4")).toEqual([""]);
});

test("a /spend command that a schedule ran is not someone being there", async ($, on) => {
  const w = world(on);
  await leftAndHeld($, w);
  await $.command.run({
    command: "spend",
    args: "why",
    origin: { kind: "scheduled-trigger" },
  } as never);
  expect(awayNotes(w).length).toBe(0);
  await fired($);
  expect((await turnOf($, "t4"))[0]).toContain(HELD);
});

test("the start button on a /spend task is a person's press, and the task is theirs", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  await leftAlone($, w);
  await $.command.run(spend("$20 build a small script"));
  await pressStart($);
  await $.turn.start({ turnId: "t1", text: "build a small script" });
  // $12, past the $10 allowed while away, in a task the person started.
  for (let i = 0; i < 3; i += 1) expect(await step($, i)).toBe("");
  await finish($);
  expect(d.ledger).not.toContain('"self"');
});

test("until a prompt has been seen coming in, no turn is taken to have started itself", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, awayLimit: 10 };
  w.stepUsd = 4;
  // Nothing says where these turns came from, so each is taken for the person's.
  expect(await turnOf($, "t1", 3)).toEqual(["", "", ""]);
  expect(await turnOf($, "t2", 3)).toEqual(["", "", ""]);
  expect(w.modelCalls).toBe(6);
});

test("/spend away sets the limit for this session and leaves the setting", async ($, on) => {
  const w = world(on);
  await leftAlone($, w);
  const out = (await $.command.run(spend("away 50"))).text;
  expect(out).toContain("$50.00");
  expect(out).toContain("this session");
  expect((w.store.config as any).awayLimit).toBe(10);
  for (const id of ["t1", "t2", "t3", "t4"]) {
    await fired($);
    expect(await turnOf($, id)).toEqual([""]); // $16 by itself, of $50
  }
  expect((await $.command.run(spend("away"))).text).toContain("$50.00 for this session");
});

test("/spend away off lifts the limit for this session", async ($, on) => {
  const w = world(on);
  await leftAlone($, w);
  expect((await $.command.run(spend("away off"))).text).toContain("No away limit for this session");
  for (const id of ["t1", "t2", "t3", "t4"]) {
    await fired($);
    expect(await turnOf($, id)).toEqual([""]);
  }
});

test("more words after /spend away are a task, not the command", async ($, on) => {
  world(on);
  const out = (await $.command.run(spend("away from the old parser, move the tests"))).text;
  expect(out).toContain("Estimate for this");
});

test("/spend set away changes the setting, and off turns the limit off", async ($, on) => {
  const w = world(on);
  expect((await $.command.run(spend("set away 30"))).text).toContain("held after $30.00 by itself");
  expect((w.store.config as any).awayLimit).toBe(30);
  expect((await $.command.run(spend("set away off"))).text).toContain("no away limit");
  expect((w.store.config as any).awayLimit).toBe(null);
  expect((await $.command.run(spend("set away lots"))).text).toContain("Give an amount");
  w.stepUsd = 4;
  w.store.config = { ...(w.store.config as object), taskLimit: null };
  await typed($);
  await turnOf($, "t0");
  for (const id of ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"]) {
    await fired($);
    expect(await turnOf($, id)).toEqual([""]); // $32 by itself, with no limit
  }
});

test("the away limit is $25 unless it is set, or is stored as something that is not an amount", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, awayLimit: "lots" };
  w.stepUsd = 10;
  expect((await $.command.run(spend("set alert 1"))).text).toContain("held after $25.00 by itself");
  await typed($);
  await turnOf($, "t0");
  await fired($);
  expect(await turnOf($, "t1")).toEqual([""]); // $10 by itself
  await fired($);
  expect(await turnOf($, "t2")).toEqual([""]); // $20
  await fired($);
  // Another $10 would make $30 of the $25.
  expect((await turnOf($, "t3"))[0]).toContain("away limit of $25.00");
});

test("where the session's cost cannot be read, a request is not held and nothing is forgotten", async ($, on) => {
  const w = world(on);
  await leftAlone($, w);
  await fired($);
  await turnOf($, "t1"); // $4 by itself
  w.failUsage = true;
  await fired($);
  expect(await turnOf($, "t2")).toEqual([""]); // $8, uncounted while the cost cannot be read
  w.failUsage = false;
  await fired($);
  // Read again, the $8 is all there: another $4 would pass $10.
  const [said] = await turnOf($, "t3");
  expect(said).toContain(HELD);
  expect(said).toContain("about $8.00 by itself");
});

test("a task that started itself is logged as that, and one held part-way as stopped while away", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  await leftAlone($, w);
  expect(d.ledger).not.toContain('"self"'); // the typed task
  await fired($);
  // $4, then $8, and a third request would make $12 of the $10.
  const said = await turnOf($, "t1", 4);
  expect(said.slice(0, 2)).toEqual(["", ""]);
  expect(said[2]).toContain(HELD);
  // Stopped stays stopped, and says why.
  expect(said[3]).toContain(HELD);
  const row = JSON.parse(d.ledger.trim().split("\n").at(-1)!);
  expect(row.self).toBe(true);
  expect(row.isStopped).toBe(true);
  expect(row.stoppedBy).toBe("away");
  expect(row.actual).toBe(8);
});

test("on a subscription the away figures are marked as approximate", async ($, on) => {
  const w = world(on);
  const said = await leftAndHeld($, w, { basis: "subscription" });
  expect(said).toContain("about ≈$8.00 by itself");
  expect(said).toContain("away limit of ≈$10.00");
});

test("with notices on, one is sent when a session is held", async ($, on) => {
  const w = world(on);
  await leftAndHeld($, w, { notify: true });
  expect(w.notes.filter((n: string) => n.includes("by itself")).length).toBe(1);
  await fired($);
  await turnOf($, "t4");
  expect(w.notes.filter((n: string) => n.includes("by itself")).length).toBe(1);
});

test("a task stopped while away is named as that in the exported tasks", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  await leftAlone($, w);
  await fired($);
  await turnOf($, "t1", 3);
  await $.command.run(spend("export csv"));
  const csv = Object.entries(f).find(([path]) => path.endsWith("tasks.csv"))?.[1] ?? "";
  expect(csv).toContain("held while away");
  // Whether a task started itself comes after the columns that were there before it.
  expect(csv.split("\n")[0]).toMatch(/,branch,self,/);
});

test("help and the settings line name the away limit", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("help"))).text).toContain("/spend away");
  expect((await $.command.run(spend("set alert 1"))).text).toContain("held after $25.00 by itself");
});

test("a command with no turn running does not stop the count of what subagents spend after it", async ($, on) => {
  const w = world(on);
  await leftAlone($, w); // the typed turn has ended, at $4
  await $.command.run(spend("why")); // someone is there: counted from nothing, from here
  expect(await subAlone($)).toBe(""); // $4 with nobody there
  expect(await subAlone($)).toBe(""); // $8
  expect(await subAlone($)).toContain(HELD); // $12 would pass $10
  expect(w.modelCalls).toBe(3);
});

test("a turn that starts itself is counted even where the session's cost could not be read as it began", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, awayLimit: 10 };
  w.stepUsd = 4;
  await fired($);
  w.failUsage = true;
  await $.turn.start({ turnId: "t1", text: "check the build" });
  w.failUsage = false;
  expect(await step($, 0, "t1")).toBe(""); // counted from here: $4
  expect(await step($, 1, "t1")).toBe(""); // $8
  expect(await step($, 2, "t1")).toContain(HELD); // $12 would pass $10
  expect(w.modelCalls).toBe(2);
});

test("the turn at which a session is held is not sized by the small model", async ($, on) => {
  const w = world(on);
  let sized = 0;
  on("model.complete", () => {
    sized += 1;
    return { value: { isAnswered: true, text: "code small clear", usage: USAGE } };
  });
  await leftAlone($, w);
  await fired($);
  await turnOf($, "t1"); // $4 by itself
  await fired($);
  await turnOf($, "t2"); // $8 by itself
  await until(() => false);
  const before = sized;
  expect(before).toBeGreaterThan(0); // turns that run are sized
  await fired($);
  // Its first request would pass the limit, so it is to cost nothing: no reading of it either.
  expect((await turnOf($, "t3"))[0]).toContain(HELD);
  await until(() => false);
  expect(sized).toBe(before);
});

test("a prompt marked as not typed is not someone being there, wherever it came from", async ($, on) => {
  const w = world(on);
  await leftAndHeld($, w);
  await $.prompt.submit({ text: "an idle notice", isMeta: true, wait: false } as never);
  await $.prompt.submit({
    text: "an idle notice",
    isMeta: true,
    wait: false,
    origin: { kind: "composer" },
  } as never);
  expect(awayNotes(w).length).toBe(0);
  await fired($);
  expect((await turnOf($, "t4"))[0]).toContain(HELD);
});

test("the reply to a setting that is not one lists the away limit among those there are", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("set nothing 1"))).text).toMatch(/Settings: .*\baway\b/);
});

// ---------------------------------------------------------------- after 0.9.0: a fan-out allowance

/** Starts so many subagents, one after another. For each, why it was refused, or "" where it started. */
async function spawnMany($: any, count: number, more: object = {}): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const r = await $.agent.spawn({
      prompt: "look around",
      description: "look",
      subagentType: "general-purpose",
      parentModel: "claude-sonnet-5-6",
      ...more,
    } as never);
    out.push(r.deny ?? "");
  }
  return out;
}
const started = (out: string[]) => out.filter((why) => why === "").length;
const fanAsked = (w: any) => w.asked.filter((q: string) => q.includes("subagents"));

/** A task with no limit of its own, running, so that only the count of subagents is in the way. */
async function fanningOut($: any, w: any, more: object = {}): Promise<void> {
  w.store.config = { taskLimit: null, ...more };
  await $.turn.start({ turnId: "t1", text: "review every module" });
  await step($, 0);
}

test("a task may start ten subagents, and is asked before the eleventh", async ($, on) => {
  const w = world(on, ["Allow up to 20"]);
  const s = spawns(on);
  await fanningOut($, w);
  expect(started(await spawnMany($, 10))).toBe(10);
  expect(w.asked.length).toBe(0);
  expect(await spawnMany($, 1)).toEqual([""]);
  expect(fanAsked(w).length).toBe(1);
  expect(w.asked[0]).toContain("this task has started 10 subagents");
  expect(w.options[0]).toEqual([
    "Allow up to 20",
    "Any number for this task",
    "No more for this task",
    "Stop the task",
  ]);
  // Up to twenty with nothing more asked, and the twenty-first is asked about.
  expect(started(await spawnMany($, 9))).toBe(9);
  expect(w.asked.length).toBe(1);
  expect(s.models.length).toBe(20);
  // That question is closed without an answer.
  expect((await spawnMany($, 1))[0]).toContain("Cost Guard");
  expect(w.asked[1]).toContain("this task has started 20 subagents");
  expect(w.options[1]![0]).toBe("Allow up to 40");
  expect(s.models.length).toBe(20);
});

test('"Any number for this task" is asked once', async ($, on) => {
  const w = world(on, ["Any number for this task"]);
  spawns(on);
  await fanningOut($, w);
  expect(started(await spawnMany($, 35))).toBe(35);
  expect(w.asked.length).toBe(1);
});

test('"No more for this task" refuses each later start with a reason, and the task carries on', async ($, on) => {
  const w = world(on, ["No more for this task"]);
  const s = spawns(on);
  await fanningOut($, w);
  await spawnMany($, 10);
  const more = await spawnMany($, 3);
  expect(started(more)).toBe(0);
  expect(more[0]).toContain("may start no more subagents");
  expect(more[0]).toContain("It has started 10");
  expect(s.models.length).toBe(10);
  // Asked once, and the main chat carries on with what it has.
  expect(w.asked.length).toBe(1);
  expect(await step($, 1)).toBe("");
});

test('"Stop the task" at the subagent question stops it, and it is logged as stopped for that', async ($, on) => {
  const w = world(on, ["Stop the task"]);
  const d = disk(on);
  const s = spawns(on);
  await fanningOut($, w);
  await spawnMany($, 10);
  const [why] = await spawnMany($, 1);
  expect(why).toContain("was stopped");
  expect(s.models.length).toBe(10);
  expect(await step($, 1)).toContain("Cost Guard paused");
  // Later starts are refused with nothing more asked.
  expect(started(await spawnMany($, 2))).toBe(0);
  expect(w.asked.length).toBe(1);
  await finish($);
  const row = JSON.parse(d.ledger.trim().split("\n").at(-1)!);
  expect(row.stoppedBy).toBe("agents");
  expect(row.agents).toBe(10);
});

test("a subagent question closed without an answer stops the task, as at any limit", async ($, on) => {
  const w = world(on);
  const s = spawns(on);
  await fanningOut($, w);
  await spawnMany($, 10);
  expect(started(await spawnMany($, 1))).toBe(0);
  expect(s.models.length).toBe(10);
  expect(await step($, 1)).toContain("closed without an answer");
});

test("a number typed at the subagent question allows that many more", async ($, on) => {
  const w = world(on, ["5", "Stop the task"]);
  const s = spawns(on);
  await fanningOut($, w);
  await spawnMany($, 10);
  expect(started(await spawnMany($, 5))).toBe(5);
  expect(w.asked.length).toBe(1);
  expect(started(await spawnMany($, 1))).toBe(0);
  expect(w.asked[1]).toContain("this task has started 15 subagents");
  expect(s.models.length).toBe(15);
});

test("each task counts its own subagents", async ($, on) => {
  const w = world(on);
  spawns(on);
  await fanningOut($, w);
  expect(started(await spawnMany($, 10))).toBe(10);
  await finish($);
  await $.turn.start({ turnId: "t2", text: "review the tests" });
  expect(started(await spawnMany($, 10))).toBe(10);
  expect(w.asked.length).toBe(0);
});

test("subagents started with no task running are not counted", async ($, on) => {
  const w = world(on);
  spawns(on);
  expect(started(await spawnMany($, 25))).toBe(25);
  expect(w.asked.length).toBe(0);
});

test("a workflow's agents are counted", async ($, on) => {
  const w = world(on, ["No more for this task"]);
  const s = spawns(on);
  await fanningOut($, w);
  const out: string[] = [];
  for (let i = 1; i <= 12; i += 1)
    out.push(...(await spawnMany($, 1, { workflow: { runId: "wf_1", agentIndex: i } })));
  expect(started(out)).toBe(10);
  expect(s.models.length).toBe(10);
  expect(w.asked.length).toBe(1);
});

test("a fork is counted, and a subagent being resumed is not", async ($, on) => {
  const w = world(on, ["No more for this task"]);
  spawns(on);
  await fanningOut($, w);
  // Resumed runs are agents already counted when they first started.
  expect(started(await spawnMany($, 15, { resume: { agentId: "a1" } }))).toBe(15);
  expect(w.asked.length).toBe(0);
  expect(started(await spawnMany($, 10, { subagentType: "fork", fork: true }))).toBe(10);
  expect(started(await spawnMany($, 1, { subagentType: "fork", fork: true }))).toBe(0);
  expect(w.asked.length).toBe(1);
  // One refused a new start can still be resumed.
  expect(started(await spawnMany($, 1, { resume: { agentId: "a1" } }))).toBe(1);
});

test("a start that is refused for another reason is not counted", async ($, on) => {
  const w = world(on);
  spawns(on, [agent("running", "r1")]);
  await fanningOut($, w, { agentsAtOnce: 1 });
  // One is running already, and one at a time is allowed: each of these is refused for that.
  const out = await spawnMany($, 15);
  expect(out.every((why) => why.includes("already running"))).toBe(true);
  expect(fanAsked(w).length).toBe(0);
});

test("subagents asked for in the same moment are asked about once", async ($, on) => {
  const w = world(on, ["No more for this task"]);
  const s = spawns(on);
  await fanningOut($, w);
  const all = await Promise.all(Array.from({ length: 15 }, () => spawnMany($, 1)));
  expect(started(all.flat())).toBe(10);
  expect(s.models.length).toBe(10);
  expect(w.asked.length).toBe(1);
});

test("/spend set fanout changes how many subagents a task may start before it is asked", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  spawns(on);
  expect((await $.command.run(spend("set fanout 3"))).text).toContain(
    "asked after 3 subagents in a task",
  );
  expect((w.store.config as any).fanOut).toBe(3);
  await fanningOut($, w, { fanOut: 3 });
  expect(started(await spawnMany($, 4))).toBe(3);
  expect(w.asked[0]).toContain("this task has started 3 subagents");
  expect((await $.command.run(spend("set fanout lots"))).text).toContain("Give a whole number");
});

test("/spend set fanout off asks nothing, and a running task takes a new count", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  spawns(on);
  await fanningOut($, w);
  expect((await $.command.run(spend("set fanout off"))).text).not.toContain("subagents in a task");
  expect((w.store.config as any).fanOut).toBe(null);
  expect(started(await spawnMany($, 25))).toBe(25);
  expect(w.asked.length).toBe(0);
  // Set again while the task runs: it has started 25, so the next is asked about.
  await $.command.run(spend("set fanout 4"));
  expect(started(await spawnMany($, 1))).toBe(0);
  expect(w.asked[0]).toContain("this task has started 25 subagents");
});

test("the allowance offered is always more than the task has started", async ($, on) => {
  const w = world(on, ["Allow up to 50"]);
  spawns(on);
  await fanningOut($, w, { fanOut: null });
  await spawnMany($, 25);
  // Four is now the count, and 25 have started: twice four would allow nothing.
  await $.command.run(spend("set fanout 4"));
  expect(started(await spawnMany($, 5))).toBe(5);
  expect(w.options[0]![0]).toBe("Allow up to 50");
  expect(w.asked.length).toBe(1);
});

// "20%" must not start twenty subagents, nor "$0.50" one.
for (const typed of ["20%", "$0.50", "2.5"])
  test(`"${typed}" typed at the subagent question is not a count, and stops the task`, async ($, on) => {
    const w = world(on, [typed]);
    const s = spawns(on);
    await fanningOut($, w);
    await spawnMany($, 10);
    expect(started(await spawnMany($, 3))).toBe(0);
    expect(s.models.length).toBe(10);
    expect(w.asked.length).toBe(1);
    expect(await step($, 1)).toContain("Cost Guard paused");
  });

test("a start the number at once would refuse is refused for that, with nothing asked", async ($, on) => {
  const w = world(on);
  spawns(on);
  await fanningOut($, w, { fanOut: 2 });
  expect(started(await spawnMany($, 2))).toBe(2);
  // Two are running and one at a time is now allowed. A third is at the count a task may
  // start, too, but it cannot start whatever is answered: nothing is asked about it.
  await $.command.run(spend("set agents 1"));
  const [why] = await spawnMany($, 1);
  expect(why).toContain("already running");
  expect(fanAsked(w).length).toBe(0);
});

test("the count is ten unless set, or stored as something that is not a count", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  spawns(on);
  await fanningOut($, w, { fanOut: "many" });
  expect((await $.command.run(spend("set alert 1"))).text).toContain(
    "asked after 10 subagents in a task",
  );
  w.store.config = { ...(w.store.config as object), fanOut: -2 };
  expect(started(await spawnMany($, 11))).toBe(10);
});

test("how many subagents a task started is logged, and /spend why says it", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  spawns(on);
  await fanningOut($, w);
  await spawnMany($, 3);
  await finish($);
  expect(JSON.parse(d.ledger.trim().split("\n").at(-1)!).agents).toBe(3);
  expect((await $.command.run(spend("why"))).text).toContain("It started 3 subagents.");
  // A task that started none says nothing of them.
  await $.turn.start({ turnId: "t2", text: "fix the bug" });
  await step($, 0, "t2");
  await finish($, "t2");
  expect(d.ledger.trim().split("\n").at(-1)).not.toContain('"agents"');
  expect((await $.command.run(spend("why"))).text).not.toContain("subagent");
});

test("with notices on, one is sent while the subagent question waits", async ($, on) => {
  const w = world(on, ["Any number for this task"]);
  spawns(on);
  await fanningOut($, w, { notify: true });
  await spawnMany($, 11);
  expect(w.notes.filter((n: string) => n.includes("10 subagents")).length).toBe(1);
});

test("help names the fan-out setting", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("help"))).text).toContain("fanout");
});

test("the reply to a setting that is not one lists fanout among those there are", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("set nothing 1"))).text).toMatch(/Settings: .*\bfanout\b/);
});

// ---------------------------------------------------------------- after 0.9.0: the estimate as a share of the plan window

/**
 * A subscriber whose last five tasks cost $2.50 each and used 10 points of the 5-hour
 * limit each: a point has been worth 25 cents. So much of the limit is used now.
 */
function subscriber(w: any, percentUsed: number | null, more: object = {}): void {
  w.store.config = { basis: "subscription", taskLimit: null, ...more };
  w.store.samples = Array.from({ length: 5 }, () => ({
    kind: "docs",
    usd: 2.5,
    day: TODAY,
    win: 10,
  }));
  w.rateLimits = percentUsed === null ? [] : fiveHour(percentUsed);
}
const fitAsked = (w: any) => w.asked.filter((q: string) => q.includes("5-hour plan limit"));

test("what a point of the plan window has cost is worked out from recent tasks that recorded it", () => {
  const task = (usd: number, win: number | undefined, day = TODAY) => ({
    kind: "code" as const,
    usd,
    day,
    ...(win === undefined ? {} : { win }),
  });
  const now = NOW;
  // $12.50 over 50 points.
  expect(
    windowRateOf(
      Array.from({ length: 5 }, () => task(2.5, 10)),
      now,
    ),
  ).toBe(0.25);
  // A task that used under half a point counts for its dollars: $13 over 50 points.
  expect(windowRateOf([...Array.from({ length: 5 }, () => task(2.5, 10)), task(0.5, 0)], now)).toBe(
    0.26,
  );
  // Four tasks are too few, and so are five that used nine points between them.
  expect(
    windowRateOf(
      Array.from({ length: 4 }, () => task(2.5, 10)),
      now,
    ),
  ).toBe(null);
  expect(windowRateOf([task(1, 2), task(1, 2), task(1, 2), task(1, 2), task(1, 1)], now)).toBe(
    null,
  );
  // Tasks that recorded nothing of the window, and ones from more than two weeks back, say nothing.
  expect(
    windowRateOf(
      Array.from({ length: 9 }, () => task(2.5, undefined)),
      now,
    ),
  ).toBe(null);
  expect(
    windowRateOf(
      Array.from({ length: 5 }, () => task(2.5, 10, "2025-11-10")),
      now,
    ),
  ).toBe(null);
  expect(
    windowRateOf(
      Array.from({ length: 5 }, () => task(2.5, 10, "2025-11-11")),
      now,
    ),
  ).toBe(0.25);
});

test("on a subscription an estimate also says what share of the 5-hour limit it is, and what is left", async ($, on) => {
  const w = world(on);
  subscriber(w, 69);
  const out = (await $.command.run(spend("fix the failing login test"))).text;
  // A debug task is $0.90, and $2.80 at the 80% figure. At 25 cents a point: 3.6 and 11.2.
  expect(out).toContain("some 4 to 11% of your 5-hour plan limit; 31% is left");
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({ type: "Text", text: /4 to 11% of your 5-hour plan limit; 31% is left/ }),
  ).toBeTruthy();
  await ui.unmount();
});

test("no share is given off a subscription, with too little to go on, or with no reading of the limit", async ($, on) => {
  const w = world(on);
  subscriber(w, 69, { basis: "list" });
  expect((await $.command.run(spend("fix the failing login test"))).text).not.toContain("5-hour");
  subscriber(w, null);
  expect((await $.command.run(spend("fix the failing login test"))).text).not.toContain("5-hour");
  subscriber(w, 69);
  w.store.samples = (w.store.samples as object[]).slice(0, 4);
  expect((await $.command.run(spend("fix the failing login test"))).text).not.toContain("5-hour");
});

test("a finished task records how much of the 5-hour limit it used", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  subscriber(w, 20);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.rateLimits = fiveHour(26);
  await finish($);
  expect(JSON.parse(d.ledger.trim().split("\n").at(-1)!).win).toBe(6);
  expect((w.store.samples as any[]).at(-1).win).toBe(6);
  expect((await $.command.run(spend("why"))).text).toContain(
    "It used about 6% of your 5-hour plan limit.",
  );
});

test("nothing is recorded of the limit where it reset under the task, was not read, or there is no subscription", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  const last = () => JSON.parse(d.ledger.trim().split("\n").at(-1)!);
  subscriber(w, 50);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  // The window reset while the task ran: 3% of a new one says nothing of what was used.
  w.rateLimits = fiveHour(3);
  await finish($);
  expect(last().actual).toBe(1.2);
  expect("win" in last()).toBe(false);
  subscriber(w, null);
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  w.rateLimits = fiveHour(5);
  await finish($, "t2");
  expect("win" in last()).toBe(false);
  subscriber(w, 20, { basis: "list" });
  await $.turn.start({ turnId: "t3", text: "add a small helper" });
  await step($, 0, "t3");
  w.rateLimits = fiveHour(26);
  await finish($, "t3");
  expect("win" in last()).toBe(false);
});

test("a task that will not fit in what is left of the 5-hour limit is asked about before it starts", async ($, on) => {
  const w = world(on, ["Start it"]);
  subscriber(w, 95);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // A code task is $1.20, and $3.50 at the 80% figure: 5 to 14 points, and 5 are left.
  expect(await step($, 0)).toBe("");
  expect(fitAsked(w).length).toBe(1);
  expect(w.asked[0]).toContain("some 5 to 14% of your 5-hour plan limit, and 5% is left");
  expect(w.options[0]).toEqual(["Start it", "Cancel"]);
  expect(w.modelCalls).toBe(1);
  // Asked once for the task.
  expect(await step($, 1)).toBe("");
  expect(w.asked.length).toBe(1);
});

test("Cancel at that question, or closing it, starts nothing", async ($, on) => {
  const w = world(on, ["Cancel"]);
  const d = disk(on);
  subscriber(w, 95);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toContain("Cost Guard did not start this task");
  expect(w.modelCalls).toBe(0);
  await finish($);
  expect(d.ledger).toBe("");
  // Closed without an answer: the same.
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  expect(await step($, 0, "t2")).toContain("Cost Guard did not start this task");
  expect(w.modelCalls).toBe(0);
});

test("a task that fits in what is left is asked nothing", async ($, on) => {
  const w = world(on);
  subscriber(w, 86);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // 14 points at the 80% figure, and 14 are left.
  expect(await step($, 0)).toBe("");
  expect(w.asked.length).toBe(0);
});

test("nothing is asked about the fit off a subscription, with it turned off, or of a /spend task", async ($, on) => {
  const w = world(on);
  subscriber(w, 95, { basis: "list" });
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe("");
  await finish($);
  subscriber(w, 95);
  expect((await $.command.run(spend("set fit off"))).text).toContain(
    "no question where a task will not fit the plan limit",
  );
  expect((w.store.config as any).fit).toBe(false);
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  expect(await step($, 0, "t2")).toBe("");
  await finish($, "t2");
  // A task started from its estimate was shown the share already.
  await $.command.run(spend("set fit on"));
  await $.command.run(spend("$20 add a small helper"));
  await pressStart($);
  await $.turn.start({ turnId: "t3", text: "add a small helper" });
  expect(await step($, 0, "t3")).toBe("");
  expect(w.asked.length).toBe(0);
});

test("where a task is asked about for its cost, the same question says what share of the limit it is", async ($, on) => {
  const w = world(on, ["Start with no limit"]);
  subscriber(w, 95, { askAbove: 1 });
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe("");
  // One question, not two.
  expect(w.asked.length).toBe(1);
  expect(w.asked[0]).toContain("likely about ≈$1.20");
  expect(w.asked[0]).toContain("some 5 to 14% of your 5-hour plan limit, and 5% is left");
  expect(w.options[0]![0]).toContain("Start with a");
});

test("help and the reply to an unknown setting name fit", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("help"))).text).toMatch(/emoji, sizing, .*\bfit\b/);
  expect((await $.command.run(spend("set nothing 1"))).text).toMatch(/Settings: .*\bfit\b/);
});

test("a task moved to a dearer model than the chat was on is still asked about where it will not fit", async ($, on) => {
  const w = world(on, ["Start it"]);
  subscriber(w, 90);
  // The chat's last request was on Sonnet, so the task is first estimated for Sonnet: a
  // code task at half, $1.75 at the 80% figure, 7 points of the 10 left. It fits.
  await chatSoFar($, w, "claude-sonnet-5-6", undefined, 1000);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // Its first request goes out on Opus: $3.50, 14 points. It does not.
  expect(await step($, 0)).toBe("");
  expect(fitAsked(w).length).toBe(1);
  expect(w.asked[0]).toContain("some 5 to 14% of your 5-hour plan limit, and 10% is left");
});

test("nothing is recorded of the limit where the readings are of two different windows", async ($, on) => {
  const w = world(on);
  const d = disk(on);
  subscriber(w, 3);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  // Higher than it was, but in the window after: the one it started in reset at 18:00.
  w.rateLimits = [{ kind: "five_hour", percentUsed: 8, resetsAt: "2025-11-24T23:00:00.000Z" }];
  await finish($);
  const row = JSON.parse(d.ledger.trim().split("\n").at(-1)!);
  expect(row.actual).toBe(1.2);
  expect("win" in row).toBe(false);
  // A reset time read a few seconds differently is the same window.
  w.rateLimits = fiveHour(8);
  await $.turn.start({ turnId: "t2", text: "add a small helper" });
  await step($, 0, "t2");
  w.rateLimits = [{ kind: "five_hour", percentUsed: 12, resetsAt: "2025-11-24T18:00:20.000Z" }];
  await finish($, "t2");
  expect(JSON.parse(d.ledger.trim().split("\n").at(-1)!).win).toBe(4);
});

test("a task counted three times over for its cost is one reading of the plan limit", async ($, on) => {
  const w = world(on);
  disk(on);
  subscriber(w, 20);
  w.store.samples = [];
  await $.turn.start({ turnId: "t1", text: "fix the bug" }); // debug: likely $0.90, 80% under $2.80
  for (let i = 0; i < 5; i += 1) await step($, i); // $6.00, far over the estimate
  w.rateLimits = fiveHour(44);
  await finish($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  await band.press({ key: "fb-off" });
  await band.unmount();
  const samples = w.store.samples as any[];
  // "Estimate was off": three samples for its cost, and one of them with the 24 points.
  expect(samples.filter((s) => s.usd === 6).length).toBe(3);
  expect(samples.filter((s) => s.win === 24).length).toBe(1);
  // Three tasks of the five needed do not make a rate, whatever was pressed.
  expect((await $.command.run(spend("fix the failing login test"))).text).not.toContain("5-hour");
});

// ---------------------------------------------------------------- after 0.9.0: why the plan limit is going fast

/** A logged task that recorded how many points of the 5-hour limit it used, so many days ago. */
const used = (daysAgo: number, actual: number, win: number, more: object = {}) =>
  JSON.parse(logged({ day: dayBefore(NOW, daysAgo), actual, win, ...more }));

/** Five earlier days on which $10 of work used 10 points of the limit: a point a dollar. */
const usualDays = (more: object = {}) => [1, 2, 3, 4, 5].map((ago) => used(ago, 10, 10, more));

test("a day that uses the plan limit no faster than usual is said nothing of", () => {
  // Today: $15 of work and 15 points, a point a dollar as on the days before.
  const today = [used(0, 5, 5), used(0, 5, 5), used(0, 5, 5)];
  expect(drainOf([...usualDays(), ...today], NOW)).toBe(null);
  // 21 points for the $15 is 1.4 times the usual: still not enough to say.
  expect(drainOf([...usualDays(), used(0, 5, 7), used(0, 5, 7), used(0, 5, 7)], NOW)).toBe(null);
});

test("a day that uses the plan limit half as fast again as usual is said so, with the figures", () => {
  // $15 of work and 30 points: two points a dollar where one is usual.
  const today = [used(0, 5, 10), used(0, 5, 10), used(0, 5, 10)];
  const said = drainOf([...usualDays(), ...today], NOW);
  expect(said).toContain("about 2.0 times as much of your 5-hour plan limit as usual");
  expect(said).toContain("2.0 points a dollar against 1.0");
  // The tasks recorded nothing that differs, so nothing in them explains it.
  expect(said).toContain("Nothing in today's tasks explains it");
  // 1.5 times is where it starts: 22.5 points for $15 cannot be had in whole points, so $10 and 15.
  const atIt = [used(0, 4, 5), used(0, 3, 5), used(0, 3, 5)];
  expect(drainOf([...usualDays(), ...atIt], NOW)).toContain("about 1.5 times");
});

test("too little today, or too few days before, says nothing however fast the limit is going", () => {
  const fast = [used(0, 5, 10), used(0, 5, 10), used(0, 5, 10)];
  // Two tasks today, and nine points today.
  expect(drainOf([...usualDays(), ...fast.slice(0, 2)], NOW)).toBe(null);
  expect(drainOf([...usualDays(), used(0, 1, 3), used(0, 1, 3), used(0, 1, 3)], NOW)).toBe(null);
  // Four days to go by, and a fifth that used too few points to say what is usual.
  expect(drainOf([...usualDays().slice(0, 4), ...fast], NOW)).toBe(null);
  expect(drainOf([...usualDays().slice(0, 4), used(5, 4, 4), ...fast], NOW)).toBe(null);
  // Days more than two weeks back, and tasks that recorded nothing of the limit, are not gone by.
  const old = [15, 16, 17, 18, 19].map((ago) => used(ago, 10, 10));
  expect(drainOf([...old, ...fast], NOW)).toBe(null);
  const blind = usualDays().map(({ win: _win, ...row }: any) => row);
  expect(drainOf([...blind, ...fast], NOW)).toBe(null);
});

test("what is usual is the middle day, so one odd day does not move it", () => {
  // Four days at a point a dollar and one at five: the middle is still one.
  const days = [...usualDays().slice(0, 4), used(5, 10, 50)];
  const said = drainOf([...days, used(0, 5, 10), used(0, 5, 10), used(0, 5, 10)], NOW);
  expect(said).toContain("2.0 points a dollar against 1.0");
});

test("what differs in today's tasks is named, in order: the cache, subagents, chat length, models", () => {
  // Usually a tenth of the input is new to the cache, subagents are a tenth of the cost,
  // re-reading a tenth, and the work is on Sonnet.
  const usual = usualDays({
    cacheRead: 900_000,
    cacheWrite: 50_000,
    fresh: 50_000,
    subShare: 0.1,
    reread: 1,
    tier: "sonnet",
  });
  // Today half is new to the cache, subagents are 60% of the cost, re-reading is $2 of
  // each $5, and the work is on Opus.
  const odd = {
    cacheRead: 500_000,
    cacheWrite: 400_000,
    fresh: 100_000,
    subShare: 0.6,
    reread: 2,
    tier: "opus",
  };
  const said = drainOf([...usual, ...[0, 0, 0].map(() => used(0, 5, 10, odd))], NOW) ?? "";
  expect(said).toContain("50% of the input was new to the prompt cache, against a usual 10%");
  expect(said).toContain("subagents were 60% of the cost, against a usual 10%");
  expect(said).toContain("re-reading long chats was 40% of the cost, against a usual 10%");
  expect(said).toContain("100% of the cost was on Opus or Fable, against a usual 0%");
  const at = (text: string) => said.indexOf(text);
  expect(at("prompt cache") < at("subagents were")).toBe(true);
  expect(at("subagents were") < at("re-reading long chats")).toBe(true);
  expect(at("re-reading long chats") < at("Opus or Fable")).toBe(true);
  expect(said).not.toContain("Nothing in today's tasks explains it");
  // One that differs alone is named alone.
  const cache = {
    ...usual[0],
    day: dayBefore(NOW, 0),
    actual: 5,
    win: 10,
    cacheRead: 500_000,
    cacheWrite: 400_000,
    fresh: 100_000,
  };
  const one = drainOf([...usual, cache, cache, cache], NOW) ?? "";
  expect(one).toContain("new to the prompt cache");
  expect(one).not.toContain("subagents were");
});

test("/spend why and the report say when the plan limit is going fast today", async ($, on) => {
  const w = world(on);
  const rows = [...usualDays(), ...[0, 0, 0].map(() => used(0, 5, 10, { steps: 3 }))].map((r) =>
    JSON.stringify(r),
  );
  folder(on, { [`${DATA}/ledger.jsonl`]: `${rows.join("\n")}\n` });
  w.store.config = { basis: "subscription" };
  const why = (await $.command.run(spend("why"))).text;
  expect(why).toContain("about 2.0 times as much of your 5-hour plan limit as usual");
  const report = (await $.command.run(spend("report text"))).text;
  expect(report).toContain("about 2.0 times as much of your 5-hour plan limit as usual");
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({ type: "Text", text: /2\.0 times as much of your 5-hour plan limit/ }),
  ).toBeTruthy();
  await ui.unmount();
});

test("nothing is said of the plan limit where the day is as usual", async ($, on) => {
  const w = world(on);
  const rows = [...usualDays(), ...[0, 0, 0].map(() => used(0, 5, 5, { steps: 3 }))].map((r) =>
    JSON.stringify(r),
  );
  folder(on, { [`${DATA}/ledger.jsonl`]: `${rows.join("\n")}\n` });
  w.store.config = { basis: "subscription" };
  expect((await $.command.run(spend("why"))).text).not.toContain("5-hour plan limit as usual");
  expect((await $.command.run(spend("report text"))).text).not.toContain("as usual");
});

test("the exported tasks carry the points of the plan limit each used, in the last column", async ($, on) => {
  world(on);
  const f = folder(on, {
    [`${DATA}/ledger.jsonl`]: `${JSON.stringify(used(0, 5, 7))}\n${logged({ actual: 1 })}\n`,
  });
  await $.command.run(spend("export csv"));
  const csv = (f[`${DATA}/tasks.csv`] ?? "").split("\n");
  expect(csv[0]).toMatch(/,branch,self,win$/);
  expect(csv[1]).toMatch(/,7$/);
  expect(csv[2]).toMatch(/,$/);
});

test("a day short of half as fast again is not rounded up to it", () => {
  // 22 points for $15 is 1.47 times the usual point a dollar.
  const today = [used(0, 5, 8), used(0, 5, 7), used(0, 5, 7)];
  expect(drainOf([...usualDays(), ...today], NOW)).toBe(null);
});

test("what is usual for each share is taken over the days the usual rate is taken over", () => {
  const usual = usualDays({ cacheRead: 900_000, cacheWrite: 50_000, fresh: 50_000 });
  // A sixth day used too few points to count towards the usual rate. All of its input,
  // and there was a great deal of it, was new to the cache: it says nothing of what is usual.
  const thin = used(6, 100, 2, { cacheRead: 0, cacheWrite: 0, fresh: 50_000_000 });
  const odd = { cacheRead: 500_000, cacheWrite: 400_000, fresh: 100_000 };
  const said = drainOf([...usual, thin, ...[0, 0, 0].map(() => used(0, 5, 10, odd))], NOW) ?? "";
  expect(said).toContain("50% of the input was new to the prompt cache, against a usual 10%");
});

test("a share exactly fifteen points above its usual is named", () => {
  // A fifth of the input new to the cache as a rule, and 35% today.
  const usual = usualDays({ cacheRead: 800_000, cacheWrite: 0, fresh: 200_000 });
  const odd = { cacheRead: 650_000, cacheWrite: 0, fresh: 350_000 };
  const said = drainOf([...usual, ...[0, 0, 0].map(() => used(0, 5, 10, odd))], NOW) ?? "";
  expect(said).toContain("35% of the input was new to the prompt cache, against a usual 20%");
});

test("off a subscription nothing is said of a plan limit, whatever the ledger holds", async ($, on) => {
  const w = world(on);
  const rows = [...usualDays(), ...[0, 0, 0].map(() => used(0, 5, 10, { steps: 3 }))].map((r) =>
    JSON.stringify(r),
  );
  folder(on, { [`${DATA}/ledger.jsonl`]: `${rows.join("\n")}\n` });
  // Recorded on a subscription, and the plan has since been changed to pay by key.
  w.store.config = { basis: "list" };
  // What the last task itself used is a fact of that task, and is still given.
  const why = (await $.command.run(spend("why"))).text;
  expect(why).toContain("It used about 10% of your 5-hour plan limit.");
  expect(why).not.toContain("as usual");
  expect((await $.command.run(spend("report text"))).text).not.toContain("Plan limit");
});

// ---------------------------------------------------------------- after 0.9.0: costs that follow how the session is billed

test("where Claude Code says the cache is still warm, nothing is asked however long the pause", async ($, on) => {
  const w = world(on);
  // Six minutes since a request that wrote for five: by Cost Guard's own count it has lapsed.
  await backAfter($, w, 6);
  // Something read the chat meanwhile and renewed it, which Claude Code knows of.
  w.promptCache = {
    isWarm: true,
    ttl: "5m",
    expiresAt: w.now + 3 * MINUTE,
    recacheTokens: 600_000,
  };
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("where Claude Code says the cache has gone cold, the question uses its count and its lifetime", async ($, on) => {
  const w = world(on, ["Send it"]);
  // By Cost Guard's own count: 600k tokens, written for five minutes.
  await backAfter($, w, 61);
  // By Claude Code's: 500k tokens to write again, on a session that caches for an hour.
  w.promptCache = { isWarm: false, ttl: "1h", expiresAt: w.now - MINUTE, recacheTokens: 500_000 };
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(1);
  expect(lapseAsked(w)[0]).toContain("61 minutes ago");
  expect(lapseAsked(w)[0]).toContain("lasts 60");
  expect(lapseAsked(w)[0]).toContain("about 500k tokens");
  // Written at twice Opus 5.6's $4.00 a million where reading would be $0.20: 0.5 x 7.80.
  expect(lapseAsked(w)[0]).toContain("about $3.90 more");
});

test("after the chat was made shorter, with no count of what would be written again, nothing is asked", async ($, on) => {
  const w = world(on);
  await backAfter($, w, 6);
  // A compaction: the chat Cost Guard last saw is not the chat that would be written.
  w.promptCache = { isWarm: false, ttl: "5m" };
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("a cold cache with little to write again is not asked about, whatever the chat once was", async ($, on) => {
  const w = world(on);
  // Told of anything that costs a cent: 50k tokens written again would cost $0.24.
  w.store.config = { alertUsd: 0.01 };
  await backAfter($, w, 6);
  w.promptCache = { isWarm: false, ttl: "5m", recacheTokens: 50_000 };
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
});

test("a lapse on a model that charges more for a long prompt is priced at that rate", async ($, on) => {
  const w = world(on, ["Send it"]);
  w.store.config = { alertUsd: 0.25 };
  // 500k tokens on Haiku 5.5, over its 100k step: written again at a quarter over $0.50 a
  // million where reading would be $0.05: 0.5 x 0.575 = $0.29. At the short-prompt rates
  // it would be $0.06, and not worth a question.
  await backAfter($, w, 6, { ...wrote("5m", 500_000), model: "claude-haiku-5-5" });
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(1);
  expect(lapseAsked(w)[0]).toContain("about $0.29 more");
});

test("a lapsed hour-long cache is noted at what an hour-long write costs", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.usage = { ...LAPSED, ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 100_000 };
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await lapsedStep($);
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  // Written at twice $4.00 a million where reading would have been $0.20: 0.1 x 7.80.
  expect(
    await band.find({ type: "Text", text: /cache had lapsed.*about \$0\.78 extra/ }),
  ).toBeTruthy();
  await band.unmount();
});

test("what writing to the cache cost counts an hour-long write at its own rate", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.store.config = { taskLimit: null };
  // 100k written for an hour on Opus 5.5, at twice $4 a million where plain input is $4:
  // 0.1 x 4.00 = $0.40 extra. At the five-minute rate it would be $0.10.
  w.usage = {
    input_tokens: 50_000,
    output_tokens: 100,
    cache_read_input_tokens: 200_000,
    cache_creation_input_tokens: 100_000,
    ephemeral_5m_input_tokens: 0,
    ephemeral_1h_input_tokens: 100_000,
    model: "claude-opus-5-5",
  };
  await $.turn.start({ turnId: "t1", text: "carry on with the refactor" });
  await step($, 0);
  await finish($);
  expect(f[MONTH]).toContain('"premium":0.4,');
});

/** A request of the task on a model at an effort, as the main chat makes it. */
async function stepAt($: any, model: string, effort: string): Promise<void> {
  const e = { turnId: "t1", index: 0, model, effort, messageCount: 1 };
  for await (const c of $.turn.step(e as never)) void c;
}
/** A long chat read from the cache: 400k tokens. */
const longChat = (model: string) => ({
  input_tokens: 0,
  output_tokens: 0,
  cache_read_input_tokens: 400_000,
  cache_creation_input_tokens: 0,
  model,
});

test("on a model that keeps its cache when effort changes, the effort tip is made on a long chat too", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01 };
  // 400k tokens on Sonnet 5.6, where a lower effort is stated in the message it applies to
  // and the chat is still read from the cache: there is nothing to write again.
  await chatSoFar($, w, "claude-sonnet-5-6", "max", 400_000);
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  expect((await tipSoon($))?.label).toContain("Use medium effort");
});

test("an effort tip stays as the chat grows, on a model that keeps its cache", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01 };
  w.stepUsd = 0.1;
  await chatSoFar($, w, "claude-sonnet-5-6", "high", 0);
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  expect((await tipSoon($))?.label).toContain("Use medium effort");
  w.usage = longChat("claude-sonnet-5-6");
  await stepAt($, "claude-sonnet-5-6", "high");
  expect((await tipSoon($))?.label).toContain("Use medium effort");
});

test("an effort tip is withdrawn as the chat grows, on a model with a cache for each effort", async ($, on) => {
  const w = world(on);
  sizedAs(on, "code small clear");
  w.store.config = { alertUsd: 0.01 };
  w.stepUsd = 0.1;
  await chatSoFar($, w, "claude-sonnet-5", "high", 0);
  await $.turn.start({ turnId: "t1", text: "rename the helper function in utils" });
  expect((await tipSoon($))?.label).toContain("Use medium effort");
  // 400k tokens to write again at $2.50 a million, less the $0.20 of a read: $0.92.
  w.usage = longChat("claude-sonnet-5");
  await stepAt($, "claude-sonnet-5", "high");
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-yes" })).toBeFalsy();
  await band.unmount();
});

/** A chat on Opus 5.6 of so many tokens, written to the cache for an hour, as a session on a subscription writes it. */
async function hourChat($: any, w: any, tokens: number) {
  w.usage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: tokens,
    ephemeral_5m_input_tokens: 0,
    ephemeral_1h_input_tokens: tokens,
    model: "claude-opus-5-6",
  };
  const e = { turnId: "t0", index: 0, model: "claude-opus-5-6", messageCount: 1 };
  for await (const c of $.turn.step(e as never)) void c;
  w.usage = null;
}
const NOTES = "write the release notes for this version";

test("on a session that caches for an hour, the Sonnet tip counts the dearer write", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3 };
  await hourChat($, w, 20_000);
  await $.turn.start({ turnId: "t1", text: NOTES });
  // Sonnet would write 20k tokens to its own hour-long cache at twice $2.00 a million, where
  // Opus read them at $0.20: 20k x $3.80 = $0.08. At the five-minute rate it would be $0.05.
  expect((await tipSoon($))?.text).toContain("$0.08 to re-read this chat");
});

// A medium docs task on Opus is likely $0.40, and twelve requests reading a 120k chat at $0.20
// a million add $0.29: $0.69, and half of that on Sonnet, $0.345. Writing the chat to Sonnet's
// cache for five minutes is 120k x $2.30 = $0.28, so Sonnet pays: $0.625, shown as $0.63. For
// an hour it is 120k x $3.80 = $0.46, and Sonnet would cost more: $0.805.

test("a chat Sonnet would pay for at the five-minute rate is offered it", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3 };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 120_000);
  await $.turn.start({ turnId: "t1", text: NOTES });
  expect((await tipSoon($))?.text).toContain("Sonnet would cost about $0.63 instead of $0.69");
  await $.command.run(spend(NOTES));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Button", key: "alt" })).toBeTruthy();
  await ui.unmount();
});

test("the same chat cached for an hour is not offered Sonnet, as a tip or when priced first", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3 };
  await hourChat($, w, 120_000);
  await $.turn.start({ turnId: "t1", text: NOTES });
  await settle();
  expect(await tipSoon($)).toBe(null);
  await $.command.run(spend(NOTES));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Button", key: "limit" })).toBeTruthy();
  expect(await ui.find({ type: "Button", key: "alt" })).toBeFalsy();
  await ui.unmount();
});

test("the question before a task offers Sonnet at the five-minute rate, and not at the hour-long one", async ($, on) => {
  const w = world(on, ["Cancel", "Cancel"]);
  sizedAs(on, "docs medium clear");
  w.store.config = { askAbove: 0.3 };
  await chatSoFar($, w, "claude-opus-5-6", undefined, 120_000);
  await $.turn.start({ turnId: "t1", text: NOTES });
  await stepAt($, "claude-opus-5-6", "high");
  expect(w.options[0]!.some((o) => o.includes("Start on Sonnet"))).toBe(true);
  await finish($);
  await hourChat($, w, 120_000);
  await $.turn.start({ turnId: "t1", text: NOTES });
  await stepAt($, "claude-opus-5-6", "high");
  expect(w.options.length).toBe(2);
  expect(w.options[1]!.some((o) => o.includes("Start on Sonnet"))).toBe(false);
});

test("a Sonnet tip is withdrawn when the chat grows past where it pays at the hour-long rate", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.store.config = { alertUsd: 0.3 };
  await hourChat($, w, 20_000);
  await $.turn.start({ turnId: "t1", text: NOTES });
  expect((await tipSoon($))?.label).toContain("Use Sonnet");
  // The task was priced at $0.45 for the chat as it was, $0.225 on Sonnet. Its next request
  // reads a great deal in: the chat is now 80k tokens. Written for an hour that is 80k x
  // $3.80 = $0.30, and Sonnet no longer pays. For five minutes it would be $0.18, and would.
  w.usage = { ...longChat("claude-opus-5-6"), cache_read_input_tokens: 80_000 };
  await mainStep($, 0, "claude-opus-5-6");
  const band = await $.ui.mount({ ...BAND, surface: "terminal" });
  expect(await band.find({ type: "Button", key: "tip-yes" })).toBeFalsy();
  await band.unmount();
});

/** A request answered by a model, as its usage names it. */
const answeredBy = (model: string) => ({
  input_tokens: 1000,
  output_tokens: 100,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
  model,
});
const guessSaid = (w: any) => w.toasts.filter((t: string) => t.includes("no price"));

test("a model with no known price is remarked on once, and not again", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.usage = answeredBy("mystery-9");
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  expect(guessSaid(w)).toEqual([
    "Cost Guard has no price for mystery-9, so what it costs is priced as Sonnet 5.6: a guess. /spend prices shows the prices in use and how to add one.",
  ]);
  await step($, 1);
  await finish($);
  // Nor in a later session: that it was said is kept.
  await start($);
  await $.turn.start({ turnId: "t2", text: "fix the other bug" });
  await step($, 0, "t2");
  expect(guessSaid(w).length).toBe(1);
});

test("each model with no known price is remarked on by itself, a subagent's too", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.usage = answeredBy("mystery-9");
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  w.usage = answeredBy("other-7");
  const e = { turnId: "t1", index: 0, model: "other", messageCount: 1, agentId: "a1" };
  for await (const c of $.turn.step(e as never)) void c;
  expect(guessSaid(w).length).toBe(2);
  expect(guessSaid(w)[1]).toContain("no price for other-7");
});

test("a model in the price table is not remarked on, nor one the person's own file prices", async ($, on) => {
  const w = world(on);
  const f = folder(on, {
    [`${DATA}/prices.json`]: JSON.stringify({ models: { mystery: { input: 1, output: 5 } } }),
  });
  w.store.config = { taskLimit: null };
  await start($);
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  w.usage = answeredBy("claude-opus-5-6");
  await step($, 0);
  w.usage = answeredBy("mystery-9");
  await step($, 1);
  expect(guessSaid(w).length).toBe(0);
  // Left as it was found, for the tests that follow.
  delete f[`${DATA}/prices.json`];
  await start($);
});

test("a response that names no model, or used no tokens, is not remarked on", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  w.usage = answeredBy("");
  await step($, 0);
  // A reply the engine made up itself, as after an error: nothing was priced.
  w.usage = { ...answeredBy("<synthetic>"), input_tokens: 0, output_tokens: 0 };
  await step($, 1);
  expect(guessSaid(w).length).toBe(0);
  expect(w.store.noticed).toBe(undefined);
});

test("a model priced by guess is no longer listed once the person's own file prices it", async ($, on) => {
  const w = world(on);
  const f = folder(on, {
    [`${DATA}/prices.json`]: JSON.stringify({ models: { mystery: { input: 1, output: 5 } } }),
  });
  w.store.consent = "yes";
  w.store.history = {
    scannedAt: 1,
    files: 1,
    samples: [],
    days: {},
    unknown: ["old-model-3", "claude-sonnet-5-6 in fast mode"],
  };
  w.store.noticed = { models: ["mystery-9"] };
  const out = (await $.command.run(spend("prices"))).text;
  // mystery-9 has a price now. The other two are still a guess, each of its own kind.
  expect(out).toContain("Priced by guess, as Sonnet 5.6: old-model-3.");
  expect(out).toContain(
    "Priced at the standard rate, with no fast-mode price known: claude-sonnet-5-6.",
  );
  // The report lists the same.
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await ui.find({ type: "Text", text: /Priced as a guess.*old-model-3/ })).toBeTruthy();
  await ui.unmount();
  f[`${DATA}/prices.json`] = JSON.stringify({
    models: { mystery: { input: 1, output: 5 }, "old-model": { input: 1, output: 5 } },
  });
  const later = (await $.command.run(spend("prices"))).text;
  expect(later).not.toContain("as Sonnet 5.6");
  expect(later).toContain(
    "Priced at the standard rate, with no fast-mode price known: claude-sonnet-5-6.",
  );
  await $.command.run(spend("report"));
  const again = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(await again.find({ type: "Text", text: /old-model-3/ })).toBeFalsy();
  await again.unmount();
  delete f[`${DATA}/prices.json`];
  await $.command.run(spend("prices"));
});

test("an offer priced again keeps the hour-long write in what Sonnet would cost", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", () => ({ value: [] }));
  await hourChat($, w, 20_000);
  await $.command.run(spend(NOTES));
  let ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  // $0.45 on Opus; on Sonnet half of it and $0.08 to write the chat for an hour: $0.305.
  const before = String((await ui.find({ type: "Button", key: "alt" }))?.text ?? "");
  expect(before).toContain("$0.3");
  await ui.press({ key: "learn" }); // "Yes, learn from my chats": the offer is priced again
  await ui.unmount();
  await until(() => w.store.history !== undefined);
  await settle();
  ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(String((await ui.find({ type: "Button", key: "alt" }))?.text ?? "")).toBe(before);
  await ui.unmount();
});

test("/spend prices shows when the list was checked and the prices in use", async ($, on) => {
  world(on);
  const out = (await $.command.run(spend("prices"))).text;
  expect(out).toMatch(/dollars per million tokens, as checked on \d{4}-\d\d-\d\d\./);
  expect(out).toContain("Sonnet 5.6: $2 in, $10 out, $0.10 read from the cache.\n");
  expect(out).toContain(
    "Opus 5.6: $4 in, $20 out, $0.20 read from the cache. In fast mode: $8, $40, $0.40.",
  );
  expect(out).toContain(
    "Fable 5.2: $8 in, $40 out, $0.20 read from the cache. In fast mode: $16, $80, $0.40.",
  );
  expect(out).toContain(
    "Haiku 5.5: $0.10 in, $0.50 out, $0.01 read from the cache. For a prompt over 100k tokens: $0.50, $2.50, $0.05.",
  );
  expect(out).toContain("1.25 times the input price");
  expect(out).toContain("No model seen so far is priced by guess.");
  expect(out).toContain("prices.json");
  // Nothing is said of this chat's cache before Claude Code has said how long it is kept.
  expect(out).not.toContain("This chat");
});

test("/spend prices names the models priced by guess, in this session and in past chats", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.store.consent = "yes";
  w.store.history = { scannedAt: 1, files: 1, samples: [], days: {}, unknown: ["old-model-3"] };
  w.usage = answeredBy("mystery-9");
  await $.turn.start({ turnId: "t1", text: "fix the bug" });
  await step($, 0);
  const out = (await $.command.run(spend("prices"))).text;
  expect(out).toContain("Priced by guess, as Sonnet 5.6: mystery-9, old-model-3.");
  expect(out).not.toContain("No model seen");
});

test("/spend prices says how long this chat's cache is kept, as Claude Code reports it", async ($, on) => {
  const w = world(on);
  w.promptCache = { isWarm: true, ttl: "1h", expiresAt: w.now + MINUTE };
  expect((await $.command.run(spend("prices"))).text).toContain(
    "This chat's prompt cache is kept for an hour after each request",
  );
  w.promptCache = { isWarm: true, ttl: "5m", expiresAt: w.now + MINUTE };
  expect((await $.command.run(spend("prices"))).text).toContain(
    "This chat's prompt cache is kept for five minutes after each request",
  );
});

test("/spend prices shows the person's own prices where their file gives them, and says when it cannot be read", async ($, on) => {
  world(on);
  const f = folder(on, {
    [`${DATA}/prices.json`]: JSON.stringify({ models: { "opus-5-6": { input: 6, output: 30 } } }),
  });
  // Read afresh by the command: a file changed since the session began is the one in use.
  const out = (await $.command.run(spend("prices"))).text;
  // A read from the cache at a tenth of the input price, where the file names none.
  expect(out).toContain("Opus 5.6: $6 in, $30 out, $0.60 read from the cache.\n");
  expect(out).toContain("Your prices.json sets the price of: opus-5-6.");
  // A price given under the model's full id is the one in use, and the one shown.
  f[`${DATA}/prices.json`] = JSON.stringify({
    models: { "claude-opus-5-6": { input: 3, output: 15, cacheRead: 0.15 } },
  });
  expect((await $.command.run(spend("prices"))).text).toContain(
    "Opus 5.6: $3 in, $15 out, $0.15 read from the cache.\n",
  );
  f[`${DATA}/prices.json`] = "{ not json";
  const bad = (await $.command.run(spend("prices"))).text;
  expect(bad).toContain("Your prices.json could not be read, so the built-in prices are used.");
  expect(bad).toContain("Opus 5.6: $4 in, $20 out");
  delete f[`${DATA}/prices.json`];
  await $.command.run(spend("prices"));
});

test("/spend help names /spend prices", async ($, on) => {
  world(on);
  expect((await $.command.run(spend("help"))).text).toContain("/spend prices");
});

/** Past chats to learn from: one file of these rows. */
function pastChat(on: any, rows: object[]) {
  const main = rows.map((r) => JSON.stringify(r)).join("\n");
  const entry = (kind: "file" | "dir", name: string, size = 0) => ({
    kind,
    name,
    size,
    mtimeMs: NOW,
    isLink: false,
  });
  on("env.get", () => ({ value: "/Users/me" }));
  on("fs.exists", () => ({ value: false }));
  on("fs.list", (_: unknown, e: any) => {
    const p = String(e.path);
    if (p.endsWith("/projects")) return { value: [entry("dir", "proj")] };
    if (p.endsWith("/projects/proj")) return { value: [entry("file", "s1.jsonl", main.length)] };
    return { value: [] };
  });
  on("fs.read", () => ({ value: main }));
}

test("a request made in fast mode in a past chat is priced at the fast rate", async ($, on) => {
  const w = world(on);
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  const turn = (ago: number, model: string, usage: object) => [
    { type: "user", timestamp: at(ago), message: { content: "tidy the parser module" } },
    { type: "assistant", timestamp: at(ago - 100), message: { id: `m${ago}`, model, usage } },
  ];
  pastChat(on, [
    // Opus 5.6 in fast mode: 100k input at $8 a million, where standard is $4.
    ...turn(9000, "claude-opus-5-6", { input_tokens: 100_000, speed: "fast" }),
    ...turn(8000, "claude-opus-5-6", { input_tokens: 100_000, speed: "standard" }),
    // Sonnet 5.6 has no fast price here: $2 a million, and named as a guess.
    ...turn(7000, "claude-sonnet-5-6", { input_tokens: 100_000, speed: "fast" }),
  ]);
  await $.command.run(spend("learn"));
  await until(() => w.store.history !== undefined);
  const h = w.store.history as any;
  expect(h.samples.map((x: any) => x.usd)).toEqual([0.8, 0.4, 0.2]);
  expect(h.unknown).toEqual(["claude-sonnet-5-6 in fast mode"]);
});

// ---------------------------------------------------------------- after 0.9.0: a choice made in advance for when nobody is there

const HANDOFF = `${DATA}/handoff.md`;
const aloneSaid = (w: any) =>
  w.toasts.filter((t: string) => /nobody (can be asked|answered)/.test(t));

test("with no screen, a task at its limit is asked to wrap up, and no question is asked", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  await atItsLimit($);
  expect(await step($, 4)).toBe(""); // the request that was held goes
  expect(w.asked.length).toBe(0);
  expect(w.submitted.length).toBe(1);
  expect(w.submitted[0]!.text).toContain("summary");
  expect(aloneSaid(w)).toEqual([
    `Cost Guard: nobody can be asked in this run, so the task was asked to wrap up. A note is in ${HANDOFF}.`,
  ]);
  expect(await step($, 5)).toBe(""); // the one that carries the instruction
  const text = await step($, 6);
  expect(text).toContain("Cost Guard paused this task at your limit.");
  expect(text).toContain("Nobody could be asked: this run has no screen.");
  expect(w.modelCalls).toBe(6);
  await finish($);
  expect(f[MONTH]).toContain('"stoppedBy":"task"');
  expect(f[MONTH]).toContain('"wrapped":true');
});

test("the note left says what the task was, which limit, what was spent and how to carry on", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  await atItsLimit($);
  await step($, 4);
  // Four requests at $1.20 had been made when the fifth met the $5 limit.
  expect(f[HANDOFF]).toBe(
    [
      "# Cost Guard: a task was left with nobody there",
      "",
      "- When: 2025-11-24T16:00:00.000Z",
      "- Task: add a small helper",
      "- Project: /Users/me/work/billing",
      "- Limit: its $5.00 task limit",
      "- Spent: about $4.80",
      "- What happened: nobody can be asked in this run, so the task was asked to wrap up",
      "- Session: s1",
      "",
      "To carry on where it stopped: claude --resume s1",
      "To give a task more room: /spend set task <amount>, or /spend setup for the other limits.",
      "To change what is done when nobody is there: /spend set nobody wrapup, sonnet or stop.",
      "",
    ].join("\n"),
  );
});

test("with prompts off the note holds no prompt text and no folder", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.store.config = { prompts: false };
  await atItsLimit($);
  await step($, 4);
  expect(f[HANDOFF]).toContain("- Task: code task\n");
  expect(f[HANDOFF]).not.toContain("add a small helper");
  expect(f[HANDOFF]).not.toContain("/Users/me/work");
});

test("with nobody set to stop, a task at its limit is stopped at once, as it was", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.store.config = { nobody: "stop" };
  await atItsLimit($);
  const text = await step($, 4);
  expect(text).toContain("Cost Guard paused this task at your limit.");
  expect(text).toContain("Nobody could be asked: this run has no screen.");
  expect(w.modelCalls).toBe(4);
  expect(w.submitted.length).toBe(0);
  expect(w.asked.length).toBe(0);
  expect(aloneSaid(w)).toEqual([
    `Cost Guard: nobody can be asked in this run, so the task was stopped. A note is in ${HANDOFF}.`,
  ]);
  expect(f[HANDOFF]).toContain("so the task was stopped\n");
});

test("with nobody set to sonnet, a task on Opus carries on on Sonnet with half its limit again", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.store.config = { nobody: "sonnet" };
  await atItsLimit($);
  expect(await step($, 4)).toBe(""); // $6.00 of what is now $7.50
  expect(w.models.at(-1)).toBe("sonnet");
  expect(w.submitted.length).toBe(0);
  expect(aloneSaid(w)).toEqual([
    "Cost Guard: nobody can be asked in this run, so the task carries on on Sonnet, with $2.50 more.",
  ]);
  // It is still running: there is nothing to hand off.
  expect(f[HANDOFF]).toBe(undefined);
  expect(await step($, 5)).toBe(""); // $7.20
  // The next would pass $7.50, and it is on Sonnet already: it is asked to wrap up.
  expect(await step($, 6)).toBe("");
  expect(w.submitted.length).toBe(1);
  expect(f[HANDOFF]).toContain("- Limit: its $7.50 task limit");
});

test("with a person there, an answer is theirs: no note is left", async ($, on) => {
  const w = world(on, ["Wrap up"]);
  const f = folder(on);
  await atItsLimit($);
  await step($, 4);
  expect(w.asked.length).toBe(1);
  expect(f[HANDOFF]).toBe(undefined);
  expect(aloneSaid(w).length).toBe(0);
});

test("a question closed by someone who is there still stops the task", async ($, on) => {
  const w = world(on); // every question is closed without an answer
  const f = folder(on);
  await atItsLimit($);
  expect(await step($, 4)).toContain("closed without an answer, which counts as stop");
  expect(w.submitted.length).toBe(0);
  expect(f[HANDOFF]).toBe(undefined);
});

test("a question nobody answers in the time it may wait is followed by the same choice", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  const { fifth } = await leftWaiting($, w);
  expect(w.asked.length).toBe(1);
  await w.pass(59 * MINUTE);
  expect(w.submitted.length).toBe(0);
  await w.pass(MINUTE);
  expect(await fifth).toBe(""); // asked to wrap up, and the held request goes
  expect(w.submitted.length).toBe(1);
  expect(aloneSaid(w)).toEqual([
    `Cost Guard: nobody answered for 60 minutes, so the task was asked to wrap up. A note is in ${HANDOFF}.`,
  ]);
  expect(f[HANDOFF]).toContain(
    "- What happened: nobody answered for 60 minutes, so the task was asked to wrap up",
  );
  expect(await step($, 5)).toBe("");
  const text = await step($, 6);
  // The question may still be on the screen. It is said to do nothing now.
  expect(text).toContain("went unanswered for 60 minutes");
  expect(text).toContain("no longer does anything");
});

test("where the surfaces cannot be read, the question is asked as before", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.failSurfaces = true;
  await atItsLimit($);
  expect(await step($, 4)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(1);
});

test("at the limit on requests with nobody there, the task is asked to wrap up", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.store.config = { taskLimit: null, stepLimit: 3 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  for (let i = 0; i < 5; i += 1) expect(await step($, i)).toBe(""); // three, then two to wrap up
  expect(await step($, 5)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(0);
  expect(w.submitted.length).toBe(1);
  expect(f[HANDOFF]).toContain("- Limit: 3 model requests, the most allowed for one task");
  await finish($);
  expect(f[MONTH]).toContain('"stoppedBy":"steps"');
});

test("at the daily budget with nobody there, a task under way is asked to wrap up", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.store.config = { taskLimit: null, dailyBudget: 2 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $1.20 today
  expect(await step($, 1)).toBe(""); // the next would pass $2.00: asked to wrap up
  expect(w.asked.length).toBe(0);
  expect(w.submitted.length).toBe(1);
  expect(f[HANDOFF]).toContain("- Limit: the $2.00 daily budget");
  await step($, 2);
  expect(await step($, 3)).toContain("Cost Guard paused");
  await finish($);
  expect(f[MONTH]).toContain('"stoppedBy":"day"');
  // A task that would start past the budget has made no request: there is nothing to
  // wrap up, and it is not started.
  await $.turn.start({ turnId: "t2", text: "add another helper" });
  expect(await step($, 0, "t2")).toContain("Nobody could be asked: this run has no screen.");
  expect(w.submitted.length).toBe(1);
  expect(w.modelCalls).toBe(3);
});

test("at a weekly budget with nobody there, the task is asked to wrap up", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 50, monthly: 400 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0); // $50.20 this week
  expect(await step($, 1)).toBe("");
  expect(w.asked.length).toBe(0);
  expect(w.submitted.length).toBe(1);
  expect(f[HANDOFF]).toContain("- Limit: the $50.00 weekly budget");
});

test("at its share of the plan limit with nobody set to sonnet, a task carries on on Sonnet", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.store.config = {
    basis: "subscription",
    taskLimit: null,
    windowShare: 20,
    nobody: "sonnet",
  };
  w.stepUsd = 0.1;
  w.rateLimits = fiveHour(40);
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  w.rateLimits = fiveHour(61); // 21 points: past its 20
  expect(await step($, 1)).toBe("");
  expect(w.models.at(-1)).toBe("sonnet");
  expect(aloneSaid(w)).toEqual([
    "Cost Guard: nobody can be asked in this run, so the task carries on on Sonnet, with 10% more of the plan limit.",
  ]);
  // Past the 30% it now has, on Sonnet already: asked to wrap up.
  w.rateLimits = fiveHour(71);
  expect(await step($, 2)).toBe("");
  expect(w.submitted.length).toBe(1);
  expect(f[HANDOFF]).toContain(
    "- Limit: 30% of the 5-hour plan limit, the most allowed for one task",
  );
});

test("at the count of subagents with nobody there, no more are started and the task carries on", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  spawns(on);
  w.surfaces = [];
  await fanningOut($, w, { fanOut: 2 });
  const out = await spawnMany($, 4);
  expect(started(out)).toBe(2);
  // A summary cannot be asked for while the turn waits on a start. The task is told why
  // each further start is refused, and is not stopped.
  for (const why of out.slice(2))
    expect(why).toContain("It has started 2, and no more are allowed for this task.");
  expect(fanAsked(w).length).toBe(0);
  expect(w.submitted.length).toBe(0);
  expect(aloneSaid(w)).toEqual([
    "Cost Guard: nobody can be asked in this run, so the task may start no more subagents, and carries on with those it has.",
  ]);
  expect(f[HANDOFF]).toBe(undefined);
  expect(await step($, 1)).toBe(""); // the main chat carries on
  await finish($);
  expect(f[MONTH]).toContain('"isStopped":false');
});

test("at the count of subagents with nobody set to stop, the task is stopped and a note left", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  spawns(on);
  w.surfaces = [];
  await fanningOut($, w, { fanOut: 2, nobody: "stop" });
  const out = await spawnMany($, 3);
  expect(started(out)).toBe(2);
  expect(out[2]).toContain("the task was stopped when it had started 2 subagents");
  expect(f[HANDOFF]).toContain("- Limit: 2 subagents, the most a task may start without asking");
  expect(f[HANDOFF]).toContain("so the task was stopped\n");
  expect(await step($, 1)).toContain("Cost Guard paused");
  await finish($);
  expect(f[MONTH]).toContain('"stoppedBy":"agents"');
});

test("with no screen the cache question is not asked, and the request is sent", async ($, on) => {
  const w = world(on);
  await backAfter($, w, 6);
  w.surfaces = [];
  expect(await step($, 0)).toBe("");
  expect(lapseAsked(w).length).toBe(0);
  expect(w.modelCalls).toBe(2);
});

test("with no screen a task that would be asked about first is not started, and says why", async ($, on) => {
  const w = world(on);
  sizedAs(on, "docs medium clear");
  w.surfaces = [];
  w.store.config = { askAbove: 0.3 };
  await $.turn.start({ turnId: "t1", text: "write the release notes for this version" });
  const text = await step($, 0);
  expect(text).toContain("Cost Guard did not start this task.");
  expect(text).toContain("Nobody could be asked: this run has no screen.");
  expect(w.asked.length).toBe(0);
  expect(w.modelCalls).toBe(0);
});

test("/spend set nobody chooses what is done, and the settings say it", async ($, on) => {
  const w = world(on);
  expect((await $.command.run(spend("set nobody sonnet"))).text).toContain(
    "with nobody to answer, a task at a limit finishes on Sonnet",
  );
  expect((w.store.config as any).nobody).toBe("sonnet");
  expect((await $.command.run(spend("set nobody stop"))).text).toContain(
    "with nobody to answer, a task at a limit is stopped",
  );
  expect((await $.command.run(spend("set nobody wrapup"))).text).toContain(
    "with nobody to answer, a task at a limit is asked to wrap up",
  );
  expect((w.store.config as any).nobody).toBe("wrapup");
  const bad = (await $.command.run(spend("set nobody maybe"))).text;
  expect(bad).toContain("wrapup, sonnet or stop");
  expect((w.store.config as any).nobody).toBe("wrapup");
  expect((await $.command.run(spend("help"))).text).toContain("nobody (wrapup, sonnet or stop");
});

test("a stored choice that is none of the three is read as wrap up", async ($, on) => {
  const w = world(on);
  w.surfaces = [];
  w.store.config = { nobody: "shrug" };
  await atItsLimit($);
  expect(await step($, 4)).toBe("");
  expect(w.submitted.length).toBe(1);
  // And is kept as that when the settings are next saved.
  expect((await $.command.run(spend("set unattended 10"))).text).toContain(
    "with nobody to answer, a task at a limit is asked to wrap up",
  );
  expect((w.store.config as any).nobody).toBe("wrapup");
});

test("where the summary cannot be asked for, a task with nobody there is stopped as it stood", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.dropSubmit = true;
  await atItsLimit($);
  expect(await step($, 4)).toContain("Cost Guard paused this task");
  expect(w.modelCalls).toBe(4);
  expect(aloneSaid(w)).toEqual([
    `Cost Guard: nobody can be asked in this run, so the task was stopped. A note is in ${HANDOFF}.`,
  ]);
  expect(f[HANDOFF]).toContain("so the task was stopped\n");
});

test("with nobody set to sonnet, a task that has made no request is not moved to Sonnet and started", async ($, on) => {
  const w = world(on);
  w.surfaces = [];
  // A limit so low that the first request would pass it.
  w.store.config = { taskLimit: 0.005, nobody: "sonnet" };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toContain("Nobody could be asked: this run has no screen.");
  expect(w.modelCalls).toBe(0);
  expect(aloneSaid(w)[0]).toContain("so the task was stopped");
});

test("with prompts off the note does not name the project a budget is for", async ($, on) => {
  const w = world(on);
  const f = folder(on);
  w.surfaces = [];
  w.store.config = { taskLimit: null, projects: { [BILLING]: { weekly: 3, monthly: null } } };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  await step($, 1); // $2.40 in this project this week
  expect(await step($, 2)).toBe(""); // the next would pass $3.00: asked to wrap up
  expect(f[HANDOFF]).toContain("- Limit: the $3.00 weekly budget for billing\n");
  await step($, 3);
  await finish($);

  await $.command.run(spend("set prompts off"));
  await $.turn.start({ turnId: "t2", text: "add another helper" });
  await step($, 0, "t2");
  expect(f[HANDOFF]).toContain("- Limit: the $3.00 weekly budget for this project\n");
  expect(f[HANDOFF]).not.toContain("billing");
});

test("a stop chosen later is not put down to an earlier question nobody answered", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  w.store.config = { nobody: "sonnet" };
  const { fifth } = await leftWaiting($, w);
  await w.pass(60 * MINUTE);
  expect(await fifth).toBe(""); // nobody answered: it carries on on Sonnet, to $7.50
  // Someone is back, and at the next limit chooses to stop.
  w.isAway = false;
  await step($, 5);
  const text = await step($, 6);
  expect(w.asked.length).toBe(2);
  expect(text).toContain("Cost Guard paused this task at your limit.");
  expect(text).not.toContain("unanswered");
  expect(w.toasts.some((t) => t.includes("Cost Guard paused the task at about"))).toBe(true);
});

test("nor is a stop chosen after a task was shut to more subagents with nobody there", async ($, on) => {
  const w = world(on, ["Stop the task"]);
  spawns(on);
  w.surfaces = [];
  await fanningOut($, w, { fanOut: 2, stepLimit: 3 });
  await spawnMany($, 3); // the third is refused: nobody could be asked
  w.surfaces = ["terminal"];
  await step($, 1);
  await step($, 2);
  const text = await step($, 3); // the fourth request: asked, and stopped by choice
  expect(text).toContain("Cost Guard paused this task at your limit.");
  expect(text).not.toContain("Nobody could be asked");
});

// ---------------------------------------------------------------- after 0.9.0: budgets that hold across sessions

/** What another session has brought a day's total to, written to the store as it would write it. */
const otherSpent = (w: any, total: number, day = TODAY) =>
  w.put("spend", {
    ...(w.store.spend as object),
    days: { ...((w.store.spend as any)?.days ?? {}), [day]: total },
    sess: { ...((w.store.spend as any)?.sess ?? {}), s2: total },
    unit: "list",
  });

test("what another session spends while this one is between requests is seen before the next", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { taskLimit: null, dailyBudget: 10 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $1.20 today, by this session
  // A long command runs here. Meanwhile another session brings today to $9.50.
  otherSpent(w, 9.5);
  // The next request would make it $10.70: asked before it is sent.
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("today's spend is about $9.50 of the $10.00 daily budget");
  expect(w.modelCalls).toBe(1);
});

test("a longer budget is held the same way across sessions", async ($, on) => {
  const w = world(on, ["Stop"]);
  midWeek(w);
  w.store.config = { taskLimit: null, weekly: 60, monthly: 400 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $50.20 this week
  // Another session spends $9 more today, Wednesday: $10.20 today, $59.20 this week.
  otherSpent(w, 10.2, "2025-11-26");
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked[0]).toContain("spend this week is about $59.20 of the $60.00 weekly budget");
});

test("with no budget set, the shared total is not read again before a request", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  await step($, 0);
  const spendReads = () => w.reads.filter((k) => k === "spend").length;
  let before = spendReads();
  await step($, 1);
  // Once, after the request, to count what it cost.
  expect(spendReads() - before).toBe(1);
  // With a budget it is read before the request too.
  await $.command.run(spend("set daily 100"));
  before = spendReads();
  await step($, 2);
  expect(spendReads() - before).toBe(2);
});

test("where the shared total cannot be read before a request, the budget is held to the last reading", async ($, on) => {
  const w = world(on, ["Stop"]);
  w.store.config = { taskLimit: null, dailyBudget: 2 };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  expect(await step($, 0)).toBe(""); // $1.20 today
  w.failGet = "spend";
  // The next would pass $2.00 by what was last read: still asked.
  expect(await step($, 1)).toContain("Cost Guard paused");
  expect(w.asked.length).toBe(1);
});

test("spend another session writes between this one's read and its write is not lost", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null };
  w.store.spend = { days: { [TODAY]: 3 }, sess: { s1: 0 }, unit: "list" };
  await $.turn.start({ turnId: "t1", text: "add a small helper" });
  // As this session goes to write its $1.20, another has just written $5.00 of its own.
  w.beforeSet = (key) => {
    if (key !== "spend") return;
    w.beforeSet = null;
    w.put("spend", { days: { [TODAY]: 8 }, sess: { s1: 0, s2: 5 }, unit: "list" });
  };
  await step($, 0);
  const kept = w.store.spend as any;
  // $3.00 before, $5.00 by the other, $1.20 by this one.
  expect(kept.days[TODAY]).toBe(9.2);
  expect(kept.sess).toEqual({ s2: 5, s1: 1.2 });
});

test("a project's spend is forgotten without losing what another session wrote meanwhile", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, projects: { [BILLING]: { weekly: 100, monthly: null } } };
  w.store.spend = {
    days: { [TODAY]: 3 },
    sess: { s1: 0 },
    unit: "list",
    projects: { [BILLING]: { [TODAY]: 3 } },
  };
  w.beforeSet = (key) => {
    if (key !== "spend") return;
    w.beforeSet = null;
    w.put("spend", {
      days: { [TODAY]: 8 },
      sess: { s1: 0, s2: 5 },
      unit: "list",
      projects: { [BILLING]: { [TODAY]: 8 } },
    });
  };
  await $.command.run(spend("set weekly off here"));
  await until(() => (w.store.spend as any).projects === undefined);
  expect((w.store.spend as any).days[TODAY]).toBe(8);
  expect((w.store.spend as any).sess.s2).toBe(5);
});

const OTHER = "9f8e7d6c-1111-4222-8333-444455556666";

test("the report splits today by session and by branch once there is more than one", async ($, on) => {
  const w = world(on);
  w.repo = BILLING;
  const f = folder(on, {
    [`${DATA}/ledger.jsonl`]: [
      logged({ actual: 2.4, session: OTHER, project: BILLING, branch: "feat/refunds" }),
      logged({ actual: 1.2, session: "s1", project: BILLING, branch: "main" }),
    ].join("\n"),
  });
  void f;
  const text = (await $.command.run(spend("report text"))).text;
  expect(text).toContain("Today by session: 9f8e7d6c $2.40, this session $1.20");
  expect(text).toContain("Today by branch in billing: feat/refunds $2.40, main $1.20");
  await $.command.run(spend("report"));
  const ui = await $.ui.mount({ ...PANE, surface: "terminal" });
  expect(
    await ui.find({
      type: "Text",
      text: /Today by session: 9f8e7d6c \$2\.40, this session \$1\.20/,
    }),
  ).toBeTruthy();
  expect(await ui.find({ type: "Text", text: /Today by branch in billing/ })).toBeTruthy();
  await ui.unmount();
});

test("with one session and one branch today the report says nothing of either", async ($, on) => {
  const w = world(on);
  w.repo = BILLING;
  folder(on, {
    [`${DATA}/ledger.jsonl`]: logged({
      actual: 1.2,
      session: "s1",
      project: BILLING,
      branch: "main",
    }),
  });
  expect((await $.command.run(spend("report text"))).text).not.toContain("Today by");
});

test("on a subscription each session's share of the plan limit is given, and not off one", async ($, on) => {
  const w = world(on);
  const rows = [
    logged({ actual: 2.4, session: OTHER, win: 6 }),
    logged({ actual: 1.2, session: "s1", win: 3 }),
  ].join("\n");
  folder(on, { [`${DATA}/ledger.jsonl`]: rows });
  w.store.config = { basis: "subscription" };
  expect((await $.command.run(spend("report text"))).text).toContain(
    "Today by session: 9f8e7d6c ≈$2.40 (6% of the 5-hour limit), this session ≈$1.20 (3%)",
  );
  w.store.config = { basis: "list" };
  expect((await $.command.run(spend("report text"))).text).toContain(
    "Today by session: 9f8e7d6c $2.40, this session $1.20",
  );
});

test("the exported page splits today by session too", async ($, on) => {
  world(on);
  const f = folder(on, {
    [`${DATA}/ledger.jsonl`]: [
      logged({ actual: 2.4, session: OTHER }),
      logged({ actual: 1.2, session: "s1" }),
    ].join("\n"),
  });
  await $.command.run(spend("export"));
  expect(f[`${DATA}/dashboard.html`]).toContain(
    "Today by session: 9f8e7d6c $2.40, this session $1.20.",
  );
});

test("a project's spend is forgotten even where other sessions write every time it is tried", async ($, on) => {
  const w = world(on);
  w.store.config = { taskLimit: null, projects: { [BILLING]: { weekly: 100, monthly: null } } };
  w.store.spend = {
    days: { [TODAY]: 3 },
    sess: { s1: 0 },
    unit: "list",
    projects: { [BILLING]: { [TODAY]: 3 } },
  };
  // Each time this session goes to write, another has just written.
  let others = 0;
  w.beforeSet = (key) => {
    if (key !== "spend" || others >= 3) return;
    others += 1;
    w.put("spend", { ...(w.store.spend as object), days: { [TODAY]: 3 + others } });
  };
  await $.command.run(spend("set weekly off here"));
  await until(() => (w.store.spend as any).projects === undefined);
  // The folder's path is gone, as was promised, and the day's total is the latest read.
  expect((w.store.spend as any).projects).toBe(undefined);
  expect((w.store.spend as any).days[TODAY]).toBe(6);
});
