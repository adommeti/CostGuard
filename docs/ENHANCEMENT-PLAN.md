# Enhancement Plan: Where Cost Guard Could Grow

- Status: E1 done in 0.4.1; E2 to E8 done in 0.5.0, with E8 built on the
  engine's own notifications instead of a webhook (see ADR-005)
- Date: 2026-12-16
- Builds on: `docs/ARCHITECTURE-NOTES.md` (defect numbers below refer to its
  section 4.1)
- Sits beside: `docs/PLAN-profiles-and-pairings.md` (0.5.0 to 0.7.0), which it
  does not replace

## How this was put together

Two surveys were run on 2026-12-16 and compared with the code as described in
the architecture notes.

1. **Claude Code plugin documentation**, read from the published pages (mods
   reference, events, API, manifest, marketplace, statusline, skills,
   monitoring). Nothing below was tried against the engine. Where a page did not
   show a detail, this plan says "not confirmed" and names the check to make
   first.
2. **Cost tracking elsewhere**: Claude Code's own `/usage` and telemetry,
   ccusage, Claude-Code-Usage-Monitor, LiteLLM, Langfuse, Helicone, and the
   provider's usage and cost API.

## 1. Plugin features Cost Guard does not use

| Feature                                                                                      | What it offers                                                                           | Verdict for Cost Guard                                                                                |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Manifest `engines`                                                                           | States the Claude Code version the mod needs                                             | **Use** (E7). The mod depends on recent engine APIs and CI installs an unpinned CLI                   |
| Manifest `displayName`, `homepage`, `repository`, `keywords`; marketplace `category`, `tags` | Listing and search metadata                                                              | **Use** (E7). Free                                                                                    |
| Manifest `icon` and directory URLs                                                           | Needed for the official directory; `validate` already warns the icon is missing          | **Use if submitting** (E7)                                                                            |
| `userConfig` numbers with `min`/`max`, pickers, `sensitive` values                           | Install-time settings, secrets kept in the credential store                              | **Mostly no.** Settings live in `/spend set`; two places would drift. `sensitive` matters only for E8 |
| Session working folder (`$.session`)                                                         | The project a task ran in                                                                | **Use** (E2). Also needed by the profiles plan, step 5                                                |
| `turn.complete` fields `isAborted`, `reason`, `usage`                                        | Whether a turn was cut short; turn token totals                                          | **Use** (E1, E3). Fixes defect #10                                                                    |
| `turn.step` `result.usage` for subagent requests                                             | Tokens per request, main chat and subagents                                              | **Use** (E3). Today it is read for the main chat only                                                 |
| `$.clock.every` / `$.clock.after`                                                            | Timers                                                                                   | **Use sparingly** (E4), for a plan-limit check between requests                                       |
| `tool.call`, `tool.check` events                                                             | See each tool call                                                                       | **Later.** Per-tool cost is not documented; attribution would be a guess                              |
| `$.http.fetch`, manifest `network.hosts`                                                     | Outbound requests                                                                        | **Only in E8**, and only with a new ADR. ADR-001 forbids network use                                  |
| Other render sites (`BesidePrompt`, `AbovePromptList`, …)                                    | More places to draw                                                                      | **No.** The band and pane are unverified live as it is                                                |
| Skills (`SKILL.md`, bundled scripts)                                                         | Model- or user-invoked instructions                                                      | **No.** `/spend` already covers it, and a skill adds always-on context tokens to every session        |
| Subagent definitions, MCP servers, LSP servers, output styles                                | New agents, tools, servers                                                               | **No.** Each adds context or a process to a tool whose purpose is to cut cost                         |
| Statusline                                                                                   | Cost, context, rate limits and cache data on stdin                                       | **Cannot be shipped by a plugin.** The band does this job                                             |
| `claude plugin details`, `claude plugin eval`, `validate --strict`                           | The mod's own always-on token cost; eval suites; stricter checks                         | **Use** (E7)                                                                                          |
| Telemetry (`claude_code.cost.usage`, `claude_code.token.usage`)                              | Claude Code already exports cost and tokens over OpenTelemetry when the user turns it on | **Document, do not rebuild** (section 4)                                                              |

## 2. How Cost Guard compares with other tools

| Capability (most common first)                | Elsewhere                                                         | Cost Guard today                                                                       | Gap                                                    |
| --------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Tokens by type and model, priced from a table | ccusage, `/usage`, Langfuse, LiteLLM                              | Uses the session's dollar figure; tokens read only for cache re-read cost              | Deliberate (ADR-001). Partly E3                        |
| Grouping by day, session, **project**         | ccusage `--project`, `/usage`                                     | By day and by task kind. No project, no session                                        | **E2**                                                 |
| Cache reads and writes shown separately       | `/usage` (hit share, no dollars), ccusage                         | Re-read cost per task; a once-a-day note                                               | **E3**                                                 |
| Dollars saved by caching                      | Not found in any tool surveyed                                    | No                                                                                     | **E3** (would be distinctive)                          |
| Price table with a local override             | LiteLLM JSON, ccusage, Langfuse, managed `modelPricing`           | Hard-coded table, one flat discount, unknown models priced as Sonnet without saying so | **E6**                                                 |
| Budgets with a reset period                   | LiteLLM (per key, user, team), Helicone                           | Task, day, week or month, per machine                                                  | Ahead for one person; no project budget (E2 follow-up) |
| Pause and ask at a limit                      | None surveyed; others reject or alert                             | Yes                                                                                    | Cost Guard's main strength                             |
| Estimate before a task                        | None surveyed                                                     | Yes                                                                                    | Strength                                               |
| Subscription 5-hour and weekly windows        | ccusage `blocks`, Claude-Code-Usage-Monitor (burn rate, forecast) | One line in the home pane, subscription basis only                                     | **E4**                                                 |
| Threshold alerts outside the tool             | LiteLLM (Slack, webhook, email)                                   | Toasts only                                                                            | **E8**                                                 |
| Machine-readable export                       | ccusage `--json`, usage API                                       | HTML only; the ledger is JSON Lines but undocumented as an interface                   | **E5**                                                 |
| OpenTelemetry export                          | Claude Code itself, LiteLLM                                       | None                                                                                   | Covered by the engine (section 4)                      |

Two points from the comparison:

- Cost Guard is already ahead where it is unusual: estimating, pausing in place,
  and learning. It is behind on plain reporting: by project, by cache, by
  machine-readable file.
- Its numbers have to be right before more is built on them. The architecture
  notes list three high-severity defects in how money is stored and learned.
  That is why E1 comes first.

## 3. Enhancements, ranked

Ranked by value against effort. Effort: **S** is one small pull request, **M**
is two or three, **L** needs a design decision first.

| Rank | Enhancement                                  | Value  | Effort | Needs        |
| ---- | -------------------------------------------- | ------ | ------ | ------------ |
| E1   | Figures and learning you can trust           | High   | M      | —            |
| E2   | Spend by project                             | High   | S      | E1           |
| E3   | Cache report: hit rate and dollars saved     | High   | M      | E6 helps     |
| E4   | Plan-limit warnings for subscription users   | Medium | S      | A live check |
| E5   | Data export: JSON and CSV                    | Medium | S      | —            |
| E6   | Price table you can correct                  | Medium | M      | —            |
| E7   | Manifest, directory and CI hygiene           | Medium | S      | —            |
| E8   | Alerts outside the terminal (opt-in webhook) | Low    | L      | New ADR      |

The profiles plan's step 1 (live checks of the band and pane) is still the 1.0
blocker. E1, E5, E6 and E7 add no interactive surface and can go ahead of it.
E2, E3 and E4 each add a line or a view and should follow it.

---

### E1. Figures and learning you can trust

**User story.** As someone who sets a budget and reads the report, I want Cost
Guard's totals, limits and estimates to stay right when I change a setting, use
subagents, or run `/spend learn` or `/spend forget`, so that I can act on what
it shows.

**What it covers.** The defects in the architecture notes that corrupt money
figures or learned data, plus the two that break a written promise:

- #1 A hand-off to Sonnet or medium effort is applied to subagents and can raise
  them. Limit hand-offs to the main chat.
- #2 Changing the cost basis mid-session adds the session's cost to today again.
  Store list dollars and convert when shown.
- #3, #4 `forget` deletes, and `learn` replaces, everything learned live. Keep
  learned-from-chats samples and live samples under separate store keys.
- #5 Learned samples leave out subagent cost.
- #6 After four raises that are not enough, the request is sent anyway.
- #8 A stop at the daily or period budget is recorded as a task-limit pause.
  Record why a task stopped.
- #10 An aborted turn is learned from as finished. Use `isAborted`.

**Done looks like.**

- Each defect has a hook test that fails on 0.4.0 and passes after. The recipes
  are in the appendix of the architecture notes.
- A test sends a subagent request through `turn.step`; none does today.
- Stored figures from 0.4.0 still load. Upgrade notes say how old totals are
  read.
- `SECURITY_AND_PRIVACY.md` section 8 and the `forget` wording are true again.
- A patch release, 0.4.1, with `RELEASE_NOTES.md` listing each fix.

**Files.** `hooks/register.tsx`, `hooks/config.ts`, `hooks/history.ts`,
`types/index.d.ts` (stop cause on `Active` and `LedgerRow`; shape bump to
`active-5`), `hooks/register.test.tsx`, `RELEASE_NOTES.md`, `ARCHITECTURE.md`
section 12, `docs/USER_GUIDE.md`.

**Risk.**

- This passes the five-file mark, so it should land as several small pull
  requests, one defect group each.
- Changing what is stored needs a migration for `spend` and `history`. A wrong
  migration loses totals; the test must load a 0.4.0 store.
- Storing list dollars changes the meaning of existing `spend.days` values for
  anyone on a discount. Old values cannot be restated exactly; say so in the
  upgrade notes.

**Convention.** Follows all of them. Splitting `history` into two store keys
changes a stored layout, which `DEVELOPMENT.md` allows as long as reads stay
defensive.

---

### E2. Spend by project

**User story.** As someone who works in several repositories, I want to see what
each project cost this week, so that I know where the money goes and can tell a
client or a manager.

**Done looks like.**

- Each ledger row records the project folder the session was started in.
- `/spend report` and the HTML dashboard show the last seven days by project,
  beside the existing split by kind. Rows from before the change appear as
  "unknown".
- The weekly digest's costliest-tasks list names the project.
- `SECURITY_AND_PRIVACY.md` section 5 says the ledger now holds folder paths.
- Tests: a row carries the folder; the digest groups by it; old rows still load.

**Files.** `types/index.d.ts` (`LedgerRow.project`, `Digest.byProject`),
`hooks/register.tsx` (`finishTask`, report view), `hooks/history.ts`
(`digestOf`), `hooks/dashboard.ts`, `hooks/register.test.tsx`, plus
`UX_SPEC.md`, `ARCHITECTURE.md` and `docs/USER_GUIDE.md`.

**Risk.**

- The session folder is documented under `$.session`, but the exact call was not
  confirmed. Check the engine's type file first; if it is absent, this cannot be
  done.
- Folder paths are personal data. Store the path, show only the last folder
  name, and escape it in the dashboard as prompt text already is.
- Worktrees and subfolders of one repository would count as separate projects.
  Use the same nearest-parent rule the profiles plan sets in step 5.

**Convention.** Follows them. This also delivers the "session's working folder"
input the profiles plan needs, so do it before that plan's step 5. A per-project
budget is a natural follow-up and is left out here on purpose.

---

### E3. Cache report: hit rate and dollars saved

**User story.** As someone on long chats, I want to see how much of my input was
served from the prompt cache and what that saved or cost me, so that I know
whether `/compact`, a fresh chat, or fewer long pauses would help.

**Done looks like.**

- For each task the ledger records cache-read tokens, cache-write tokens and
  uncached input tokens, for the main chat and for subagents.
- `/spend report` and the dashboard gain a "Prompt cache" section for the last
  seven days: share of input read from cache, dollars saved against the uncached
  price, and dollars spent re-writing a lapsed cache.
- The two existing notes (re-reading a long chat, cache had lapsed) keep their
  once-a-day rule and take their figures from the same numbers.
- All figures are marked as estimates and follow the cost basis, with ≈ on a
  subscription.
- Tests work the saving out by hand from a fixed usage record.

**Files.** `types/index.d.ts` (`Active`, `LedgerRow`, a `CacheStats` type on
`Report`), `hooks/register.tsx` (`turn.step`, report view), `hooks/history.ts`
(a `cacheOf` helper beside `digestOf`), `hooks/pricing.ts`,
`hooks/dashboard.ts`, `hooks/register.test.tsx`, plus `UX_SPEC.md` and
`docs/USER_GUIDE.md`.

**Risk.**

- The saving depends on `pricing.ts`, not on the session's cost figure. A wrong
  or stale price row gives a wrong saving. E6 reduces this; without E6, show the
  hit share always and the dollars only for models the table knows.
- Cache-read price is not one ratio for every model, and 5-minute and 1-hour
  writes cost differently. The per-request usage seen in `turn.step` may not
  split the two; the transcript does. Confirm before promising the write figure.
- `/usage` already prints a cache hit share. The value here is the dollar figure
  and the week view, so the section must not merely repeat `/usage`.

**Convention.** Follows ADR-001: live cost stays the session figure, and
`pricing.ts` keeps to its "narrower jobs". This widens the second of those jobs
(the cache share of a request) and `ARCHITECTURE.md` section 8 should say so.

---

### E4. Plan-limit warnings for subscription users

**User story.** As someone on a subscription, dollars are not what stops me; the
5-hour and weekly limits are. I want a warning before I run into one, so that I
can pick a smaller model or wait.

**Done looks like.**

- On a subscription basis, one toast when a plan window passes 80%, once per
  window, the same rule as the budget notice.
- The band's budget row shows the fullest plan window when no costly task is
  running and that window is at 80% or more.
- The home pane's "Plan limits used" line also says when the window resets, if
  the engine reports it.
- No pause-and-ask on plan limits: Cost Guard cannot raise them, so a question
  would have no useful answer.
- Tests: the toast fires once at 80%; nothing shows on a list-price basis.

**Files.** `hooks/config.ts` (`planLine`, a `planOf` helper),
`hooks/register.tsx` (`warn`, the band), `types/index.d.ts` (`Gate.warned` gains
plan keys), `hooks/register.test.tsx`, plus `UX_SPEC.md` and
`docs/USER_GUIDE.md`.

**Risk.**

- The shape of `$.session.usage().rateLimits` is used by the code today but was
  not found in the public pages. Run one live subscription session and record
  what it returns before building on it.
- Usage in another session or on another device moves the window without a
  request here. A timer (`$.clock.every`) could refresh it, but a timer is a new
  mechanism in this mod; start with a check after each request.
- Burn-rate forecasts, which other monitors offer, need a history of window
  readings. Left out of the first cut.

**Convention.** Follows them: quiet by default, once per window, theme colours,
no new setting (it rides on `tips`).

---

### E5. Data export: JSON and CSV

**User story.** As someone who keeps their own spreadsheet or dashboard, I want
my task and daily figures in a file other tools can read, so that I am not
limited to the HTML page.

**Done looks like.**

- `/spend export json` and `/spend export csv` write `export.json` or
  `tasks.csv` and `days.csv` to `~/.claude/cost-guard/` and reply with the path.
  `/spend export` alone still writes and opens the HTML dashboard.
- The JSON carries a `schema` number, the cost basis, daily totals and task
  rows. The ledger's row format is written down in `ARCHITECTURE.md` as a
  supported interface.
- CSV fields are quoted so that a prompt containing commas, quotes or a leading
  `=` cannot break the file or run as a spreadsheet formula.
- No network use. Tests cover the quoting and the schema number.

**Files.** `hooks/dashboard.ts` (or a new `hooks/export.ts` in the manner of
`dashboard.ts`), `hooks/register.tsx` (`command.run`, `HELP`),
`hooks/register.test.tsx`, `ARCHITECTURE.md`, `SECURITY_AND_PRIVACY.md` section
5, `docs/USER_GUIDE.md`.

**Risk.**

- Once documented, the ledger format is a promise. Add the `schema` number
  before anyone depends on it.
- Exports hold prompt openings, like the ledger. The privacy document and the
  command's reply must say so.
- Formula injection in CSV is the one new security concern; it gets a row in the
  threat table and a test.

**Convention.** Follows them. Bring the unwrapped file write in the present
export under the fail-open rule at the same time (architecture notes, 4.3).

---

### E6. Price table you can correct

**User story.** As someone with negotiated rates, or using a model newer than
this release, I want Cost Guard to tell me when it is guessing a price and let
me correct it, so that estimates from past chats and cache figures are not
silently wrong.

**Done looks like.**

- An optional `~/.claude/cost-guard/prices.json` overrides or adds rows. A bad
  file is ignored with one notice; it never blocks a request.
- `pricing.ts` records the date its table was last reviewed. The report says
  when a model in the last 30 days was priced by the fallback, and names it.
- The model price ratios now written in three places (`PRICE_VS_SONNET`,
  `TIER_FACTOR`, the digest's savings) are derived from the one table.
- The long-context price step that `RELEASE_NOTES.md` lists as not modelled is
  either modelled or still listed.
- Tests: an override changes a transcript's cost; an unknown model is reported;
  the derived ratios equal today's constants for today's table.

**Files.** `hooks/pricing.ts`, `hooks/history.ts`, `hooks/register.tsx`,
`hooks/register.test.tsx`, `ARCHITECTURE.md` section 8, `RELEASE_NOTES.md`,
`docs/USER_GUIDE.md`.

**Risk.**

- A person's override can make figures worse. Show "prices: customised" in the
  report's source line.
- Deriving ratios from prices can shift the Sonnet offer's figures slightly. The
  test above pins today's behaviour.
- Overlaps with the profiles plan's step 2 (`hooks/guidance.ts`). Do them
  together, or do this first and let `guidance.ts` read from it.

**Convention.** One departure. Other tools fetch a shared price list from the
network; this plan does not, because ADR-001 rules out network requests and a
tool that guards spending should not depend on a file it does not control. A
local override file is new: settings otherwise live in the plugin store. It is
better here because a price table is a list a person will want to paste and edit
whole, which `/spend set` cannot do, and `pricing.ts` already tells people to
"edit this table", which an update overwrites.

---

### E7. Manifest, directory and CI hygiene

**User story.** As someone installing Cost Guard, I want it to say which Claude
Code version it needs and to be findable; as the maintainer, I want CI to fail
for my changes, not for a new CLI release.

**Done looks like.**

- `plugin.json` gains `engines`, `displayName`, `homepage`, `repository` and
  `keywords`. `marketplace.json` gains `category` and `tags`.
- An icon is added, which clears the one warning `claude plugin validate` prints
  today.
- CI pins the Claude Code CLI version and Dependabot proposes bumps, as it does
  for Prettier. `validate --strict` runs in CI if it passes.
- `claude plugin details cost-guard` is run once and the mod's own always-on
  token cost is recorded in `RELEASE_NOTES.md`.
- A decision, written down, on whether to submit to the official directory.

**Files.** `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, an
icon file, `.github/workflows/ci.yml`, `.github/workflows/release.yml`,
`package.json`, `CONTRIBUTING.md`, `docs/DEVELOPMENT.md`.

**Risk.**

- An `engines` range set too high locks out people on older versions; set it to
  the oldest version the tests pass on.
- Pinning the CLI means CI can pass on a version users no longer run. The weekly
  bump keeps the gap short.
- Directory submission has its own review for hooks modules that `validate` does
  not cover. Its outcome is unknown.

**Convention.** One departure. `CONTRIBUTING.md` says the CLI "is installed
fresh on each run and is not pinned". Pinning is better for the reason that
document already gives for Prettier: a tool that drifts between runs turns an
unrelated pull request red. Adding the CLI as a development dependency is a new
dependency for tooling only; the mod still has none.

---

### E8. Alerts outside the terminal (opt-in webhook)

**User story.** As someone who starts a long task and walks away, I want a
message on my phone or in chat when a budget is reached and the task is waiting
for my answer, so that it does not sit paused for an hour.

**Done looks like.**

- Off by default. Turned on by giving one webhook address, stored as a
  `sensitive` plugin setting, never in the ledger or the plugin store.
- One message when a pause question opens and one at 80% of a daily or longer
  budget. The message holds amounts and the budget's name. No prompt text.
- A failed or slow send never delays or blocks a request.
- A new ADR supersedes the "no network requests" line of ADR-001 for this one
  case. `SECURITY_AND_PRIVACY.md` gains the new boundary; the manifest declares
  the host under `network.hosts`.
- Tests: nothing is sent when unset; the body holds no prompt text; a failed
  send is swallowed.

**Files.** `.claude-plugin/plugin.json`, `hooks/register.tsx`, a new
`hooks/notify.ts`, `hooks/register.test.tsx`, `docs/adr/ADR-005…`,
`SECURITY_AND_PRIVACY.md`, `PRD.md` (principle 5, "Local"), `README.md`,
`docs/USER_GUIDE.md`.

**Risk.**

- It ends the claim "no network access of its own", which the README, PRD,
  security document and ADR-001 all make. That claim is a reason to trust the
  mod.
- A webhook address is a secret; a leaked one lets others post to the channel.
- The engine may already notify when a question is waiting. If it does, this is
  not needed. Check first.

**Convention.** Departs from ADR-001 decision 3 and PRD principle 5. It is only
better for people who leave tasks unattended, which is why it is last, opt-in,
and needs its own ADR. A desktop notification through the system's own notifier
would avoid the network and should be tried before this.

## 4. Considered and not recommended

- **OpenTelemetry export from Cost Guard.** Claude Code already exports
  `claude_code.cost.usage` and `claude_code.token.usage` when the user turns
  telemetry on. A second exporter would duplicate it and need the network. A
  short section in the user guide on turning the engine's telemetry on is
  enough.
- **Recomputing live cost from tokens.** Every other tool does this. ADR-001
  chose the session's own figure, which already prices cache use, subagents and
  the mod's own calls. Keep it.
- **A skill, a subagent or an MCP server.** Each adds context to every session
  or a process to run. `claude plugin details` (E7) will show what the mod costs
  today; the aim is to keep that near zero.
- **Budgets as install-time `userConfig`.** Two places for one setting, and the
  profiles plan needs to know which settings were set by hand.
- **Cost by tool.** The `tool.call` event exists, but no documented field prices
  a tool call. Attribution would be a guess presented as a figure.
- **Team roll-ups and the provider's usage API.** Out of scope in `PRD.md`
  section 8, and it needs an admin key and the network.

## 5. Open questions before work starts

1. Does `$.session` give the working folder, and in what form? (E2)
2. What does `$.session.usage().rateLimits` return in a live subscription
   session, and does it include a reset time? (E4)
3. Does `turn.step`'s usage split 5-minute from 1-hour cache writes? (E3)
4. Does the engine emit `turn.complete` for an aborted turn? (E1, defect #10)
5. Does the engine already notify when a question is waiting? (E8)
6. Is submission to the official directory wanted? (E7)

Questions 1 to 4 can be answered in one sitting from the engine's type file and
one live session, alongside the profiles plan's step 1.
