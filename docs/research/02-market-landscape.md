# Market landscape: cost control for AI coding agents

- Date: 2026-12-30
- Builds on: [`01-codebase-audit.md`](01-codebase-audit.md) (Cost Guard 0.8.1)
- Method: three web-research passes run side by side (competitors, ecosystem and
  trends, whitespace), then one synthesis. Nothing was installed or run. The
  project's name, repository and owner were kept out of every search.

## How to read this

Every claim carries a link and one of three marks:

- **[V]** read on the linked page, issue or file.
- **[S]** seen only in a search excerpt or a third-party summary; the page
  itself was not opened.
- **[I]** an inference from what was read. "Not found" means absent from the
  pages read, not proof that a thing does not exist.

Limits that apply to the whole document:

- **Reddit could not be reached** by any pass. Complaints come from GitHub
  issues and a small number of Hacker News threads. Two widely repeated stories
  (a $6,000 overnight loop, 821 agents) rest on Reddit posts nobody here opened.
- Most vendor pages are undated live documentation, fetched 2026-12-30. Long
  pages were sometimes cut off, and the vendor's changelog was read only from
  about 2026-12-14 on.
- GitHub issues are users' own accounts. None of the causes they give was
  verified.
- Six sources that the conclusions lean on were fetched a second time during
  synthesis and matched what the passes reported: the CodeBurn guard page, the
  mods reference (limits), the workflows page, issue #101248, the
  `--max-budget-usd` entry of the CLI reference, and the redirect from Cursor's
  hooks page. They are marked **[V, re-checked]**.

## 1. What the three passes add up to

1. **Showing cost is no longer distinctive.** Claude Code now shows session
   cost, plan windows, prompt-cache state and a usage breakdown with
   recommendations by itself ([costs](https://code.claude.com/docs/en/costs)
   [V], [status line](https://code.claude.com/docs/en/statusline) [V]), and
   popular free viewers cover the rest (section 2).
2. **Estimating before a task and pausing to ask is still open at scale.** No
   pass found a native per-task budget that pauses an interactive session. The
   built-in cap is for print mode only
   ([CLI reference](https://code.claude.com/docs/en/cli-reference) [V,
   re-checked]), and a user request for exactly "estimate before a task, plus a
   per-task budget that pauses" was closed by a bot for inactivity
   ([#101248](https://github.com/anthropics/claude-code/issues/101248) [V,
   re-checked]). None of the five main alternatives does both.
3. **A plain spend cap is not whitespace.** At least eight small hook-based cap
   tools appeared within weeks of the mods platform opening (section 2.3). They
   have almost no adoption, but they show how low the bar is. The one widely
   adopted tool with a cap, CodeBurn, stops a whole session at a fixed amount.
4. **The pain with the strongest evidence is spend nobody decided on:** turns
   that start themselves (loops, auto-continue, scheduled work) and fan-out far
   beyond what the person approved (section 4). Native warnings for both are
   advisory.
5. **For subscribers the scarce thing is the plan window, not dollars.** The
   largest complaint threads by far are about limits draining faster than
   expected (section 4, C3). The vendor itself says the dollar figure "isn't
   your bill" for subscribers ([costs](https://code.claude.com/docs/en/costs)
   [V]).
6. **Several findings bear directly on gaps in the audit.** They are listed in
   section 5.

## 2. Competitors

### 2.1 The five main alternatives

Chosen to span what a developer would actually reach for, not five similar
tools. Stars and releases are from GitHub on 2026-12-30 [V].

| #   | Tool                                                         | Kind                                                                 | Adoption and upkeep                                                                                                           | Price                                                                                                                                               |
| --- | ------------------------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Claude Code built-ins, with the vendor's console and gateway | What the user already has; commercial                                | [v2.1.358, 2026-12-24](https://github.com/anthropics/claude-code/releases); 161,037 stars                                     | Pro $20 a month ($17 billed yearly), Max $100, Team seats $25 or $125, Enterprise $20 a seat plus usage ([pricing](https://claude.com/pricing)) [V] |
| 2   | [ccusage](https://github.com/ccusage/ccusage)                | Local reports from transcript files; MIT                             | 20,111 stars; [v20.1.7, 2026-12-29](https://github.com/ccusage/ccusage/releases)                                              | Free ([guide](https://ccusage.com/guide/)) [V]                                                                                                      |
| 3   | [CodeBurn](https://github.com/getagentseal/codeburn)         | Local analytics, advice and hook-based caps; MIT                     | 12,225 stars; repository created 2026-04-13; [desktop v0.10.1, 2026-12-27](https://github.com/getagentseal/codeburn/releases) | No price or paid tier found [I]                                                                                                                     |
| 4   | [CodexBar](https://github.com/steipete/CodexBar)             | Menu bar watcher of plan limits across providers; MIT                | 23,993 stars; [v0.88.3, 2026-12-24](https://github.com/steipete/CodexBar/releases)                                            | Free [I: no paid tier seen]                                                                                                                         |
| 5   | [LiteLLM](https://github.com/BerriAI/litellm) proxy          | Self-hosted gateway with enforced budgets; MIT outside `enterprise/` | 66,445 stars; [v1.116.0, 2026-12-29](https://github.com/BerriAI/litellm/releases)                                             | Open source $0; Enterprise price not published ([pricing](https://www.litellm.ai/pricing)) [V]                                                      |

**1. Claude Code built-ins.**

- `/usage` gives session cost at list price, a cache line, plan bars,
  attribution to subagents, skills, plugins and MCP servers, and
  recommendations, some of which one key applies
  ([costs](https://code.claude.com/docs/en/costs)) [V].
- An estimate before spending exists only when resuming a saved conversation:
  the dialog estimates what share of the 5-hour limit it would use
  ([sessions](https://code.claude.com/docs/en/sessions)) [V].
- A hard cap exists for print mode only. `--max-budget-usd` stops a `claude -p`
  run on a client-side estimate, counts subagents, and "spend can pass the cap"
  ([CLI reference](https://code.claude.com/docs/en/cli-reference)) [V,
  re-checked].
- Subagents can be forced onto one model, and their number is capped by a
  setting whose default is 64
  ([subagents](https://code.claude.com/docs/en/sub-agents)) [V].
- A change of model asks for confirmation while the cache is warm, and the VS
  Code extension shows a cache countdown
  ([prompt caching](https://code.claude.com/docs/en/prompt-caching)) [V].
- Organisations get daily, weekly and monthly caps per user through a
  self-hosted gateway
  ([gateway spend limits](https://code.claude.com/docs/en/claude-apps-gateway-spend-limits))
  [V].

**2. ccusage.** Daily, weekly, monthly and session reports by project and model,
a 5-hour block report with burn rate and a projection, and a status line
([README](https://github.com/ccusage/ccusage#readme),
[blocks](https://ccusage.com/guide/blocks-reports)) [V]. It reports only: no
budget, alert or block was found in the guide [I]. Releases send a daily ping
that can be turned off (README) [V].

**3. CodeBurn.** The closest overlap among tools with real adoption [I].

- Cost by tool, model, project, git branch, kind of work, session and turn;
  `optimize` lists waste and can apply reversible fixes
  ([README](https://github.com/getagentseal/codeburn#readme)) [V; the breadth
  figures are the maker's].
- Its guard is opt-in hooks: a one-time warning when a **session** passes $5, a
  stop at $15, loop and retry detection, and "Hooks fail open: a broken guard
  never blocks a session". A stop is lifted by running `codeburn guard allow`
  ([guard](https://github.com/getagentseal/codeburn/blob/main/docs/guard.md))
  [V, re-checked].
- No estimate before a task, no question with choices, and no control of
  subagent model or number were found [I].
- It shows live 5-hour and weekly plan quota
  ([plans](https://github.com/getagentseal/codeburn/blob/main/docs/plans-and-quota.md))
  [V], and fetches prices, exchange rates, updates and quota over the network
  ([privacy](https://codeburn.app/docs/privacy)) [V].

**4. CodexBar.** Session, weekly and monthly windows with reset countdowns for
many providers, local cost scans, optional quota notifications
([README](https://github.com/steipete/CodexBar#readme)) [V]. It watches only:
nothing blocks or pauses [I]. It reaches providers with OAuth, API keys, browser
cookies or CLI sessions, and may need Keychain or Full Disk Access (README) [V].

**5. LiteLLM proxy.** Dollar budgets by key, user, team and tag with reset
periods; a request over budget is refused before the provider is called
([budgets](https://docs.litellm.ai/docs/proxy/budgets)) [V]. It needs a proxy
and a database, and every prompt passes through it (same page) [V].
Organisation, project and per-model budgets are in the Enterprise edition (same
page) [V].

### 2.2 Compared by capability

Rows are what Cost Guard does today. A cell rates the tool for one developer;
"no" means not found in the linked source.

| Capability                             | Claude Code built-in                                                                                                    | ccusage                                                               | CodeBurn                                                                                                           | CodexBar                 | LiteLLM                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------ | -------------------------------------------------------------------------- |
| Estimate before a task                 | partial: [resume dialog only](https://code.claude.com/docs/en/sessions)                                                 | partial: [block projection](https://ccusage.com/guide/blocks-reports) | no [I]                                                                                                             | no [I]                   | no: [an internal reservation](https://docs.litellm.ai/docs/proxy/budgets)  |
| Actual cost per task                   | partial: [telemetry join on `prompt.id`](https://code.claude.com/docs/en/monitoring-usage)                              | no: session is the finest                                             | yes: [turn drill-down](https://github.com/getagentseal/codeburn#readme)                                            | no [I]                   | partial: per request [I]                                                   |
| Pause in place and ask at a task limit | no: [open request](https://github.com/anthropics/claude-code/issues/95964)                                              | no [I]                                                                | partial: [stops the session](https://github.com/getagentseal/codeburn/blob/main/docs/guard.md)                     | no [I]                   | partial: [refuses the request](https://docs.litellm.ai/docs/proxy/budgets) |
| Daily, weekly, monthly budgets         | partial: [monthly credit limit](https://code.claude.com/docs/en/costs); all three only through the organisation gateway | no [I]                                                                | partial: [pace against the plan price](https://github.com/getagentseal/codeburn/blob/main/docs/plans-and-quota.md) | no [I]                   | yes: [reset periods](https://docs.litellm.ai/docs/proxy/budgets)           |
| Budgets per project                    | partial: [API workspace limits](https://platform.claude.com/docs/en/api/rate-limits)                                    | no: reports only                                                      | no [I]                                                                                                             | no [I]                   | partial: Enterprise, or a key per project [I]                              |
| 5-hour and weekly plan windows         | yes: [`rate_limits`](https://code.claude.com/docs/en/statusline)                                                        | partial: inferred blocks                                              | yes: live quota                                                                                                    | yes                      | no [I]                                                                     |
| Cap subagent model and number          | yes: [settings](https://code.claude.com/docs/en/sub-agents)                                                             | no [I]                                                                | no [I]                                                                                                             | no [I]                   | no [I]                                                                     |
| Warn before a lapsed cache costs more  | partial: [state, VS Code countdown, resume dialog](https://code.claude.com/docs/en/prompt-caching)                      | no [I]                                                                | no [I]                                                                                                             | no [I]                   | no [I]                                                                     |
| Suggest cheaper ways to work           | yes: [recommendations](https://code.claude.com/docs/en/costs)                                                           | no [I]                                                                | yes: `optimize`                                                                                                    | no [I]                   | no [I]                                                                     |
| Standing rules and profiles            | partial: saved settings; no profiles found [I]                                                                          | no [I]                                                                | partial: applies config fixes                                                                                      | no [I]                   | no [I]                                                                     |
| Report, dashboard, CSV and JSON        | partial: console and Team CSV                                                                                           | partial: reports and JSON                                             | yes                                                                                                                | yes                      | partial: admin UI                                                          |
| No network use of its own              | no                                                                                                                      | partial: [daily ping](https://github.com/ccusage/ccusage#readme)      | partial: [price, quota and update fetches](https://codeburn.app/docs/privacy)                                      | partial: calls providers | no: proxy and database                                                     |

Read across, two rows have no "yes" anywhere: the estimate before a task and the
pause that asks. Two rows are now matched natively: plan windows and subagent
caps, though the native subagent settings are fixed values, not a choice made
per kind of subagent [I].

### 2.3 Small hook-based cap tools

None of these was installed. They matter as a sign of how easily a cap can be
built on the mods platform, not for their adoption.

| Tool                                                                                                                                            | What it claims                                                                                         | Signal      |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------- |
| [onbudget](https://github.com/sebastiandrazsky/onbudget)                                                                                        | Per-task dollar or plan-window budget, checked before each request; caps effort; no network [V]        | 0 stars     |
| [spend-leash](https://github.com/codersanjay3/spend-leash)                                                                                      | Per-task dollar or 5-hour share limit, loop breaker, hand-off file, built-in prices with overrides [V] | 1 star      |
| [BudgetClaw](https://github.com/RoninForge/budgetclaw)                                                                                          | Hard caps by project and branch [V]                                                                    | 8 stars     |
| [burnstop](https://github.com/phuryn/burnstop)                                                                                                  | Halts runaway goals and loops [S]                                                                      | Not checked |
| [indahl-spend-cap](https://github.com/indahl-ai/indahl-spend-cap)                                                                               | Session or task cap [S]                                                                                | Not checked |
| [subagent-budget](https://github.com/hahahahahahahahah6/subagent-budget), [spendguard](https://github.com/levelupprintsolutions-eng/spendguard) | Budgets on subagent fan-out [S]                                                                        | Not checked |
| [budget-fence](https://www.claudepluginhub.com/plugins/ishuagrawal-budget-fence-plugins-budget-fence)                                           | Time, token or session budgets [S]                                                                     | Not checked |

None of the three whose README was read mentions an estimate learned from the
person's own history [I, a small sample].

### 2.4 Complaints

**By tool:**

| Tool        | Complaint                                                                                               | Evidence                                                                                                                                                                                                                                                                                                                                                        | How common                           |
| ----------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Claude Code | Plan limits drain faster with an unchanged way of working                                               | [#105621](https://github.com/anthropics/claude-code/issues/105621) (2026-10-28, 29 comments), [#105125](https://github.com/anthropics/claude-code/issues/105125), [#111886](https://github.com/anthropics/claude-code/issues/111886) [V]                                                                                                                        | A recurring theme                    |
| Claude Code | "I do find the essentially opaque 'dynamic token usage' of the subscription models really frustrating." | [Hacker News, 2026-12-30](https://news.ycombinator.com/item?id=51123785) [V]                                                                                                                                                                                                                                                                                    | Same theme                           |
| Claude Code | Wants an estimate before a task and a budget that pauses; account limits "stop _everything_"            | [#101248](https://github.com/anthropics/claude-code/issues/101248) [V, re-checked]; also [#95964](https://github.com/anthropics/claude-code/issues/95964), [#65409](https://github.com/anthropics/claude-code/issues/65409), [#55779](https://github.com/anthropics/claude-code/issues/55779), [#68703](https://github.com/anthropics/claude-code/issues/68703) | Several requests, few reactions each |
| Claude Code | "a $1 cap stops at $1.38"                                                                               | [#100111](https://github.com/anthropics/claude-code/issues/100111) (2026-10-07) [V]                                                                                                                                                                                                                                                                             | One report; the docs admit overshoot |
| ccusage     | Totals undercount, or do not agree between reports                                                      | [#866](https://github.com/ccusage/ccusage/issues/866), [#1638](https://github.com/ccusage/ccusage/issues/1638), [#1797](https://github.com/ccusage/ccusage/issues/1797) [V]                                                                                                                                                                                     | A recurring theme                    |
| ccusage     | Subagent tokens not counted                                                                             | [#313](https://github.com/ccusage/ccusage/issues/313) (23 comments), [#806](https://github.com/ccusage/ccusage/issues/806) [V]                                                                                                                                                                                                                                  | Recurring, older, closed             |
| ccusage     | A new model shown as $0.00                                                                              | [#1441](https://github.com/ccusage/ccusage/issues/1441) (2026-07-13) [V]                                                                                                                                                                                                                                                                                        | Returns with each new model          |
| CodeBurn    | Out of memory; the session cache grew to 10 GB                                                          | [#2195](https://github.com/getagentseal/codeburn/issues/2195) (2026-12-29) [V]                                                                                                                                                                                                                                                                                  | One detailed report                  |
| CodeBurn    | Double counting across sources                                                                          | [#2198](https://github.com/getagentseal/codeburn/issues/2198), [#1968](https://github.com/getagentseal/codeburn/issues/1968), [#894](https://github.com/getagentseal/codeburn/issues/894) [V]                                                                                                                                                                   | Recurring                            |
| CodexBar    | Repeated Keychain prompts despite "Always Allow"                                                        | [#340](https://github.com/steipete/CodexBar/issues/340) (37 reactions), [#2115](https://github.com/steipete/CodexBar/issues/2115) [V]                                                                                                                                                                                                                           | Widespread                           |
| CodexBar    | Lag and freezes                                                                                         | [#1321](https://github.com/steipete/CodexBar/issues/1321) (34 reactions) [V]                                                                                                                                                                                                                                                                                    | Recurring                            |
| LiteLLM     | False "budget exceeded" on Claude Code traffic: $111.29 enforced against about $55.74 recorded          | [#40050](https://github.com/BerriAI/litellm/issues/40050) (2026-09-06), [#62568](https://github.com/BerriAI/litellm/issues/62568) [V]                                                                                                                                                                                                                           | A recurring class                    |
| LiteLLM     | Budgets bypassed under load or when Redis is down                                                       | [#34732](https://github.com/BerriAI/litellm/issues/34732), [#62379](https://github.com/BerriAI/litellm/issues/62379) [V]                                                                                                                                                                                                                                        | Recurring                            |
| LiteLLM     | "production deployment involves compute + database + secret manager"                                    | [Hacker News, 2026-07-20](https://news.ycombinator.com/item?id=48974911) [V]                                                                                                                                                                                                                                                                                    | Several people                       |
| LiteLLM     | A compromised release carrying a credential stealer (2026-10-21); five advisories in December           | [incident #47826](https://github.com/BerriAI/litellm/issues/47826) [V, title]; [The Hacker News, 2026-12-18](https://thehackernews.com/2026/12/critical-litellm-proxy-flaws-enable.html) [V]                                                                                                                                                                    | Major incidents                      |

**Across tools:**

1. **The numbers cannot be trusted or do not agree** (ccusage #866 and #1638,
   CodeBurn #2198, LiteLLM #40050).
2. **Price and model tables lag behind new models** (ccusage #1441,
   [Usage-Monitor #241](https://github.com/Maciek-roboblog/Claude-Code-Usage-Monitor/issues/241)).
3. **Subscription limits are opaque and change under the user** (Claude Code
   #105621, the Hacker News quote above).
4. **Caps overshoot, are bypassed, or block wrongly** (Claude Code #100111,
   LiteLLM #62379 and #62568).
5. **The monitoring tool brings its own friction or risk** (CodexBar's Keychain
   prompts, CodeBurn's memory use, LiteLLM's compromised release). This is a
   looser grouping than the other four [I].

### 2.5 Looked at and left out of the five

| Tool                                                                                                                                                                                     | Why left out                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [Claude-Code-Usage-Monitor](https://github.com/Maciek-roboblog/Claude-Code-Usage-Monitor)                                                                                                | 8,839 stars; live forecasting and warnings. The nearest miss; overlaps ccusage and CodexBar [V]                         |
| [tokscale](https://github.com/junhoyeo/tokscale), [claude-usage](https://github.com/phuryn/claude-usage), [Claude-Usage-Tracker](https://github.com/hamed-elfayome/Claude-Usage-Tracker) | Same kinds as ccusage and CodexBar [V]                                                                                  |
| [ccstatusline](https://github.com/sirmalloc/ccstatusline)                                                                                                                                | 13,850 stars; a display layer, not spend control [V]                                                                    |
| [GitHub Copilot CLI](https://github.com/github/copilot-cli/blob/main/changelog.md)                                                                                                       | A rival agent and a benchmark: session credit limits, and a command that suggests a limit [V changelog]                 |
| Codex CLI, Cursor                                                                                                                                                                        | Rival agents with their own billing controls; primary pages could not be fetched                                        |
| Portkey, Helicone, OpenRouter                                                                                                                                                            | Gateways in the same class as LiteLLM; official pages not checked [S]. Helicone's last GitHub release is 2025-08-21 [V] |
| [Langfuse](https://langfuse.com/pricing)                                                                                                                                                 | Observability, not enforcement. Free tier, then $29, $199 and $2,499 a month [V]                                        |
| [CloudZero](https://www.cloudzero.com/press-releases/20260303/)                                                                                                                          | FinOps for organisations, with a Claude Code plugin [S]                                                                 |

## 3. Ecosystem and trends

### 3.1 What the vendor now provides

| Area             | What exists                                                                                                                                                                                                            | Source                                                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status line data | `cost.total_cost_usd`, `effort.level`, the 5-hour and 7-day `rate_limits` with reset times, and `prompt_cache` with `expires_at` and the cause of a miss. Limits appear only for subscribers and after the first reply | [status line](https://code.claude.com/docs/en/statusline) [V]                                                                                                               |
| Headless budgets | `--max-budget-usd` and `--max-turns`, print mode only. The SDK's figure is a client-side estimate the docs say not to bill from                                                                                        | [CLI](https://code.claude.com/docs/en/cli-reference) [V, re-checked], [SDK cost tracking](https://code.claude.com/docs/en/agent-sdk/cost-tracking) [V]                      |
| Hosted agents    | A beta session budget: a hard dollar cap that pauses the session and resumes when raised. The nearest vendor analogue to pause-and-ask, for hosted agents only                                                         | [session budgets](https://platform.claude.com/docs/en/managed-agents/budgets) [V]                                                                                           |
| API task budgets | Beta, counted in tokens, advisory, and "not available in Claude Code"                                                                                                                                                  | [task budgets](https://platform.claude.com/docs/en/build-with-claude/task-budgets) [V]                                                                                      |
| Organisations    | Gateway caps per user or group with warnings at 75% and 95%; admin usage and cost APIs that individual accounts and the Team plan cannot use                                                                           | [gateway](https://code.claude.com/docs/en/claude-apps-gateway-spend-limits) [V], [usage and cost API](https://platform.claude.com/docs/en/manage-claude/usage-cost-api) [V] |
| After a limit    | Claude Code can wait and carry on by itself when a plan limit resets                                                                                                                                                   | [costs](https://code.claude.com/docs/en/costs) [V]                                                                                                                          |

### 3.2 Subscriptions and billing are now a mix

- Plans are Pro ($20), Max ($100, five times Pro) and Ultra ($200, ten times Pro
  weekly, and no 5-hour limit for verified accounts). Fable on Pro is paid from
  usage credits; on Max and Ultra it is included up to half the weekly limit
  ([pricing](https://claude.com/pricing)) [V].
- From 2026-12-21 to 2027-01-03 usage counts half against plan limits
  ([promotion](https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion))
  [V].
- In print mode and the SDK, Fable requests are billed to usage credits without
  asking ([model config](https://code.claude.com/docs/en/model-config)) [V].
- Rivals have moved the same way: Copilot to token-based credits with budgets
  ([changelog, 2026-06-01](https://blog.github.com/changelog/2026-06-01-updates-to-github-copilot-billing-and-plans/))
  [V], and ChatGPT with Codex to one allowance with 5-hour and weekly limits
  ([help article](https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits))
  [V].

One person can now move between a plan window and real dollars within a session.
Promotions and resets also distort any learned relation between dollars and the
share of a window [I].

### 3.3 The mods platform

- Announced 2026-10-01
  ([announcement](https://claude.com/resources/articles/claude-code-mods)) [V]
  and on by default from v2.1.287
  ([overview](https://code.claude.com/docs/en/plugins/mods/overview)) [V]. It is
  three months old, and no promise of compatibility between versions was found
  [I].
- Mods are not sandboxed and can make network requests; `claude plugin validate`
  lists their hooks and calls (overview) [V]. "No network" is therefore a choice
  a mod states and a user can partly check, not something the platform enforces
  [I].
- Limits that matter to a cost tool
  ([reference](https://code.claude.com/docs/en/plugins/mods/reference)) [V,
  re-checked]:
  - `$.store` holds 4 MiB of JSON in total.
  - `$.fs.read` and `$.fs.write` take 4 MiB for one file.
  - "`$.fs.write` isn't atomic … Keep data that several sessions change in
    `$.store`."
  - A hook has 40 seconds of its own running time for one event, not counting
    time inside `next` or a mods API call; over that it is skipped.
  - `agent.spawn` fires "before most subagents start", not all, and again when a
    subagent is resumed.
- A hook that fails is skipped unless it has a `.catch`
  ([events](https://code.claude.com/docs/en/plugins/mods/events)) [V].
- In managed organisations, `allowManagedModsOnly` refuses every mod a user
  installs, and a built-in guard stops some of a user mod's hooks on Team and
  Enterprise logins
  ([admin](https://code.claude.com/docs/en/plugins/mods/admin)) [V].
- Rivals' hooks can block tools and subagent starts, but neither documents a
  blocking hook before a model request or any cost field
  ([Codex hooks](https://learn.chatgpt.com/docs/hooks) [V],
  [Cursor hooks](https://docs.grok.com/build/agents-window/hooks) [V]). A
  pause-before-spend design would carry over only in part [I]. Cursor's hooks
  page now redirects to `docs.grok.com` [V, re-checked]; the reported change of
  product name behind that was seen only in a secondary source [S].

### 3.4 Pricing mechanics a cost tool has to model

- **Prices**
  ([pricing](https://platform.claude.com/docs/en/about-claude/pricing)) [V]. The
  table in `hooks/pricing.ts` (dated 2026-12-28) agrees with the vendor's page
  as fetched on 2026-12-30 for every model family it lists, including the Haiku
  5.5 tier above 100,000 tokens and the cache-write multipliers of 1.25 and 2.
  This was compared by hand during synthesis.
- **Not in the lines of that table that were read:** fast mode ($16/$80 on Fable
  5.2, $8/$40 on Opus 5.6), batch at half price, and inference kept in one
  region at 1.1 times (same page) [V].
- **Cache lifetime now depends on how the session is billed**
  ([prompt caching](https://code.claude.com/docs/en/prompt-caching)) [V]: one
  hour for the main chat on a subscription within plan limits; five minutes on
  usage credits, API keys and cloud providers; five minutes for subagents and
  workflows by default; and configurable.
- **A change of effort no longer drops the cache** on the newest models, while a
  change of model or of fast mode still does (same page) [V]. Advice to lower
  effort is cheaper to follow than advice to switch model.
- **Defaults are cheaper.** The newest models default to `medium` effort
  ([model config](https://code.claude.com/docs/en/model-config)) [V], which
  shrinks what "lower your effort" can save [I].
- **The advisor is being switched off** from 2027-01-05
  ([advisor](https://code.claude.com/docs/en/advisor)) [V].

### 3.5 Fan-out and unattended work

- A workflow can make 1,000 agent calls, 16 at a time by default. The
  `Large workflow` warning (more than 25 agents, or 1.5 million projected
  tokens) "is advisory: it doesn't pause or limit the run", and it does not
  appear with ultracode on
  ([workflows](https://code.claude.com/docs/en/workflows)) [V, re-checked].
- The default limit on subagents running at once rose from 20 to 64 in v2.1.349
  ([changelog, 2026-12-16](https://code.claude.com/docs/en/changelog)) [V].
- Agent teams use about seven times the tokens in plan mode
  ([costs](https://code.claude.com/docs/en/costs)) [V].
- Loops, goal check-ins, messages between sessions and check-ins on background
  commands can each send the whole context while the person is away (same page)
  [V].
- Scheduled cloud tasks draw on the subscription and carry on into paid credits
  if those are on; no dollar cap per task was found
  ([routines](https://code.claude.com/docs/en/routines)) [V].

### 3.6 Standards: little that reaches one developer's machine

| Item                                    | State                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OpenTelemetry GenAI conventions         | Still in development; no cost attribute defined ([repository](https://github.com/open-telemetry/semantic-conventions-genai) [V]; status from a [secondary post](https://dev.to/shubhampalriwala/opentelemetry-genai-semantic-conventions-what-they-cover-their-status-in-2026-and-which-tools-4nhk) [S])                                   |
| Claude Code's telemetry export          | Shipping: cost and token metrics, and an event per request with `cost_usd`. Needs a collector ([monitoring](https://code.claude.com/docs/en/monitoring-usage)) [V]                                                                                                                                                                         |
| MCP                                     | The 2026-07-28 spec deprecates sampling; the roadmap has nothing on cost, metering or budgets ([spec post](https://blog.modelcontextprotocol.io/posts/2026-07-28/), [roadmap](https://modelcontextprotocol.io/development/roadmap)) [V]                                                                                                    |
| Agent Client Protocol                   | `usage_update`, with optional cumulative cost, became stable 2026-06-05 ([announcement](https://agentclientprotocol.com/announcements/session-usage-stabilized)) [V]; adoption not checked                                                                                                                                                 |
| FOCUS 1.5                               | Ratified 2026-12-03 with model, token-direction and cache properties for AI billing; aimed at organisations ([announcement](https://www.finops.org/insights/introducing-focus-1-5/)) [V]                                                                                                                                                   |
| Agent payments (x402, AP2), A2A budgets | Announced or proposed; little real use found, and none tied to coding-agent tokens ([x402](https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications), [A2A #2121](https://github.com/a2aproject/A2A/issues/2121)) [S] |

Machine-readable price lists exist and are widely used: LiteLLM's price file
(MIT; errors in Claude cache prices have been reported, for example
[#38056](https://github.com/BerriAI/litellm/issues/38056) [S]),
[models.dev](https://github.com/anomalyco/models.dev) (MIT, maintained by pull
request [V]) and
[OpenRouter's models API](https://openrouter.ai/docs/guides/overview/models) (no
terms of reuse stated [V]). A design with no network cannot read them while
running, though they could be checked when a release is made [I].

### 3.7 The five shifts that matter most

1. **Native visibility is catching up.** Showing cost no longer sets a tool
   apart; estimating and pausing before spending still does.
2. **The mods platform, and the cap tools already on it.** It makes this product
   possible and lowers the bar for others, within real limits: a 4 MiB store,
   hooks that are skipped when they fail, and policy that can refuse user mods.
3. **Fan-out and unattended work.** Spend grows where nobody is watching, and
   the native warnings do not stop a run.
4. **Pricing is more complicated.** Several cache-read ratios, a cache lifetime
   that depends on billing, a length tier and fast mode all make a fixed table
   and simple cache reasoning go stale sooner.
5. **Subscription and metered billing are mixed.** People need to know which of
   the two a piece of work is spending.

## 4. Whitespace

### 4.1 Ranked candidates

Scores are the researcher's judgement: high 3, medium 2, low 1, multiplied.
"Unserved" high means least served today.

| Rank | Workflow                                             | Evidence | Value  | Unserved | Score | Fit with a local hook mod                   |
| ---- | ---------------------------------------------------- | -------- | ------ | -------- | ----- | ------------------------------------------- |
| 1=   | C1 Turns that start themselves                       | high     | high   | medium   | 18    | Natural, if hooks see such turns            |
| 1=   | C2 Fan-out beyond what was approved                  | high     | high   | medium   | 18    | Natural, with one stretch                   |
| 3=   | C3 "Why is my limit draining so fast today?"         | high     | medium | medium   | 12    | Possible with a stretch                     |
| 3=   | C4 Money going to the wrong billing channel          | medium   | high   | medium   | 12    | Natural                                     |
| 3=   | C5 "Will this job fit in what is left of my window?" | medium   | medium | high     | 12    | Natural; accuracy is the open question      |
| 6    | C6 Several sessions sharing one window               | medium   | medium | medium   | 8     | Natural; needs state shared across sessions |
| 7=   | C7 Headless or CI run stops with nobody to ask       | low      | medium | medium   | 4     | Possible with a stretch                     |
| 7=   | C8 Cost per branch, pull request or client           | low      | medium | medium   | 4     | Natural                                     |
| 9    | C9 One person, several machines                      | low      | low    | high     | 3     | Needs a server or the person's own sync     |
| 10   | C10 A small team's shared budget without a gateway   | low      | medium | low      | 2     | Needs a server; conflicts with the design   |

### 4.2 The candidates

**C1. Turns that start themselves.** A session left open overnight, or an old
session forgotten after a hand-over, wakes and spends.

- A `/loop` checking every 30 minutes reportedly ran overnight for about $6,000,
  each run rebuilding some 800,000 tokens of context after the cache had lapsed
  ([MakeUseOf, 2026-05-22](https://www.makeuseof.com/someone-left-claude-code-running-overnight-and-it-cost-6000/))
  [V for the article; it rests on one Reddit post not opened].
- A session stopped at its limit resumed by itself at the reset: about nine
  turns at 360,000 tokens of context, "No prompt, no opt-in"
  ([#109455, 2026-11-13](https://github.com/anthropics/claude-code/issues/109455))
  [V]. Related:
  [#92319](https://github.com/anthropics/claude-code/issues/92319),
  [#100447](https://github.com/anthropics/claude-code/issues/100447),
  [#108225](https://github.com/anthropics/claude-code/issues/108225) [V, titles
  only].
- Shortfall: reactive or absent. Loops expire after 30 days but have no token or
  dollar budget
  ([scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks)) [V].
  Auto-continue is on by default for subscribers and stops after three
  continuations
  ([interactive mode](https://code.claude.com/docs/en/interactive-mode)) [V].
- Served: partly, by switches and expiry.
- Value: up to thousands of dollars on metered billing, or most of a plan
  window.

**C2. Fan-out beyond what was approved.** A subscriber asks for a review,
expects a few agents and gets dozens or hundreds.

- Four reviews approved and 27 agents launched; 27% of the weekly limit gone
  ([#121107, 2026-12-28](https://github.com/anthropics/claude-code/issues/121107))
  [V].
- One prompt spawned 30 to 40 subagents nobody asked for, over 60% of a weekly
  Ultra limit
  ([#113513, 2026-12-02](https://github.com/anthropics/claude-code/issues/113513))
  [V].
- Five planned agents became more than 361
  ([#72566, 2026-06-30](https://github.com/anthropics/claude-code/issues/72566))
  [V].
- A request that skills show an estimate and ask before fanning out
  ([#68703, 2026-06-15](https://github.com/anthropics/claude-code/issues/68703))
  [V].
- Shortfall: reactive. The warning is advisory and the default limits are loose
  (section 3.5).
- Served: partly, by depth and concurrency settings and an approval step in some
  permission modes. Nothing was found that holds a run to the number, model,
  deadline or window the person agreed to [I].
- Value: from $27.60 of overage
  ([#69578](https://github.com/anthropics/claude-code/issues/69578)) [V] to more
  than 60% of a week's allowance.

**C3. "Why is my limit draining so fast today?"** The same routine suddenly
burns several times faster.

- The largest threads found:
  [#16157](https://github.com/anthropics/claude-code/issues/16157) (2026-01-03,
  729 reactions, 1,504 comments),
  [#38335](https://github.com/anthropics/claude-code/issues/38335) (546
  reactions, 888 comments),
  [#97074](https://github.com/anthropics/claude-code/issues/97074) (231
  reactions) [V].
- One user traced a change in cache lifetime by analysing local session files
  ([#46829, 2026-04-12](https://github.com/anthropics/claude-code/issues/46829),
  341 reactions) [V].
- Shortfall: reactive. `/usage` attributes the last day or week on this machine
  ([costs](https://code.claude.com/docs/en/costs)) [V]; no comparison against
  the person's own baseline and no alert on a change of rate was found [I].
- Served: partly. A local ledger can hold a baseline, but weighting changed on
  the server and background calls may be invisible to hooks [I].
- Value: hours to days of lost access, for hundreds of commenters.

**C4. Money going to the wrong billing channel.** A subscriber with an API key
in the shell, or with usage credits on, believes the plan covers the work.

- Scheduled headless runs picked up an API key: more than $1,800 in two days
  ([#37686, 2026-03-23](https://github.com/anthropics/claude-code/issues/37686))
  [V].
- "In non-interactive mode (`-p`), the key is always used when present"
  ([authentication](https://code.claude.com/docs/en/authentication)) [V].
- Served: partly, by `/status`, a one-time question and the monthly credit
  limit. A check at session start needs no network [I].
- Value: $111 to more than $1,800 an incident.

**C5. "Will this job fit in what is left of my window?"**

- Five subagents used up what was left and the work had to be redone
  ([#118825, 2026-12-19](https://github.com/anthropics/claude-code/issues/118825))
  [V]. "1 request could take a significant portion of your 5 hour window, and
  it's unclear why"
  ([Hacker News, 2026-04-28](https://news.ycombinator.com/item?id=47923357))
  [V].
- Direct demand is thin: the matching issues have almost no reactions.
- Shortfall: absent for a new task. The vendor estimates a share of the window
  only on resuming, and for workflows advises running "a small slice first"
  ([workflows](https://code.claude.com/docs/en/workflows)) [V].
- Served: mostly not. The small cap tools budget by share of the window but do
  not claim to forecast fit [S].

**C6 to C10, briefly.**

- **C6 Several sessions on one window.** `/usage` attributes by skill, subagent,
  plugin and MCP server, not by session or worktree
  ([costs](https://code.claude.com/docs/en/costs)) [V]. First-hand evidence is
  thin.
- **C7 Headless stop with nobody to ask.** Capping is served natively;
  recovering the partial work is partly served by resuming a session. No
  first-hand complaint about lost work at a budget stop was found.
- **C8 Cost per branch or client.** Evidence comes mostly from people building
  or selling tools for it. Project level is served by viewers; cost-code tags
  are for eligible Enterprise plans
  ([costs](https://code.claude.com/docs/en/costs)) [V].
- **C9 Several machines.** One long-open request
  ([ccusage #222](https://github.com/ccusage/ccusage/issues/222), 8 reactions)
  [V]. Needs a server or the person's own file sync.
- **C10 A small team's budget.** No first-hand evidence found; largely served by
  console workspace limits and Team spend limits.

### 4.3 Examined and rejected

| Workflow                                 | Why                                                                                                                                                                                          |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A plain cap per session or task          | Crowded: native in print mode, and several hook projects (section 2.3)                                                                                                                       |
| Being cut off mid-task at the plan limit | Served by a wrap-up allowance and auto-continue ([interactive mode](https://code.claude.com/docs/en/interactive-mode)) [V]                                                                   |
| A costly first message after idling      | Largely served by the resume dialog, the cache line and the VS Code countdown. Possible remainder: nothing was found for an idle chat in the same session on an API key, in the terminal [I] |
| A costly model for subagents             | Real ([#80902](https://github.com/anthropics/claude-code/issues/80902), $106.80 in a day [V]), but covered by this mod and by native settings                                                |
| Context bloat; visibility of quota       | Served by `/usage`, `/context` and status-line data                                                                                                                                          |
| Students and hobbyists on fixed budgets  | No distinct first-hand evidence                                                                                                                                                              |

### 4.4 Evidence against more gating

- **People want spend warnings out of the way.** A persistent banner at 75% of
  the weekly limit drew
  [#97679](https://github.com/anthropics/claude-code/issues/97679) (26
  reactions), [#72994](https://github.com/anthropics/claude-code/issues/72994)
  and [#85191](https://github.com/anthropics/claude-code/issues/85191); one
  calls it "a real productivity drag" [V].
- **Prompts get waved through.** The vendor reported 93% of permission prompts
  accepted
  ([research note](https://www.anthropic.com/research/claude-code-auto-mode))
  [S].
- **A question that does not wait is worse than none.** A question that timed
  out and went ahead drew
  [#73125](https://github.com/anthropics/claude-code/issues/73125) (413
  reactions, 144 comments) [V]. A question that does wait stalls an overnight
  run [I].
- **The product is moving towards fewer stops:** auto-continue on by default, an
  advisory warning for large runs, and checks skipped under ultracode (sections
  3.1 and 3.5).
- **Not found:** any complaint that a third-party cost gate is too intrusive, or
  any figure for people turning cost tools off. Given the limits on the search,
  that absence is weak evidence.

## 5. Where the findings meet the audit

Observations only. Each ties something found outside to something the audit
found inside.

| Outside finding                                                                                                      | What it touches in the audit                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No tool with adoption both estimates before a task and pauses to ask (2.2)                                           | These are the two things most particular to Cost Guard, and they are the surfaces that have never been checked in a live session (audit H2).                                                       |
| C1: turns that start themselves                                                                                      | On defaults only the limit per turn is on, so a run of turns each under $5 is never stopped (audit, section 1). Whether hooks see a turn fired by a loop or by auto-continue was not checked.      |
| C2: fan-out; `agent.spawn` fires for "most" subagents (3.3); workflows make up to 1,000 calls (3.5)                  | Subagents that outlive their turn escape the task limit (audit M4). Whether workflow agents reach `agent.spawn` is not known.                                                                      |
| Budgets across sessions (C6); complaints that caps overshoot (2.4)                                                   | Budgets are checked against totals that can be one request old, and pause once reached, not before (audit M1). Shared writes are unconditional (audit M3).                                         |
| The platform's advice to keep data that several sessions change in the store, since file writes are not atomic       | The ledger is a file written by every session. The audit found its appends and prunes conditional, which is the careful form; the store's 4 MiB total is the limit to watch for the thirteen keys. |
| Cache lifetime depends on billing; effort changes keep the cache on new models (3.4)                                 | Cache lifetimes and write multipliers are fixed in several places, and two of them assume the five-minute rate (audit M8).                                                                         |
| Price tables that lag are a complaint across tools (2.4)                                                             | The table is fixed at each release (audit M8). It was current on 2026-12-30 (3.4).                                                                                                                 |
| "The numbers cannot be trusted" is the commonest complaint across tools                                              | Cost Guard reads the engine's own session cost and has `/spend reconcile`; a failed read can still overwrite stored totals (audit M2).                                                             |
| Managed organisations can refuse or partly silence user-installed mods (3.3)                                         | Not covered in the audit. On a Team or Enterprise login the mod may not run as documented.                                                                                                         |
| A failing hook is skipped by the engine (3.3)                                                                        | This is the engine behaviour the audit could not confirm for PRD NFR-1 ("Hooks fail open"). It also means a gate that throws lets the request through.                                             |
| `CLAUDE_CONFIG_DIR` is a documented setting ([workflows](https://code.claude.com/docs/en/workflows)) [V, re-checked] | Paths are fixed at `$HOME/.claude` (audit M9).                                                                                                                                                     |
| A question that times out and proceeds drew 413 reactions (4.4)                                                      | Cost Guard's unanswered question stops the task after its hour (ADR-011), which is the behaviour those users asked for; it has not been seen on a screen (audit H2).                               |
| Native print-mode budget (3.1); the $5 default also applies headless                                                 | In a headless run the mod and the native flag can both stop a task; the README does not warn script users (audit L5).                                                                              |
| For subscribers the window matters more than dollars (C3, C5)                                                        | The plan-share limit exists but is off until set (audit, section 1).                                                                                                                               |

## 6. Not checked

- **Reddit**, entirely. r/ClaudeAI, r/ClaudeCode, r/cursor, r/LocalLLaMA and
  r/ExperiencedDevs were not read, and no upvote counts are available.
- **Hacker News:** a few threads only, with no point counts; thin for CodeBurn
  and CodexBar.
- **Nothing was installed or run.** Every behaviour is as documented or as
  reported. Whether closed issues are in fact fixed was not checked.
- **Hook feasibility**, which decides the fit of C1 to C3: whether hooks see
  turns fired by loops and auto-continue, workflow agents, and background model
  calls. This needs a test in a live session.
- **The vendor's changelog before about 2026-12-14**, and the whole of the mods
  type file.
- **Primary pages that could not be fetched:** Cursor's and Copilot's spend
  limits, the Codex configuration reference, Gemini or Antigravity quotas, and
  the Datadog pages.
- **Not researched:** spend controls in Cline, Roo and Aider; official pricing
  for Portkey, Helicone and OpenRouter; Vantage's and Datadog's AI-spend
  products; plugin marketplace install counts.
- **Secondary only:** the status of the OpenTelemetry conventions, the renaming
  behind the Cursor redirect, the plan renaming of 2026-10-30, and all figures
  for agent payments.
- **Small-tool claims** in section 2.3 marked [S] come from search excerpts.
