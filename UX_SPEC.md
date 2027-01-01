# Cost Guard — UX Specification

## 1. Surfaces

Cost Guard draws in four places. Each has one job.

| Surface                 | Job                                                                                                       | When it shows                                                                                                                                                                                                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Band (above the prompt) | Live status, the feedback question, tips                                                                  | Only when there is something to say                                                                                                                                                                                                                                                          |
| Pane (side panel)       | Estimates, reports, settings summary                                                                      | On `/spend` commands                                                                                                                                                                                                                                                                         |
| Question dialog         | Pause-and-ask at a limit; before an expensive task; a lapsed cache; setup; a profile; prune and reconcile | When a limit is in the way; before a task where `ask` is set; on `/spend setup`, `learn`, `prune` and `reconcile`                                                                                                                                                                            |
| Toast                   | One-line notices                                                                                          | Welcome, that profiles exist, an API key beside a subscription, a notice share of a budget, 80% of a plan window, an unusual day, a finished costly task, last week's total or yesterday's, a `prices.json` that cannot be read, a model with no known price, a line that could not be saved |

## 2. The band

The band is up to three rows, in this order.

### 2.1 Task meter

Shown when the task is a `/spend` task, or its estimate or spend has reached the
band threshold.

```
▰▰▰▱▱▱▱▱ $1.84 of $5.00 · est $1.20 · today $6.10/$25.00 · on sonnet
```

- The bar is eight cells wide. It and its colour show spend against the limit:
  `success` below 75%, `warning` from 75%, `error` at the limit.
- Without a limit, the ratio is spend against the 80% figure.
- Suffixes appear only when true: `on <model>`, `<level> effort`,
  `<name> profile`, `re-reading the chat costs about $0.36 a step`, `paused`.
  The profile is named only where the project has one of its own that is not the
  one used everywhere else. The re-reading suffix shows when the main chat's
  last request spent at least $0.05, and at least 30% of its cost, reading the
  chat from the cache.

When no task qualifies and a daily or longer budget is at 80% or more, the row
shows that budget instead. Failing that, on a subscription basis, it shows a
plan window that is 80% or more used:

```
▰▰▰▰▰▰▰▱ 5-hour plan limit 85% used · full about 13:40 at this pace · resets 14:30
```

### 2.2 Feedback question

Shown after a task whose estimate was far off, or which was stopped at its own
limit.

```
Last task cost $6.00, estimate $0.90.  1: Bigger than usual  2: Estimate was off  3: Dismiss
Last task paused at $5.00.  1: Limit was too low  2: Task ran away  3: Dismiss
```

- One press answers it. It expires after one following task.
- "Smaller than usual" replaces "Bigger than usual" when the task cost under a
  quarter of its estimate.

### 2.3 Tip

```
Tip: This looks routine. Sonnet would cost about $0.60 instead of $1.20.  4: Use Sonnet  5: No thanks
Tip: This looks routine. Sonnet would cost about $0.25 instead of $0.40, counting $0.05 to re-read this chat on it.  4: Use Sonnet  5: No thanks
Tip: This looks small, and the chat is at high effort. Medium effort would cost less.  4: Use medium effort  5: No thanks
Tip: The chat is at max effort. Above high, more effort seldom changes the result and always costs more.  4: Use high effort  5: No thanks
```

- A tip with an action has an accept button and "No thanks". A note has "OK".
- A Sonnet or effort tip that has been taken three times has a third button,
  "Always", which takes the tip and makes its kind a standing rule (ADR-014).
- Where a rule has acted, the band says so in place of the tip: "This task is on
  Sonnet by your standing rule", with what it is expected to cost, and the
  buttons "Undo for this task" and "OK".
- The label "Tip:" uses the theme's `suggestion` colour.

### 2.4 Rules

- The band never shows over a survey (`hasSurvey`).
- Hotkeys 1 to 3 belong to the feedback question; 4 and 5 to the tip, with 4
  also "Undo for this task" where a standing rule acted, and 6 to "Always".
- With emoji on, marks replace words: 🟢 🟡 🔴 before the bar, 💬 before the
  question, 💡 in place of "Tip:".

## 3. The pane

| View   | Opened by                              | Contents                                                                                                                                                      |
| ------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home   | `/spend`                               | Today, the daily budget with a bar, pace for longer budgets, plan limits on a subscription, safe to spend today, 7-day sparkline, current task, settings line |
| Offer  | `/spend <task>`                        | Estimate (likely and 80% figure), its basis, Sonnet offer, start buttons, rewrite                                                                             |
| Done   | End of a `/spend` task                 | Estimate against actual                                                                                                                                       |
| Report | `/spend report`, or `/spend dashboard` | 14-day bars, recent tasks, weekly digest, scorecard                                                                                                           |
| Note   | `/spend learn`                         | Plain text: that past chats are being read, then what was learned                                                                                             |

The pane asks for the keyboard when it opens. Every button has a one-letter key,
named in its label ("Close (c)"), because a terminal shows no key on a bracketed
button and takes a click only in fullscreen rendering. The first button has the
focus, so Enter presses it. Esc closes the pane. The pane is given the keyboard
only when the prompt is empty; otherwise Ctrl+X then Tab moves to it.

### 3.1 Offer view buttons

1. Start with a $N limit (primary)
2. Start on Sonnet, about $X, $N limit — only when a Sonnet offer applies
3. Start with no limit
4. Not now

A vague request adds a rewritten prompt with three buttons: Use this prompt,
Edit it, Keep mine. "Edit it" puts `/spend <rewrite>` in the prompt box.

A start button sends the task's prompt. The limit and model chosen apply to the
turn that prompt starts, which is the turn whose text is the task's own words
and no others. If a turn is running, the prompt waits its turn and so does the
task; the running task is tracked as before, and several tasks can wait. If the
prompt cannot be sent, a toast says so and nothing is started.

### 3.2 Report view sections

In order: daily bars, with a line for today by session and one for today by
branch under the totals where there is more than one of either ("Today by
session: this session $3.20, 9f8e7d6c $1.10"), recent tasks, This week (total,
by kind, by project, by model, by effort, by branch in the session's own
project, habits, and on a subscription a "Plan limit:" line on a day the 5-hour
limit is going faster than usual), Prompt cache, a line naming any model priced
as a guess, Estimate accuracy. A section with nothing to show is left out.

```
Prompt cache, last 7 days
57% of input was read from the cache · saved about $0.76 · writing it cost about $0.10 extra
Rough figures, for models the price table knows.
```

Only a project folder's own name is shown, never its path.

## 4. The pause question

The header names the limit in the way: "Cost limit" for a task's limit, "Plan
limit", "Request limit", "Time limit", "Daily budget", and "Budget" for the
weekly or monthly one. The other questions are headed "Cache", "Before it
starts", "Profile", "Prune" and "Reconcile". The question itself begins "Cost
Guard:". At most four options, as the question dialog allows; a typed amount
goes under Other. An answer counts as an option only when it is that option's
label exactly. Anything else was typed, and is acted on only when it is an
amount and nothing more: `3`, `$2.50`, `20%`, `add 3`. Any other typed answer
stops the task, as dismissing the question does. The weekly and monthly question
and the cache question take no amount: anything typed there stops. Under the
question before a task starts, a typed amount is the task's limit.

| Limit                                                              | Options                                                                           |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Task                                                               | Add $1 · Wrap up · Finish on Sonnet (+half the limit) · Stop the task             |
| Task, already on a cheap model                                     | Add $1 · Wrap up · Add $5 · Stop the task                                         |
| Day                                                                | Add $5 to today · Ignore the budget today · Stop                                  |
| Week, or month: each asked about by itself                         | Carry on today · Stop                                                             |
| A task's share of the 5-hour plan limit                            | Allow another N% · Wrap up · Finish on Sonnet · Stop the task                     |
| Requests one task may make                                         | Allow another N requests · Wrap up · Stop the task                                |
| Minutes one task may run                                           | Allow another N minutes · Wrap up · Stop the task                                 |
| Subagents one task may start                                       | Allow up to 2N · Any number for this task · No more for this task · Stop the task |
| A lapsed prompt cache, before a task starts or part-way through it | Send it · Stop, and compact first                                                 |

The question about a daily, weekly or monthly budget says which of two things is
so. Before the budget is reached: "today's spend is about $1.20 of the $2.00
daily budget, and the next step would pass it". Once it has been: "today's spend
is about $2.40, at the $2.00 daily budget". Each also says that the answer holds
in every session: at the daily budget, "Adding to the budget, or ignoring it,
holds in every session today"; at a longer one, "Carry on today? That holds in
every session." A session about to ask looks first at what the others were told
today, and does not ask where one of them has answered.

The question about subagents is asked as one is about to start, and that start
waits for the answer: "Cost Guard: this task has started 10 subagents, the most
it may start without asking. Each one starts with nothing cached and builds a
context of its own. Start more? (Under Other, type how many more to allow.)"
After "No more for this task" nothing more is asked, and the model is told at
each further start why it was refused (ADR-018).

"Wrap up" puts an instruction into the running turn to stop and summarise, lets
the main chat make two more requests, and then stops the task (ADR-012). To
double a limit, type the amount under Other.

Dismissing the dialog is the same as Stop, and the message that ends the turn
then says the question was closed without an answer, so that it cannot be
mistaken for a stop that was chosen. Leaving it unanswered for the time set by
`unattended`, 60 minutes by default, is not: what `nobody` says is then done
(ADR-021). One toast says it, "Cost Guard: nobody answered for 60 minutes, so
the task was asked to wrap up. A note is in ...", and the message that ends the
turn says the question went unanswered and that, if it is still on the screen,
it no longer does anything (ADR-011). In a run with no screen no question is
asked: the toast begins "nobody can be asked in this run", and the message that
ends the turn says "Nobody could be asked: this run has no screen." Subagents
that reach a limit together share one question.

With `task auto` the limit named in the task question is the task's own, taken
from its estimate. The question and its options are the same.

### 4.1 The ask-first question

With `ask` set, an ordinary prompt estimated at or above that amount is asked
about before its first request. Header "Before it starts".

```
Cost Guard: this looks like a large code task, likely about $2.88; 80% of
similar tasks cost under $8.40. Start it? (Under Other, type a dollar limit.)
```

Options: Start with a $N limit · Start on Sonnet, about $X ($N limit), where a
Sonnet offer applies · Start with no limit · Cancel. They are the offer view's
buttons (section 3.1). Cancel, or dismissing the dialog, ends the turn with
"Cost Guard did not start this task." and spends nothing. A task started with
`/spend <task>` is not asked again.

On a subscription, where what a percent of the 5-hour limit costs is known
(ADR-019), the question adds: "That is some 5 to 14% of your 5-hour plan limit,
and 5% is left." And a task that would not be asked about for its cost, but
whose 80% figure is more than what is left of the limit, is asked this, under
the header "Will it fit":

```
Cost Guard: this looks like a code task, likely some 5 to 14% of your 5-hour
plan limit, and 5% is left. It may reach the limit before it is done. Start it?
(Turn this question off with /spend set fit off.)
```

Options: Start it · Cancel. Cancel, or dismissing the dialog, ends the turn as
above. The estimate from `/spend <task>` carries the share in its reply and as a
line in the pane, under the likely cost: "Some 4 to 11% of your 5-hour plan
limit; 31% is left."

The plan-limit question is asked only on a subscription. Its header is "Plan
limit"; it says how much of the 5-hour limit the task has used, how full the
limit is now and when it resets. A typed number under Other is a percentage to
allow. A task already on a cheap model is not offered "Finish on Sonnet".

`/spend limit <amount>` changes the running task's limit without waiting for the
question, and replies in one line: "This task's limit is now $10.00. About $4.80
spent."

With `notify` on, opening a pause question also sends one notice through Claude
Code's notifications, for example "Cost Guard: a task is waiting at its $5.00
limit." It holds amounts and the limit's name, never prompt text.

### 4.2 Held while away: no question

A session that reaches its away limit is held without a question, since nobody
is there to answer one (ADR-017).

- **The turn ends with:** "Cost Guard stopped this: nobody has typed since
  22:14, and the session has since spent about $24.10 by itself, against an away
  limit of $25.00. Type anything to carry on, or raise the limit first with
  /spend away <amount>." Every request made while the session is held is
  answered with the same text and sent nowhere.
- **On return, one toast:** "While you were away: Cost Guard held this session
  at 02:04, after it had spent about $24.10 by itself, across 6 turns that
  started themselves. 4 more were stopped at no cost." It is given once, at the
  first sign of a person.
- **With `notify` on,** the first text is also sent as a notice, once, when the
  hold begins.
- The times are by the clock of the computer the session runs on.
- A session that is not held shows nothing of the away limit: no band row and no
  count. `/spend away` says what the limit is.

### 4.3 The other questions

- **Permission to read past chats.** The first time, the offer view carries a
  block asking for it, with "Yes, learn from my chats (y)" and "Not now (x)".
  Typing `/spend learn` gives the same permission with no question.
- **Profile**, after `/spend learn` where none has been chosen: "Propose one
  from my past prompts", "Pick by hand" or "Stay on Daily driver". A proposal is
  then kept with one press, "Keep" and the profile's name, or another is picked.
  The question says whose prompts go where before anything is sent.
- **Prune**, on `/spend prune <days>`: how many tasks would go, then "Remove
  them" or "Keep them".
- **Reconcile**, on `/spend reconcile <month> <amount>`: the difference from the
  invoice, then to count that much more or less from now on, or "Leave it as it
  is".
- **Setup**, on `/spend setup`: one question each for the plan, a discount, the
  task limit, the daily budget, the longer budgets and the profile.

Each of these is dismissed without change: nothing is removed, corrected or set
unless an option is picked.

### 4.4 `/spend prices`: text, no question

A reply of plain lines, in the chat and nowhere else: the day the list was
checked; one line for the current model of each family, cheapest first, as "Opus
5.6: $4 in, $20 out, $0.20 read from the cache. In fast mode: $8, $40, $0.40.";
what a write to the cache costs; "This chat's prompt cache is kept for an hour
after each request, as Claude Code reports it." where it does; "Priced by guess,
as Sonnet 5.6: ..." and "Priced at the standard rate, with no fast-mode price
known: ...", each where there is one to name, or "No model seen so far is priced
by guess."; a line on the person's own `prices.json` where there is one; and how
to add a price. Prices here are list prices, written without the two decimals of
section 5 where they are whole dollars.

## 5. Wording

- Money is always `$0.00`, two decimals. On a subscription basis it is `≈$0.00`,
  in the exported dashboard and the week's habits as everywhere else.
- "Estimate" or "est" for the likely figure; "80% figure" for the upper one. The
  words p50 and p80 appear in documentation, not in the interface.
- Figures are estimates, and the `/spend help` text says so. No surface presents
  a figure as a bill.
- Sentences are short and say what happened and what the person can do.

## 6. Quietness rules

1. A task under the band threshold draws nothing.
2. A context note of each kind appears at most once a day, in whichever session
   comes to it first.
3. The feedback question turns itself off after three dismissals in a row, and
   says how to turn it back on.
4. A kind of tip declined three times and never accepted stops appearing.
5. The welcome toast appears once per installation.
6. The notice of last week's total appears once a week, on its first session,
   and not at all for a week with nothing spent.
7. A person who is typing is never asked or told anything about the away limit.
   It speaks only when a session is held, and once more when they are back.
8. A model with no known price is remarked on once for each model, on the
   machine and not once a session: "Cost Guard has no price for <model>, so what
   it costs is priced as Sonnet 5.6: a guess. /spend prices shows the prices in
   use and how to add one."
9. The question about a lapsed cache is not asked while Claude Code reports the
   cache as warm, nor where it gives no count of what would be written again.

## 7. Theme

Terminal colours are theme colour names only: `success`, `warning`, `error`,
`suggestion`, and dimmed text. No fixed colour values are used in the terminal,
so the band and pane follow light, dark and custom themes. The exported HTML
dashboard carries its own light and dark styles.
