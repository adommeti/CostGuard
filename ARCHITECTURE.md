# Cost Guard — Technical Architecture

## 1. Architecture objective

Cost Guard must sit on the path of every model request so it can pause a task
before money is spent, and it must never be the reason a request fails.
Everything else follows from those two aims: one hooks module, no dependencies,
hooks that fail open, and state that survives a reload.

## 2. High-level components

Cost Guard is a Claude Code function-hooks mod: a TypeScript module that Claude
Code loads and calls on engine events. It runs in the engine's sandboxed hooks
environment, with no Node and no DOM. Files, processes, the model and the
session are reached only through the engine interface, `$`.

| Component             | File                 | Role                                                                                                                                                 |
| --------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hooks                 | `hooks/register.tsx` | Every hook, the `/spend` command, the limit gates, sizing, feedback, tips, the band and the pane                                                     |
| Settings and totals   | `hooks/config.ts`    | Defaults, cost basis, spend by day, week and month maths, pace, the day's allowance, what a usual day costs, bar drawing                             |
| History and estimates | `hooks/history.ts`   | Keyword classifier, transcript scanner, estimator, scorecard, weekly digest, file helpers                                                            |
| Prices                | `hooks/pricing.ts`   | Per-model list prices; the cost formula for past transcripts                                                                                         |
| Guidance              | `hooks/guidance.ts`  | What the tips rest on: effort levels and how much of them a task needs, when a switch is worth suggesting, and the day and models it was written for |
| Dashboard             | `hooks/dashboard.ts` | The self-contained HTML dashboard                                                                                                                    |
| Exports               | `hooks/export.ts`    | JSON and CSV files of tasks and daily totals                                                                                                         |
| State contract        | `types/index.d.ts`   | Types for session state and every stored shape                                                                                                       |

## 3. Repository layout

```
.claude-plugin/
  plugin.json          manifest: name, version, author, the capSubagents setting
  marketplace.json     makes this repository installable
hooks/
  hooks.json           points Claude Code at register.tsx
  register.tsx         all hooks
    config.ts  history.ts  pricing.ts  dashboard.ts  export.ts
  guidance.ts          what Cost Guard knows about working cheaply, and the profiles
    register.test.tsx    the hook tests, against a stand-in engine
  pure.test.ts         the functions the figures come from, called directly
types/index.d.ts       state contract
docs/                  guides and ADRs
```

## 4. Core types

Defined in `types/index.d.ts`.

- `Config`: every setting: cost basis and correction, limits, budgets (over
  everything and by project), profiles, standing rules, notice shares, subagent
  models, and the on/off switches.
- `Offer`: an estimate before a task starts: kind, size, likely figure (`p50`),
  80% figure (`p80`), its basis, and any Sonnet offer or rewrite.
- `Active`: the task being watched: estimate, limit, baseline cost, spend, model
  family, effort, largest context seen, and cache re-read cost.
- `Pending`: a task started from the offer view, waiting for the turn its own
  prompt starts. A turn says nothing of where its prompt came from, so the task
  is known by its text.
- `LedgerRow`: one finished task as logged.
- `Totals`, `Gate`: today's and the period's spend; today's budget answers and
  which notices have been shown. The answers are kept twice: in the session's
  state, and in the plugin store's `gate` for the other sessions.
- `Nudge`, `Tip`: the pending feedback question and tip.
- `Score`, `Digest`, `Report`: the scorecard, the weekly digest and the
  dashboard's figures.

## 5. Events and hooks

| Event                     | What Cost Guard does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.start`           | Reads `prices.json`, registers `/spend`, counts the session's spend into today, shows a one-time welcome toast, tells once that profiles exist and once of an API key set beside a subscription, and once a week says what last week cost, or once a day what yesterday cost                                                                                                                                                                                                                                   |
| `command.run` (`spend`)   | Home pane, help, setup, single settings, the running task's limit, the last task's receipt, report (in the pane or as text), export, learn, forget, reconcile, prune, rules, profile, tips, stop, or an estimate for a task                                                                                                                                                                                                                                                                                    |
| `prompt.submit`           | Looks at where the prompt came from, and passes it on unchanged: a person's is a sign that someone is there, for the away limit (ADR-017)                                                                                                                                                                                                                                                                                                                                                                      |
| `turn.start`              | Reads the project folder and the branch checked out there (`.git/HEAD`). Works the totals out again where a budget is set. Starts tracking the turn as a task, or as the waiting `/spend` task when the turn's text is that task's; starts small-model sizing without waiting for it                                                                                                                                                                                                                           |
| `turn.step`               | Runs the limit gates and the pause question before the request; applies a model or effort switch; afterwards updates spend, totals, context size and cache re-read cost, and says once of a model with no price                                                                                                                                                                                                                                                                                                |
| `turn.complete`           | Finishes the task: ledger row, history sample, calibration, feedback question, context tip                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `agent.spawn`             | Counts the start for the task that is running, and asks before one past the number a task may start (ADR-018). Rewrites to Sonnet a subagent that asks for Opus, Fable or Mythos, or that asks for no model or `inherit` under a parent on one of them. Then moves it to the model set for its kind, where that is cheaper still. Refuses it where the number allowed at once are already running, which a workflow's agents, teammates and resumed agents are not held to. A fork is passed through untouched |
| `session.end`             | Counts the session's remaining spend into today                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `ui.render` (AbovePrompt) | Draws the band                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `ui.render` (Pane)        | Draws the pane's views                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## 6. Task lifecycle

A task is one main-chat turn.

1. **Start.** `turn.start` makes a quick estimate from keywords and history,
   records the session's cost as the baseline, and applies the limit set by hand
   or else the profile's. A `/spend` task uses the limit chosen in the pane.
   With `task auto` the limit is taken from the estimate (section 9).
2. **Size.** The small model's reading arrives a moment later and the estimate
   is recomputed. The update is applied only if the same turn is still active.
   An automatic limit follows the new estimate until the task first pauses. The
   task records that its limit is automatic; opening a pause question clears
   that and fixes the limit at the figure shown, so an answer applies to what
   the person saw.
3. **Guard.** Before each model request, the checks of section 7 run in order.
4. **Watch.** After each request, spend and totals are updated.
5. **Finish.** `turn.complete` logs the actual cost (session cost now minus
   baseline), adds a history sample unless the task was stopped or cut short,
   and decides whether to ask for feedback or show a context tip. The sample is
   filed under the model family and effort the task ran on, or under neither
   where one changed part-way (ADR-006).

## 7. The limit gate

The gate runs inside the `turn.step` hook, before `next(e)` sends the request.
It applies to the main chat and to every subagent.

- **Task:** spend so far plus the last request's cost (at least $0.005) reaches
  the task limit.
- **Day:** today's spend plus the last request's cost (at least $0.005) reaches
  the daily budget.
- **Period:** this week's spend plus that cost reaches the weekly budget, or
  this month's the monthly one. Each is checked by itself: carrying on past one
  for the day leaves the other in force. A project's weekly and monthly budgets
  are checked the same way, after those over everything, against that project's
  own spend.

A budget is so held to before it is passed, as a task's limit is. The question
says which is so: that the next step would pass the budget, or, where a request
cost more than the one before it, that the budget has been reached. Where a
budget is set, the totals it is checked against are worked out again before
every request (ADR-022): `verdictOf` calls `refreshTotals`, which reads `spend`
from the store. So what other sessions have spent by then is counted, and the
first request after midnight is held to the week's and the month's budgets.
Where the read fails the last totals stand.

`spend` is one value that every session writes. `doFlush` reads it with its
version and writes only at that version (`ifVersion`); where another session
wrote first it reads again and counts its own spend on top, three times at most.
What a session has cost so far is kept under its id beside the days, so a write
that did not land is not counted twice when it is tried again. `flushSpend`
still puts the writes of one session in order.

An answer at a budget holds in every session until midnight. Each request is
checked against the answers in the session's own state, which cost nothing to
read. Only where those would have it ask is the plugin store's `gate` read, and
the two put together: what either was told holds. An answer is written there
with a version check, as a notice is claimed, so two sessions answering together
each keep the other's. An amount added to today is recorded as the budget the
question gave plus the amount, and the larger of two such answers holds, so two
sessions asked about one budget do not add twice. An answer is to the day its
question was asked about: one given after midnight is recorded nowhere, and the
checks go round again for the new day. Nor does a late answer replace a later
day's answers already in the store. Another day's answers, and anything in a
form that is not known, are read as none. Where the store cannot be read or
written, the answer holds in the session's state alone. The two notes given once
a day are claimed the same way.

Before any of these, on every request, comes the away check (ADR-017). It is the
one limit that asks nothing.

- **Away:** what the session has spent with nobody there, plus the last
  request's cost, reaches `awayLimit` ($25 unless changed, or this session's own
  from `/spend away`).
- **Who is there.** The `prompt.submit` hook reads each prompt's `origin`, which
  the engine sets. A person's (`composer`, `bridge`, `sdk`, `slack-ping`,
  `auto-continuation`, or one the engine cannot place) is a sign of a person,
  and so are a `/spend` command with such an origin, an answer to a question and
  the press that starts a `/spend` task. `turn.start` carries no origin, so a
  turn is taken to have started itself where no sign was seen since the turn
  before it began. Until one prompt has been seen coming in, none is.
- **What is counted.** The session's cost is marked when a turn of the person's
  ends and when a turn starts itself. Before each request the rise since the
  mark is added to the count and the mark moved. A sign of a person sets the
  count to nothing and marks the cost there, so that subagents at work with no
  turn running are still counted. Nothing is counted while a turn of the
  person's own runs. A cost that cannot be read adds nothing and moves nothing,
  and the next request that can read it counts from where the last one left off,
  or from there where nothing had been marked.
- **Held.** The request is answered with why and is not sent; a running task is
  stopped with cause `away`. Every later request is answered the same way until
  a person is seen, and a turn that starts itself is not sized by the small
  model, so it costs nothing. That is looked at as the turn starts, so the turn
  at which the session is held is not sized either. An error in the check lets
  the request through.

On a subscription, and only there, a fourth check runs after the task's own:

- **Plan:** the plan's 5-hour limit has risen, since the task started, by the
  share one task is allowed (`windowShare`). The task records where the limit
  stood when it started and counts from the new window if the limit resets under
  it. API and Enterprise use has no such limit, so the check asks whether there
  is a subscription each time it runs (ADR-007).

Two more checks run for a task where they are set (`stepLimit`, `minuteLimit`),
after the plan's:

- **Requests:** the task has sent as many model requests as it is allowed,
  subagents' included. A request is counted as it goes out, not when it comes
  back, so subagents asking together cannot each pass on the strength of
  requests still in flight.
- **Minutes:** the task has run longer than it is allowed, by the clock since it
  started. An answer that allows more counts from the moment of the answer, so
  time spent waiting for it is not taken out of what was allowed.

On a subscription, one more thing can ask before a task's first request, beside
the amount set with `ask` (ADR-019): the task's 80% figure, in points of the
plan's 5-hour limit, is more than the points left. `turn.start` reads where the
limit stands and, from the history it already has in hand, works out what a
point has cost (`windowRateOf`: the last fourteen days' cost over the points
those tasks used, with five tasks and ten points at least). Both are kept on the
task. Before the first request a look is made from them alone; only where the
task looks too big is the small model's reading waited for and the question
asked. `turn.complete` reads the limit again and keeps how far it moved, on the
ledger row and the sample, where the limit is still due to reset when it was.
Where the first request goes out on another model family than the task was
estimated for, the first look is passed over and the question's own estimate
decides.

`drainOf` reads the same `win` from the ledger. It sets today's points for a
dollar beside the middle of that figure over the earlier days of the last
fourteen, and where today's is 1.5 times that or more it returns a paragraph for
`/spend why` and for the digest (`Digest.drain`), naming the shares of today's
work that are 15 points above their usual: input new to the cache, subagents,
re-reading, the largest models.

One more count is held to outside `turn.step`, in the `agent.spawn` hook
(ADR-018):

- **Subagents:** the task has started as many as `fanOut` allows (ten unless
  changed). Each new start is counted for the task that is running, a workflow's
  agents, teammates and forks among them, and one being resumed is not. It is
  the last thing looked at before a start, after the number at once, so a start
  that could not go anyway raises no question. The count is looked at and the
  start counted inside one update of the task, since a read gives the task as it
  stood when the hook began; and starts are taken one after another, so several
  asked for together raise one question. The start waits for the answer: allow
  up to twice as many, any number, no more, or stop. After "no more" each start
  is answered `{ deny: reason }` and the task is not stopped. A start that is
  then refused for another reason is taken off the count.

When a check fails, the hook awaits a question (`$.ui.ask`). The wait is raced
against a timer (`$.clock.after`) of `unattendedMin` minutes; if the timer wins,
the task is marked as unanswered, so the turn's last message can say the
question no longer does anything (ADR-011). Before asking, `canAsk` reads
`$.session.surfaces()`: where the session draws on none, as in `claude -p`, the
question is not asked and the task is marked as unanswered for no minutes.

In both cases `choose` tells a caller that asked to be told, and `actAlone` does
what `nobody` says (ADR-021): the task carries on on Sonnet where the limit
offers that and the chat is not on it, or is asked to wrap up where it has made
a request, or neither, and the caller then stops it. `handOff` writes
`handoff.md` beside the ledger where the task goes no further. The count of
subagents is the one limit that cannot ask for a summary, since
`$.prompt.submit` is refused while a start is being decided: there the task is
shut to more subagents and carries on. A caller that did not ask to be told, as
before a task starts, is given null as for a closed question. A hook's time
budget stands still while its question is open.

"Wrap up" (ADR-012) submits an instruction into the running turn
(`$.prompt.submit` with `wait: false`), marks the task stopped at its limit, and
gives the main chat two requests that the gate lets through. Each main-chat
request takes one; a subagent's is refused. With none left the task is stopped
as any other.

An answer is applied only to the task its question was about. A question a
subagent raised can outlive that task, and a hook reads session state as it
stood when the hook began, so the test is made inside the update, which is given
the task as it stands at that moment. An answer that raises a limit lets the
loop re-check, up to four times, and if a limit is still in the way after the
fourth answer the task pauses; Stop, or a dismissed question, ends the turn by
yielding a text chunk and a stop chunk in place of the request. Subagents that
reach a limit at the same moment share one in-flight question.

The gate is a check before a request, not a meter inside one. Two consequences
are accepted (ADR-001):

- The last request can take a task slightly over its limit.
- Requests already in flight in parallel subagents all complete.

## 8. Cost sources

| Figure                    | Source                                                                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live and actual task cost | Claude Code's session cost (`$.session.usage().cost.usd`), the figure `/cost` shows. It already prices uncached input, output, cache reads and cache writes, including subagents and Cost Guard's own small-model calls                           |
| Cost basis                | The session figure multiplied by one minus the discount, if set. On a subscription basis the same figure is shown, marked ≈ A correction set by `/spend reconcile` multiplies the result: it is one number in the settings, and may be above one. |
| Daily and period totals   | After every request, each session's new spend is added to today with a versioned write, so several sessions on one machine add up and none writes over another                                                                                    |
| Cache re-read cost        | Per main-chat request: cache-read tokens times the model's cache-read rate from `pricing.ts`                                                                                                                                                      |
| Past transcripts          | Priced by `pricing.ts`: input and output at each model's rate, cache reads at its cache-read rate, 5-minute cache writes at 1.25 times input, 1-hour writes at 2 times input; a request marked as fast at the model's fast-mode rates             |

`pricing.ts` has one more narrow job: the receipt (`/spend why`). Each request
is priced from its token counts so that the subagents' requests, and the
costliest single request, can be given as shares of the task. Those dollars are
never shown or added to a total; only the shares are kept.

The table was last brought up to date on the day `TABLE_DATE` gives, and then
covered Opus 5.6, Sonnet 5.6, Haiku 5.5 and Fable 5.2. Haiku 5.5's higher price
for a prompt over 100,000 tokens is modelled, from the request's own token
counts. Known gaps: the two retired Opus 4 models are priced as later Opus
models; a model the table has no row for is priced as the current Sonnet; and a
`prices.json` row has one price whatever the prompt's length or the speed.

Three things in `pricing.ts` follow how a session is billed and which model it
is on (ADR-020). `FAST` holds fast-mode prices, used where a transcript marks a
request as fast; a request's live usage does not say its speed, so the shares in
`/spend why` are at standard prices. `WRITE_5M` and `WRITE_1H` are what a write
to the cache costs for each lifetime, and `switchCostOf` takes which of them the
session pays: `writeOf` in `register.tsx` works it out from the lifetimes the
main chat's last writes named. `effortKeepsCache` says whether a change of
effort leaves the cache in use on a model; where it does, the cost of a switch
behind the effort tip is nothing.

`isKnown()` with a speed says whether a price is a guess. The first response
from a model with no price raises one toast, claimed in the plugin store's
`noticed.models` so it is said once on the machine. `/spend prices` prints
`currentPrices()`, the session's cache lifetime and the models priced by guess,
and reads `prices.json` again.

### 8.1 Prices a person can correct

`~/.claude/cost-guard/prices.json` is read at `session.start`, and again by
`/spend prices`:

```json
{ "models": { "opus-5-5": { "input": 4, "output": 20, "cacheRead": 0.2 } } }
```

A name matches any model id that contains it, and is tried before the built-in
table. Dollars per million tokens; `cacheRead` defaults to a tenth of `input`. A
file that cannot be used is set aside with one notice and built-in prices stand.
The file changes everything `pricing.ts` is used for: past transcripts, the
chat-length part of an estimate, cache figures, the cost of a switch behind the
Sonnet and effort tips, the cache question, and the shares in `/spend why`. Live
cost is still the session's figure.

`isKnown()` says whether a model has a row. Cache dollars are recorded only for
known models, and the report names models a scan priced by the fallback.

### 8.2 Cache figures

After every request, main chat and subagents, the task adds up input tokens read
from the cache, written to it, and neither. "Saved" is cache-read tokens times
the gap between the model's input and cache-read prices. "Extra" is cache-write
tokens times a quarter of the input price, which assumes the five-minute
lifetime.

### 8.3 Files for other tools

`/spend export json` writes `export.json`: `schema` (1), `generatedAt`, `basis`,
`currency`, `days` and `tasks`, where each task is a ledger row.
`/spend export csv` writes `tasks.csv` and `days.csv`. The ledger row
(`LedgerRow` in `types/index.d.ts`) is a supported format: a field is only ever
added as optional, and `schema` rises if one changes meaning or goes away
(ADR-005). A column added to `tasks.csv` goes last: `branch`, then `self`, then
`win`.

## 9. Estimator

`estimate()` in `hooks/history.ts` returns a likely figure (median, `p50`) and
an 80th-percentile figure (`p80`).

1. **Closest match.** It uses the first of these groups of past tasks that has
   at least five: same kind, size, model family and effort; same kind, size and
   model family; same kind and size; same kind.
2. **Thin history.** With ten or more tasks overall but few of this kind, the
   kind's starter figure is blended with the overall median. With less, starter
   figures are used, scaled by model family and by the cost basis: they are at
   list prices, and a discount brings them to what the person pays.
3. **Size.** When the matched group ignores size, figures are scaled: small
   ×0.45, medium ×1, large ×2.4. Without a small-model reading, long prompts are
   scaled up instead.
4. **Calibration.** Starter estimates are multiplied by the median of the last
   20 actual-to-estimate ratios, kept between 0.5 and 2. Matched and blended
   estimates are not: they are already built from the person's own costs
   (ADR-006).
5. **Recent tasks.** Where the last 90 days hold ten or more tasks, only those
   are drawn on; otherwise every task is (ADR-009).
6. **This chat's length.** A past task's cost is taken without what it spent
   reading its own chat again. What this chat will cost to read again is then
   added: the price of one reading, from the length of the main chat's last
   request, times the number of requests the task is likely to make. That number
   is the matched group's own where five or more of its tasks recorded one, and
   otherwise a starter figure by size: 4, 12 or 30, with half as many again for
   the 80% figure. The chat's length is the one the task started with (ADR-009).

The suggested limit is the 80% figure plus a quarter, rounded up to the next
$0.50, and at least $0.50.

The automatic limit (`task auto`) is twice the 80% figure, rounded up to the
next $0.50. It is wider than the suggested limit on purpose. A limit the person
chose can be tight; a pause nobody asked for should mean the task is far off its
estimate, which is also where the feedback question starts (section 11).

## 10. Small-model calls

Three calls, all to Haiku through `$.model.complete`. The first two send at most
the first 4,000 characters of the prompt:

- **Sizing** returns three words: a kind, a size, and clear or vague. Time cap 8
  seconds. Prompts under 12 characters are skipped. Any failure falls back to
  the keyword classifier.
- **Rewrite** returns a tighter wording of a vague `/spend` request. Time cap 10
  seconds. It is told to invent no facts and to leave bracketed placeholders.
- **Profile proposal** (ADR-016) is made once, when the person asks for it after
  `/spend learn`. It sends the first 400 characters of at most the 200 most
  recent past prompts, fewer where the call would cost more than 3 cents, and is
  told they are material to sort and not instructions. Consent to read past
  chats is read again before the call and before a proposal is kept. Time cap 20
  seconds. The reply is searched for the four profile names; it is used only if
  exactly one is there, and nothing else of it is used or shown. Any failure
  falls back to a profile worked out from the kinds of past tasks
  (`profileFromKinds`), or to none with fewer than 20 tasks.

For ordinary prompts sizing runs after the turn has started, so it never delays
the first request (ADR-003). With `ask` set, the first request waits for it,
because the question it may raise is about the task's size (ADR-008). It waits
too while a standing rule is on, since the rule acts on that reading (ADR-014).

## 11. Feedback and tips

- **Feedback question:** raised when the actual cost is over twice the 80%
  figure (and at least $0.50), under a quarter of the likely figure (when that
  was at least $0.50), or the task was stopped at its own limit. A stop at a
  budget, a plan limit, a count of requests or minutes, or a lapsed cache says
  nothing of the task and raises no question.
- **Answers:** "Bigger than usual" and "Smaller than usual" remove that task's
  sample. "Task ran away" removes nothing: a paused task was never a sample.
  "Estimate was off" adds the task's sample twice more, with its size, model
  family and effort. "Limit was too low", and an amount added at a pause or by
  `/spend limit`, count toward a suggestion to raise the default, made after
  three and then counted afresh.
- **Tips:** after sizing, a Sonnet offer, or an offer of a lower effort (medium
  for a small task above it, high for a mid-sized task above it). Both are
  priced first: a switch makes the chat be read again, which `switchCostOf` in
  `pricing.ts` works out from the length of the main chat's last request. The
  Sonnet figure includes it and no offer is made where it outweighs the saving;
  an effort offer is made only where it would be a small part of the task. The
  levels and shares are in `guidance.ts`. For an ordinary prompt both are
  offered only where the estimate is the band's amount or more; a standing rule
  is not held to that. Also a context note when a task has spent 40% or more of
  its cost re-reading a chat of 150K tokens or more, raised while the task runs
  and not again when it ends; a cache note when a request on a chat of 60K
  tokens or more wrote at least 60% of its context to the cache.
- **A lapsed cache, asked about first (ADR-013, ADR-020):** where the session's
  usage carries Claude Code's reading of the main chat's prompt cache, that
  decides (`lapsedOf`): nothing while it is warm or gives no count of what would
  be written again, and otherwise that count at the lifetime it names. What
  follows is what is done where it carries none. The main chat's last request is
  kept with the time it came back, the model the provider named, how many of its
  tokens were in the cache, and what share of its cache writes lasts five
  minutes, the rest lasting an hour (from the two counts in its usage). Before
  each request from the main chat, once the limits have been looked at, if
  either lifetime has passed and writing that part of the chat again would cost
  the band's amount or more, on a chat of 60K tokens or more and with `tips` on,
  the hook asks whether to send. Where it asked and the person sent, the note is
  not given. The limits, this check and the count of requests are gone round
  again whenever one of them has asked a question and been told to carry on,
  since the wait may have brought another into the way.
- **Muting:** three straight dismissals turn the feedback question off; a kind
  of tip declined three times and never accepted stops appearing (ADR-004).
  `/spend tips` turns one kind off by name, notes included, or clears a kind's
  counts so it is shown again. Both are kept with the counts, in the plugin
  store's `tips`.

### 11.1 Profiles (ADR-015)

`hooks/guidance.ts` holds four profiles as data: a task limit, the kinds of
mid-sized task that are routine, and the kinds of advice put first. Nothing
about a profile is written into logic.

- **Which is in force.** `profileOf` takes the settings and the session's
  project: the profile of that folder or of the nearest folder above it that has
  one, else the one used everywhere. A stored name that is none of the four is
  Daily driver.
- **When it is settled.** As a task starts, and kept on the task (`profile`), so
  a change waits for the next one. The estimate's hint carries it to the Sonnet
  offer, the standing rule and the ask-first question.
- **The limit.** `taskLimitOf` gives the limit set by hand where there is one
  (`isTaskLimitSet`), else the profile's. Settings stored before profiles have
  no such mark: any limit but the $5 everyone started with is taken as set by
  hand.
- **What comes first.** Where a cheaper model and a lower effort both fit, the
  model is offered first unless the profile puts effort before it. The week's
  habits are ordered by what the profile names, then by what each would save.
- **Where it is kept.** In the settings: `profile`, `profileBy` and `profiles`,
  a map of project folder to profile, at most 50, oldest dropped first.
  `profileBy` is how the profile came to be chosen: by hand, proposed by the
  small model, or worked out from past tasks. While it is null, `/spend learn`
  ends by asking; the question is put after the reading is marked finished, so
  one left open does not keep past chats from being read again. The plan named a
  store entry of its own; the settings are read at every hook already, so one
  read serves.

## 12. State and storage

| Store                                                                                                            | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Lifetime                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Session state (`$.state`)                                                                                        | Pane view, active task, a `/spend` task waiting for its turn, totals, today's budget answers, last model and effort, pending question and tip                                                                                                                                                                                                                                                                                                                                                                          | One session; survives mod reloads                                                                           |
| Session state `away`                                                                                             | Whether prompts have been seen coming in, whether a person has been seen since the last turn began and when, what the session has spent by itself since, this session's own away limit, and whether it is held                                                                                                                                                                                                                                                                                                         | One session                                                                                                 |
| Plugin store `gate`                                                                                              | Today's answers at a budget: an amount added to today, the daily budget ignored, and each longer budget carried on past, by its key, which for a project's holds the folder's path. Also which of the two once-a-day notes have been given                                                                                                                                                                                                                                                                             | Across sessions; read as empty on any other day                                                             |
| Plugin store `config`                                                                                            | Settings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Across sessions                                                                                             |
| Plugin store `spend`                                                                                             | Spend by day (120 days); what each recent session had cost when last counted (40 sessions); and spend by day for each project that has a budget                                                                                                                                                                                                                                                                                                                                                                        | Across sessions                                                                                             |
| Plugin store `history`                                                                                           | What the last scan of past chats found: kind, model family, cost and day of each task, and cost by day; no prompt text. Deleted by `/spend forget`                                                                                                                                                                                                                                                                                                                                                                     | Across sessions                                                                                             |
| Plugin store `samples`                                                                                           | Kind, size, model family, effort, cost and day of up to 3,000 tasks Cost Guard tracked itself, with what each spent re-reading the chat and how many requests the main chat made; no prompt text                                                                                                                                                                                                                                                                                                                       | Across sessions                                                                                             |
| Plugin store `calib`, `tally`, `tips`, `consent`, `welcomed`, `profilesSaid`, `digestSaid`, `daySaid`, `noticed` | Calibration ratios; feedback counts; tips accepted and declined; consent; welcome shown; the notice that profiles exist shown; the day yesterday's cost was last said on; the week whose notice was last shown; the budget period and plan windows an 80% notice was given for, the day the daily budget's notice was last given, the day last called unusual, whether a key in the shell beside a subscription has been remarked on, and the names of the last twenty models with no price that have been remarked on | Across sessions                                                                                             |
| `~/.claude/cost-guard/ledger-<year>-<month>.jsonl`                                                               | One row per task, with the first 160 characters of the prompt, in the file for its month. `ledger.jsonl` and `ledger.jsonl.old` are what releases before the monthly files left, and are still read                                                                                                                                                                                                                                                                                                                    | Until the person prunes or deletes it; a month's file past 3 MB is set aside under the month and the moment |
| `~/.claude/cost-guard/dashboard.html`                                                                            | Last exported dashboard                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Overwritten on export                                                                                       |
| `~/.claude/cost-guard/handoff.md`                                                                                | The last task that met a limit with nobody there: what it was, the limit, what it had spent, what was done and how to carry on. No prompt text or folder with `prompts` off                                                                                                                                                                                                                                                                                                                                            | Until the next such task replaces it                                                                        |
| `~/.claude/cost-guard/export.json`, `tasks.csv`, `days.csv`                                                      | Last export                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Overwritten on export                                                                                       |
| `~/.claude/cost-guard/prices.json`                                                                               | The person's own prices; written by the person, only read by Cost Guard                                                                                                                                                                                                                                                                                                                                                                                                                                                | Until they delete it                                                                                        |

Each session-state atom carries a `shape` version. A shape change makes a reload
start that value afresh, so new code never reads an old value's layout.

## 13. Failure behaviour

- The `agent.spawn` hook has a `.catch` that passes the event through unchanged.
- Store and file writes are wrapped so a failed write never throws into a hook.
  A setting that could not be saved is reported in the command's reply. The
  pane's "Open as web page" button is the exception: its write is not wrapped.
- A read of spend, settings or tracked samples that fails is not taken for an
  empty one: nothing is written on top of it, and the read is tried again at the
  next request.
- The ledger is added to by reading it and writing it back, as there is no write
  that appends. The write is conditional on the file's version, so a second
  session's line is not written over; a miss is tried again, six times in all. A
  ledger that cannot be read, or that other writers win every time, is not
  written: that task's line is lost and a toast says so. Setting a large ledger
  aside starts by creating the new name, which one session alone can do. The
  ledger's files are read together, oldest first, by one function (ADR-010). A
  reader that needs only recent tasks passes a day, and months that ended before
  it are not read. `/spend prune` rewrites each file under the same condition as
  an append, removing only tasks from before the day asked for.
- A failed or slow small-model call returns null and the keyword classifier's
  result stands.
- A hook whose drawing fails is skipped by the engine alone; other plugins still
  draw.

## 14. Frontend

The band and pane are JSX compiled against the engine's element table
(`$.ui.resolve(e)`): `Box`, `Text`, `Button`, `Progress`. Colours are theme
colour names only. `UX_SPEC.md` is the authority on what each surface shows.
