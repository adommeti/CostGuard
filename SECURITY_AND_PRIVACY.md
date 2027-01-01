# Cost Guard — Security and Privacy Requirements

## 1. Trust boundaries

Cost Guard runs inside Claude Code's hooks sandbox with the permissions of the
person who installed it. It has no server, no account and no network access of
its own.

| Boundary                 | What crosses it                                                                                                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mod ↔ Claude Code engine | Every file, process, model and session call, through `$`                                                                                                                                                    |
| Mod → model provider     | The first 4,000 characters of a prompt, for sizing and rewrites; and, only when asked for, the first 400 characters of up to 200 past prompts, to propose a profile. All through the session's own provider |
| Mod → local disk         | Settings, spend totals, history, the ledger, the exported dashboard and the exports                                                                                                                         |
| Mod → browser            | `/spend export` opens the local dashboard file                                                                                                                                                              |

## 2. Least privilege

- Apart from the two git files named below, Cost Guard reads only
  `~/.claude/projects` (with consent) and its own folder,
  `~/.claude/cost-guard`, which may hold a `prices.json` the person wrote. Both
  are always looked for under the home folder: `CLAUDE_CONFIG_DIR` is not
  honoured.
- It asks the engine for the session's project folder, and for the repository
  that folder belongs to, to log the project with each task. It reads nothing in
  the repository for this.
- It reads where each prompt came from, as the engine names it (typed, Remote
  Control, a schedule, a background task, another plugin), to tell a turn a
  person started from one that started itself. Only the kind is looked at. It is
  kept in the session's state as "a person was seen" and a time, and on a
  finished task as one flag in the ledger, `self`. The prompt itself is passed
  on unread and unchanged by that hook.
- A project that is given a budget of its own has its folder's path kept in the
  settings, and its spend by day in the plugin store, for as long as it has one.
  `prompts off` does not change that: the path is what the budget is attached
  to. A project with no budget has neither. Carrying on past a project's budget
  for the day keeps that path with the day's answers too, in the plugin store,
  until an answer on a later day replaces them.
- From 0.7.0 it reads one file in that folder, `.git/HEAD`, as each task starts,
  for the name of the branch checked out. In a worktree it first reads the
  `.git` file that says where the git folder is. It reads nothing else of the
  repository and runs no `git` command. With `prompts` off it reads neither, nor
  where that setting cannot be read. A file at either name that is larger than a
  line of text should be is not read.
- It reads the session's own reading of the main chat's prompt cache, from the
  same call that gives the session's cost: whether it is warm, how long it is
  kept and how many tokens the next request would write again. Numbers only;
  nothing of the chat.
- The name of a model with no known price is kept in the plugin store once it
  has been remarked on, the last twenty of them, so that it is said once. A
  model's name is what the provider calls it.
- It asks the engine which surfaces the session draws on, to tell a run with no
  screen from one where someone can be asked. Only whether there is one is used.
- It writes only to its own folder and the plugin store.
- It runs one process: the operating system's opener for the exported dashboard.
- It makes no HTTP requests. `plugin.json` declares no network hosts.

## 3. Data sent to a model

- **What:** the first 4,000 characters of a prompt.
- **When:** for sizing, on every prompt of 12 characters or more while `sizing`
  is on; for a rewrite, on a `/spend` request judged vague while `tips` is on.
- **Where:** the provider the session already uses, through the engine. No other
  service.
- **Control:** `/spend set sizing off` stops sizing calls. `/spend set tips off`
  stops rewrite calls.

The same text is already being sent to that provider as the prompt itself. Cost
Guard adds a second, smaller request; it adds no new recipient.

One other call sends prompt text, and it sends old prompts a second time:

- **What:** the first 400 characters of at most the 200 most recent prompts in
  the past chats `/spend learn` read, from every project. Each prompt is cut to
  400 characters before anything else is done to it. Fewer prompts where the
  call would cost more than 3 cents, and none where not one would fit.
- **When:** once, when the person chooses "Propose one from my past prompts"
  after `/spend learn`. The question says what will be sent before it is.
  Nothing is sent where they pick a profile by hand, stay on Daily driver, or
  close the question. Nothing is sent, and no proposal is kept, if
  `/spend forget` was run while a question was open.
- **Where:** the provider this session uses. That is not always the one a prompt
  first went to: past chats are read from every project, and Cost Guard cannot
  tell which provider each was sent to. Someone who has used Claude Code with
  more than one provider, and for whom that matters, should pick by hand. The
  question says where the prompts go before it is answered.
- **Kept:** the name of the profile and how it was chosen. No prompt text.
- **Undo:** `/spend forget` puts a profile chosen this way back to Daily driver.

## 4. Data read from past chats

- Read only after the person types `/spend learn` or presses "Yes, learn from my
  chats" in the estimate pane, and only once that is on record: if it cannot be
  stored, nothing is read. `/spend forget` reports plainly when it could not
  record the refusal or delete what was learned. Consent is stored and can be
  withdrawn with `/spend forget`, which deletes what was learned from them. A
  reading of past chats that is still under way when it is withdrawn, in this
  session or another, keeps nothing. What Cost Guard learned from tasks it
  tracked itself is kept; it holds no prompt text.
- Scope: transcripts modified in the last 30 days, at most 600 files (the chats
  used most recently, with their subagents' files), the last 4 MB of each.
- Read from each response in them: its model, its token counts and whether it
  was made in fast mode, to price it.
- Kept: the kind, model family, cost and day of each task, and the names of
  models priced by guess. Prompt text is used in memory to classify the task,
  and to propose a profile if that is asked for (section 3), and is not stored.

## 5. Data stored locally

| Data                                                       | Location                                                                      | Contains prompt text                                                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Settings, totals, history, counters                        | Claude Code's plugin store                                                    | No                                                                                                      |
| Ledger                                                     | `~/.claude/cost-guard/ledger-<year>-<month>.jsonl`, one file a month          | Yes: the first 160 characters of each prompt                                                            |
| Ledgers from before the monthly files, and files set aside | `ledger.jsonl`, `ledger.jsonl.old`, `ledger-<time>.jsonl`, in the same folder | Yes: the same                                                                                           |
| Dashboard                                                  | `~/.claude/cost-guard/dashboard.html`                                         | Yes: the same openings, for recent tasks                                                                |
| A note on a task left with nobody there                    | `~/.claude/cost-guard/handoff.md`, replaced each time                         | Yes: the first 160 characters of that task's prompt, and its project folder. Neither with `prompts off` |

The exports (`export.json`, `tasks.csv`) hold the same rows as the ledger. From
0.5.0 each row also holds the full path of the project folder, which can name a
client or an employer. Reports show only the folder's own name. From 0.6.0 each
row of the ledger and of `export.json` also holds the id Claude Code gives the
session the task ran in, for other tools to group tasks by. It is shown nowhere,
and `tasks.csv` does not carry it. From 0.7.0 each row also holds the name of
the git branch the task started on, which can name a client or a ticket as a
folder can; `prompts off` keeps it out.

The settings hold the full path of each project folder that has a budget or a
profile of its own, since that is how the project is known again. They are in
Claude Code's plugin store and are written to no report. `prompts off` does not
remove them; taking the budget or the profile away does.

The report as text (`/spend report text`, and the reply where no pane can be
drawn) holds figures, the names of project folders and of git branches, and no
prompt text: a reply is kept in the transcript, and in a log where a script runs
it.

The ledger, the dashboard and the exports are the only files Cost Guard writes
prompt text to. The reply to `/spend why` quotes the start of the last prompt,
and a reply is kept in the transcript. Past 3 MB the ledger is set aside under a
name that says when, and a fresh one started; nothing removes the files set
aside. Treat them all like the transcripts they summarise. Deleting the files
clears them, and `/spend prune <days>` removes every task older than that from
all of them, after asking. A dashboard or export saved before a prune still
holds what it held.

`/spend set prompts off` stops prompt text being kept at all. From then on a
task is logged by its kind and size ("small code task") in place of its prompt,
and its project by the folder's own name in place of the path. The dashboard and
the exports are made from the ledger, so they hold the same. If the settings
cannot be read when a task finishes, the task is logged as if prompts were off.
It does not reach back: rows written before it was turned off keep what they
held, until the files are deleted. Two things it does not change: while a task
runs, its prompt is held in the session's own state, which ends with the
session; and with `sizing` on, the prompt is still sent to the small model to be
read, by the provider the session already uses, and not stored. Do not attach
the dashboard to a ticket or message without reading it first.

## 6. The exported dashboard

- Self-contained HTML with inline SVG. No scripts, no external stylesheets, no
  fonts or images loaded from a network.
- Every value written into the page is HTML-escaped, including prompt openings,
  so a prompt containing markup cannot run in the browser.

### 6.1 CSV exports

Text cells are quoted, with quotes doubled. A cell that begins with `=`, `+`,
`-` or `@` is led with an apostrophe, so a prompt cannot run as a formula when
the file is opened in a spreadsheet.

### 6.2 Notices outside the terminal

Off by default. With `/spend set notify on`, Cost Guard asks Claude Code to show
a notification when a question is waiting, a task is stopped for want of an
answer, a budget passes a notice share, a plan window passes 80% or a day runs
far past usual. The text holds amounts and the limit's name, never prompt text.
It goes through the engine's own notifications; Cost Guard still makes no
network request.

## 7. Model output is untrusted

- The sizing reply is parsed by matching whole words against fixed lists (seven
  kinds, three sizes, "vague"). Anything else is discarded.
- The rewrite is shown as text for the person to accept, edit or ignore. It is
  never run or submitted without a button press.
- A prompt that tries to instruct the small model can at worst produce a wrong
  size or an unhelpful rewrite.

## 8. Changing the model or effort

Cost Guard rewrites the model of a request in four cases only: the subagent cap,
a model the person set for a kind of subagent, "Finish on Sonnet" at a pause,
and an accepted offer of Sonnet: in the band, in the pane, or at the question
before a task starts. A model set for a kind of subagent can be Haiku, below
what the cap alone would give; it is applied only where it is cheaper than what
the subagent would have run on. It rewrites effort only on an accepted effort
tip. A standing rule (ADR-014) is such a tip taken ahead of time: the person
made the rule, by pressing "Always" or with `/spend rules`, and it acts only
where that tip would have been offered. Whatever is set for a task, by a rule or
a button, is checked against each request as it goes out, and is not applied
where it would raise the model or the effort the request asks for. Each is
either a setting the person can turn off or a button the person pressed. A
hand-off changes the main chat's requests only; a subagent keeps the model and
effort it asked for. It never raises a model or an effort level.

## 9. Fail open

A security control that fails closed would stop work; a cost control that fails
closed would too. Cost Guard fails open: if a hook throws, the request proceeds
unguarded. The consequence is that Cost Guard is not a guarantee. It must not be
the only control where a hard spending cap is required; use the provider's own
spend limits for that.

## 10. Logging

Cost Guard writes no debug log of its own. It logs no keys, tokens or
environment values. It reads three environment values: `USERPROFILE` or `HOME`,
to locate its folder, and `OS`, to choose how to open the exported dashboard.

Where the plan is set to a subscription it also looks at a fourth,
`ANTHROPIC_API_KEY`, for one thing only: whether it is set. Claude Code may bill
a key that is set in the shell, and the person be surprised by an invoice, so
Cost Guard says once that a key is there. What the variable holds is not kept,
shown, written to the store or the ledger, or sent to a model: the code turns it
into yes or no where it is read, and the notice names the variable and nothing
more. Where the plan is not a subscription the variable is not read at all. A
test sets a key and looks for it in everything Cost Guard says and keeps.

## 11. Dependencies

None at run time. The repository's development dependencies are Prettier and the
Claude Code CLI, which runs the validation and the tests. Both are pinned to
exact versions in `package.json`.

## 12. The public repository

The repository is public. Before it was made so, its files and full history were
scanned for known key and token formats and read for internal hostnames,
employer names and other people's data.

- Pull requests from forks run CI on a GitHub-hosted runner with a read-only
  token. No workflow uses a self-hosted runner, and none may be added while the
  repository is public: a fork's pull request would run its code on that
  machine.
- The release workflow has write access to repository contents and runs only on
  a `v*` tag, which only someone with push access can create.
- Report a suspected vulnerability privately through the repository's "Report a
  vulnerability" page under Security, not in a public issue.

## 13. Threat scenarios to test

| Scenario                                       | Expected behaviour                                                   | Covered by a test                                                      |
| ---------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| A prompt contains HTML or script               | Escaped in the dashboard                                             | No                                                                     |
| A prompt begins with a formula                 | Kept as text in the CSV export                                       | Yes                                                                    |
| `prices.json` is malformed                     | Set aside; built-in prices stand                                     | Yes                                                                    |
| The small model returns free text              | Reply discarded; keyword result stands                               | Partly: the profile reply; for sizing and rewrites, valid replies only |
| The small model times out or errors            | Estimate proceeds without it                                         | Partly: the profile call; none for sizing or rewrites                  |
| A store or file write fails                    | The hook continues                                                   | Yes                                                                    |
| The store cannot be read                       | Nothing is written over what it holds                                | Yes                                                                    |
| A ledger line is not a task                    | Passed over by every report, and left in the file                    | Yes                                                                    |
| `/spend forget` during a reading of past chats | The reading keeps nothing                                            | Yes                                                                    |
| An API key is set in the shell                 | Its value appears in no notice, question, store entry or ledger line | Yes                                                                    |
| The pause question is dismissed                | The turn stops                                                       | Yes                                                                    |
| `agent.spawn` hook throws                      | The subagent spawns unchanged                                        | No                                                                     |

The untested rows are gaps, listed in `TEST_STRATEGY.md`.
