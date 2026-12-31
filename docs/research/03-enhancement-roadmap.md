# Enhancement roadmap: Cost Guard after 0.8.1

- Date: 2026-12-30
- Builds on: [`01-codebase-audit.md`](01-codebase-audit.md) ("the audit") and
  [`02-market-landscape.md`](02-market-landscape.md) ("the landscape")
- Status: proposals. Nothing here is built, agreed or scheduled.

## How to read this

- Ideas are numbered R1 to R12, so they do not collide with E1 to E8 in
  `docs/ENHANCEMENT-PLAN.md`.
- **Pain** cites the landscape by section, with the strongest outside source
  linked again. The evidence marks and their limits are in that document; the
  main one is that Reddit was never reached.
- **Touches** gives files and line numbers as of `781eaca`, taken from the
  audit. They will drift.
- **Effort** is the size of the change, not a time estimate:
  - **Low:** one or two functions and a setting; no new session state.
  - **Med:** a new session-state shape or ledger fields, several functions, a
    new question or notice, and an ADR.
  - **High:** changes how tasks are identified or how spend is accounted for.
- Every idea that draws on screen or asks a question inherits the audit's H2: no
  interactive surface has been checked in a live session.

### What was checked for this document

- The public mods documentation was read again for hook behaviour
  ([events](https://code.claude.com/docs/en/plugins/mods/events),
  [reference](https://code.claude.com/docs/en/plugins/mods/reference)).
- The public type file was read in part (the first 300,000 of about 1,070,000
  characters). It shows that `agent.spawn` carries `workflow`, `background`,
  `isTeammate` and `resume` fields, that `prompt.submit` has an origin
  (`PromptOrigin`: the person's Enter, the bridge, the SDK or a plugin), and
  that session usage has a `rateLimits` field. The definitions of the turn
  events and of `PromptOrigin` were not reached.
- So three things are **not confirmed**: whether a turn started by a loop, a
  schedule or auto-continue fires `prompt.submit` at all; what origin it would
  carry; and what `turn.start` says about where a turn came from. R5 depends on
  this and starts with a test of it.

## Tier 1: high-impact quick wins

### R1. Budgets that pause before they are passed

- **Pain.** Caps that overshoot are a complaint across tools (landscape 2.4,
  theme 4), for example "a $1 cap stops at $1.38"
  ([#100111](https://github.com/anthropics/claude-code/issues/100111)). Cost
  Guard's README promises a pause "if the request would pass" a budget, but only
  the task limit looks ahead, and the first request after midnight is checked
  against nothing (audit M1).
- **Change.** Refresh the totals at the start of each turn, and have the daily
  and longer budgets look ahead by the cost of the last request, as the task
  limit does.
- **Touches.** `hooks/register.tsx`: `verdictOf` (1379-1394), `turn.start`
  (3052), `refreshTotals` (200). `README.md:46-48`. Tests for the day changing
  and for spend from another session.
- **Effort.** Low.
- **Risks.** `refreshTotals` flushes spend, so this adds a store write to every
  turn. People are paused one request earlier than today, which needs a release
  note. Writes shared between sessions stay unconditional (audit M3), so the lag
  across sessions shrinks to one request but does not go; R10 is the full
  answer.

### R2. Say when work is going to the wrong billing channel

- **Pain.** Landscape C4. Scheduled headless runs picked up an API key and spent
  more than $1,800 in two days
  ([#37686](https://github.com/anthropics/claude-code/issues/37686)); in print
  mode "the key is always used when present"
  ([authentication](https://code.claude.com/docs/en/authentication)).
- **Change.** At session start, compare the plan the person chose in setup
  (`basis`) with what the session shows: an API key variable present while on a
  subscription, or no plan limits reported while on a subscription. Say so once
  a day. For headless runs, where nothing can be shown, add a setting that stops
  the first request with a message instead.
- **Touches.** `hooks/register.tsx`: `session.start` (2878-2920), `claimNotice`
  (1938-1955), the stop text in `turn.step` (3203-3236), `setOne` (2685), `HELP`
  (135). `hooks/config.ts`: `DEFAULTS` and `loadConfig` (17-81).
  `types/index.d.ts`: `Config`. `SECURITY_AND_PRIVACY.md`, to record that only
  the presence of a variable is read, never its value.
- **Effort.** Low.
- **Risks.** Whether `$.env.get` lets a mod see that variable is untested; if it
  does not, only the "no plan limits reported" signal is left, and that appears
  only after the first reply. A key being present does not prove it is being
  used in an interactive session, so the wording has to say "may".

### R3. Figures a person can trust

- **Pain.** "The numbers cannot be trusted" is the commonest complaint across
  every tool surveyed (landscape 2.4, theme 1). Cost Guard has four ways to lose
  or corrupt its own figures, all found by reading.
- **Change.** Four small fixes, one branch each:
  1. A forget during a scan cancels what the scan would save (audit H1).
  2. A failed read of `spend`, `config` or `samples` is never treated as empty
     and written back (audit M2).
  3. A ledger line is checked for a task's shape before reports use it (audit
     M5).
  4. One bad line no longer ends the scan of past chats (audit L3).
- **Touches.** `hooks/register.tsx`: `learn` (238-265), `forget` (2969-2996).
  `hooks/config.ts`: `loadSpend` (286-289), `loadConfig` (53-54), `listNow`
  (181-184). `hooks/history.ts`: `loadTracked` (329-343), `readJsonLines`
  (216-222), the scan loop (502-508).
- **Effort.** Low for 1, 3 and 4. Med for 2.
- **Risks.** Fix 2 needs to tell "nothing stored yet" from "the read failed",
  which depends on how the store rejects, and it touches spend accounting, the
  riskiest module in the audit. Changing what `listNow` returns on failure
  reaches every caller.

### R4. Answers that hold for the day in every session

- **Pain.** Repeated warnings draw complaints (landscape 4.4): a persistent
  banner was called "a real productivity drag"
  ([#97679](https://github.com/anthropics/claude-code/issues/97679)). In Cost
  Guard, "Ignore the budget today" and "Carry on today" hold for one session, so
  every other session asks again (audit M6).
- **Change.** Keep the day's answers and the list of notes already said in the
  store, written with a version check, and read them into the session atom.
- **Touches.** `hooks/register.tsx`: `gateOf` (213-219), where answers are
  recorded (1675-1703), the notes (1150-1160, 3428-3433), and `claimNotice`
  (1938-1955) as the pattern. `types/index.d.ts`: `Gate`. `ARCHITECTURE.md:345`.
- **Effort.** Low.
- **Risks.** An answer in one session now loosens every session. That is the
  point, but the question's wording has to say "in every session today".
  `gateOf` runs before every request, so the store read needs a short-lived copy
  in the atom.

## Tier 2: core differentiators

### R5. An away limit: stop spend nobody is there to approve

- **Pain.** Landscape C1, the joint top-ranked gap. A loop reportedly ran
  overnight for about $6,000
  ([report](https://www.makeuseof.com/someone-left-claude-code-running-overnight-and-it-cost-6000/));
  a session resumed by itself at a limit reset with "No prompt, no opt-in"
  ([#109455](https://github.com/anthropics/claude-code/issues/109455)). On Cost
  Guard's defaults, a run of turns that each stay under $5 is never stopped
  (audit, section 1).
- **Change.** A limit on what a session may spend in turns that nobody typed.
  When it is reached the session is held without asking a question, and later
  turns that start themselves are stopped before their first request. Typing
  anything releases it. The mini-PRD is at the end of this document.
- **Touches.** `hooks/register.tsx`: a new `prompt.submit` hook, `turn.start`
  (3052), `verdictOf` (1330), the stop text (3203-3236), `finishTask` (1175),
  `setOne` (2685), `HELP` (135), `settingsLine` (2426). `hooks/config.ts`:
  `DEFAULTS`, `loadConfig`. `types/index.d.ts`: `Config`, `StopCause`, a new
  atom, `LedgerRow`.
- **Effort.** Med.
- **Risks.** Whether a hook can tell a self-started turn from a typed one is not
  confirmed. A hook that fails is skipped by the engine, so a guard that throws
  lets the request through. `verdictOf` gains a new kind of limit, which is the
  wide change the audit describes in M10.

### R6. A fan-out allowance

- **Pain.** Landscape C2, the other top-ranked gap. Four reviews were approved
  and 27 agents launched
  ([#121107](https://github.com/anthropics/claude-code/issues/121107)); five
  planned agents became more than 361
  ([#72566](https://github.com/anthropics/claude-code/issues/72566)). The native
  warning "is advisory: it doesn't pause or limit the run"
  ([workflows](https://code.claude.com/docs/en/workflows)).
- **Change.** Count subagent starts for each task. At a threshold, ask once:
  allow up to twice as many, allow any number for this task, allow no more, or
  stop. Beyond the allowance a start is refused with a reason the model reads,
  so the task carries on with the agents it has.
- **Touches.** `hooks/register.tsx`: `agent.spawn` (3459-3509), which already
  lets subagents in one at a time; `choose` (1452-1493); `taskOf` (926-988); the
  band (3513). `types/index.d.ts`: `Active` (a new shape name), an optional
  `agents` field on `LedgerRow`. `hooks/config.ts` and `setOne` for the
  threshold.
- **Effort.** Med.
- **Risks.** `agent.spawn` fires before "most" subagents, not all. The type file
  shows a `workflow` field on the event, so workflow agents do appear to reach
  the hook, but that was read from a comment and not tried. Resumed runs fire
  the event again and must not be counted. A person who turned on ultracode has
  asked for large runs and needs an "always" answer. Subagents that outlive
  their turn still escape (audit M4).

### R7. "Will it fit?": the estimate as a share of the plan window

- **Pain.** Landscape C5 and finding 5. For a subscriber the scarce thing is the
  window, and "1 request could take a significant portion of your 5 hour window,
  and it's unclear why"
  ([Hacker News](https://news.ycombinator.com/item?id=47923357)). The vendor
  estimates a share of the window only when resuming a saved chat. No surveyed
  tool forecasts whether a new task fits.
- **Change.** Record the window's percentage at the start and end of each task.
  Learn, from the person's own tasks, how many dollars one point of the window
  is worth. Show the estimate both ways: "about $1.80, some 9 to 14% of your
  5-hour window; 31% is left". When the upper estimate will not fit, ask first
  even if `ask` is off.
- **Touches.** `hooks/config.ts`: the plan-window helpers. `hooks/history.ts`:
  `estimate` and `Hint` (586-716). `hooks/register.tsx`: `hintOf` (697-713),
  `askFirst` (1780-1887), `finishTask` (1185-1225), the band (3559-3578).
  `types/index.d.ts`: optional fields on `LedgerRow`, `Offer` and `Active`.
- **Effort.** Med.
- **Risks.** The window is reported in whole percentages, so small tasks are
  noise; a range and a minimum number of samples are needed. Promotions (usage
  counts half until 2027-01-03), weighting by model, and other sessions or
  devices moving the window during a task all distort the ratio. Verified Ultra
  accounts may have no 5-hour window, so the weekly one is the fallback.

### R8. "Why is my limit draining so fast today?"

- **Pain.** Landscape C3, the largest complaint threads found:
  [#16157](https://github.com/anthropics/claude-code/issues/16157) has 1,504
  comments. One user had to analyse local session files by hand to find a change
  in cache lifetime
  ([#46829](https://github.com/anthropics/claude-code/issues/46829)). Native
  attribution shows the last day or week and compares it with nothing.
- **Change.** Using the fields R7 records, compare today's window points for
  each dollar with the person's own median over the last two weeks. When it is
  well above, say so in `/spend why` and the weekly digest, with the local
  causes in order: cache misses, the share spent by subagents, chat length, the
  mix of models. When none explains it, say that too.
- **Touches.** `hooks/history.ts`: `digestOf` (814-960), `cacheOf`.
  `hooks/register.tsx`: `whyLast` (2294-2329), `buildReport` (2045-2074).
  `hooks/dashboard.ts`, `hooks/export.ts` (new columns go last).
- **Effort.** Med, after R7.
- **Risks.** It depends on R7's data and shares its noise. Background calls and
  other devices are invisible to hooks. A false alarm is worse than silence, so
  it needs a threshold and a minimum sample. The wording must not blame the
  vendor without evidence.

## Tier 3: strategic and next-generation bets

### R9. Jobs: a budget for a goal that spans turns

- **Pain.** The root of C1 and C2: Cost Guard's unit is one turn, while the work
  people worry about is a goal that runs across many turns, loops, subagents and
  background agents. Hosted agents already have a session budget that pauses and
  resumes
  ([session budgets](https://platform.claude.com/docs/en/managed-agents/budgets));
  nothing local has one.
- **Change.** `/spend job 20 migrate the auth module` opens a job with an
  estimate and a budget. Every turn until `/spend job done` counts against it,
  whoever started it. Ledger rows carry the job's id and the report groups by
  job.
- **Touches.** `types/index.d.ts`: a new stored shape and an optional
  `LedgerRow.job`. `hooks/register.tsx`: the single `active` slot (122) and
  `pending` matching (1122-1125), `verdictOf`, `finishTask`, `buildReport`.
  `hooks/history.ts`: `digestOf`. A new ADR beside ADR-010.
- **Effort.** High.
- **Risks.** It reworks task identity, which the audit lists as the costliest
  area to extend. A job outlives a session, so it lives in the store and meets
  the unconditional-write problem (audit M3). It should follow R5 and R6, which
  will show whether per-turn limits with an away limit are already enough.

### R10. Budgets that hold across parallel sessions

- **Pain.** Landscape C6 and the overshoot complaints. Native attribution is by
  skill and subagent, not by session or worktree. In Cost Guard each session
  checks budgets against its own copy of the totals (audit M1), and shared
  writes can lose one another's changes (audit M3).
- **Change.** Write `spend` with a version check, as `claimNotice` does. Reserve
  the cost of the next request before sending it, so several sessions cannot all
  pass a budget at once. Show today and the window by session and worktree in
  the report.
- **Touches.** `hooks/config.ts`: the flush chain (291-350), `loadSpend`.
  `hooks/register.tsx`: `refreshTotals` (200), `verdictOf`, `buildReport`
  (2045), the pane's report (3881). `types/index.d.ts`: `Spend`, `Totals`.
- **Effort.** High.
- **Risks.** This is the riskiest module in the audit. Retries on a versioned
  write can pile up with many sessions. A session that dies holding a
  reservation needs it to expire. The store holds 4 MiB in total
  ([reference](https://code.claude.com/docs/en/plugins/mods/reference)).

### R11. A policy for runs with nobody to ask

- **Pain.** Landscape C7 and 4.4. A waiting question stalls an overnight or CI
  run, and a question that timed out and went ahead drew 413 reactions
  ([#73125](https://github.com/anthropics/claude-code/issues/73125)). Today a
  headless run under Cost Guard simply stops at the $5 default, and the README
  does not say so (audit L5).
- **Change.** Let the answer be chosen in advance for each kind of limit:
  `/spend set unattended task wrapup`, `sonnet` or `stop`. Where a question
  cannot be asked, apply the policy at once instead of waiting. On a stop, write
  a hand-off file beside the ledger saying where the task stopped, what it spent
  and how to resume.
- **Touches.** `hooks/register.tsx`: `choose` (1452-1493), `resolveGate`
  (1518-1707), the wrap-up (1418-1436), the stop text (3203-3236), `setOne`.
  `hooks/history.ts`: `dataDir`. `README.md`, with a section for script users.
- **Effort.** Med.
- **Risks.** Telling "nobody can answer" from "the person dismissed it" rests on
  how the question rejects. Whether Wrap up works in print mode is untested.
  Finishing on Sonnet without asking drops the cache; `switchCostOf` can decide
  whether that is worth it. The native `--max-budget-usd` can stop the same run
  first.

### R12. A cost model that knows how the session is billed

- **Pain.** Price and model tables that lag are a complaint across tools
  (landscape 2.4, theme 2). Cache lifetime now depends on billing: an hour on a
  subscription within its limits, five minutes on credits or an API key
  (landscape 3.4). Cost Guard fixes these numbers in several places and assumes
  the five-minute rate in two (audit M8).
- **Change.** Work out the session's billing state once and use it wherever a
  cache lifetime is assumed. Read the lifetime from each request's usage where
  the engine reports it. Stop treating a change of effort as losing the cache on
  models where it no longer does. Add fast-mode prices. Say when a model is
  priced by guess, and show the table's date and any unknown models in a
  `/spend prices` command.
- **Touches.** `hooks/pricing.ts`: the table (11-34), current models (64-69),
  multipliers (94, 136-137). `hooks/register.tsx`: `lapseCheck` (1721-1770), the
  notes (3369, 3431), the thresholds (1710, 3425). `hooks/guidance.ts`: tip
  thresholds. `types/index.d.ts`: `Last`.
- **Effort.** Med.
- **Risks.** Billing state is not given directly and has to be inferred from the
  plan setting and from whether plan limits are reported. A wrong lifetime means
  a cache question asked for nothing, or not asked when it should be. These
  mechanics change often, so this is upkeep as much as a feature.

## Before the larger ideas

Three pieces of groundwork are not ideas in themselves but decide how safe the
rest is:

- **The live checks** (audit H2). R5, R6, R7 and R11 each add or lean on
  something a person sees. The fourteen manual checks in `TEST_STRATEGY.md`
  section 5 should be run first.
- **A table of limits** (audit M10). A new kind of limit touches about eleven
  places in `register.tsx`. R5 and R6 each add one, so describing a limit in one
  place is worth doing between them.
- **Direct tests of pure functions** (audit M11): `estimate`, `totalsOf`,
  `costOf`, `digestOf`. R7, R8 and R12 change them.

## Impact against effort: the top five

| Rank | Idea                                | Impact                                                                                | Effort | Evidence of pain                        | Main risk                                    |
| ---- | ----------------------------------- | ------------------------------------------------------------------------------------- | ------ | --------------------------------------- | -------------------------------------------- |
| 1    | R5 Away limit                       | High: the largest loss per incident found, and it closes the one hole in the defaults | Med    | High (C1)                               | Telling a self-started turn from a typed one |
| 2    | R1 Budgets that pause before passed | Medium to high: makes a headline promise true                                         | Low    | Medium (overshoot complaints; audit M1) | An extra store write on every turn           |
| 3    | R6 Fan-out allowance                | High: up to 60% of a week's allowance per incident                                    | Med    | High (C2)                               | The spawn hook does not see every subagent   |
| 4    | R2 Wrong billing channel            | Medium to high: rare, but $111 to $1,800 an incident                                  | Low    | Medium (C4)                             | Whether a mod can see the variable           |
| 5    | R7 Window fit                       | High for subscribers: the resource they actually run out of, and unserved elsewhere   | Med    | Medium (C5; direct demand is thin)      | Accuracy from whole-percentage readings      |

Why R5 is first and not the cheaper R1:

- It has the strongest outside evidence and the most money at stake.
- Nothing with real adoption does it. One small tool claims to halt runaway
  loops, and that claim was seen only in a search excerpt.
- It needs no question on screen. It rests on the stop that answers a request
  without calling the model, which is one of the few behaviours already seen
  working against the real engine (the headless run of 2026-11-25 in
  `TEST_STRATEGY.md`).
- It never interrupts typed work, so it does not add to the prompt fatigue the
  landscape warns about in 4.4.

R3 is not in the table because it is repair, not a feature. It should be done
whatever else is chosen.

## Mini-PRD: R5, the away limit

### Problem

A session can spend with nobody at the keyboard: a loop fires, a session resumes
by itself when a plan limit resets, a goal checks in, or subagents keep working
after their turn. Each of these turns may be small. Cost Guard's only default
protection is a limit on each turn, so none of them is ever stopped.

### Goal and non-goals

- **Goal.** Bound what a session spends between two moments when a person was
  demonstrably there, without asking anything of a person who is working.
- **Not a goal.** Detecting loops as such; stopping typed work; a question that
  waits; any view across machines.

### Terms

- **A sign of a person:** a prompt submitted from the keyboard or from Remote
  Control, an answer to one of Cost Guard's questions, a press of one of its
  buttons, or a `/spend` command.
- **A self-started turn:** a main-chat turn that begins with no sign of a person
  since the turn before it began.
- **Away spend:** the cost of self-started turns, and of requests made outside
  any turn, since the last sign of a person.
- **Held:** the state after away spend reaches the away limit.

### User flow

1. **Nothing to set up.** The limit is on at $10, twice the default task limit.
   A person who is typing never meets it. (The simpler alternative is off by
   default; it would leave the hole in the defaults open.)
2. **The session works alone.** A loop fires at 01:00, 01:30 and 02:00. Each
   turn is counted as self-started and its cost is added to away spend. The task
   limit still applies to each turn as it does today.
3. **The limit is reached.** Before a request that would take away spend past
   $10, the request is answered without calling the model. The turn ends with:
   "Cost Guard stopped this: the session has spent about $10.02 by itself since
   anyone last typed, at 22:14. Type anything to carry on." No question is
   asked. If `notify` is on, a desktop notice says the same.
4. **While held.** Every later self-started turn is stopped before its first
   request and costs nothing. Subagent requests outside a turn are stopped the
   same way. Each is counted.
5. **The person returns.** The next sign of a person releases the hold and
   resets away spend to zero. A note says once: "While you were away: held at
   02:04 after $10.02 across 3 turns that started themselves. 4 more were
   stopped at no cost."
6. **Meaning to leave it running.** `/spend away 50` raises the limit for this
   session; `/spend set away 50` changes the setting; `/spend set away off`
   turns it off. `/spend` shows the limit and the away spend so far.

### Data and API changes

**Settings** (`types/index.d.ts` `Config`; `hooks/config.ts` `DEFAULTS` and
`loadConfig`):

- `awayLimit: number | null`, default `10`. `loadConfig` accepts a finite number
  above zero or `null`, and anything else becomes the default.
- `setOne` gains `away`; `HELP`, `settingsLine` and the settings table in
  `docs/USER_GUIDE.md` gain a line.

**Session state** (a ninth atom, `cost-guard.away`, shape `away-1`):

```ts
type Away = {
  /** When a person was last seen, in milliseconds. */
  since: number;
  /** Away spend settled so far, in the person's dollars. */
  usd: number;
  /** The session's cost when the current self-started turn or stretch began. */
  mark: number;
  /** A limit for this session, from `/spend away`, or null for the setting. */
  own: number | null;
  /** When the hold began, or null while not held. */
  heldAt: number | null;
  /** Self-started turns counted, and those stopped at no cost while held. */
  turns: number;
  stopped: number;
};
```

**Task state** (`Active`, a new shape name): `isSelf: boolean`, fixed at
`turn.start`.

**Stop causes and verdicts:** `StopCause` gains `"away"`; `Verdict` gains
`{ kind: "away"; spent: number; limit: number }`. `verdictOf` checks it after
"stopped" and before the task limit, and also when there is no active task.

**Ledger** (`LedgerRow`, optional fields only, per ADR-005): `self?: true` on a
self-started task, and `stoppedBy: "away"`. New CSV columns go last.

**Hooks:**

- A new observing hook on `prompt.submit` records a sign of a person when the
  prompt's origin is the keyboard or the bridge.
- `turn.start` sets `isSelf` and, for a self-started turn, sets `mark`.
- `turn.step` adds the away check to the gate. It does not call `resolveGate`,
  since nothing is asked.
- `turn.complete` settles the turn's cost into `usd`.
- `choose`, the button handlers and `command.run` record a sign of a person.

**Engine calls used:** the `prompt.submit` event and its origin, the session's
cost as `listNow` already reads it, `$.clock.now`, `$.ui.notify` and the pane's
note view. No new store key, no file, no network.

**Records.** A new ADR (ADR-017, "A session is held when it spends alone"),
since this adds a limit that acts without asking, which ADR-002 and ADR-008 do
not cover.

### Edge cases

| Case                                                      | Behaviour                                                                                                                                                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A prompt typed while a turn is running                    | A sign of a person at the moment it is typed; the queued turn is not self-started.                                                                             |
| Cost Guard's own Wrap up message                          | Sent by the mod, so not a sign of a person. It belongs to a turn already counted either way.                                                                   |
| A `/spend <task>` started from the "Run it" button        | The press is a sign of a person, so the turn is not self-started.                                                                                              |
| A long typed turn costing more than the away limit        | Not counted. Only self-started turns and requests outside a turn are away spend.                                                                               |
| Subagents still running after a typed turn ends           | Their requests outside a turn count as away spend until a person is next seen. This also narrows audit M4.                                                     |
| A headless run (`claude -p`)                              | The first prompt counts as a sign of a person. Turns that follow by themselves in the same run count as away spend.                                            |
| The session's cost cannot be read                         | The check is skipped for that request and nothing is reset. A failed read must not look like zero spend (see R3).                                              |
| `/clear`, or a resumed session                            | Away spend is settled and `mark` is taken again, as the spend accounting already does when the session's cost falls.                                           |
| The day changes while held                                | Still held. The hold belongs to the stretch without a person, not to the day.                                                                                  |
| Two sessions, one left alone                              | Each session has its own away spend and its own hold. A person typing in one does not release the other.                                                       |
| A discount or a subscription basis                        | Away spend uses the same multiplier as every other figure, and is marked approximate on a subscription.                                                        |
| The hook throws                                           | The engine skips a failed hook, so the request goes through. The guard must not throw; whether a `.catch` can be attached to a streaming hook is to be tested. |
| The limit is lowered below the away spend already settled | Held at the next request.                                                                                                                                      |
| A self-started turn also reaches the task limit           | The task limit's question is asked as today. Unanswered, it stops the task after the unattended time (ADR-011); the away limit is not needed for that turn.    |

### Test plan

**Step 0, before any code: one live test.** Load the mod from the repository
with a temporary log line in `prompt.submit` and `turn.start`, then run a
`/loop` at a one-minute interval, a queued prompt, and a typed prompt. Record
which events fire and with what origin. This settles the three unconfirmed
points at the top of this document. If a loop's turn cannot be told from a typed
one by origin, the fallback rule is "no keyboard `prompt.submit` since the last
`turn.start`"; if that fails too, R5 stops here.

**Hook tests** in `hooks/register.test.tsx`, written first and watched to fail,
each with costs that can be checked by hand in a comment:

1. A typed prompt, then a turn costing $12 with the task limit off: not held.
2. Three self-started turns of $4 with the limit at $10: the third is stopped
   before the request that would pass $10, and the model is not called for it.
3. While held, a fourth self-started turn makes no model request and adds
   nothing to spend; `stopped` is 1.
4. A typed prompt while held: the hold ends, away spend is zero, and the note is
   shown once with the right counts.
5. A subagent request after `turn.complete` with no new turn: counted as away
   spend, and stopped once held.
6. An answer to a Cost Guard question during a self-started turn: counts as a
   sign of a person.
7. The Wrap up message does not count as a sign of a person.
8. `/spend away 50` raises the limit for the session only; `/spend set away off`
   stops all checks; a setting that cannot be read falls back to $10.
9. A failed read of the session's cost: the request goes through and away spend
   is unchanged.
10. The ledger row of a self-started task carries `self: true`, and of a held
    one `stoppedBy: "away"`; a row from 0.8.1 still loads.
11. On a subscription basis the figures are marked approximate.
12. Two sessions: holding one leaves the other running.

**Checks that the tests can fail.** For each rule, break it on purpose and
confirm a test goes red: remove the hold, count typed turns, let a held turn
through, reset on the Wrap up message.

**Manual checks**, added to `TEST_STRATEGY.md` section 5:

- With `away` at five cents and a one-minute loop, the session is held within a
  few firings, later firings show the stop text and spend nothing, and typing
  releases it with the note.
- With `notify` on, the desktop notice appears when the hold begins.

**Whole suite.** `npm run check` passes, and the review is run on the branch
before its pull request.

### Rollout

1. Step 0 and ADR-017.
2. One branch for the state, the hold and the settings, with `README.md`,
   `docs/USER_GUIDE.md`, `UX_SPEC.md`, `ARCHITECTURE.md` and `TEST_STRATEGY.md`
   updated in the same pull request.
3. A second branch for the report: a line in the weekly digest for tasks that
   started themselves and what they cost.
4. A release note saying that sessions left running are now held at $10 of their
   own spending, and how to raise it or turn it off.

### How to tell it worked

- Ledger rows with `stoppedBy: "away"` exist after a loop is left running, and
  the day's total stops rising at the hold.
- No question is added to an attended session. The count of questions per task
  does not change.
- The first report of a hold that surprised someone who meant to leave a job
  running is the signal to revisit the default.

### Open questions

- Does a turn started by a loop, a schedule, auto-continue or a goal check-in
  fire `prompt.submit`, and with what origin? (Step 0.)
- Should a hold also be measured in share of the plan window for subscribers? It
  would need R7's figures.
- Should "Remote Control" count as a person? It is treated as one here.
