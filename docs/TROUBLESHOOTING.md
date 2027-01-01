# Troubleshooting

Each entry gives a symptom, the likely cause, and what to do. If nothing here
helps, see [Getting help](#getting-help).

## Installation and start-up

### `/spend` is not recognised

**Cause:** the mod is not loaded, or failed to load.

**Fix:** run `/plugin` and check that `cost-guard` is listed and enabled. If it
is listed with an error, run `/reload-plugins` and read the message.

### "`/spend` refused: another plugin registered it already"

**Cause:** another mod owns the same command name.

**Fix:** disable the other mod, then `/reload-plugins`.

### Two mods interrupt the same task

**Cause:** another budget mod is also installed.

**Fix:** disable one. See
[Installation](INSTALLATION.md#running-beside-other-budget-mods).

## The band

### The band never appears

**Cause:** this is the default for small tasks. The band shows only when a task
is estimated at, or has grown to, the `alert` amount ($1).

**Fix:** none needed. To see it more often, `/spend set alert 0.25`.

### The band is cut off or wraps badly

**Cause:** a narrow terminal with the task meter, a feedback question and a tip
all showing.

**Fix:** answer or dismiss the question or tip; widen the terminal. If it
happens at a normal width, report it with the terminal's column count.

### Number keys do not press the band's buttons

**Cause:** the band does not have keyboard focus.

**Fix:** move focus to the band (ctrl+x then tab, or click it), then press the
number.

### The pane's buttons do nothing

**Cause:** the pane does not have the keyboard. Before 0.5.1 it never asked for
it. From 0.5.1 it does, but is given it only when the prompt box is empty.

**Fix:** update to 0.5.1 or later. Press the letter named on the button, for
example `d` for "14-day dashboard (d)". If nothing happens, press Ctrl+X then
Tab to move to the pane first. A click works only in fullscreen rendering.
`/spend report` and `/spend export` do the same as the two buttons.

## Limits and pauses

### A task stopped and I did not choose Stop

**Cause:** the pause question was closed without an answer, which counts as
Stop. Or nobody was there: it was left unanswered for an hour, or the run has no
screen, such as `claude -p`. The message that ends the turn says which: "Its
question was closed without an answer", "went unanswered for 60 minutes", or
"Nobody could be asked: this run has no screen". A message with none of them
means Stop was chosen, or something other than an amount was typed under Other.

With nobody there the task is asked to wrap up before it stops, unless you have
chosen otherwise with `/spend set nobody`, and a note is left in
`~/.claude/cost-guard/handoff.md`.

**Fix:** send your next message to continue the work as a new task. To avoid
frequent pauses, raise the default: `/spend set task 10`. To have a question
wait longer, `/spend set unattended 180`, or `off` to wait without limit.

### A script run ended with a summary and not the finished work

**Cause:** the task reached a limit in a run with no screen. Nobody could be
asked, so it was asked to wrap up: the default for `/spend set nobody`.

**Fix:** give the run the limit it needs before it starts:
`/spend set task <amount>`, or `off`. To let a task on Opus or Fable finish on
Sonnet instead, `/spend set nobody sonnet`. To stop without spending on a
summary, `/spend set nobody stop`. The note in `~/.claude/cost-guard/handoff.md`
has the command to resume the session.

### A question is on the screen and pressing it does nothing

**Cause:** the task it asked about was stopped after the question went
unanswered. Cost Guard cannot take a question off the screen once it is asked.

**Fix:** close the question and send a message to carry on.

### A task went over its limit

**Cause:** a limit or a budget is checked before each model request, and the
request is taken to cost what the last one did. One that costs more can pass it;
parallel subagents already running all finish.

**Fix:** expected behaviour. Set the limit a little below what you can accept.
For a hard cap, use your provider's spend limits.

### A subagent was refused: "this task may start no more subagents"

**Cause:** the task had started ten subagents (or the number set with
`/spend set fanout`), you were asked, and the answer was "No more for this
task".

**Fix:** none needed: the task carries on with the agents it has. The next task
starts its own count. To be asked later, `/spend set fanout 25`; never,
`/spend set fanout off`.

### I am asked "Start it?" before a task, about my 5-hour plan limit

**Cause:** on a subscription, the task's estimate is more than what is left of
the 5-hour limit, going by what your recent tasks used.

**Fix:** "Start it" starts it. If the question is wrong for how you work,
`/spend set fit off`. If the share looks far too high, another session or device
was probably working while your recent tasks ran; it settles as newer tasks
replace them.

### "Today each dollar of work has used about N times as much of your 5-hour plan limit"

**Cause:** today's tasks used more of the plan limit, for the same amount of
work, than your last two weeks' did.

**Fix:** what follows the figures names what differs in today's tasks, and each
has its remedy: `/compact` or a fresh chat for a long one, fewer or narrower
subagents, a smaller model for routine work. If it says nothing in the tasks
explains it, look for another session or device at work, and at `/usage`.

### This session is paused on every prompt

**Cause:** the daily or longer budget is spent, or the next request would pass
it.

**Fix:** answer "Ignore the budget today" or "Carry on today" at the question,
or raise the budget with `/spend set daily <amount>`. The answer holds in every
session until midnight.

### "Cost Guard stopped this: nobody has typed since..."

**Cause:** the session spent its away limit ($25 unless changed) in turns nobody
typed: a `/loop`, a schedule, or background agents waking the chat.

**Fix:** type anything, and the session carries on. For a job meant to run
alone, `/spend away 100` before you leave, or `/spend away off`. To change it
for every session, `/spend set away <amount>` or `off`.

If typing does not release it, run `/spend away off` and report it: the engine
is then not saying that your prompts are typed, which the away limit goes by.

### I want no limits

**Fix:** `/spend set task off`, and `off` for `daily`, `weekly`, `monthly` and
`away`. For a project's budgets, `/spend set weekly off here` and
`monthly off here`. If you set them, `off` for `steps`, `minutes`, `window`,
`ask` and `fanout` too. A task started with `/spend $8 <task>` keeps the limit
it was started with.

## Figures

### "Today" jumped when I installed Cost Guard

**Cause:** the first time a running session is counted, its whole cost so far is
added to today.

**Fix:** none; it happens once per session that predates the mod.

### Figures do not match my invoice

**Cause:** figures are client-side estimates. Rates, rounding and anything
billed outside Claude Code differ.

**Fix:** treat the invoice as correct. If you have a negotiated rate,
`/spend set discount <percent>`. To bring later figures into line with a month's
invoice, `/spend reconcile <month> <amount>`.

### "An API key is set in this shell"

**Cause:** your plan is set to subscription and the variable `ANTHROPIC_API_KEY`
is set where Claude Code was started. Claude Code may bill work to that key, and
always does in a `claude -p` run.

**Fix:** run `/status` to see which is in use. If you mean to use your plan,
unset the variable in that shell. If you pay by key, run `/spend set plan api`.
The notice is given once and not again while the key stays.

### "Cost Guard has no price for ..."

**Cause:** a model answered that is newer than this release's price list, or
that it does not know. What Cost Guard prices itself for that model (past chats,
cache figures, the shares in `/spend why`) is priced as Sonnet 5.6, which is a
guess. Live spend comes from Claude Code and is not affected.

**Fix:** update Cost Guard, or add the model to `prices.json`; `/spend prices`
shows the format and lists every model priced by guess. The line is said once
for each model.

### Dollars show with ≈

**Cause:** the cost basis is a subscription plan, where dollars are an
API-equivalent.

**Fix:** none; change the basis with `/spend setup` if it is wrong.

### "Today" is lower than I expect

**Cause:** totals cover this computer only.

## Estimates

### Estimates are far off

**Cause:** little history, or history that does not resemble your current work.

**Fix:** run `/spend learn` once. Answer the feedback question when it appears.
Check the scorecard in `/spend report`: estimates settle as tasks accumulate.

### `/spend <task>` is slow to show the estimate

**Cause:** it waits for the small model's reading, for up to eight seconds, and
up to ten more for a rewrite of a vague request.

**Fix:** `/spend set sizing off` removes the first wait; `/spend set tips off`
removes the second.

### The estimate says "starter figures"

**Cause:** fewer than five past tasks of this kind are recorded, and fewer than
ten in all.

**Fix:** none needed; or run `/spend learn`.

## Feedback and tips

### The feedback question stopped appearing

**Cause:** it was dismissed three times in a row and turned itself off.

**Fix:** `/spend set feedback on`.

### A tip stopped appearing

**Cause:** that kind of tip was declined three times and never accepted.

**Fix:** `/spend tips` shows which kind is muted, and `/spend tips reset <kind>`
brings it back. ADR-004 lists the lack of such a command as a known gap; from
0.7.0 it is closed.

### I was asked about a lapsed cache sooner, or later, than five minutes

**Cause:** Cost Guard goes by Claude Code's own reading of the chat's cache. On
a subscription within your plan's usage the cache is kept an hour, so the
question comes after an hour. On usage credits, an API key or a cloud provider
it is kept five minutes. Something that read the chat while you were away renews
it, and then nothing is asked.

**Fix:** none needed. `/spend prices` says how long this chat's cache is kept.
`/spend tips off cache` stops the question.

### A lower-effort tip cost more than it saved

**Cause:** on Fable 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5 and later, a change of
effort keeps the prompt cache, and Cost Guard offers the tip on long chats for
that reason. A session run with `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` set, or
an organisation under a HIPAA configuration, loses the cache on a change of
effort all the same, which Cost Guard cannot see.

**Fix:** `/spend tips off effort`, and `/spend rules off effort` if the rule is
on.

### "Use Sonnet" was pressed but the task seems to cost the same

**Cause:** the first request on the new model re-reads the chat at full price,
because it cannot reuse the prompt cache.

**Fix:** expected; the saving comes on later requests. On a task that is nearly
finished, switching can cost more than it saves.

## Reports

### `/spend export` does not open a browser

**Cause:** the operating system's opener failed or is blocked.

**Fix:** open `~/.claude/cost-guard/dashboard.html` by hand.

### The report shows no tasks

**Cause:** no task has finished since installation. Tasks from `/spend learn`
feed estimates but do not appear in the task list.

## Getting help

Open an issue in the repository with:

- the Cost Guard version (in `/plugin`) and the Claude Code version
  (`claude --version`);
- what you did, what you expected, what happened;
- the exact text of any message.

Read the ledger and dashboard before attaching either: both hold the first 160
characters of your prompts.
