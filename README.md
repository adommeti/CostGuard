# Cost Guard

**Spend control for Claude Code that stays out of the way.**

Cost Guard is a Claude Code mod. It estimates what each task will cost, measures
what it did cost, and pauses to ask before a task, daily, weekly or monthly
budget is passed. It learns from every finished task and suggests cheaper ways
to work. It has no dependencies and keeps its records on your computer. A small
model reads the start of each prompt to size it, through the provider your
session already uses.

[![Release](https://img.shields.io/badge/release-0.10.0-blue)](RELEASE_NOTES.md)
[![Platform](https://img.shields.io/badge/platform-Claude%20Code-lightgrey)](docs/INSTALLATION.md)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> **This is a pre-1.0 release.** 0.10.0 is feature-complete against its spec and
> passes its test suite, but it has had little use in live sessions. Every
> dollar figure is a client-side estimate; the invoice is the authority. Read
> the [Release Notes](RELEASE_NOTES.md) before relying on it.

---

## Why it exists

Claude Code shows what a session has cost, after the fact. That leaves three
gaps:

- **No warning before an expensive task.** A broad prompt on a large model can
  cost tens of dollars, and nothing says so up front.
- **No stop.** A task that runs away keeps spending until someone notices.
- **No feedback.** Nothing tells you that most of a task's cost was re-reading a
  long chat, or that a routine task ran on the most expensive model.

Cost Guard fills those gaps without adding a step to ordinary work. Small tasks
show nothing at all.

## What it does

### Track every task

Each prompt gets a silent estimate and is measured. A task is one turn of the
main chat, including its subagents. Tasks estimated at $1 or more get a one-line
band above the prompt with spend, limit, estimate and today's total, in your
theme's colours.

### Pause and ask before a limit

Before each model request, Cost Guard checks the task limit, the daily budget
and the weekly and monthly budgets. If a request like the last one would bring
spend to one of them or past it, the task pauses and asks before the request is
sent. At a task limit the choices are add $1, wrap up, finish on Sonnet, or
stop; at a budget, add to it or carry on for today, or stop. The task continues
in place. An answer at a budget holds in every open session until midnight, so
the others do not ask again.

"Wrap up" lets a task at its limit say where it got to before it stops. A
question nobody answers for an hour is answered that way for you, so a session
you have walked away from is not held for good, and a note is left saying where
the task stopped and how to carry on.

### Scripts, CI and other runs with no screen

In `claude -p` nobody can be asked anything. At a limit Cost Guard asks no
question and does what you chose in advance:

- `/spend set nobody wrapup` (the default): the task is asked to summarise what
  is done and what is left, and then stops. That takes up to two more requests.
- `/spend set nobody sonnet`: a task on Opus or Fable carries on on Sonnet,
  once, with half its limit again. Otherwise as `wrapup`.
- `/spend set nobody stop`: the task stops where it stands.

A note goes to `~/.claude/cost-guard/handoff.md` with the limit, what was spent
and the command to resume. The task limit is $5 unless you change it: set the
one you want first with `/spend set task <amount>`, or `off`. Claude Code's own
`--max-budget-usd` is separate, and ends the run when it is reached whatever
Cost Guard is doing.

### Hold a session that spends with nobody there

A session left running can spend without meeting any of those limits: a `/loop`
fires, a schedule wakes it, a background agent reports in and the chat carries
on. Each turn may be small. Cost Guard counts what a session spends in turns
nobody typed, and at $25 it holds the session: nothing more is sent, and nothing
is asked, until you type. It then says in one line what happened while you were
away. A turn you started yourself is never counted, however long it runs.

`/spend away 100` raises the limit for one session, for a job you mean to leave
running. `/spend set away <amount>` changes it for good, and `off` removes it.

### Limits and budgets

- A default limit on every task ($5, or what your profile sets: $3 to $8), or a
  limit taken from each task's own estimate (`/spend set task auto`).
- A per-task limit: `/spend $8 <task>`.
- A daily budget.
- A weekly and a monthly budget, either or both, with pace ("at this pace the
  budget runs out on 11-21"). Each can also be set for one project:
  `/spend set weekly 50 here`.
- If you set them, limits on a task's requests, its minutes, or its share of a
  subscription's 5-hour limit.

Budgets are shared by every Claude Code session on the computer. Where one is
set, each session looks at what all of them have spent just before it sends a
request, and the report says where today's spend came from, by session and by
branch, once there is more than one.

### Ask before an expensive task

`/spend <task>` shows an estimate before the task starts, with buttons to start
it with a limit, on Sonnet, or not at all. With `/spend set ask 3`, any prompt
estimated at $3 or more is asked about before its first request.

### Profiles

Four profiles fit a task's limit and the advice to a kind of work: Daily driver,
Developer, Operations and Research. `/spend profile` shows them and sets one,
for everything or for one project, and `/spend learn` can propose one from your
past prompts. Nothing changes until you pick one.

### Your cost basis

API list prices by default. `/spend setup` switches to a discount off list or a
subscription plan, where plan-limit use is shown and dollars are marked ≈ as
API-equivalent.

### Estimates that learn

A small model (Haiku) reads each prompt and names its kind, its size, and
whether it is vague. Each finished task corrects future estimates for its kind,
size, model family and effort. When an estimate was far off or a task was
stopped at its own limit, the band asks one question; the answer adjusts what is
learned.

### Tips that save money

- **Cheaper model or effort.** A routine task that would run on Opus or Fable
  gets an offer of Sonnet with the likely saving.
- **Standing rules.** A tip you have taken three times offers "Always": from
  then on such a task starts on Sonnet, or at the lower effort, by itself.
- **Context notes.** When a large part of a task's cost was re-reading a long
  chat, a note says what it cost.
- **A lapsed cache.** When a chat has sat idle longer than its prompt cache
  lasts and the next message would cost $1 or more extra, Cost Guard asks before
  it is sent. It goes by Claude Code's own reading of the cache, which is kept
  an hour on a subscription and five minutes otherwise.
- **Prompt rewrite.** A vague `/spend` request gets a tighter version to use,
  edit or ignore.
- **Weekly digest.** The week's spend by kind and the habits that would save the
  most. The exported page adds the costliest tasks.

A kind of tip turned down three times and never taken stops appearing.

### Keep subagents off the largest models

A subagent that would run on Opus, Fable or Mythos runs on Sonnet instead. This
can be turned off in the plugin's settings. `/spend set agent Explore haiku`
moves one kind of subagent to a cheaper model, and `/spend set agents 4` limits
how many run at once.

### Ask before a task fans out

A task that starts many subagents can cost many times what the chat would. Once
a task has started ten, Cost Guard asks before the eleventh: allow up to twenty,
any number for this task, no more, or stop. After "no more" the task carries on
with the agents it has, and each further start is refused with a reason the
model reads. A workflow's agents are counted too. `/spend set fanout <count>`
changes the ten, and `off` asks nothing.

### Dashboard and scorecard

`/spend` opens today, budgets and a 7-day sparkline. `/spend report` adds 14
days, recent tasks, the weekly digest and an accuracy scorecard. `/spend export`
saves the same as a self-contained HTML page. `/spend why` says where the last
task's money went. On a day's first session, one line says what yesterday cost.

### Spend by project and branch, and what the cache saved

Each task is logged with its project, which is the repository it ran in, and
with the git branch checked out. The report shows the week by project and by
branch. It also shows how much of your input was read from the prompt cache, and
roughly what that saved and what re-writing the cache cost.

### Plan limits, for subscriptions

A subscription has usage limits; API and Enterprise use has none. Say which you
are on in `/spend setup` or with `/spend set plan`. On a subscription, Cost
Guard says once when a plan window (5-hour or weekly) passes 80%, and when it
resets, and can pause a task once it has used a share of the 5-hour limit that
you set.

Once a few of your tasks are on record, an estimate also says what share of the
5-hour limit it is likely to be: "some 4 to 11% of your 5-hour plan limit; 31%
is left". A task that looks too big for what is left is asked about before it
starts. `/spend set fit off` turns that question off.

And when the limit is going faster today than it usually does for the same
amount of work, `/spend why` and the report say so, and name what differs in
today's tasks: more input new to the prompt cache, more done by subagents,
longer chats, or larger models. Where nothing differs, they say that too.

If your plan is set to subscription and an API key is set in your shell, Cost
Guard says so once: Claude Code may bill the key and not the plan. It looks only
at whether the key is set, never at what it holds.

### Your data, in files

`/spend export json` and `/spend export csv` save tasks and daily totals for a
spreadsheet or another tool. A `prices.json` file in Cost Guard's folder
corrects a price or adds a model the built-in table does not know.
`/spend prices` shows the prices in use, how long this chat's prompt cache is
kept, and any model priced by guess; a model with no price is also said once,
the first time it answers. `/spend reconcile <month> <amount>` sets a month
beside its invoice and corrects later figures by the difference.
`/spend prune <days>` removes old tasks from the ledger, after asking.
`/spend set prompts off` keeps no prompt text and no folder path in tasks logged
from then on. Rows already written are not changed, and a project with a budget
or a profile of its own still has its path in the settings: see
[Security and Privacy](SECURITY_AND_PRIVACY.md).

### A notice when a task is waiting

Off by default. `/spend set notify on` sends a notice through Claude Code's own
notifications when a question is waiting, a task is stopped for want of an
answer, a budget or a plan limit passes its notice share, or a day runs far past
usual. Nothing is sent over the network.

## Installation

At the prompt of a Claude Code terminal session:

```
/plugin install cost-guard --marketplace adommeti/CostGuard
```

Answer `y` to add the marketplace, then press Enter. Cost Guard needs no setup:
it starts tracking with your next prompt. See
[docs/INSTALLATION.md](docs/INSTALLATION.md) for updating and uninstalling.

## Documentation

| Document                                        | What it covers                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------- |
| [User Guide](docs/USER_GUIDE.md)                | Every command and setting, and how to read the band and the reports |
| [Installation](docs/INSTALLATION.md)            | Installing, updating, uninstalling, running beside other mods       |
| [Troubleshooting](docs/TROUBLESHOOTING.md)      | Symptoms, causes and fixes                                          |
| [Development Guide](docs/DEVELOPMENT.md)        | Running the mod from its folder, checks, repository layout          |
| [PRD](PRD.md)                                   | What the product is for and what it must do                         |
| [UX Spec](UX_SPEC.md)                           | Every surface, its wording and its rules                            |
| [Architecture](ARCHITECTURE.md)                 | Hooks, state, cost sources, the estimator                           |
| [Security and Privacy](SECURITY_AND_PRIVACY.md) | What is read, stored and sent                                       |
| [Test Strategy](TEST_STRATEGY.md)               | What is tested, and what is not                                     |
| [Release Notes](RELEASE_NOTES.md)               | Known limitations and what changed                                  |
| [Contributing](CONTRIBUTING.md)                 | Checks, CI, commits and pull requests                               |
| [ADRs](docs/adr/)                               | Architecture decisions and their reasons                            |

## What this release does not do

- **It does not bill.** Figures are estimates from Claude Code's client-side
  cost figure and can differ from the invoice.
- **It does not guarantee a hard cap.** The check runs before each model request
  and takes it to cost what the last one did, so a dearer request can take a
  task or a budget slightly over, and parallel subagents, or several sessions
  sending at the same instant, can overshoot together by a request each.
- **It does not know a person from a script that types.** The away limit goes by
  where the engine says a prompt came from. A prompt sent by a program through a
  channel the engine takes for the keyboard counts as you.
- **It does not wait in a run with no screen.** In `claude -p` nobody can answer
  a question, so at a limit a task is asked to wrap up and then stops: at $5
  unless changed. For scripts, set the limit you want first with
  `/spend set task <amount>`, or `off`, and see `/spend set nobody`.
- **It does not follow a moved Claude folder.** Its records and your past chats
  are looked for under `~/.claude`; `CLAUDE_CONFIG_DIR` is not honoured.
- **It does not share data with a team.** Totals are personal and per machine.
  There is no roll-up.
- **It does not run outside Claude Code.** It is a Claude Code mod and does not
  work in GitHub Copilot or other tools.
- **It does not rewrite ordinary prompts.** Rewrites appear only for
  `/spend <task>`; an ordinary prompt has already started when it is judged
  vague.

## License

[MIT](LICENSE).
