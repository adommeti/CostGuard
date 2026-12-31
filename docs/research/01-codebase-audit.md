# Codebase audit: Cost Guard 0.8.1

- Date: 2026-12-30
- Covers: `main` at `781eaca` (release 0.8.1)
- Method: a read-only pass over the documents, the ADRs, all of `hooks/` and
  `types/`, the configuration and the recent history. No test or command was
  run, and no source file was changed.
- Standing of the findings: every gap below was found by reading. None was
  reproduced. The references for H1, M1, M2 (in part), M5, L3 and the README
  differences were read a second time against the code; the rest were read once.
  Each gap should be confirmed with a failing test before it is fixed.
- Line numbers are those of `781eaca` and will drift.

## 1. Core value proposition

### The problem it solves today

Cost Guard is for one person using Claude Code on one machine, paying per token
or on a subscription, who wants to know what a task costs and to be stopped
before spending more than intended (`PRD.md:9-16`).

In the code a "task" is one main-chat turn (`hooks/register.tsx:3051-3106`).
With no setup at all, a new user gets:

- A silent estimate and a $5 limit on every turn (`hooks/config.ts:17-48`,
  `hooks/register.tsx:3083-3095`).
- A pause and a question before a model request that would cross that limit
  (`hooks/register.tsx:1338-1339`, `1537-1580`).
- Subagents that would run on Opus, Fable or Mythos moved to Sonnet
  (`hooks/register.tsx:3467`).
- The actual cost of each task written to a monthly JSONL ledger
  (`hooks/register.tsx:1226`).
- A band above the prompt for tasks at $1 or more (`hooks/register.tsx:3533`).

Everything else is off until it is set: daily, weekly, monthly and per-project
budgets, the plan-limit share, step and minute limits, ask-first, the subagent
count and per-kind model, and standing rules (`hooks/config.ts:17-48`). The
protection a new user has is therefore a limit on each turn. A run of turns that
each stay under $5 is never stopped.

Dollar figures for the session come from the engine's own count
(`hooks/config.ts:181-184`). The price table in `hooks/pricing.ts` is used for
the scan of past chats, cache figures, the cost of switching model and shares.

### Where the documents and the code differ

| Document says                                                                                                                                              | Code does                                                                                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md:46-47`: "checks the task limit, the daily budget and the weekly or monthly budget. If the request would pass one, the task pauses"              | Only the task limit looks ahead: `spent + Math.max(a.lastStep, 0.005) >= a.limit` (`register.tsx:1338`). The daily and longer budgets pause once spend has already reached them: `t.today >= c.dailyBudget + g.dayExtra` (`1382`), `spent >= b.usd` (`1391`).                         |
| `README.md:48`: "add $1, double the limit, finish on Sonnet, or stop"                                                                                      | The answers are Add $1, Wrap up, Finish on Sonnet (or Add $5), Stop (`register.tsx:1549-1554`). ADR-012 replaced doubling.                                                                                                                                                            |
| `README.md:8`: "has no dependencies and keeps everything on your computer"                                                                                 | The first 4,000 characters of each prompt of 12 or more characters go to the small model for sizing (`register.tsx:440-449`), and `/spend learn` can send the openings of up to 200 past prompts (`315-345`). `SECURITY_AND_PRIVACY.md:37-67` says so; the README's summary does not. |
| `README.md:51`: "Four budgets"                                                                                                                             | `PRD.md:48`: "FR-4: Five budgets". The code has more kinds of limit than either.                                                                                                                                                                                                      |
| `PRD.md:126`: "Each at most once a day"; `UX_SPEC.md:208`: "A context note of each kind appears at most once a day"                                        | The list of what has been said is in the `gate` session atom (`register.tsx:213-219`, `1150-1160`, `3428-3433`), so it is once a day in each session.                                                                                                                                 |
| `PRD.md` NFR-1: "Hooks fail open"                                                                                                                          | Only `agent.spawn` has a `.catch` that passes the event on (`register.tsx:3509`). The other hooks rely on a catch around each call, and on what the engine does when a hook throws, which was not checked.                                                                            |
| `SECURITY_AND_PRIVACY.md:74-75`: `/spend forget` "deletes what was learned from them"                                                                      | Not while a scan is running (gap H1).                                                                                                                                                                                                                                                 |
| `TEST_STRATEGY.md:388-394` lists the monthly budget, discount and subscription bases, setup, learn, forget, stop, export and the scanner as having no test | Tests for several of these exist, for example `register.test.tsx:600`, `832`, `1787`, `2793`, `4621`. The list is out of date in the cautious direction.                                                                                                                              |

## 2. Architecture and data flow

### Modules

| File                 | Lines | Owns                                                                                                                                                                                            |
| -------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hooks/register.tsx` | 4168  | Every hook, the `/spend` dispatch, gates and questions, sizing, tips, rules, the profile questions, feedback, notices, setup and settings, the export and prune commands, the band and the pane |
| `hooks/config.ts`    | 494   | `DEFAULTS`, loading and saving settings and their migrations, the cost basis and correction, spend by day, budget periods, pace, plan windows, formatting helpers                               |
| `hooks/history.ts`   | 960   | Paths, ledger append, read and prune, the keyword classifier, the scan of past chats, the estimator, the scorecard, the weekly digest, cache figures                                            |
| `hooks/pricing.ts`   | 139   | The price table, the long-prompt tier, `prices.json`, `costOf`, `switchCostOf`                                                                                                                  |
| `hooks/guidance.ts`  | 159   | Effort guidance, tip thresholds, the four profiles                                                                                                                                              |
| `hooks/dashboard.ts` | 201   | The text report and the HTML page, as pure functions                                                                                                                                            |
| `hooks/export.ts`    | 55    | CSV and JSON, as pure functions                                                                                                                                                                 |
| `types/index.d.ts`   | 503   | The state contract and the stored shapes                                                                                                                                                        |

The wiring is `hooks/hooks.json` (`{"modules": ["./register.tsx"]}`). The
manifest points at the state types and declares one option, `capSubagents`
(`.claude-plugin/plugin.json:17-25`).

### Entry points

The only entry point is `register` in `hooks/register.tsx`. It handles these
events:

| Event                    | Line                | What it does                                                                                     |
| ------------------------ | ------------------- | ------------------------------------------------------------------------------------------------ |
| `session.start`          | `register.tsx:2878` | Registers `/spend`, loads `prices.json`, flushes spend, one-time notices, last week or yesterday |
| `session.end`            | `2921`              | Flushes spend                                                                                    |
| `command.run` (`spend`)  | `2926`              | Dispatches the subcommand                                                                        |
| `turn.start`             | `3052`              | Creates the `active` task and starts sizing                                                      |
| `turn.step`              | `3109-3446`         | Gates, the cache check, the request count, model and effort rewrite, accounting                  |
| `turn.complete`          | `3448`              | `finishTask`                                                                                     |
| `agent.spawn`            | `3459`              | The model cap, the per-kind model, the limit on how many run at once                             |
| `ui.render` above prompt | `3513`              | The band                                                                                         |
| `ui.render` pane         | `3734`              | The pane's views: note, home, done, report, offer                                                |

`/spend` subcommands, in dispatch order (`register.tsx:2938-3048`): `help`,
`setup`, `set <name> <value>`, `report` / `dashboard` / `report text`,
`export json` / `export csv`, `export`, `learn`, `forget`, `limit`, `why`,
`reconcile`, `prune`, `rules`, `profile`, `tips`, `stop`. Anything else is taken
as a task to estimate (`3024-3048`).

Setting names accepted by `setOne` (`register.tsx:2685-2864`): `task`, `daily`,
`weekly`, `monthly` (each with `here` for one project), `warn`, `plan`, `ask`,
`window`, `agent`, `steps`, `minutes`, `agents`, `unattended`, `alert`,
`discount`, `emoji`, `sizing`, `feedback`, `tips`, `notify`, `prompts`.

### External surfaces

| Surface                                       | Use                                                                     | Where                                                    |
| --------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| `$.store` get, set, delete, versioned writes  | All durable state. `ifVersion` is used only for `noticed` and `daySaid` | `register.tsx:1938-1955`, `2129-2133`                    |
| State atoms                                   | Session state                                                           | `register.tsx:121-130`                                   |
| `$.ui` ask, open, toast, notify, resolve      | Questions, the pane, notices                                            | `choose` at `register.tsx:1452`                          |
| `$.model.complete` on the small model         | Sizing (8 s), rewrite (10 s), profile proposal (20 s, 3 cent ceiling)   | `register.tsx:442`, `464`, `338`                         |
| `$.prompt` submit, fill                       | Starting a `/spend` task, injecting Wrap up, editing a rewrite          | `register.tsx:1106`, `1432`, `4103`                      |
| `$.session` usage, model, root, cwd, repo, id | Cost, rate limits, the project, the ledger's session id                 | `config.ts:181-216`, `register.tsx:991-1007`             |
| `$.agent.list`                                | Counting running subagents                                              | `register.tsx:3486`                                      |
| `$.clock` now, after                          | Dates; the timeouts for questions and for letting subagents in          | `register.tsx:1470`, `3503`                              |
| `$.fs`                                        | The ledger, exports, `prices.json`, past chats, `.git/HEAD`             | `history.ts:54-228`, `429-557`; `register.tsx:1019-1038` |
| `$.env.get`                                   | `USERPROFILE`, `HOME`, `OS`                                             | `history.ts:27-33`, `register.tsx:2105`                  |
| `$.process.run`                               | Opening the dashboard (`explorer.exe`, `open`, `xdg-open`)              | `register.tsx:2106-2111`                                 |

There is no HTTP call and no SDK. The imports are `claude-code` and
`claude-code/testing`. The mod has no runtime npm dependency. The two
development dependencies are `@anthropic-ai/claude-code` 2.1.358, which supplies
the validator and the test runner, and `prettier` (`package.json:14-17`).

### State and storage

**Session atoms** (`register.tsx:121-130`, types at `types/index.d.ts:490-502`),
each with a versioned shape name: `panel` (`panel-7`), `active` (`active-20`),
`pending` (`pending-1`), `tip` (`tip-3`), `last` (`last-4`), `nudge`
(`nudge-3`), `totals` (`totals-5`), `gate` (`gate-3`).

**Module variables**, lost on reload: `isScanning` (`register.tsx:236`),
`sizing` (`1773`), `asking` (`1890`), `admitting` (`2871`), the spend write
chain (`config.ts:291`), custom prices (`pricing.ts:45`).

**Store keys**, thirteen of them: `config`, `spend`, `history` (what past chats
taught), `samples` (tracked tasks, up to 3,000), `calib` (the last 20 ratios),
`tally`, `tips`, `consent`, `welcomed`, `profilesSaid`, `digestSaid`, `daySaid`,
`noticed`.

**Migrations still carried:**

- One longer budget becomes `weekly` or `monthly`, `isTaskLimitSet` is inferred,
  and profiles are validated (`config.ts:53-81`).
- `spend.sess` is converted to list prices (`config.ts:313-316`).
- Tracked samples are split out of `history` (`history.ts:329-343`).
- Old notice keys are still read (`register.tsx:2009`).
- Old ledger names are still read (`history.ts:89-94`).

**Files** in `~/.claude/cost-guard/`: `ledger-YYYY-MM.jsonl`, set aside as
`ledger-YYYY-MM-<timestamp>Z.jsonl` past 3 MB (`history.ts:40-83`); the older
`ledger.jsonl` and `.old`; `dashboard.html`; `export.json`, `tasks.csv`,
`days.csv`; and `prices.json`, which the user writes.

**Past chats** (`history.ts:429-557`): `~/.claude/projects/*/*.jsonl` and
`*/subagents/*.jsonl`, changed in the last 30 days, 600 files at most, the last
4 MB of each. From each row the scan reads the type, timestamp, flags, message
id, model, usage and prompt text. The prompt text classifies the task and, while
no profile is chosen, its opening is held in memory for a proposal
(`register.tsx:251-258`). It is not stored.

### One task from start to finish

1. **Prompt submitted.** There is no hook on submitting a prompt; the entry is
   `turn.start` (`register.tsx:3052`). It first matches any waiting `/spend`
   task by its text with whitespace normalised (`1122-1125`, `3055-3062`), then
   fixes the project, branch and profile for the task (`3064-3069`).
2. **First estimate.** `hintOf` (`register.tsx:697-713`) gathers the model tier,
   effort, calibration bias, chat length, the price of re-reading and the
   profile. `estimate` (`history.ts:623-716`) picks the narrowest group with
   five or more samples, falls back to a blend or to starter figures, then adds
   the cost of re-reading this chat. The limit is the one set by hand or by the
   profile, or twice p80 with `task auto`. `active` is written.
3. **Sharpening.** `resize` runs without being awaited
   (`register.tsx:3097-3102`, `748-853`). The small model returns a kind, a size
   and clear or vague; the estimate is made again, and a standing rule or a tip
   may be applied.
4. **Gate**, on every request from the main chat and from subagents:
   - The first request waits for sizing when rules are on (`3114-3119`), and
     `askFirst` runs if `ask` is set (`3121-3131`).
   - `verdictOf` (`1330-1396`) checks in order: stopped, the task limit, the
     plan share, steps, minutes, the daily budget, then the weekly and monthly
     budgets, overall and for the project.
   - `resolveGate` (`1518-1707`) asks. `choose` (`1452-1493`) races the answer
     against the unattended timer. Subagents share one question (`1889-1898`).
   - `lapseCheck` follows (`1721-1770`), then the request is counted in one
     update (`3176-3201`). The loop is capped at four questions and eight
     rounds.
   - A stop gives back text and a stop chunk in place of the request
     (`3203-3236`).
5. **Send.** A hand-off rewrites `model` or `effort` for the main chat only, and
   never upward (`3238-3316`).
6. **After each request.** Chat length and cache figures go to `last`
   (`3318-3341`) and the task's counters to `active` (`3342-3405`). Then come
   the context and cache notes, `refreshTotals`, which flushes spend, and the
   warning (`3406-3444`).
7. **Completion.** `finishTask` (`1175-1299`) takes the session's cost less the
   figure at the start, clears `active`, appends the ledger row unless the cost
   is under $0.0005, adds a sample and a calibration ratio unless the task was
   stopped or aborted, then raises a feedback question, a note, the done view or
   a toast.
8. **Reporting.** `buildReport` (`2045-2074`) merges daily totals with the days
   learned from past chats, reads the whole ledger and computes `scoreOf`,
   `digestOf` and `cacheOf`. The pane (`3881-4027`), `reportText`,
   `dashboardHtml` and the exporters draw it. `whyLast` reads the last row
   (`2294-2329`).

## 3. Technical and product gaps

Ranked by how much each matters. All were found by reading the code.

### High

**H1. `/spend forget` during a running scan is undone.** `learn` saves what the
scan found without looking at consent again (`register.tsx:257-265`), and
`forget` does not look at `isScanning` (`register.tsx:2969-2996`). `loadHistory`
does not check consent either (`history.ts:349-361`), so estimates then draw on
data the person was told was deleted. Daily totals are gated on consent
(`register.tsx:229`); samples are not. `docs/ARCHITECTURE-NOTES.md` section 4.2
recorded this at 0.4.0. The tests near `register.test.tsx:6431` cover a forget
while a profile question is open, not while a scan runs. _Why high:_ it breaks a
promise about consent.

**H2. No interactive surface has been checked in a live session.**
`TEST_STRATEGY.md:444-449` records that none of the fourteen numbered manual
checks has passed, and `RELEASE_NOTES.md:16-37` lists this as a blocker for 1.0.
Questions held inside `turn.step`, the band's keys, the Wrap up message, what
happens to an unanswered question and the cache question all rest on a mocked
engine. _Why high:_ most of the product is these surfaces.

### Medium

**M1. Budgets are checked against totals that can be one request old.**
`verdictOf` reads the `totals` atom and skips every budget check when
`t.day !== g.day` (`register.tsx:1379-1394`). The atom is refreshed after a
request, at session start, after a command and when a task finishes, and not in
`turn.start`. So the first request after midnight is not checked against any
budget, including a weekly or monthly one already passed, and a session does not
see what other sessions have spent until after its next request. Together with
the difference in section 1 (budgets pause once reached, not before), a budget
can be passed by about one request in each session. _Why medium:_ budgets are a
headline promise and the README says "before", but the overshoot is bounded.

**M2. A failed read can overwrite stored data.** Several reads turn an error
into "empty", and the result is then written back:

- `loadSpend` (`config.ts:286-289`): the next flush writes a fresh object,
  dropping 120 days of totals (`309-349`).
- `loadConfig` (`config.ts:53-54`): `setOne`, `setProfile`, `rulesCommand` and
  others save the defaults plus one change, dropping budgets, projects and
  profiles.
- `loadTracked` (`history.ts:329-343`): `addSample` can replace the sample list.
- `listNow` gives 0 on failure (`config.ts:181-184`): the session's stored
  figure falls to 0 and its whole cost is added again at the next flush.

`tipsCommand` guards against exactly this (`register.tsx:520-525`); the others
do not. How often the engine's reads fail is not known. _Why medium:_ money
figures can be lost without a word, on a trigger nobody has measured.

**M3. Writes shared between sessions are unconditional.** `spend`, `samples`,
`calib`, `tally`, `tips` and `config` are read, changed and written with no
`ifVersion`; the spend chain orders writes within one process only
(`config.ts:291-307`, `348`; `history.ts:364-368`). The store supports versioned
writes and `claimNotice` uses them. For `spend` a lost difference is normally
added again at that session's next flush, but a session's last flush can still
be lost (inferred). _Why medium:_ several sessions at once is an ordinary way to
work.

**M4. Subagents that outlive their turn escape the task limit.** `turn.complete`
clears `active` (`register.tsx:1179`), after which only budgets apply, and those
are off by default. If a new turn has started, the old subagent's requests are
counted and gated against the new task, since nothing compares a turn id in
`verdictOf` or in the request count (`1331`, `3178-3193`). That spend reaches
the daily totals but may be in no ledger row. Whether background agents send
`turn.step` after their turn ends was not checked in a live session. _Why
medium:_ it is a way round the one protection that is on by default.

**M5. One odd ledger line can break reports.** `readJsonLines` accepts any JSON
object (`history.ts:221-222`), and `pruneLedger` deliberately keeps lines that
are not tasks as "somebody's note" (`144-148`, `189-190`). A line such as
`{"note":"x"}` would throw in `dashboardHtml` at `esc(t.day)`
(`dashboard.ts:3-4`, `144`), in the pane's report if it is among the last six
rows (`register.tsx:3911`), and in `whyLast` if it is the last
(`register.tsx:2298`). The test at `register.test.tsx:2776` covers only lines
that are not objects. _Why medium:_ the ledger is meant to be read and written
by other tools, so its content cannot be trusted.

**M6. "Today" answers hold for one session.** "Ignore the budget today" and
"Carry on today" are kept in the `gate` atom (`register.tsx:213-219`,
`1675-1703`), so every other session asks again. `ARCHITECTURE.md:345` lists
them as session state; the wording of the question and
`docs/TROUBLESHOOTING.md:94-95` read as the whole day. _Why medium:_ the person
sees the same question again.

**M7. What prompt text is kept and sent.**

- By default the ledger, the dashboard and the exports keep the first 160
  characters of each prompt in plain text (`register.tsx:1189`, `config.ts:47`),
  with the project's full path and the branch.
- No file mode is set anywhere in `hooks/`; permissions are whatever the
  engine's write gives (inferred: the umask default).
- The profile proposal sends prompt openings from every project, with anything
  pasted into them and no redaction (`register.tsx:321-344`). `prompts off` does
  not change that (`257`).

The sending is disclosed in the question itself and in
`SECURITY_AND_PRIVACY.md`. _Why medium:_ disclosed, but the defaults keep text
that may be sensitive.

**M8. Hardcoded models, prices and tiers.**

- The price table and its date (`pricing.ts:11-34`); an unknown model is priced
  as Sonnet (`pricing.ts:33-34`).
- The current model of each family (`pricing.ts:64-69`).
- Families found by substring (`history.ts:296-299`, `register.tsx:2867`,
  `3467`, `1514`). A new top family with a new name would pass the subagent cap
  and be priced as Sonnet.
- Starter costs and the size and tier factors (`history.ts:271-279`, `617-621`).
- Cache lifetimes of 5 and 60 minutes and write multipliers of 1.25 and 2,
  repeated in `pricing.ts:94`, `136-137` and `register.tsx:1735-1741`, `3369`,
  `3431`. The last two assume the five-minute rate whatever `fiveShare` says.
- The digest's saving factors of 0.5, 0.3 and 0.2, shown as "About $X a week"
  (`history.ts:843`, `874`, `901`).
- The 80% mark for the band and for plan notices ignores `warnAt`
  (`register.tsx:2023`, `3559`, `3578`).
- A 60,000-token threshold written twice (`register.tsx:1710`, `3425`).
- US dollars only (`config.ts:187-188`, `export.ts:54`), and an English-only
  keyword classifier (`history.ts:250-263`).

_Why medium:_ prices and names go out of date quickly, and apart from
`prices.json` only a release changes them.

**M9. Paths ignore a moved Claude directory.** Data and past chats are fixed at
`$HOME/.claude/...` (`history.ts:35-37`, `437`); `CLAUDE_CONFIG_DIR` is read
nowhere in the code or the documents. With it set, `/spend learn` would find
nothing or old chats (inferred). _Why medium:_ it fails with no message that
names the cause.

**M10. `register.tsx` holds nearly everything.** It is 4,168 lines: `turn.step`
is about 340, `setOne` 180 and the pane's renderer 430. A new kind of limit
touches `StopCause`, `Verdict`, `verdictOf`, `resolveGate`, `Active` and its
shape name, `taskOf`, `settingsLine`, `setOne`, `HELP`, `resultOf` and the done
view. The one test file is 6,528 lines, and the runner has no filter
(`docs/DEVELOPMENT.md:68-70`). In the recent history nearly every `feat:` commit
is followed by a `fix:` commit from review. _Why medium:_ it raises the cost and
the risk of every change.

**M11. Test coverage.** The test file imports only `PROFILES` from the source
(`register.test.tsx:3`), so no pure function (`estimate`, `totalsOf`,
`periodDays`, `costOf`, `digestOf`, `dashboardHtml`) is tested directly;
everything goes through the mocked engine (`register.test.tsx:38-192`). A search
of test names and bodies found no test for:

- HTML escaping in the dashboard.
- Pressing the rewrite buttons, "Not now" for consent, or the pane's report and
  export buttons.
- `session.end`.
- `capSubagents` set to false.
- The band during a survey.
- The gaps above: a forget during a scan (H1), the day changing or another
  session's spend (M1), a failed read of `spend` or `config` followed by a write
  (M2), a ledger line that is an object and not a task (M5).

The test file was read in part, so "no test" rests on names and searches. _Why
medium:_ the untested paths include the defects above.

### Low

**L1. A mistyped command becomes a task.** `/spend reprot`, or `/spend set` with
no name, falls through to sizing, perhaps a rewrite, and an offer
(`register.tsx:2940`, `3024-3048`). _Why low:_ a small wasted call and a
confusing pane.

**L2. Tracked learning cannot be reset.** `forget` deletes only `history`
(`register.tsx:2973`); no command clears `samples` or `calib`. _Why low:_ seldom
needed, but bad samples stay.

**L3. One line can abort the scan of past chats.** A line holding `null` parses,
and `row.timestamp` then throws outside the `try` (`history.ts:502-508`), which
ends the whole scan. The ledger reader guards against this
(`history.ts:220-222`). _Why low:_ it needs a malformed chat file.

**L4. Scale.** Each finished task reads and rewrites a ledger of up to 3 MB
(`history.ts:71-80`). The report, the export, `why` and prune read every ledger
file (`134-135`), and files set aside are never removed unless asked. A scan
reads up to 600 files of 4 MB one after another. Stored data is mostly bounded:
3,000 samples, 120 days, 40 sessions, 50 profiles, 20 ratios. _Why low:_ enough
for one person's volume.

**L5. Smaller items.**

- An export says it opened the file even when the opener fails
  (`register.tsx:2106-2111`, `2957`).
- The pane's export button gives no word back and does not catch a failed write
  (`register.tsx:3834-3836`, `4019-4021`).
- `engines` claims `>=2.1.348` (`plugin.json:14`) while the checks run on
  2.1.358; newer calls were not tried on the floor version (an inferred risk).
- The $5 default also applies in a headless run, where a question cannot be
  answered and the task stops (`TEST_STRATEGY.md:446-448`). The README does not
  warn people who run scripts.

### Markers, unbuilt items and drift

**TODO and FIXME.** A search for TODO, FIXME, XXX, HACK, TBD, `@ts-ignore`,
`@ts-expect-error` and `eslint-disable`, outside `node_modules` and `.git`,
found none. The only "placeholder" matches describe the rewrite feature.

**Documented and not built:**

- Steps 7 to 13 of the profiles plan: the job-done question, pairing
  suggestions, moving up, the reset on a new version, sharper tips
  (`docs/PLAN-profiles-and-pairings.md:3-15`).
- Starter estimates that differ by profile, and a proposal made from setup (the
  "Differences" in ADR-015 and ADR-016).
- The live checks (H2).
- The success measures, none of them measured (`PRD.md:317-323`); nothing counts
  how often a question is asked.

**Stale text.** `RELEASE_NOTES.md:80-81` says a routine task is "any small task,
or a medium task that is not code or debugging"; since profiles it depends on
the profile (`history.ts:785-792`). The out-of-date list in `TEST_STRATEGY.md`
is in section 1's table.

**Still open from the dead-code study** (`dead-code-report.md`, not committed):

- `Report.withinP80` is worked out and never read (`register.tsx:2052-2053`,
  `2068`).
- `Offer.alt.model` is always "sonnet" (`types/index.d.ts:138`).
- `RawUsage.ephemeral_5m_input_tokens` is never read (`pricing.ts:41`).
- `LedgerRow.isExplicit` and `session` are written and not read inside the mod.
- `tsconfig.json` extends a generated file that is absent from this checkout.
- `round2` is defined twice (`register.tsx:133`, `history.ts:569`), and
  `./history` is imported in three statements.
- `Tip.kind` leaves out `rewrite` while `TipKind` has it
  (`types/index.d.ts:416`, `register.tsx:482`).

**In good shape.** HTML output is escaped (`dashboard.ts:3-4`). CSV cells are
guarded against formulas (`export.ts:12-16`). Ledger append and prune use
conditional writes (`history.ts:54-83`, `174-211`). Replies from the small model
are matched against fixed word lists (`register.tsx:452-455`, `347-349`). An
answer applies only to the task it was asked about (`register.tsx:1527-1528`). A
hand-off cannot raise a model or an effort (`register.tsx:3246-3283`).

## 4. Extension seams

### Clean to extend

| Seam                         | Where                                                                                                | Why                                                                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profiles and effort guidance | `guidance.ts:94-124`, `19-72`                                                                        | Pure data. A fifth profile also needs `ProfileName` (`types/index.d.ts:5`); the wording on screen is drawn from the table.                                     |
| Prices                       | `pricing.ts:14-34`, `64-69`; `prices.json` at `106-123`                                              | One table; ratios and switching costs follow from it. `TABLE_DATE` and `REVIEWED` change with it.                                                              |
| Weekly habits                | `digestOf`, `history.ts:814-960`                                                                     | Push onto `habits` (`828`); the ranking and the three renderers follow.                                                                                        |
| Estimator                    | `estimate`, `history.ts:623-716`; `Hint` at `586-602`                                                | Pure. A new thing to match on is one `level(...)` call (`648-665`) and one `Sample` field.                                                                     |
| Output formats               | `export.ts:21-55`; `dashboard.ts:68`, `138`                                                          | Pure functions over rows or a `Report`, with no engine access.                                                                                                 |
| Ledger fields                | `types/index.d.ts:249-297`; `finishTask`, `register.tsx:1185-1225`                                   | New fields are optional (ADR-005), so old rows keep loading. New CSV columns go last (`export.ts:37`).                                                         |
| Ledger access                | `appendLine`, `readLedger`, `pruneLedger`, `history.ts:54-211`                                       | One writer and one reader (ADR-010). The place to check a row's shape (M5).                                                                                    |
| Timed questions              | `choose`, `register.tsx:1452-1493`                                                                   | Answers by id, not label; the timeout and a dismissal are handled.                                                                                             |
| Once-only notices            | `claimNotice`, `register.tsx:1938-1955`                                                              | A versioned write with a retry. The pattern M3 lacks.                                                                                                          |
| Settings                     | `Config` (`types/index.d.ts:35`), `DEFAULTS` and `loadConfig` (`config.ts:17-81`), `setOne` (`2685`) | Predictable. A setting that is not a single value needs a guard in `loadConfig`; `settingsLine` (`2426`), `HELP` (`135`) and the default message (`2831`) too. |
| Subcommands                  | The dispatch, `register.tsx:2926-3049`                                                               | A flat chain. Anchor the pattern so task text is not caught, and place it before the estimate fallback (`3024`).                                               |

### Costly or risky to extend

| Area                          | Where                                                                                                    | Why                                                                                                                                                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `turn.step`                   | `register.tsx:3109-3446`                                                                                 | The order carries weight: a question lets time pass, and state is read as of the hook's start (`1421-1423`, `3204-3211`). The local `a` is patched by hand (`3239-3283`). A new gate must join the re-check loop. |
| A new kind of limit           | `register.tsx:1303-1396`, `1518-1707`                                                                    | The wide change listed in M10. `resolveGate` has a branch for each kind with its own handling of answers.                                                                                                         |
| `Active`                      | `types/index.d.ts:146-235`; `taskOf`, `register.tsx:926-988`                                             | About 50 fields. Every change needs the shape name bumped by hand (`active-20`), and nothing was seen that enforces it.                                                                                           |
| Task identity and concurrency | `pending` matching (`register.tsx:1122-1125`); the single `active` slot (`122`)                          | One active task per session, matched by prompt text. Counting per subagent or per background job would rework the gates and the accounting.                                                                       |
| Spend accounting              | `config.ts:299-350`                                                                                      | List-price session figures, converted daily totals, an older unit, the detection of `/clear` and the days per project all sit in one unversioned object.                                                          |
| Tips and rules                | `resize` (`748-853`), `answerTip` (`619`), `recheckTip` (`590`), the band (`3659-3726`), `RULES` (`659`) | A new kind of tip is spread over the types, `TIP_KINDS` (`487`), sizing, the band, the muting and the error text of `/spend tips` (`549`).                                                                        |
| `resize` and `askFirst`       | `register.tsx:748-853`, `1780-1887`                                                                      | Both estimate again from hints built separately, so a new hint field is added in two places as well as in `hintOf`.                                                                                               |
| Module variables              | The list in section 2                                                                                    | A reload resets them, and tests cannot reach them directly.                                                                                                                                                       |

## Not examined

- **Not run:** no test, validation, type check or reproduction. H1, M1 to M5 and
  L3 come from reading and should each be confirmed with a test.
- **Not checked live:** any session, pane, band, question or model reply; how
  `$.store` behaves across processes; `$.fs` permissions and size limits; what
  the engine does when a hook throws; whether background subagents send
  `turn.step` after their turn.
- **Engine types:** `.claude-plugin/types/` is absent from this checkout, so the
  engine's signatures are taken from how the code and the mocks use them.
- **Read in part:** `hooks/register.test.tsx` (the mock helpers, every test name
  by search, chosen blocks and targeted searches), and `RELEASE_NOTES.md` after
  about line 257.
- **Not read:** `LICENSE`, the icon, `.editorconfig`, `.gitattributes`, the lock
  file, `node_modules`.
- **Not checked against outside sources:** the prices and model names in
  `pricing.ts`; the format of chat files, including whether repeated rows with
  one message id carry partial usage (the scan keeps the first,
  `history.ts:517-519`).
