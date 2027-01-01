# User Guide

Cost Guard works without being asked. This guide explains what it shows, what
each command does, and how to read its figures.

## Contents

- [Orientation](#orientation)
- [The band](#the-band)
- [When a task reaches its limit](#when-a-task-reaches-its-limit)
- [Pricing a task before it starts](#pricing-a-task-before-it-starts)
- [Budgets](#budgets)
- [A session left running](#a-session-left-running)

- [How you pay](#how-you-pay)
- [Estimates and how they learn](#estimates-and-how-they-learn)
- [Tips](#tips)
- [Profiles](#profiles)
- [Reports](#reports)
- [Commands](#commands)
- [Settings](#settings)
- [Reading the figures correctly](#reading-the-figures-correctly)

## Orientation

A **task** is one prompt and everything Claude does to answer it, including
subagents. Every task gets:

- an **estimate**: a likely cost and an 80% figure (four tasks in five should
  cost no more);
- a **limit**: $5 unless you change it;
- an **actual cost**, measured when the task ends.

Most tasks are small and Cost Guard shows nothing for them.

## The band

One line above the prompt, shown for a task estimated at $1 or more, or one that
has grown to $1. A task started with `/spend <task>` always shows it.

```
▰▰▰▱▱▱▱▱ $1.84 of $5.00 · est $1.20 · today $6.10
```

- The bar is spend against the limit. It is green, turns amber at 75%, and red
  at the limit.
- `est` is the likely cost.
- `today` is everything spent today on this computer, and your daily budget if
  you set one.
- On a long chat the line can end with
  `re-reading the chat costs about $0.36 a step`. Every request reads the whole
  chat again, and this is what that reading costs each time. It shows when it is
  a large part of a step, and it is the figure `/compact` would cut.

When no large task is running, the band appears only if a daily, weekly or
monthly budget is 80% spent, or on a subscription a plan limit is 80% used.

## When a task reaches its limit

Before a model request that would pass the limit, the task pauses and asks.

| Choice           | What happens                                                               |
| ---------------- | -------------------------------------------------------------------------- |
| Add $1           | The limit rises by $1 and the task continues                               |
| Wrap up          | The task is told to say where it got to, and then stops                    |
| Finish on Sonnet | The rest of the task runs on Sonnet, and the limit rises by half           |
| Add $5           | Offered in place of Finish on Sonnet, on a chat already on Sonnet or Haiku |
| Stop the task    | The turn ends with a note of what was spent                                |
| Other            | Type an amount to add, such as `3`                                         |

"Wrap up" is for a task you do not want to pay more for but do not want to lose
the thread of. It tells the task to make no more tool calls and to reply with
what is done, what is not, and the next step. The main chat gets two more
requests for that and is then stopped, so the limit is passed by a little, on
purpose. The task is logged as stopped at its limit. To double a limit instead,
type the amount under Other.

Under Other, type the amount and nothing else: `3`, `$2.50` or `add 3`. Anything
else typed there stops the task. Closing the question without answering stops
the task. After a stop, your next message starts a new task with a fresh limit.

### When nobody is there to answer

A question cannot wait for ever, and in some runs it cannot be asked at all.
What Cost Guard does then is yours to choose in advance:

| `/spend set nobody` | What happens at a limit                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `wrapup` (default)  | The task is asked to say what is done, what is not, and the next step. It may make the two requests that takes, and then stops              |
| `sonnet`            | A task on Opus or Fable carries on on Sonnet, once, with half its limit again. At a budget, or once it is on Sonnet, it is asked to wrap up |
| `stop`              | The task stops where it stands                                                                                                              |

It applies in two cases:

- **A question nobody answers.** After an hour the choice is applied, so that a
  session you have walked away from is not held for good. You are told by a
  toast, and outside the terminal with `notify` on. If the question is still on
  your screen when you come back, it no longer does anything: send a message to
  carry on. `/spend set unattended 30` changes the wait to 30 minutes, and
  `/spend set unattended off` waits as long as it takes.
- **A run with no screen**, such as `claude -p`, a script or a job in CI. Nobody
  can be asked, so no question is asked and the choice is applied at once.

Closing a question yourself is still a stop: you were there.

Where the task goes no further, a note is left in
`~/.claude/cost-guard/handoff.md`: the task, which limit it met, what it had
spent, what was done, and the command to resume it. The file is replaced each
time. With `prompts` off it names the task by its kind and holds no folder.

Some things the choice does not change. A task that has made no request, as when
a budget is already spent, is not started. A task that would be asked about
before it starts (`ask`, or whether it fits your plan limit) is not started
either. At the count of subagents, `wrapup` and `sonnet` start no more and let
the task carry on. In a run with no screen the question about a lapsed cache is
not asked, and the message is sent.

For scripts, set the task limit you want first with `/spend set task <amount>`,
or `off`: it is $5 unless changed.

Raising limits often is a sign the default is low. After three raises Cost Guard
suggests a higher default, and starts counting again.

You do not have to wait for the question. `/spend limit 10` sets the limit of
the task that is running to $10, `/spend limit off` removes it, and
`/spend limit` alone says what it is. The change is for that task only.
`/spend set task 10` changes the limit every task gets, and a task that is
running takes it too, unless it was started with `/spend <task>` and has the
limit chosen there.

## Pricing a task before it starts

```
/spend migrate the billing module to the new client
/spend $8 migrate the billing module to the new client
```

The pane shows the estimate, what it is based on, and buttons to start with a
limit, start on Sonnet where that would be cheaper, start with no limit, or "Not
now". With `$8` the limit is $8; without it, Cost Guard suggests one a little
above the 80% figure.

If the request is vague, the pane offers a tighter wording. **Use this prompt**
starts the task with it, **Edit it** puts it in your prompt box, **Keep mine**
dismisses it. Bracketed placeholders such as `[file]` mark details the rewrite
could not know.

## Being asked before an expensive task

`/spend <task>` prices a task when you think to ask. To be asked without having
to think of it:

```
/spend set ask 10
```

A prompt estimated at $10 or more is then held before its first request, and you
choose: start with a limit, start on Sonnet if that applies, start with no
limit, or cancel. Cancelling spends nothing; send the prompt again, or reword
it, when you are ready.

The first request of every prompt waits for the small model's reading while this
is on, usually a second or two and at most eight. That is the price of asking
about the right tasks. `/spend set ask off` turns it off, which is the default.

## Budgets

| Budget             | Set with                                            | At the limit                                   |
| ------------------ | --------------------------------------------------- | ---------------------------------------------- |
| Default task limit | `/spend set task 5`                                 | Pauses and asks                                |
| One task           | `/spend $8 <task>`                                  | Pauses and asks                                |
| Daily              | `/spend set daily 25`                               | Pauses and asks: add $5, ignore today, or stop |
| Weekly or monthly  | `/spend set weekly 100` or `/spend set monthly 400` | Pauses and asks: carry on today, or stop       |

Use `off` in place of an amount to remove a budget. A weekly and a monthly
budget can both be set, so a month's amount can be held to so much a week. A
task pauses at whichever is reached, and "Carry on today" lets it past that one
and not the other. An answer at a budget holds in every session until midnight:
once one session has been told to add to a budget, ignore it or carry on, the
others do not ask. A question already on screen in another session stays until
it is answered. The pane shows pace for each: projected spend, and the day the
budget runs out at the current rate.

A budget is checked before each request is sent, and the request is taken to
cost what the last one did. A task pauses before the request that would bring
spend to a budget or past it, and the question says so: "the next step would
pass it". A request that costs more than the one before can still take spend
past a budget; the question then says the budget has been reached. What other
sessions have spent is counted as each of your prompts starts.

**A budget for one project.** Add `here` to give the project you are in a budget
of its own: `/spend set weekly 50 here`, or `/spend set monthly 200 here`. It is
checked beside the budget over everything: a task in that project pauses at
whichever is reached, and work in other projects is not counted toward it. The
pane shows it as "This week in billing". A project is the repository, so a
worktree or a subfolder of it counts toward the same budget. `off here` removes
it. Each budget counts the project's spend from the day it was set, so spend
from before then, or under another budget for the same project, is not counted
toward it. When a project's last budget is removed, what Cost Guard kept for it
goes too.

Daily and longer budgets give one notice at 80%. To be told earlier, or more
than once, choose the shares: `/spend set warn 50,80` gives a notice at half and
again at 80%. A budget that passes two shares in one go gives one notice.
`/spend set warn off` gives none.

With a weekly or monthly budget over everything the pane also says what is safe
to spend today: "Safe to spend today: $8.00, $5.60 of it left". It is what was
left of the budget when the day began, shared evenly over the days left, today
among them. Spend more and tomorrow's figure is lower; spend less and it is
higher.

Whether or not you set a budget, one notice comes on a day that has cost more
than twice a usual day for you. A usual day is the middle one of the days you
spent anything on among the last fourteen, so weekends off do not count. Nothing
is said until there are five such days, or below the band's $1 threshold, or
with `tips` off.

### A limit that follows the estimate

`/spend set task auto` gives each task a limit from its own estimate, in place
of one amount for every task: twice the 80% figure, rounded up to the next
$0.50. A small task then pauses long before $5, and a large one is not
interrupted at $5.

The limit can move a moment after a task starts, when the small model's reading
arrives. Once a task has paused and asked you, its limit no longer moves on its
own: your answer applies to the figure you were shown. `/spend set task 5` goes
back to one limit for every task.

These limits are only as good as the estimates. With little history the
estimates are starter figures, so look at the scorecard in `/spend report`
before relying on them.

## A session left running

A task's limit is on one turn. A session can spend with nobody at the keyboard
and never meet it: a `/loop` fires every half hour, a schedule wakes the chat, a
background agent finishes and the chat carries on by itself. The away limit is
for that.

Cost Guard counts what a session spends **by itself**: in turns nobody typed,
and in requests made after a turn has ended, such as subagents still at work. At
$25 the session is held. The request that would pass the limit is not sent, and
the turn ends with:

```
Cost Guard stopped this: nobody has typed since 22:14, and the session has
since spent about $24.10 by itself, against an away limit of $25.00. Type
anything to carry on, or raise the limit first with /spend away <amount>.
```

Nothing is asked, since nobody is there to answer. While the session is held,
each turn that starts itself is stopped before its first request and costs
nothing. When you next type, the session carries on, the count starts again from
nothing, and one line says what happened:

```
While you were away: Cost Guard held this session at 02:04, after it had spent
about $24.10 by itself, across 6 turns that started themselves. 4 more were
stopped at no cost.
```

**What counts as you being there:** a prompt you type or send from Remote
Control, any `/spend` command, an answer to one of Cost Guard's questions, and
the button that starts a `/spend` task. A turn you started is yours however long
it runs and whatever it spends: only the task limit and your budgets apply to
it. A prompt typed while another turn is running makes the next turn yours too.

**What does not:** a `/loop` or a schedule firing, a background task or agent
reporting in, a message from another session or another plugin, and a question
that was closed or left unanswered.

**Leaving a job running on purpose:**

```
/spend away 100        this session may spend $100 by itself
/spend away off        no away limit for this session
/spend away            what the limit is
/spend set away 50     the limit for every session
/spend set away off    no away limit at all
```

Each session has its own count. Typing in one does not release another. With
`notify` on, a notice is sent when a session is held.

Two things to know. If you start a long job with background agents and walk
away, the turns they wake count as nobody's, so a big job can be held: raise the
limit for that session before you leave. And in a run with no screen
(`claude -p`), the prompt the run was started with counts as you; turns that
follow by themselves in the same run do not.

## How you pay

`/spend setup` asks four questions: how you pay, the default task limit, a daily
budget, and a longer budget. On a subscription it asks a fifth, about the 5-hour
limit. It ends by asking which [profile](#profiles) fits your work; closing that
question keeps the one you have.

- **API list prices** (default): figures are dollars at published rates.
- **Discount**: list prices less a percentage. Also `/spend set discount 15`.
- **Subscription plan**: you do not pay per token, so dollars are shown with ≈
  as an API-equivalent, and the pane shows your use of the plan's five-hour and
  seven-day limits.

On a subscription, Cost Guard also says once when a plan window passes 80% and
when it resets, and shows it in the band.

Where a limit will be full before it resets at the pace so far, the pane and the
notice say when: "5-hour 80% (resets 14:30, full about 13:40 at this pace)". It
is a rough figure. It takes the pace since the window began and assumes it
holds, and it says nothing in the first tenth of a window, when there is too
little to go on.

### Matching an invoice

Cost Guard's figures are estimates and seldom match the bill exactly. If they
are off by much the same share each month, you can correct for it. Give a month
that is over and what its invoice came to:

```
/spend reconcile 2026-11 412.50
```

Cost Guard says what it counted for that month and how far the invoice is from
it, and asks whether to count every cost higher or lower by that share from now
on. Days already counted stay as they were. `/spend reconcile off` removes the
correction, and the settings line shows one while it is set.

It is only as good as the comparison. If some of that month was spent on another
computer, or under a different discount, the correction is wrong; an invoice
more than double or less than half of what was counted is refused for that
reason. It does not apply on a subscription, where the bill is not by the token.

You can reconcile again with a later month, and the new correction is worked out
on top of the one that month was counted under. Doing the same month twice
changes nothing. A month during which the correction changed cannot be used, nor
one from more than about four months ago, since daily totals are kept for 120
days. Estimates drawn from tasks learned before a correction stay in the old
dollars until newer tasks replace them.

### Subscription, or API and Enterprise

A subscription has usage limits: one over five hours and one over a week. API
and Enterprise use is paid by the token and has none. Cost Guard needs to know
which you are on, because on a subscription the 5-hour limit, not dollars, is
what stops your work.

Say which in `/spend setup`, or change it at any time:

```
/spend set plan subscription
/spend set plan api
```

`api` covers Enterprise too. Nothing else changes when you switch: budgets,
totals and history stay as they are.

**A key beside a subscription.** If your plan is set to subscription and your
shell has `ANTHROPIC_API_KEY` set, Claude Code may bill that key and not your
plan, and in a run with `claude -p` it always uses the key. Cost Guard says so
once, as a session starts or in the reply to `/spend set plan subscription`, and
not again while the key stays: many people keep one for other tools. It is said
again if the key goes away and comes back, or the plan is changed to `api` and
back. `/status` shows which is in use. Cost Guard looks only at whether the
variable is set, never at what it holds, and it cannot tell which of the two a
session is in fact billed to. In a run with no screen the notice cannot be seen.

### A task's share of the 5-hour limit

On a subscription you can hold each task to a share of the 5-hour limit:

```
/spend set window 20
```

A task that has used 20% of the limit then pauses and asks.

| Choice            | What happens                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| Allow another 20% | The task may use that much again, and continues                                                                  |
| Wrap up           | The task is told to say where it got to, and then stops                                                          |
| Finish on Sonnet  | The rest of the task runs on Sonnet, with half the share added. Not offered on a chat already on Sonnet or Haiku |
| Stop the task     | The turn ends                                                                                                    |
| Other             | Type a percentage to allow, such as `10`                                                                         |

The share is counted in percentage points of the limit, from where it stood when
the task started. `/spend set window off` removes it. It is off unless you set
it, and it does nothing without a subscription. A change applies from the next
task.

### Will it fit?

On a subscription, what runs out is the 5-hour limit, and a dollar figure does
not say whether a task will fit in what is left of it. Cost Guard learns that
from your own work. As each task starts and ends it reads where the limit
stands, and keeps how far it moved. From your last fourteen days it works out
what one percent of the limit has cost you.

With that, `/spend <task>` says both:

```
Estimate for this debug task: about ≈$0.90, and 80% of similar tasks cost under
≈$2.80 (from starter figures); some 4 to 11% of your 5-hour plan limit; 31% is
left.
```

And before an ordinary prompt's first request, if the task looks too big for
what is left, you are asked: **Start it** or **Cancel**. Closing the question
cancels. Nothing is spent until you answer. A task started from `/spend <task>`
is not asked, since you saw the share. `/spend set fit off` turns the question
off and leaves the share in the estimate. `/spend why` says what share the last
task used.

It is rough, and why:

- The limit is reported in whole percent, so it takes five tasks and ten points
  between them before anything is shown.
- What moved the limit while a task ran is taken as the task's. Another session
  or device working at the same time makes a task look dearer than it was.
- An offer that changes what counts against the limit, or a change of model,
  changes what a percent costs. Tasks older than fourteen days are left out for
  that reason.
- The limit is read only once a session has made a request, so a session's first
  task is not asked about.

### Why is my limit going so fast today?

The same readings answer another question. For each day, Cost Guard knows how
many points of the 5-hour limit your tasks used for each dollar of work. When
today's figure is half as much again as the middle of your last two weeks, or
more, `/spend why` and `/spend report` say so:

```
Today each dollar of work has used about 2.0 times as much of your 5-hour plan
limit as usual: 2.0 points a dollar against 1.0 over the last two weeks. What
differs in today's tasks: 50% of the input was new to the prompt cache, against
a usual 10%; subagents were 60% of the cost, against a usual 10%. These are
rough figures, from readings in whole percent.
```

It looks at four things, in this order: how much of the input was new to the
prompt cache (a lapsed cache, or many fresh chats), how much of the cost was
subagents', how much went on re-reading long chats, and how much ran on Opus or
Fable. One is named when its share of today's work is 15 points above its usual
share.

Where none of them differs, it says so, and that work in another session or on
another device, or a change in what your plan counts, would look the same. It
cannot see either of those.

It stays quiet unless there is enough to go by: three tasks and ten points
today, and five earlier days in the last fourteen that each used five points or
more. Silence means "not enough on record, or nothing unusual", not "all is
well".

### How long a task may run

On a subscription a dollar limit means little, and a task stuck in a loop is
better caught by how long it has gone on. Two limits do that, on any plan:

```
/spend set steps 60
/spend set minutes 30
```

`steps` is the number of model requests one task may make, its subagents'
included. `minutes` is how long it may run. At either, the task pauses and asks:
allow as many again, wrap up, or stop. Under Other you can type how many more to
allow. Time spent waiting for your answer is not counted against the minutes you
then allow. Both are off unless you set them, and `off` in place of the number
removes one. A change reaches a task that is already running.

### Your own prices

If you have negotiated rates, or use a model newer than this release, put a
`prices.json` in `~/.claude/cost-guard/`:

```json
{ "models": { "opus-5-5": { "input": 4, "output": 20, "cacheRead": 0.2 } } }
```

Figures are dollars per million tokens. A name matches any model id that
contains it, in fast mode as at standard speed. The file is read when a session
starts, and again each time you run `/spend prices`. It affects everything Cost
Guard prices itself: past chats, the chat-length part of an estimate, cache
figures, the Sonnet and effort tips, the cache question and the shares in
`/spend why`. Live cost still comes from Claude Code. The file is looked for
under your home folder: `CLAUDE_CONFIG_DIR` is not honoured.

### The prices in use

`/spend prices` shows what Cost Guard prices with:

- the day its price list was last checked against the vendor's;
- the current model of each family: input, output and a read from the prompt
  cache, with fast mode and the price for a long prompt where a model has them;
- what a write to the cache costs: 1.25 times the input price where it is kept
  five minutes, twice where it is kept an hour;
- how long this chat's cache is kept, as Claude Code reports it. That is an hour
  on a subscription within your plan's usage, and five minutes on usage credits
  past it, an API key or a cloud provider, unless you have set it;
- every model priced by guess, in this session or in your past chats;
- your own `prices.json`, where there is one, and whether it could be read.

A model the list does not have is priced as Sonnet 5.6, which is a guess. The
first time such a model answers, one line says so. It is said once for each
model, and the report and `/spend prices` go on naming it. Add the model to
`prices.json` and the guess is gone. Fast mode on a model with no fast price
here is priced at that model's standard rate. The report names it as "model in
fast mode", and `/spend prices` lists it on a line of its own.

## Estimates and how they learn

- **Sizing.** A small model reads each prompt and names its kind (research,
  code, debug, review, docs, data, other) and size (small, medium, large). Turn
  this off with `/spend set sizing off`; estimates then use keywords.
- **History.** The estimate comes from your past tasks of the same kind, size,
  model and effort where there are at least five, and from broader groups where
  there are not. With little history it uses starter figures. When the last 90
  days hold ten or more tasks, only those are used, so the estimate follows how
  you work now.
- **This chat.** Every request reads the whole chat again, so the same task
  costs more in a long chat. The estimate adds that for the chat you are in, and
  says so ("with this chat's length counted"). A fresh chat, or `/compact`,
  brings it down.
- **Past chats.** Typing `/spend learn` gives Cost Guard your permission: it
  reads your last 30 days of Claude Code chats on this computer to seed the
  history, with no further question. The first time, the estimate pane also
  asks, with "Yes, learn from my chats" and "Not now". It reads at most 600
  files, the most recently used first. `/spend forget` deletes what it learned
  from them, and keeps what it learned from tasks it tracked itself. Run while
  that reading is still going, it also means nothing from the reading is kept.
- **Feedback.** When a task cost far more or less than estimated, or was stopped
  at its own limit, the band asks one question.

| Answer                                 | Effect                                                |
| -------------------------------------- | ----------------------------------------------------- |
| Bigger than usual / Smaller than usual | That task is left out of future estimates             |
| Estimate was off                       | That task counts three times                          |
| Limit was too low                      | Counts toward a suggestion to raise the default limit |
| Task ran away                          | That task is left out of future estimates             |
| Dismiss                                | Nothing; three in a row turn the question off         |

`/spend set feedback on` turns the question back on.

## Tips

| Tip                    | When                                                                                                                                       | Action                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Use Sonnet             | A routine task would run on Opus or Fable, and Sonnet would still be cheaper after reading the chat again                                  | One press switches this task                                                                                                                                       |
| Use medium effort      | A small task above medium effort                                                                                                           | One press switches this task                                                                                                                                       |
| Use high effort        | A mid-sized task above high effort                                                                                                         | One press switches this task                                                                                                                                       |
| Re-reading a long chat | 40% or more of a task's cost went on re-reading a chat of 150K tokens or more                                                              | Run `/compact`, or start a fresh chat                                                                                                                              |
| Cache had lapsed       | The chat has sat idle longer than its cache lasts, before a task or part-way through one, and the next request would cost $1 or more extra | Asked before it is sent, on a chat of 60,000 tokens or more: send it, or stop and run `/compact` first. Where nothing was asked, a note after the fact, once a day |
| Tighter prompt         | A `/spend` request is vague                                                                                                                | Use, edit or keep yours                                                                                                                                            |

For an ordinary prompt, the Sonnet and effort tips show only for a task
estimated at the `alert` amount ($1) or more, and only with `sizing` on. A
`/spend <task>` offers Sonnet whatever the estimate.

The effort tips cost nothing to take on Fable 5.1, Opus 5.5, Sonnet 5.5, Haiku
5.5 and later: the new level applies from the next message and the chat is still
read from the prompt cache. On an earlier model each effort level has a cache of
its own, so a change writes the whole chat again, and there the tip is made only
where that would be a small part of the task.

The question about a lapsed cache goes by Claude Code's own reading of the
chat's cache: whether it is still warm, how long it is kept, and how much the
next message would write again. Nothing is asked after `/compact`, when the chat
that would be written is a new and shorter one.

A kind of tip you decline three times and never accept stops appearing.
`/spend tips` lists the kinds (`model`, `effort`, `rewrite`, and the two notes
`compact` and `cache`) with how often you took or declined each.
`/spend tips reset model` brings one back and clears its counts;
`/spend tips off cache` stops one kind and leaves the rest.
`/spend set tips off` turns all tips off.

**Standing rules.** If you take the same tip every time, you can stop being
asked. After you have pressed "Use Sonnet", or an effort tip, three times, the
band offers "Always" beside it. With the rule on, a prompt the tip fits starts
on Sonnet, or at the lower effort, by itself, however small the task is. The
band says so, "This task is on Sonnet by your standing rule", and "Undo for this
task" puts that one task back. `/spend rules` lists the two rules and whether
each is on, and `/spend rules off model` turns one off; `on` turns one on
without waiting for the third time.

A rule acts only where the tip would fit, though the band's $1 does not apply to
it: on a routine task, in a chat short enough that switching model costs less
than it saves. It never moves a task to a dearer model or more effort, and it
leaves `/spend <task>` alone, where you choose how to start. While a rule is on,
the first request of each prompt waits a moment for the small model's reading,
since the rule needs it. Rules do nothing with `tips` or `sizing` off.

## Profiles

A profile is a set of starting points for one kind of work. There are four.

| Profile      | For                                              | A task's limit | Sonnet is offered for                                      | Put first                    |
| ------------ | ------------------------------------------------ | -------------- | ---------------------------------------------------------- | ---------------------------- |
| Daily driver | Mixed work                                       | $5             | Small tasks; mid-sized ones that are not code or debugging | Nothing: what saves the most |
| Developer    | Code, debugging and review                       | $5             | Small tasks; mid-sized docs and review                     | Effort offers, vague prompts |
| Operations   | Scripts, logs, configuration and many short jobs | $3             | Small and mid-sized tasks of every kind                    | Sonnet offers, effort offers |
| Research     | Research, review, investigation, docs and data   | $8             | Small tasks only                                           | Long chats                   |

You start on Daily driver, which is what Cost Guard has always done, and nothing
changes until you pick another.

- `/spend profile` shows the profile in force, how it was chosen and what it
  sets.
- `/spend profile research` changes the profile used everywhere.
- `/spend profile research here` sets one for the project you are in, and for
  folders below it. `/spend profile clear here` takes it away. Where a project's
  profile is not the one used everywhere else, the band names it.

A change waits for the next task: the one that is running keeps the profile it
started with.

**Choosing one.** There are three ways.

- `/spend profile <name>`, at any time.
- `/spend setup` ends by asking which profile. Closing that question keeps the
  one you have, and saves the answers before it.
- After `/spend learn` has read your past chats, and if you have not chosen a
  profile, it asks how you want to choose: pick by hand, stay on Daily driver,
  or have one proposed. A proposal sends the small model the openings of up to
  200 of your most recent past prompts, once, and keeps none of them. They come
  from every project and go to the provider this session uses; if you have used
  more than one provider and that matters, pick by hand. It is shown with what
  your past tasks were ("75% of your past tasks were research, 25% code"), which
  Cost Guard counts itself, and you keep it or pick another. If the small model
  gives no usable answer, the profile is worked out from the kinds of your past
  tasks, where there are at least 20.

`/spend forget` puts a profile that came from your past chats back to Daily
driver. One you picked yourself stays.

**The limit.** A limit you set yourself, with `/spend set task` or in setup,
wins over any profile's. `/spend set task profile` gives the limit back to the
profile. With `/spend set task auto` the limit follows each task's estimate and
the profile's is not used.

A profile changes nothing you have spent, no budget, and nothing estimates have
learned. Its figures are first drafts and will be gone over against real use.

## Reports

- `/spend` — today, budgets, a 7-day sparkline, the current task.
- `/spend report` — 14 days of daily spend, recent tasks with estimate against
  actual, the weekly digest, and the accuracy scorecard. With more than one
  session at work today it also says where today's spend came from: see "Several
  sessions at once" below.
- `/spend why` — where the last finished task's money went.
- `/spend report text` — the report's figures as plain text: today, 7 and 30
  days, the week by kind, project, branch, model and effort, the cache, the
  week's habits, and how good the estimates have been. In a session with no
  screen (`claude -p`), `/spend` and `/spend report` answer this way by
  themselves. It names project folders and git branches, and holds no prompt
  text.
- `/spend export` — the same as an HTML page, saved to
  `~/.claude/cost-guard/dashboard.html` and opened in your browser.

The **weekly digest** lists the last seven days by kind and up to three habits
with a rough weekly saving. The exported page also lists the three costliest
tasks.

You do not have to open the report to hear about it. On the first session of
each week, one note says what last week cost and, if a habit stood out, names it
and what it would save. The note covers Monday to Sunday; `/spend report` covers
the last seven days, so the two can differ. `/spend set tips off` turns the note
off with the other tips.

**Yesterday.** On the first session of a day, one line says what yesterday cost
and over how many tasks. It is left out after a day that stayed under the band's
$1, on a Monday when last week is told instead, and with `tips` off.

**Keeping the ledger in order.** Tasks are logged to one file a month in
`~/.claude/cost-guard/`, named `ledger-2026-12.jsonl` and so on. To drop old
ones, `/spend prune 90` removes every task older than 90 days, after showing how
many and asking. It cannot be undone. What each day cost in all, and what
estimates have learned, are kept elsewhere and are not touched; a dashboard or
export you saved earlier still holds the old tasks until you save it again.

**By project.** Each task is logged with its project: the main folder of the
repository the session is in, or the session's own folder outside a repository.
The week is shown by project, by the folder's name. Tasks from before 0.5.0 have
no project.

**By branch.** Each task is also logged with the git branch that was checked out
when it started, so the report can say what a feature branch has cost this week:
"By branch in billing: feat/login $2.50, main $1.00". It covers the project the
session is in, since a branch means nothing outside its own repository. A task
that changes branch part-way stays under the one it started on. Cost Guard reads
the branch's name from `.git/HEAD` in the folder the session was started in, and
reads nothing else there. A session started in a subfolder of a repository
records no branch. With `prompts` off no branch is logged.

**By model and effort.** The week is also shown by model family and by effort
level, so you can see what each costs you in practice. A task that changed model
or effort part-way is counted as "mixed", and a task logged before these were
recorded as "unknown".

**Prompt cache.** The report shows what share of your input was read from the
prompt cache over the last seven days, roughly what that saved against uncached
input, and roughly what writing the cache cost. A low share on long chats
usually means long pauses: the cache lapses and is written again.

**For other tools.** `/spend export json` saves `export.json`;
`/spend export csv` saves `tasks.csv` and `days.csv`. All go to
`~/.claude/cost-guard/`. They hold the openings of your prompts and your project
folders' paths.

The **scorecard** shows the share of finished tasks that cost no more than their
80% figure. About 80% means the estimates are well calibrated. Much lower means
they run low; much higher means they run high.

**Why a task cost what it did.** `/spend why` explains the last finished task in
a few lines:

```
Last task: fix the failing login test
$3.60 over 3 requests, 1 by a subagent, about 57% of the cost. Estimate $0.90.
The costliest request was about 57% of it.
Input: 50% read from the cache, 0% written to it, 50% new; 20k tokens of output.
Largest context in the main chat: 100k tokens.
Shares are rough, priced from token counts. The total comes from Claude Code's figure, at your cost basis.
```

A large share for subagents points at fan-out; one request that is most of the
cost points at a single very large read or reply; a low share read from the
cache on a long chat points at pauses that let the cache lapse. The shares are
left out when any request did not report its token counts, since they would then
be shares of only part of the task.

### Several sessions at once

Budgets are shared by every Claude Code session on this computer: a terminal in
each worktree, a background agent, a script beside a chat. Where a budget is
set, each session looks at what all of them have spent just before it sends a
request, so one session's spending pauses the others in time. Sessions that send
at the very same instant can each go over by one request; that is as tight as it
gets.

Once today's finished tasks come from more than one session, the report adds a
line:

```
Today by session: this session $3.20, 9f8e7d6c $1.10
Today by branch in billing: feat/refunds $2.90, main $1.40
```

Another session is named by the first eight characters of its id. The branch
line appears once there are two branches today in the project you are in, which
is how worktrees show up. On a subscription each part also gives its share of
the 5-hour limit. These lines count finished tasks, so a task still running is
in "Today" and not yet in them. With `prompts` off no branch is recorded, and
there is no branch line.

## Commands

| Command                             | What it does                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| `/spend`                            | Open the pane                                                                     |
| `/spend <task>`                     | Estimate the task, then choose how to start it                                    |
| `/spend $5 <task>`                  | Same, with a $5 limit                                                             |
| `/spend limit <amount>`             | Change the limit of the task that is running; `off` removes it                    |
| `/spend away <amount>`              | What this session may spend with nobody typing; `off` removes it; alone, shows it |
| `/spend setup`                      | How you pay, default task limit, daily and longer budgets                         |
| `/spend set <name> <value>`         | Change one setting                                                                |
| `/spend why`                        | Where the last finished task's money went                                         |
| `/spend prices`                     | The prices in use, this chat's cache lifetime, and any model priced by guess      |
| `/spend tips`                       | Each kind of tip; `off <kind>` stops one, `reset <kind>` brings it back           |
| `/spend rules`                      | What is done without asking; `on <kind>` and `off <kind>` change it               |
| `/spend profile`                    | The profile in force; a name changes it, `here` for this project alone            |
| `/spend report`                     | The report in the pane; `/spend dashboard` does the same                          |
| `/spend report text`                | The report as text, for a script or a log                                         |
| `/spend export`                     | The report as an HTML page                                                        |
| `/spend export json` / `csv`        | Tasks and daily totals as files for other tools                                   |
| `/spend learn` / `forget`           | Use, or stop using, your past chats for estimates                                 |
| `/spend prune <days>`               | Remove tasks older than that from the ledger, after asking                        |
| `/spend reconcile <month> <amount>` | Set a month beside its invoice and correct by the difference; `off` removes it    |
| `/spend stop`                       | Stop watching the current task                                                    |
| `/spend help`                       | List the commands, and say how old the prices and tips are                        |

## Settings

| Name                 | Values                                   | Default | Meaning                                                                                                                                                                                 |
| -------------------- | ---------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `task`               | dollars, `auto`, `profile` or `off`      | profile | Limit on every task; `auto` takes it from each task's estimate, `profile` from the profile in force, which is $5 on Daily driver                                                        |
| `ask`                | dollars or `off`                         | off     | A prompt estimated at or above this is asked about before it starts                                                                                                                     |
| `steps`              | a whole number or `off`                  | off     | The most model requests one task may make before it pauses and asks                                                                                                                     |
| `minutes`            | a whole number or `off`                  | off     | The most minutes one task may run before it pauses and asks                                                                                                                             |
| `unattended`         | a whole number or `off`                  | 60      | Minutes a pause question waits for an answer before what `nobody` says is done; `off` waits without limit                                                                               |
| `nobody`             | `wrapup`, `sonnet` or `stop`             | wrapup  | What is done at a limit when nobody can answer: in a run with no screen, or when a question has waited its time out                                                                     |
| `away`               | dollars or `off`                         | 25      | What a session may spend by itself, in turns nobody typed, before it is held until someone types                                                                                        |
| `agent <kind>`       | `haiku`, `sonnet` or `off`               | off     | A cheaper model for one kind of subagent, such as `Explore`. Never moves one to a dearer model                                                                                          |
| `fanout`             | a whole number or `off`                  | 10      | How many subagents one task may start before it is asked whether to start more                                                                                                          |
| `agents`             | a whole number or `off`                  | off     | The most subagents that may run at once                                                                                                                                                 |
| `daily`              | dollars or `off`                         | off     | Daily budget                                                                                                                                                                            |
| `weekly` / `monthly` | dollars or `off`                         | off     | Longer budgets; both can be set                                                                                                                                                         |
| `warn`               | whole percents such as `50,80`, or `off` | 80      | The shares of a daily or longer budget at which a notice is given                                                                                                                       |
| `plan`               | `subscription` or `api`                  | api     | Whether you are on a subscription, with its usage limits, or on API or Enterprise use                                                                                                   |
| `window`             | percent from 1 to 100, or `off`          | off     | On a subscription: the share of the 5-hour limit one task may use before it pauses                                                                                                      |
| `alert`              | dollars                                  | 1       | The band shows for tasks estimated at or above this                                                                                                                                     |
| `discount`           | percent up to 95, or `off`               | 0       | Discount off list prices                                                                                                                                                                |
| `emoji`              | `on` / `off`                             | off     | Emoji marks in the band and pane                                                                                                                                                        |
| `sizing`             | `on` / `off`                             | on      | Small-model reading of each prompt                                                                                                                                                      |
| `feedback`           | `on` / `off`                             | on      | The one-tap question                                                                                                                                                                    |
| `tips`               | `on` / `off`                             | on      | Cost-saving tips                                                                                                                                                                        |
| `notify`             | `on` / `off`                             | off     | A notice outside the terminal when a question is waiting, a task is stopped for want of an answer, a budget passes a notice share, a plan limit passes 80% or a day runs far past usual |
| `fit`                | `on` / `off`                             | on      | On a subscription: ask before a task that looks too big for what is left of the 5-hour limit                                                                                            |
| `prompts`            | `on` / `off`                             | on      | Whether the ledger keeps the opening of each prompt and the project folder's path. Off: a task is logged by its kind and size, its project by the folder's name                         |

"Keep subagents on Sonnet or Haiku" is a plugin setting, changed under
`/plugin`.

**Subagents.** Each subagent starts with nothing in the cache, so a task that
fans out into many of them can cost more than the chat that started them. Two
settings help. `/spend set agent Explore haiku` runs every subagent of that kind
on Haiku; use the kind's name as Claude Code shows it. It only ever moves a
subagent to a cheaper model than it would have run on, so it cannot undo a
choice of Haiku. `/spend set agents 4` allows four subagents at once: a fifth is
refused with a message saying so, and the model can start it when one has
finished. A workflow's agents, teammates and resumed agents are not held to the
number. A fork is left alone by both: it keeps the chat's model and is not held
to the number at once. `off` in place of the model or the number removes either.

**How many a task starts.** The number at once says nothing of how many a task
starts over its whole run. Cost Guard counts those. When a task has started ten
subagents, the eleventh waits and you are asked:

- **Allow up to 20.** The task carries on, and is asked again at twenty, where
  the offer is forty.
- **Any number for this task.** Nothing more is asked of this task. This is the
  answer for a large run you meant.
- **No more for this task.** The task carries on with the agents it has. Each
  further start is refused, with a message the model reads telling it to use
  those it has or do the work itself.
- **Stop the task.**

Under Other, a whole number allows that many more; anything else typed there
stops the task. Closing the question stops the task, as at any limit. With
nobody there to answer, no more are started and the task carries on, unless you
have chosen `/spend set nobody stop`.

Every new start counts while a task is running: ordinary subagents, a workflow's
agents, teammates and forks. An agent being resumed is not counted again, and
neither is a start refused for another reason. Each task has its own count.
`/spend set fanout 25` changes the ten, `/spend set fanout off` asks nothing,
and a task that is running takes the new count. `/spend why` says how many
subagents the last task started.

## What changes what a task costs

This is what Cost Guard's tips are built on. It was written for Opus 5.6, Sonnet
5.6, Haiku 5.5 and Fable 5.2; `/spend help` gives the date it was last gone over
in the version you have.

- **The model.** By list price Fable costs four times what Sonnet does, and Opus
  twice. Haiku is far below all three.
- **Effort.** Effort sets how much the model thinks, how many tools it calls and
  how long a turn takes. Opus and Sonnet start at medium; Fable starts at high.
  Most of what effort buys is had by high: above it the gain depends on the
  task, and the cost always rises. A small, well-specified task seldom needs
  more than medium. At high and above a model thinks even before a one-line
  reply, so a chat left there pays for that on every small turn.
- **A long chat.** Every request reads the whole chat again. Read from the
  prompt cache that is cheap, but it is paid at every step. After a pause longer
  than the cache lasts, the chat is written to the cache again at more than the
  full input price. The cache lasts an hour on a subscription within your plan's
  usage and five minutes otherwise; `/spend prices` says which this chat has.
  `/compact`, or a fresh chat for a new topic, cuts both.
- **Switching part-way.** A change of model makes the new model read the whole
  chat afresh. So does turning fast mode on or off, and, on models before Fable
  5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5, a change of effort. On a short chat
  that is small change. On a long one it can cost more than the cheaper setting
  saves, which is why Cost Guard prices a switch before it suggests one. The
  cheapest moment to change either is the start of a chat.
- **Subagents.** Each subagent starts with nothing cached and builds a context
  of its own, so a few of them can cost more than the main chat. `/spend why`
  gives their share of a task. Cost Guard keeps them off the largest models
  unless you turn that off.
- **Standing instructions.** Lines in your instruction and memory files that ask
  for more are followed closely by the current models, and paid for on every
  task: to be thorough, to delegate, to restructure code as its owner would, to
  report at length. Read those files now and then, and take out what no longer
  has a reason.
- **Asking for polish.** More polished visual work, or written work in full
  detail, is more output. Ask for it when you want it, not as a standing rule.

## Reading the figures correctly

- **Every figure is an estimate.** It comes from Claude Code's own cost figure
  and can differ from your invoice.
- **A limit is checked before each request.** The last request can take a task a
  little over.
- **"Today" is this computer only.**
- **A Sonnet figure includes the switch.** The first request on the new model
  reads the chat again at full price. From 0.6.0 the tip counts that, and is not
  made where it would outweigh the saving. It is still an estimate: the chat's
  length is taken from the main chat's last request.
- **Digest savings are rough.** Treat them as a ranking of habits, not a
  forecast.
