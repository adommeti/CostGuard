# Architecture Notes

A study of the repository at commit `b2d2b82` (0.4.0), written before any
change. It records what the code actually does, which is not always what the
specs say. `ARCHITECTURE.md` remains the design document; this file is a working
map, and section 4 lists where code and documents disagree.

**Since this was written.** Release 0.4.1 fixes defects #1 to #8 and #10 of
section 4.1 and separates tracked samples from learned ones. Release 0.5.2 fixes
#9, #12, #13, #14, #15 and #21, and the on/off settings of section 4.3 that took
any word. Release 0.6.0 fixes #11, #16, #18, #19 and #22, the unwrapped writes
of section 4.3, and the ledger rows of section 4.2 that were not checked. After
0.8.0 two of the unused things in section 4.4 were removed, the `onProgress`
parameter and the second export of `LedgerRow`, and with them `usdNow`, which
section 2.1 names and nothing had called since 0.4.1. After 0.8.1 the `forget`
during a running `learn` of section 4.2 is no longer undone, a ledger line that
is an object and no task is passed over as one that is no object has been since
0.6.0, and a failed read of spend, settings or samples is no longer written
over. Then a third of the unused things in section 4.4 went: `Report.withinP80`,
with the two values worked out for it. Sections 2 and 4 describe 0.4.0 and are
kept as the record of what was found.

**How it was checked.** Every source file, test, workflow and document was read.
On a clean copy of the repository, with Claude Code 2.1.348:
`claude plugin validate .` ends with `Validation passed`, `claude plugin test .`
passes all 13 tests, and `prettier --check .` passes. The defects in section 4.1
were then tried against the real hooks module in a scratch copy, using the
repository's own test harness. Each is labelled:

- **Reproduced** — a throwaway test or script showed the behaviour. Recipes are
  in the appendix.
- **Simulated** — shown by driving the real `estimate()` in a script.
- **By reading** — follows from the code but was not run.

Nothing here has been checked in a live interactive session.

Line references are to `hooks/register.tsx` unless another file is named.

---

## 1. Plugin structure

### 1.1 What exists

| Piece                 | Path                              | What it does                                                                                                                                   |
| --------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest              | `.claude-plugin/plugin.json`      | Name, version (0.4.0), author, `types` pointer to `types/index.d.ts`, one `userConfig` setting: `capSubagents` (boolean, default on)           |
| Marketplace           | `.claude-plugin/marketplace.json` | Makes the repository itself installable (`source: "./"`)                                                                                       |
| Hooks entry           | `hooks/hooks.json`                | `{ "modules": ["./register.tsx"] }`: tells Claude Code to load one function-hooks module                                                       |
| Hooks module          | `hooks/register.tsx` (1,573 L)    | Every hook, the `/spend` command, the limit gates, sizing, feedback, tips, the band and the pane                                               |
| Settings and totals   | `hooks/config.ts`                 | `DEFAULTS`, load/save config, cost basis multiplier, session cost, spend-by-day flush, week/month maths, pace line, bar/sparkline/tone helpers |
| History and estimates | `hooks/history.ts`                | File helpers, `dayOf`, keyword classifier, transcript scanner, estimator, scorecard, weekly digest                                             |
| Prices                | `hooks/pricing.ts`                | Per-model list prices and `costOf`, used only for past transcripts and the cache re-read figure                                                |
| Dashboard             | `hooks/dashboard.ts`              | Self-contained HTML/SVG export, no scripts                                                                                                     |
| State contract        | `types/index.d.ts`                | Domain types plus the `PluginState["cost-guard"]` augmentation that types the session-state atoms                                              |
| Tests                 | `hooks/register.test.tsx`         | 13 hook tests against a mocked engine (`claude-code/testing`)                                                                                  |
| Dev tooling           | `package.json`                    | Prettier only; scripts `format`, `format:check`, `validate`, `test`, `check`. The mod has no runtime dependencies                              |
| CI                    | `.github/workflows/ci.yml`        | Format check, `claude plugin validate .`, `claude plugin test .` on PRs and pushes to `main`                                                   |
| Release               | `.github/workflows/release.yml`   | On a `v*` tag: checks tag = both manifest versions, reruns `npm run check`, publishes a GitHub release. Never run; no tag exists               |
| Dependabot            | `.github/dependabot.yml`          | Weekly bumps for actions and Prettier, `chore:` prefix                                                                                         |

### 1.2 What does not exist

- **Skills, agents, file-based slash commands, MCP servers:** none. There are no
  `skills/`, `agents/`, `commands/` or `.mcp.json` entries.
- **The `/spend` command** is registered at runtime by `$.command.register(...)`
  inside the `session.start` hook (line 833), not declared as a file.
- **Scripts:** only the npm scripts above. Nothing under `scripts/`.
- **`.claude-plugin/types/`** is generated by Claude Code when the mod first
  loads and is git-ignored. `tsconfig.json` extends a file inside it, so an
  editor cannot resolve `"claude-code"` imports on a fresh clone until the mod
  has loaded once. `claude plugin validate` and `claude plugin test` do not
  create it.

### 1.3 How the pieces connect

```
plugin.json ──userConfig.capSubagents──┐
     │                                 ▼
hooks/hooks.json ──► register.tsx: export const register: Register = (on, options) => { on(...) ... }
                          │
                          ├── config.ts   (settings, spend flush, totals, drawing helpers)
                          │      └── imports dayOf from history.ts
                          ├── history.ts  (files, estimator, scanner, scorecard, digest)
                          │      └── imports costOf from pricing.ts
                          ├── pricing.ts  (price table; leaf)
                          ├── dashboard.ts (HTML; leaf, types only)
                          └── types/index.d.ts (types + PluginState augmentation)
```

There are no import cycles. Everything outside the module (store, files,
processes, clock, model, session cost, UI) is reached through the engine
interface `$`.

### 1.4 Hooks registered

| Event                                   | Handler does                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.start`                         | Registers `/spend`, flushes spend into today, one-time welcome toast                                                                                                |
| `session.end`                           | Flushes spend                                                                                                                                                       |
| `command.run` `{command:"spend"}`       | Routes `help`, `setup`, `set`, `report`/`dashboard`, `export`, `learn`, `forget`, `stop`, or treats the args as a task to estimate (`[$N] <task>`)                  |
| `turn.start`                            | Main chat only: binds a pending `/spend` task to this turn, or creates a silently tracked task; fires `resize` (Haiku sizing) without awaiting                      |
| `turn.step` (generator)                 | Main chat **and subagents**: runs the gates (up to 4 asks), then applies any model/effort hand-off, sends the request, and updates spend, ctx, reread, tips, totals |
| `turn.complete`                         | Main chat only: `finishTask` (ledger row, sample, calibration, nudge, compact tip, done pane or toast)                                                              |
| `agent.spawn`                           | Rewrites Opus/Fable/Mythos subagents to Sonnet unless `capSubagents` is off or the type is `fork`. Has a fail-open `.catch`                                         |
| `ui.render` `{component:"AbovePrompt"}` | The band: task meter or budget row, feedback row, tip row                                                                                                           |
| `ui.render` `{component:"Pane"}`        | The pane: `note`, `home`, `offer`, `done`, `report` views                                                                                                           |

---

## 2. Domain model

### 2.1 Entities

| Entity                      | Where it lives                                            | Key fields                                                                                                                                                                             |
| --------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Config** (settings)       | store `config`; type `Config`                             | `basis` (list/discount/subscription), `discountPct`, `taskLimit`, `dailyBudget`, `period {week\|month, usd}`, `alertUsd`, switches `emoji`, `sizing`, `feedback`, `tips`               |
| **Cost**                    | not stored; `usdNow()` in `config.ts`                     | `$.session.usage().cost.usd × multOf(config)`. The one source of truth for live cost; it is session-wide, so it includes subagents and the mod's own Haiku calls                       |
| **Task** (`Active`)         | session atom `active` (shape `active-4`)                  | `turnId`, `startUsd` baseline, `spent`, `lastStep`, `limit`, `p50`/`p80`, `kind`, `size`, `tier`, `effort`, `model` (hand-off), `effortTo`, `isStopped`, `isExplicit`, `ctx`, `reread` |
| **Offer** (estimate)        | session atom `panel` (offer view); type `Offer`           | `p50`, `p80`, `basis` text, `suggestedLimit`, `askedLimit`, optional `alt` (Sonnet) and `rewrite`                                                                                      |
| **Sample**                  | store `history.samples` (max 3,000); type in `history.ts` | `kind`, `usd`, `day`, optional `size`, `tier`, `effort`                                                                                                                                |
| **History**                 | store `history`; type in `history.ts`                     | `samples` (live tasks **and** transcript scans, mixed), `days` (from transcripts), `scannedAt`, `files`                                                                                |
| **Calibration**             | store `calib`; local type `Calib`                         | `ratios`: last 20 of `actual / p50`                                                                                                                                                    |
| **Spend** (usage by day)    | store `spend`; type `Spend`                               | `days` (120 days), `sess` (cost each of ~40 sessions had when last counted)                                                                                                            |
| **Totals**                  | session atom `totals`                                     | `day`, `today`, `period`, `projected`, `hitDay`                                                                                                                                        |
| **Thresholds**              | `Config.alertUsd` and a fixed 80%                         | `alertUsd` gates the band, tips and the "costly task" toast; 80% of a daily or period budget raises a once-a-day toast                                                                 |
| **Gate** (today's answers)  | session atom `gate`                                       | `day`, `dayExtra`, `isDayIgnored`, `isPeriodIgnored`, `warned[]` (`day`, `period`, `compact`, `cache`)                                                                                 |
| **Verdict**                 | computed by `verdictOf`                                   | `ok` \| `stopped` \| `task` \| `day` \| `period`                                                                                                                                       |
| **Alerts**                  | toasts, `Nudge` atom, `Tip` atom                          | Toast: welcome, 80% budget, costly finished task, low-limit suggestion, feedback muted. Nudge: one-tap feedback. Tip: `model`, `effort`, `compact`, `cache`                            |
| **LedgerRow**               | `~/.claude/cost-guard/ledger.jsonl`                       | One row per finished task with the first 160 prompt characters; rotates to `.old` past 3 MB                                                                                            |
| **Score / Digest / Report** | computed on demand                                        | Accuracy scorecard, weekly habits with rough savings, dashboard figures                                                                                                                |
| **Counters**                | store `tally`, `tips`, `consent`, `welcomed`              | Low-limit raises and feedback dismissals; tip accept/decline per kind; transcript consent; welcome shown                                                                               |

### 2.2 Relationships

```
Config ──multOf──► Cost (session figure) ──flushSpend──► Spend.days ──totalsOf──► Totals
   │                    │                                                     │
   │ taskLimit          │ startUsd baseline                                   ▼
   ▼                    ▼                                          verdictOf (day, period)
 Task (Active) ◄── estimate(text, History, hint) ──► Offer                    │
   │  p50/p80          ▲            ▲                                         ▼
   │                   │            └── Calibration (bias)              Gate (answers today)
   │ turn.step ────────┴──── verdictOf (task) ──► resolveGate ──► ask ──► raise limit | hand off | stop
   │
   └─ turn.complete ──► LedgerRow (file)
                   ├──► Sample → History           (unless paused)
                   ├──► Calibration ratio          (unless paused)
                   ├──► Nudge (if far off/paused) ──answer──► drop/add Sample, tally
                   └──► Tip (compact)

LedgerRow[] ──scoreOf──► Score     LedgerRow[] ──digestOf──► Digest     both ──► Report ──► pane / HTML
```

Two things about these relationships shape most of the defects in section 4:

- **Money is stored already converted.** `spend.sess`, `spend.days`,
  `active.startUsd`, samples and ledger rows all hold dollars in the cost basis
  that applied when they were written. Nothing records which basis that was.
- **There is one `active` task per session, and every request reads it.**
  Subagent requests are gated against, and rewritten by, the main chat's task.

### 2.3 Task lifecycle

```
               /spend <task> + Start            turn.start (main chat)
                     │                                  │
                     ▼                                  ▼
       Active{turnId:null, isExplicit}   ──bind──►  Active{turnId}  ◄── or created fresh, default limit
                                                        │   resize(): Haiku sizing updates p50/p80 if same turnId
                                                        ▼
                             ┌──────────── turn.step (each request, main + subagents) ─────────┐
                             │ verdict ok → send; update spent/lastStep/ctx/reread/totals      │
                             │ verdict task/day/period → ask (shared) → raise/hand-off → recheck│
                             │ verdict stop/dismiss → isStopped=true, yield pause text, no send │
                             └──────────────────────────────────────────────────────────────────┘
                                                        │
                                                 turn.complete
                                                        ▼
                                      finishTask → active=null, ledger, learning, feedback
```

A stopped task stays stopped (every further step yields the pause message) until
the next main-chat turn replaces `active` with a fresh task and a fresh limit.

A task's cost is "session cost now minus session cost at start". Anything that
spends during that window is the task's: its subagents, the sizing call, and any
background subagent left running by an earlier turn.

### 2.4 Invariants the code enforces

**Estimates (`history.ts`)**

- `p50 ≥ 0.01`, `p80 ≥ p50`, both rounded to cents (`history.ts:377-378`).
- Suggested limit = `p80 × 1.25` rounded up to the next $0.50, minimum $0.50
  (`history.ts:288-290`).
- A match group is used only with ≥ 5 samples; levels are tried most specific
  first (`history.ts:324-347`). The blend branch needs ≥ 10 samples overall
  (`history.ts:362`).
- Calibration bias is the median of the last 20 ratios, used only with ≥ 5
  ratios (`biasOf`, line 265-269), clamped to [0.5, 2] (`history.ts:352`), and
  never applied to matched groups.
- At most 3,000 samples, newest kept (`history.ts:120,128`).

**Gates and limits**

- Order is always task → day → period (`verdictOf`, line 517-536).
- Task gate fires when `spent + max(lastStep, $0.005) ≥ limit` (line 523): it
  pauses _before_ the request expected to cross.
- Day gate: `today ≥ dailyBudget + dayExtra` unless ignored today. Period gate:
  `period ≥ usd` unless ignored today.
- Gate answers reset each calendar day (`gateOf`, line 108-114).
- Dismissing a question is Stop (`ask`, line 544-548).
- Only one question is open at a time; concurrent subagents share its promise
  (`askOnce`, line 629-637).
- At most 4 questions per request (line 949). See 4.1 #6 for what happens after
  the fourth.

**Task state**

- Every asynchronous write to `active` is guarded by `x.turnId === turnId`, so a
  late write cannot touch a newer task (lines 286, 422, 980, 1004).
- A ledger row is written only when actual ≥ $0.0005 (line 424). A sample and a
  calibration ratio are recorded only for tasks that were not paused (line 448).

**Spend accounting (`config.ts`)**

- Flushes are serialised by a module-level promise chain (`config.ts:73-83`).
- A session whose cost drops (`/clear`) restarts its count from zero
  (`config.ts:91`).
- `days` pruned to 120 days, `sess` to ~40 sessions (`config.ts:95-100`).

**Quietness and model choice**

- A tip kind with ≥ 3 declines and 0 accepts is muted (`isMuted`, line 230-233).
- Three straight feedback dismissals set `feedback: false` (line 345-353); any
  other answer resets the count.
- Compact and cache notes at most once a day via `gate.warned` (lines 487,
  1026).
- `agent.spawn` only ever rewrites _down_ to Sonnet, never for `fork` (line
  1055-1062).
- Discount clamped to [0, 95] % (lines 738, 804).
- Dashboard daily figures take `max(own tracking, transcript history)` per day,
  and transcript history is used only with consent (line 122-127).

**Stated but not enforced**

- "Cost Guard never raises a model or an effort level" (SECURITY §8, ADR-004
  §5). Nothing in the code checks this, and it is broken for subagents (4.1 #1).
- "A failure never blocks a request" (ADR-001 §5). True of the per-call catches;
  only `agent.spawn` has a hook-level fallback (4.3).

---

## 3. Conventions

### 3.1 Naming

- **Booleans** start with `is`/`has`: `isStopped`, `isExplicit`, `isVague`,
  `isInfo`, `isDayIgnored`, `isAnswered`, `isHalted`, `hasLimit`, `hasSize`.
- **Derivations** are `xOf`: `multOf`, `toneOf`, `markOf`, `kindOf`, `tierOf`,
  `priceOf`, `costOf`, `totalsOf`, `scoreOf`, `digestOf`, `gateOf`, `biasOf`,
  `hintOf`, `verdictOf`, `amountOf`, `consentOf`.
- **Very short locals** throughout: `$` (engine), `c` (config), `a` (active),
  `t` (totals), `g` (gate), `o` (offer), `m` (money formatter from `fmt(c)`),
  `u` (usage).
- **Atoms** are keyed `{ plugin: "cost-guard", key }` with a versioned
  `shape: "<key>-<n>"`. Bump the shape whenever the type changes.
- **Store keys** are bare words: `config`, `spend`, `history`, `calib`, `tally`,
  `tips`, `consent`, `welcomed`. Store values have no shape version; read them
  defensively.
- **Constants** in `UPPER_CASE` (`DEFAULTS`, `STARTER`, `SIZE_FACTOR`, `TABLE`).
- **Pane views** and **verdicts** are discriminated unions on `view` / `kind`.

### 3.2 Layout

- Runtime code is flat in `hooks/`. Types in `types/index.d.ts`. Tests sit
  **beside the source** (`hooks/register.test.tsx`) because `claude plugin test`
  discovers `*.test.ts(x)` anywhere under the folder and has no filter. This
  differs from a `tests/` folder convention; the repository's convention wins.
- Specs are upper-case Markdown at the root (`PRD`, `ARCHITECTURE`, `UX_SPEC`,
  `SECURITY_AND_PRIVACY`, `TEST_STRATEGY`, `RELEASE_NOTES`, `CONTRIBUTING`).
  Guides go in `docs/`, ADRs in `docs/adr/ADR-NNN-kebab-title.md`, plans in
  `docs/PLAN-*.md`.

### 3.3 Code style

- TypeScript, `type` aliases (no `interface`), named exports, no default
  exports. Prettier: double quotes, semicolons, trailing commas, width 100;
  Markdown prose wrapped at 80. Prettier is pinned to an exact version.
- Files are split with ruler comments: `// ------...------ name`.
- Doc comments are one plain-English sentence describing behaviour, not types.
- Tunable numbers are named constants or sit in the function `DEVELOPMENT.md`
  lists under "Tuning knobs".
- UI copy is short and plain. "p50/p80" never appears in the UI; the UI says
  "estimate" and "80% figure". Money is always two decimals; subscription
  dollars carry `≈`.
- Theme colour names only (`success`, `warning`, `error`, `suggestion`, dim).
- The plan for 0.5.0 adds a wording rule: the code base names no company and no
  outside source for its guidance (`hooks/pricing.ts:1` is to be reworded).

### 3.4 Frontmatter and manifests

- No skill or agent frontmatter, because there are no skills or agents.
- ADRs use a bullet header (`Status`, `Date`, `Phase`) followed by `Context`,
  `Decisions`, `Consequences`. Accepted ADRs are superseded, never edited.
- Plans use a bullet header (`Status`, `Date`, `Covers`), then numbered steps
  with `What happens`, `Input`, `Output`, `Decisions`, `Notes`.
- Versions must match in `plugin.json` and `package.json`; the release workflow
  enforces this.

### 3.5 Error handling

- "Fail open" (ADR-001 §5). The pattern is a per-call `.catch(() => undefined)`
  on store, file and process operations, and `try/catch → null` around model
  calls.
- Only `agent.spawn` has a hook-level `.catch(($, e, next) => next(e))`. The
  other hooks rely on per-call catches plus the engine skipping a failed hook.
- Store reads are defensive: `loadConfig` merges over `DEFAULTS`, and
  `loadSpend`/`loadHistory` shape-check before trusting stored data.
- Silence at a spending question means stop; every other failure means carry on.

### 3.6 Config and environment

- User settings live in the plugin store (`config`), edited by `/spend setup`
  and `/spend set`. One plugin-level setting, `capSubagents`, comes through
  `userConfig` → `register(on, options)`.
- Environment variables read: `USERPROFILE` or `HOME` (data folder), `OS`
  (`Windows_NT` picks `explorer.exe`). No env var configures behaviour.
- Data folder: `~/.claude/cost-guard/` (`ledger.jsonl`, `ledger.jsonl.old`,
  `dashboard.html`).

### 3.7 Logging

- No log of any kind (a stated privacy choice). User-facing signals are toasts,
  the band and the pane. Swallowed errors leave no trace. `claude --debug` shows
  only failures the engine itself catches.

### 3.8 Tests

- `claude plugin test .` runs the hook tests. The shared `world(on, answers)`
  helper mocks the clock (fixed at `1_764_000_000_000`, 2025-11-24), session
  cost (+$1.20 per request by default), store, question answers and model
  requests. `step($, i)` drives one `turn.step`.
- An engine call can be mocked once per test: registering `on("turn.step")`
  twice fails the module load. Extend `world()` rather than re-registering.
- Costs are chosen to be checkable by hand, with the working in a comment.
- Casts (`as never`, `any`) are allowed in tests only.

### 3.9 Docs and commits

- Docs change in the same PR as behaviour (CONTRIBUTING lists which doc owns
  what). Unverified claims must be labelled as unverified.
- British spelling in prose ("colour", "normalised", "summarising").
- Branches are named `type/subject`. Commits use conventional-commit subjects
  under 72 characters with an optional scope (`fix(gate):`), a body that says
  why, and a `Reviewed-by: Anantha Dommeti` trailer. PRs are merged with merge
  commits only. `main` is protected and requires the Check job.
- History is short: one `feat` commit carries the whole of 0.1 to 0.4 (all four
  ADRs share one date), followed by docs and chore commits. No tag exists.
- **CONTRIBUTING.md forbids any AI or co-author attribution trailer** in
  commits, PRs, tags and release notes. Settle this before an assistant commits.

---

## 4. Tech debt, gaps and inconsistencies

Severity: **High** = wrong money figures, lost data, or a broken stated promise;
**Med** = wrong behaviour in a plausible case; **Low** = edge case.

### 4.1 Correctness defects

None is covered by an existing test.

#### High

1. **A model or effort hand-off is applied to subagents, and can raise them.**
   _Reproduced._ `turn.step` reads the main task's `active` for every request,
   subagents included, then rewrites `model` to `a.model` and `effort` to
   `a.effortTo` (lines 970, 984-992). After "Finish on Sonnet", a subagent that
   asked for Haiku was sent on Sonnet. After an accepted "Use medium effort", a
   subagent at `low` was sent at `medium`. This breaks "never raises a model or
   an effort level" (SECURITY §8, ADR-004 §5).
2. **Changing the cost basis mid-session corrupts today's total.** _Reproduced._
   `spend.sess[id]` holds the session's cost in the old basis. After $6.00 of
   spend, `/spend set discount 50` made today's total $9.00: the halved session
   figure looked like a `/clear` (`config.ts:91`), so it was added again in
   full. `setOne` and `runSetup` flush straight after saving, so it happens at
   once. Switching the other way adds the difference. A running task's `spent`
   is likewise measured against a baseline in the old basis.
3. **`/spend forget` deletes everything Cost Guard has learned.** _Reproduced._
   Live samples (`addSample`) and transcript samples share one store key,
   `history` (`history.ts:119,132`). `forget` deletes the key (line 883), so
   every sample collected since install goes with it. The documents promise only
   that what was learned from past chats is deleted. `calib` is left in place.

#### Med

4. **`/spend learn` replaces live samples.** _Reproduced._ `learn` saves the
   fresh scan as the whole history (line 143-147). Lost: the size and effort
   tags that only live tasks carry, the extra copies from "Estimate was off",
   and the removal of one-offs. Pressing "Yes, learn from my chats" does the
   same.
5. **Learned samples leave out subagent cost; live samples include it.**
   _Reproduced._ In `scanTranscripts`, a subagent file never opens a task, so
   its cost goes to the day total only (`history.ts:227,248,261`). A task with a
   $0.40 main-chat response and a $2.00 subagent was learned as $0.40. After
   `learn`, estimates run low for exactly the tasks that use subagents.
6. **After four raises that are not enough, the request is sent anyway.**
   _Reproduced._ The gate loop (line 949-954) stops asking after four answers.
   With $6 requests against the $5 default and four "Add $1" answers, the
   request went out: $12 spent against a $9 limit, with no further question.
7. **"Finish on Sonnet" is offered again after the hand-off.** _Reproduced._
   `isCheap` tests the request's original model (lines 570, 953), not
   `active.model`. The next main-chat pause offered "Finish on Sonnet (+$2.25)"
   where the spec says "Add $5".
8. **A stop at the daily or period budget is recorded as a task-limit pause.**
   _Reproduced._ `resolveGate` sets `active.isStopped` for every kind of stop
   (line 565). With a $2 daily budget and a $5 task limit, stopping at the day
   question wrote a ledger row with `limit: 5`, `actual: 2.4`,
   `isStopped: true`. The band then asked "Limit was too low?", and that answer
   counted toward the "raise your task limit" suggestion. The same row feeds the
   digest's "tasks were stopped at their limit" habit and the done view's
   "Paused at the $5.00 limit".
9. **The blend estimate is corrected twice.** _Simulated._ With ≥ 10 samples
   overall but < 5 of the kind, `estimate` multiplies the whole blend by the
   calibration bias (`history.ts:365-369`), including the half that is already
   the person's own median. With true costs at 2× starter across four kinds, the
   first blend estimate for a $1.00 task was $3.47. The bias then falls back to
   1 and blend estimates stay 14% to 125% high until the kind has five samples.
   (ADR-003 §4 specifies this multiplication; the design is what is off.)
10. **An aborted turn is learned from as if it had finished.** _Reproduced for
    the code path._ `finishTask` ignores `turn.complete`'s `isAborted`. A turn
    reported as aborted added a normal sample and calibration ratio at its
    partial cost. Whether the engine emits `turn.complete` on Esc was not
    checked; the event carries the flag.

#### Low

11. **Daylight saving skips or doubles a day.** _Reproduced._ `lastDays` and
    `digestOf` step back in fixed 24-hour units (`history.ts:387,433`). In
    `America/New_York`, at 00:30 on 2026-03-09 the 7-day list omits 03-08; at
    23:30 on 2026-11-01 it lists 11-01 twice. Each lasts one hour a year.
    `periodDays` avoids it by anchoring at noon (`config.ts:115`).
12. **"Task ran away" can remove another task's sample.** _Reproduced._ Paused
    tasks never add a sample (line 448), yet this answer calls `dropSample`
    (line 359), which removed an unrelated sample of the same cost and day.
13. **`/spend set weekly off` clears a monthly budget**, and the reverse (line
    788-793). _Reproduced._
14. **The welcome toast hard-codes its figures** (line 843-845). _Reproduced:_
    on a subscription basis with no task limit it read "list prices, ≈$0.00
    limit per task".
15. **"Estimate was off" copies lose size, tier and effort** (line 363), so they
    strengthen only the kind-level group. _By reading._
16. **A tip can outlive its task.** `resize` is fire-and-forget; if sizing
    returns after `turn.complete`, the tip is still set (line 316) with a dead
    `turnId`. Pressing it does nothing but counts as an accept. _By reading._
17. **A pending `/spend` task binds to whatever turn starts next** (line
    923-925), carrying its limit and any "Start on Sonnet" choice to an
    unrelated prompt if the submit did not go through. Starting one while a turn
    is running also replaces that turn's tracking. _By reading._
18. **`learn` can lock itself out.** The first `showPane` sits outside the
    `try`/`finally` (line 136), so a failure there leaves `isScanning` true
    until reload. `void learn($).then(...)` (line 1548) has no catch. _By
    reading._
19. **Re-estimating after consent drops context.** The offer rebuilt after "Yes,
    learn" has no size, tier, effort or bias, and loses `alt`, `rewrite` and
    `isVague` (line 1551). _By reading._
20. **The first task of a session has no model family.** `hintOf` reads the last
    request's model, which is unset, so starter estimates assume Opus. With
    sizing off nothing recomputes it. _By reading._
21. **A handed-off task is sampled under its first model** (`tier` is set once,
    line 977-980), so a task finished on Sonnet lands in the Opus group. _By
    reading._
22. **The home pane loses its sparkline after a task starts** (`days: []`, line
    414). _By reading._

### 4.2 Concurrency and storage

Plausible, and dependent on engine behaviour this repository cannot show.

- **Cross-process lost updates.** `spend` is written at the version it was read
  at, and counted again where another session wrote first (ADR-022). Two
  sessions still do read-modify-write on `history`, `calib` and `tally` with no
  check. ADR-001's "several sessions on one machine add up" depends on how
  `$.store` behaves across processes.
- **The ledger is rewritten, not appended.** `appendLine` reads the whole file
  and writes it back (`history.ts:22-36`). Concurrent sessions can drop each
  other's rows, and each finished task costs O(file size) up to 3 MB. Rotation
  overwrites the previous `.old`, so rows older than about 6 MB disappear.
- **Ledger rows are not shape-checked.** `readJsonLines` accepts any valid JSON
  line; a row that is not an object would throw inside `scoreOf` or the
  dashboard and take `/spend report` down with it.
- **Session id fallback.** If `$.session.id()` fails, every session counts under
  `"unknown"` (`config.ts:87`), and the `/clear` rule then misfires.
- **A `forget` during a running `learn` is undone** when the scan saves.
- **Transcript scan takes 600 files by listing order, not recency**
  (`history.ts:211-212`). Subagent files are dropped first.
- **Samples never age out.** `day` is stored but the estimator ignores it; only
  the 3,000 cap retires old samples.
- **Background subagents blur the task boundary.** Spend by an agent that
  outlives its turn is charged to whichever task is active, and gated against
  that task's limit.

### 4.3 Design debt

- **`register.tsx` is a 1,573-line file** mixing gates, tips, feedback, settings
  parsing and two large JSX views. ADR-001 asks for one hooks _module_, not one
  file; gates, tips and feedback, settings, and views could be helper files.
- **One store key holds two kinds of history** (4.1 #3, #4). Separating learned
  samples from live samples fixes both and is a prerequisite for the plan's
  evidence store.
- **No record of the basis money was stored in** (4.1 #2). Either store list
  dollars and convert on display, or restate on change.
- **Hand-offs have no scope** (4.1 #1): `Active.model` and `effortTo` do not say
  "main chat only".
- **Stops have no cause** (4.1 #8): `isStopped` is a boolean where the ledger,
  nudge and digest need task, day or period.
- **Helpers live in the wrong files.** `history.ts` holds file I/O, paths and
  `dayOf` alongside the estimator. `config.ts` holds bar, sparkline and emoji
  drawing alongside spend accounting.
- **Price ratios are duplicated in three places** instead of derived from
  `pricing.ts`: `PRICE_VS_SONNET` (line 235), `TIER_FACTOR` (`history.ts:303`),
  and digest savings of 0.5 and 0.75 (`history.ts:452`). `FALLBACK` repeats the
  Sonnet 5.5 row. The plan's `guidance.ts` (Step 2) partly addresses this.
- **`alertUsd` is overloaded.** It is the band threshold, the minimum for
  offering a tip (line 293), the "costly task" toast threshold (line 502), and
  half of it gates the compact tip (line 485). Its type comment describes only
  the band.
- **Option labels are parsed as data.** Gate answers are matched with
  `startsWith("Double")` and `dollarsIn("Add $5 to today")`. Rewording a label
  changes behaviour.
- **Settings are not validated.** `/spend set emoji banana` answers "Saved" and
  turns emoji off (_reproduced_).
- **Fail-open is uneven.** `saveConfig`, the `consent` writes (lines 877, 882,
  1544, 1561) and the export's `fs.write` (line 692) are not wrapped. With a
  failing store write, `/spend set daily 25` and `/spend forget` made the
  command hook throw (_reproduced_). Only `agent.spawn` has a hook-level catch.
- **Errors leave no trace.** Pervasive `.catch(() => undefined)` with no log
  means a broken store or file write is invisible to user and developer.
- **Hot-path I/O.** Every request does several store reads (`loadConfig` is
  called repeatedly) and one store write. The band re-reads config per render.
- **No per-kind tip reset** (documented gap, ADR-004).
- **CI installs an unpinned Claude Code CLI**, so validation can break with no
  repository change (documented in CONTRIBUTING).

### 4.4 Code hygiene

- Two separate imports from `./history` plus a third type import (lines 42-60).
- `round2` is defined in both `register.tsx` and `history.ts`; `round4` in
  `config.ts`; inline `Math.round(x * 10_000) / 10_000` in three more places.
- Unused: `Report.withinP80` (computed at line 683, never read; the UI uses
  `score.within`), `Active.startedAt` (written, never read), the
  `scanTranscripts` `onProgress` parameter (no caller passes it), and
  `export type { LedgerRow }` in `history.ts:397`.
- Stored shapes are not all in the state contract. `Calib`, `Tally`, `TipTally`,
  `TipKind` (register.tsx) and `Sample`, `History` (history.ts) live outside
  `types/index.d.ts`. `Gate.warned` is `string[]`, not a union. `Tip.kind` omits
  `"rewrite"`, though `TipKind` includes it.
- JSX lists (`r.days.map`, `r.tasks.map`, `rows`) have no `key` props.
- Spelling is mixed: British in prose, American in places ("organization" in
  `pricing.ts`).
- Naming drift in user-facing text: "Cost Guard" (product), "Claude Cost
  Dashboard" (HTML `<title>`), "Claude Code cost dashboard" (`<h1>`).

### 4.5 Test gaps

`TEST_STRATEGY.md` §4 lists the main ones: weekly and monthly budgets, discount
and subscription, setup/learn/forget/stop/export, the scanner and `costOf`,
matched estimator levels, effort and cache tips, muting, failure paths, HTML
escaping, parallel subagents. Missing from that list:

- Every defect in 4.1. Each is a missing test, and the appendix gives a recipe
  for the reproduced ones.
- **No test sends a subagent request through `turn.step`** (an event with
  `agentId`). Defect #1 lives there.
- No test changes a setting while a task is running.
- The pure functions (`estimate`, `totalsOf`, `periodDays`, `costOf`, `scoreOf`,
  `digestOf`, `suggestLimit`, `lastDays`) have no direct tests; they are reached
  only through hook tests on starter figures.
- No interactive surface has been checked live (the 1.0 blocker in
  `RELEASE_NOTES.md`).

Checked and found sound: the suite passes with `TZ=Asia/Tokyo` and
`TZ=America/Los_Angeles`, so the fixed clock does not make it zone-dependent in
this harness.

### 4.6 Documents that disagree with the code

| Document says                                                                                    | Code does                                                                                             |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| SECURITY §8, ADR-004 §5: never raises a model or effort                                          | Raises both for subagents after a hand-off (4.1 #1)                                                   |
| SECURITY §4, USER_GUIDE: `forget` deletes what was learned from past chats                       | Deletes all samples, live ones included (4.1 #3)                                                      |
| UX_SPEC §4: a task already on a cheap model is offered "Add $5"                                  | Offered "Finish on Sonnet" again after a hand-off (4.1 #7)                                            |
| ADR-002 §1: after a raise "the checks run again, up to four times"                               | True, and then the request is sent whatever the fourth check says (4.1 #6)                            |
| USER_GUIDE: "Task ran away: that task is left out of future estimates"                           | It was never in them; the call may remove another sample (4.1 #12)                                    |
| ARCHITECTURE §13: "Store and file writes are wrapped so a failed write never throws into a hook" | `saveConfig`, the `consent` writes and the export write are unwrapped; the command hook throws (4.3)  |
| ADR-001 §5: "Hooks catch their own errors or carry a `.catch`"                                   | Only `agent.spawn` has a hook-level catch                                                             |
| UX_SPEC §4: pause question header "Cost Guard"                                                   | Headers are "Cost limit", "Daily budget", "Budget" (lines 577, 600, 617)                              |
| UX_SPEC §3: Note view opened by "Help, settings changes"                                         | Help and settings reply as command text; Note is used only by `learn`                                 |
| UX_SPEC §2.1, USER_GUIDE: 10-cell bar `▰▰▰▱▱▱▱▱▱▱`                                               | `bar()` defaults to 8 cells (`config.ts:160`)                                                         |
| UX_SPEC §5: subscription money is always `≈$0.00`                                                | Digest habit text (`history.ts:439`), the HTML dashboard (`dashboard.ts:5`) and option labels use `$` |
| Dashboard footer: "estimates at list prices"                                                     | Figures are in whatever basis is set                                                                  |
| HELP (line 81): `alert (dollars or off)`                                                         | `alert off` is rejected (line 795)                                                                    |
| ARCHITECTURE §2: `types/index.d.ts` holds "every stored shape"                                   | Several stored shapes are local types (4.4)                                                           |
| ARCHITECTURE §3, DEVELOPMENT layout                                                              | Omit `release.yml`, `dependabot.yml`, `tsconfig.json`, `docs/PLAN-*.md`                               |
| No document mentions `/spend dashboard`                                                          | Accepted as an alias for `report` (line 870)                                                          |

### 4.7 Bearing on the 0.5 to 0.7 plan

`docs/PLAN-profiles-and-pairings.md` is "Agreed, not started". Several defects
sit under what it builds:

- **Step 9 (move-up suggestions, "main chat only").** With 4.1 #1 unfixed, a
  move-up accepted in the main chat would be applied to every subagent request
  and so undo the subagent cap.
- **Steps 7 and 8 (evidence per kind, size, model and effort).** These need
  samples that survive `learn` and `forget` (#3, #4), carry the model the task
  really ran on (#21), and exclude aborted and budget-stopped tasks (#8, #10).
- **Step 4 (`forget` also resets the profile)** extends a command whose present
  meaning is already wider than documented (#3).
- **Step 8 (savings net of the switch cost)** relies on the price ratios now
  copied in three places (4.3).
- **Step 3** already notes that a stored setting cannot be told from a default.
- **Step 1 (live checks)** is the 1.0 blocker and comes first in the plan.

---

## 5. Unverified or open

- Whether `$.store` is shared, and how, across concurrent Claude Code processes.
  This decides whether 4.2's lost-update risk is real.
- Whether the engine emits `turn.complete` for a turn the person aborts (4.1
  #10).
- Whether `agent.spawn` can carry an alias such as `inherit` in `model`. The
  hook passes `inherit` through unchanged under an Opus parent (_reproduced_),
  which would bypass the cap; with no model at all it rewrites to Sonnet.
- Whether `$.process.run(["open", …])` rejects or resolves with a non-zero exit
  when the binary is missing. If it resolves, the `xdg-open` fallback never runs
  on Linux.
- What the engine does when `turn.step`, `turn.start` or `turn.complete` throws
  before calling `next`. Fail-open for those hooks rests on engine behaviour.
- Whether `$.ui.open` can fail in a headless session (4.1 #18).
- The prices in `pricing.ts` are hand-maintained and were not checked against
  published rates.

---

## Appendix: reproduction recipes

Each was run as a throwaway test in a scratch copy using the `world()` and
`step()` helpers from `hooks/register.test.tsx`, with $1.20 per request unless
stated. None was added to the repository.

| Defect | Recipe                                                                                                                                               | Observed                                                                        |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| #1     | `/spend $3 <task>`, Start, three requests answering "Finish on Sonnet"; then `turn.step` with `agentId` set and `model: "haiku"`, answering "Add $5" | Models sent: opus, opus, sonnet, **sonnet**                                     |
| #1     | Sonnet chat at `max` effort; a small task; press "Use medium effort"; then a subagent `turn.step` with `effort: "low"`                               | Effort sent: **medium**                                                         |
| #2     | Five requests ($6.00); `/spend set discount 50`                                                                                                      | `spend.days[today]`: 6 → **9**                                                  |
| #3     | Finish one task; `/spend forget`                                                                                                                     | `history` deleted (1 live sample lost); `calib` kept                            |
| #4     | Finish one task; `/spend learn` with no transcripts on disk                                                                                          | `history.samples`: 1 → **0**                                                    |
| #5     | A transcript with a 100K-token Opus 5.5 response, and a `subagents/` file with a 1M-token Sonnet 5.5 response; `/spend learn`                        | Sample `usd: 0.4`; day total 2.4                                                |
| #6     | $6 per request, default $5 limit; answer "Add $1" four times at the second request                                                                   | 4 questions, request sent; $12 spent, limit $9                                  |
| #7     | As #1, then a fourth main-chat request                                                                                                               | Options: Add $1 · Double the limit · **Finish on Sonnet (+$2.25)** · Stop       |
| #8     | `dailyBudget: 2`, `taskLimit: 5`; answer "Stop" at the day question; complete the turn                                                               | Ledger `limit: 5, actual: 2.4, isStopped: true`; "Limit was too low" is offered |
| #9     | Script calling `estimate()` as `finishTask` does: four kinds in rotation, true cost 2× starter                                                       | Task 11 (first blend): p50 $3.47 for a $1.00 task                               |
| #10    | `turn.complete` with `isAborted: true`                                                                                                               | One sample and one calibration ratio recorded                                   |
| #11    | `TZ=America/New_York`; `lastDays({}, t, 7)` at 2026-03-09 00:30 and `lastDays({}, t, 3)` at 2026-11-01 23:30                                         | 03-08 missing; 11-01 listed twice                                               |
| #12    | Seed a sample `{code, 2.4, today}`; pause another task at $2.40; press "Task ran away"                                                               | The seeded sample is removed                                                    |
| #13    | `/spend set monthly 400`, then `/spend set weekly off`                                                                                               | `config.period` is `null`                                                       |
| #14    | `config = { taskLimit: null, basis: "subscription" }`, first `session.start`                                                                         | Toast: "list prices, ≈$0.00 limit per task"                                     |
| 4.3    | Make `store.set` throw for `config`, then `/spend set daily 25`; for `consent`, then `/spend forget`                                                 | The command hook throws                                                         |
