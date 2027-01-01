# Cost Guard — Test Strategy

## 1. Quality bar

A change is not done until its behaviour is covered by a test that would fail
without it, `npm run check` passes, and anything not verified in a live session
is labelled as such. A green test suite says the hooks behave as written against
a mocked engine. It does not say the mod behaves well in a real session.

## 2. Test layers

### 2.1 Hook tests (automated)

`hooks/register.test.tsx`, run by `claude plugin test .`. Each test loads the
real hooks module and drives it with engine events. Test hooks stand in for the
engine: they answer `$` calls (`session.usage`, `store.get`, `model.complete`,
`fs.*`, the question dialog) with fixed values.

The shared `world()` helper sets up:

- a clock fixed at one instant, so day arithmetic is repeatable;
- a session cost that rises by a set amount per model request ($1.20 unless a
  test changes it);
- an in-memory plugin store;
- a queue of answers for the question dialog; an empty queue dismisses it.

`hooks/pure.test.ts`, run by the same command, calls the functions the figures
come from directly, with no engine: `costOf` and the price table, `totalsOf`,
`estimate` and `digestOf`. Each expected figure is worked in a comment beside
it. Dates are built from noon by the local clock, so the file passes in any time
zone. These describe code that was already there, so none could be seen to fail
first: sixteen rules were broken in turn instead, and each made at least one of
them fail. They cover:

- a response priced from its tokens; a cache write at a quarter over the input
  price, and at twice it where kept an hour; which row of the price table a
  model takes; an unknown model priced as the current Sonnet; the dearer price
  for a long prompt; counts that are missing or below zero; one family's price
  over another's, and the cost of carrying a chat to another;
- today's spend; a week's and a month's totals, pace and the day a budget runs
  out; what is safe today, taken as the day began, and nothing once a budget is
  spent; a project's budget counted from the day it was set; a usual day as the
  middle of at least five;
- starter figures, scaled by size, model family, what a dollar is worth and a
  correction held between a half and twice; a longer request taken for a bigger
  task; five past tasks used in place of starter figures; the fall from a
  narrower group of past tasks to a broader one; re-reading left out of a past
  task and this chat's added; ten tasks in all with too few of a kind; recent
  tasks preferred from ten; and the floors;
- the digest's seven days, its splits by kind, project, model and effort, and
  three of its habits with their thresholds and savings.

### 2.2 Validation (automated)

`claude plugin validate --strict .` reads the manifest, the marketplace file and
the hooks module as the engine will. It type-checks the module and the tests
against the engine's types and holds every session-state key to the contract in
`types/index.d.ts`.

### 2.3 Formatting (automated)

`prettier --check .` over code, JSON and Markdown.

### 2.4 Live session (manual)

Behaviour that depends on the real engine, a real model or a real terminal is
checked by hand. See section 5.

## 3. What the hook tests cover

| Area                                  | Test                                                                                                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Estimate before start                 | `/spend <task>` shows an estimate with start buttons                                                                                            |
| Silent tracking, default limit, pause | every prompt is tracked with the default $5 limit, and the pause asks first                                                                     |
| Continue in place                     | "Add $1" lets the task continue in place                                                                                                        |
| Model hand-off                        | "Finish on Sonnet" hands the rest of the task to Sonnet                                                                                         |
| Daily budget, band                    | a daily budget pauses and asks, and the band shows the task                                                                                     |
| Ledger and totals                     | finishing a task logs it and counts it into today                                                                                               |
| Home pane, dashboard                  | `/spend` opens the home pane with budgets, and the dashboard draws                                                                              |
| Small-model sizing                    | the small model sizes a task, for `/spend` and for tracked prompts                                                                              |
| Feedback, calibration, scorecard      | a far-off estimate asks one tap, the answer teaches, and the scorecard shows                                                                    |
| Sonnet offer, rewrite                 | a routine, vague `/spend` task offers Sonnet and a tighter prompt                                                                               |
| Context tip, weekly digest            | a task that mostly re-reads a long chat gets a /compact tip, and the week digest names the habit                                                |
| Settings                              | `/spend set` changes one setting                                                                                                                |
| Subagent cap                          | subagents asking for Opus run on Sonnet                                                                                                         |
| Hand-off scope                        | a hand-off to Sonnet stays in the main chat, and the next pause offers Add $5; an accepted effort tip leaves a subagent's effort alone          |
| Cost basis change                     | changing the cost basis mid-session does not count the session twice; session costs stored before 0.4.1 are read as dollars in the cost basis   |
| Learn and forget                      | /spend learn and /spend forget leave what was learned from tracked tasks; history stored before 0.4.1 is split into tracked and learned samples |
| Transcript scan                       | a task learned from past chats includes what its subagents cost                                                                                 |
| Gate after four answers               | four raises that are not enough pause the task                                                                                                  |
| Budget stop                           | a stop at the daily budget is recorded as that, not as a task limit                                                                             |
| Cut-short turn                        | a turn that was cut short is logged but not learned from                                                                                        |

Added in 0.5.0, in the same table's terms: project on the ledger row and in the
report; cache share, saving and write cost; the plan-limit notice, once, and
only on a subscription; CSV and JSON exports, including a prompt that begins
with a formula; a prices file that corrects a rate and one that cannot be read;
a model the price table does not know; the notice sent with `notify` on.

Added in 0.5.1: the pane asks for the keyboard, and each button has a key named
in its label.

Added in 0.5.2: a blended estimate is not corrected a second time; "Task ran
away" removes nothing, and "Bigger than usual" removes only a task of the same
kind; "Estimate was off" repeats the task's size, model and effort; a task is
learned under the model and effort it ran on, and under neither where one
changed part-way; turning off the longer budget that is not set; on/off settings
that are neither; the welcome note's cost basis and task limit.

Added in 0.6.0, for `task auto`: a small task pauses before $5 and a large one
is given room past it; a limit raised at a pause stands when the task is sized
later; an answer applies to the limit the question showed when the task is sized
while it is open; a fixed limit is not replaced when the setting is turned on
during sizing; the setting turns on and off; raising limits does not suggest a
higher fixed limit.

Added in 0.6.0, for a running task's limit: `/spend limit` raises it, lowers it
and removes it, and refuses zero; with no task, and with other words after it; a
limit set by hand stands when the task is sized later; raising by hand counts
toward the low-limit suggestion; `/spend set task` applies to a tracked task
that is running and leaves a `/spend` task's own limit; a default changed in
`/spend setup` reaches a running task too.

Added in 0.6.0, for reports: the week by model and by effort in the pane and in
the exported dashboard, with a task that changed model or effort counted as
mixed; no split when no task recorded a model; the session id on the ledger row
and in the JSON export.

Added in 0.6.0, for the weekly notice: last week's total and best saving are
said once, counting only last week's tasks; nothing with `tips` off, and the
plain wording when no habit stood out; nothing for a week with no spend, or when
the week cannot be marked as said.

Added in 0.6.0, for plan limits: `/spend set plan`; a task pausing at its share
of the 5-hour limit, logged as stopped at the plan limit; "Allow another" and
"Finish on Sonnet"; a `/spend` task held to its share; counting from the new
window after a reset; no pause without a subscription, from the start or after a
change of plan mid-task; `/spend set window`; the extra setup question; a reset
that opens above where the task started; the share a task started with after the
setting changes; a discount dropped in setup; and, at both the task and the plan
question, that a subagent on Opus does not get a Haiku chat offered Sonnet.

Added in 0.6.0, for the plan forecast: the time a 5-hour limit will be full, in
the pane; nothing when it will last until it resets, and nothing in the first
tenth of a window; the weekly limit, and the forecast in the 80% notice.

Added in 0.6.0, for asking first: a prompt above the amount is asked about
before its first request, having waited for the small model, and once only; one
below it, and any prompt with the setting off, is not; cancelling spends nothing
and is not treated as a pause at a limit; no limit, a typed limit, and the
Sonnet offer; a `/spend` task is not asked again; the setting; the estimate
taken for the model the request is on; no question once a task has started; a
typed `.50` and a typed negative amount; no second Sonnet offer in the band.

Added in 0.6.0, for the receipt: `/spend why` for a task with main-chat and
subagent requests, with the shares worked out by hand; with nothing finished,
and with other words after it; for a task logged without a breakdown; no shares
when a request reported no token counts.

Added in 0.6.0, for prices: past chats on Opus 5.6, Sonnet 5.6, Fable 5.1 and
Haiku 5.5, the last both over and under its 100,000-token step, each priced at
its own rate.

Added in 0.6.0, for tips: the Sonnet tip's figure with the cost of reading the
chat again, and no tip, in the band or the offer view, where that outweighs the
saving; medium offered to a small task at high effort; high offered to a
mid-sized task at max, and sent when taken; a large task left alone; no effort
tip on a long chat; the week's habits for effort and for subagents; the date in
`/spend help`; a starter estimate and a Sonnet tip under a discount; a switch
priced at a long prompt's higher rate; a tip withdrawn when the chat outgrows
it.

Added in 0.6.0, for a long chat: the band's figure for re-reading at each step,
and its absence when that is a small part of a step; the `/compact` note raised
during a task, and not again when the task ends, but reworded then if it was
left unanswered; the figure judged against the request's own cost, and gone when
the main chat's next request reports no tokens.

Added in 0.6.0, for estimates: an estimate in a long chat against the same one
in a fresh chat; past tasks taken without their own re-reading, and the group's
own number of requests; what a finished task records; the last 90 days used when
they hold ten tasks, and every task when they do not, with the day before the
ninety counted as old; an offer priced again after learning; a task sized for
the chat as it was when it started.

Added in 0.6.0, for seven small defects: a tip arriving after its task ended;
`/spend learn` after a run that could not open the pane; the home pane's seven
days after a `/spend` task starts; the weekly budget's and a plan window's 80%
notice on a second day, and for a new window; seven different days across a
change of clocks, which fails without the fix only in a zone that changes its
clocks; ledger lines that are not tasks; a setting that cannot be saved;
`/spend forget` and `/spend learn` when the choice cannot be recorded; a plan
window reported with no reset time.

Added in 0.6.0, for tasks, answers and past chats: a first estimate for the
model the session is set to; more than 600 chat files, where the newest chat and
its subagent's file are the ones read; a `/spend` task whose prompt was refused,
one replaced by another prompt, one started while another task runs (which keeps
its own ledger line, and waits past a prompt sent before it), and one whose
turn's text differs in spacing; a subagent asking to inherit under Opus, and
under Sonnet; a typed answer that mentions a number, one that begins like a
button, and a typed `add 3`; a typed answer to the plan question in setup; a
prompt that only contains a waiting task's words; two tasks waiting at once;
`/spend stop` while a task waits; the order in which what past chats taught is
kept.

Added in 0.6.0, for the ledger: a ledger that cannot be read; another session
writing between this one's read and its write; a ledger past 3 MB with an
earlier `.old` beside it; the report, the JSON export and `/spend why` reading
files that were set aside; two sessions setting it aside in the same second;
other writers winning every try; a file that only looks like one set aside; a
ledger set aside while a report is being read; the notice when a task could not
be logged. These use files that carry a version, as the engine's do.

Added in 0.6.0, for what is shown: on a subscription, every dollar figure in the
exported dashboard carries its mark, the week's habits included, and the page is
named for Cost Guard; `/spend help` gives the price table's date.

Added in 0.7.0, for tip controls: the list of kinds with their counts; a tip
that muted itself brought back; one kind turned off and on again while another
is still offered; the note about a long chat, and the note about a lapsed cache,
each turned off; a kind that is not one; a task that begins with the word
"tips", or with "tips on"; tip settings that cannot be read; a note taken down
when its kind is turned off. The lapsed-cache note itself is covered here for
the first time.

Added in 0.7.0, for the report as text: `/spend report text`, with every figure
worked from the sample week and no pane opened; `/spend` and `/spend report`
where the pane is not placed, and where it cannot be opened; the mark on a
subscription; nothing on record.

Added in 0.7.0, for the day's allowance: what is safe to spend on a Wednesday
with $40 of the week left, as today's spend moves under it and past it; nothing
said with no longer budget, or with it spent; a day past twice a usual one,
noticed once; nothing said with four days to go by, or with `tips` off; a day
another session has already called unusual, and the day after; a month's total
and allowance two days after the clocks go forward, which fails without its fix
only in a zone that changes its clocks that month. The suite was run in five
zones for this change.

Added in 0.7.0, for the daily budget's notice: given once at 80%, with the day
kept in the store; not given again where another session gave it; given again
the next day; another session marking the same notice, or a different one,
between this session's read and its write. The test store carries versions for
this, as the engine's does.

Added in 0.7.0, for step and time limits: a pause at the requests allowed and at
the minutes allowed, each with its question, its options and its line in the
ledger; carrying on in place for as many again; a subagent's requests counted; a
typed number; time spent waiting at the question; the two settings saved, shown
and turned off, and a count that is not a whole number; a limit set while a task
runs; the exported dashboard's wording for each; a second subagent asking while
the request that reached the limit is still in flight; one count changed while
the other holds an allowance from a pause; a minute allowed a second past the
half hour; counts written as `1,000`, `1e2` and `60 or so`.

Added in 0.7.0, for amounts: `1,000`, `2.5k`, `1 000`, `10 or so` and `1,5`
refused for each kind of setting, and a discount of `12,5`; `$25`, `7.50$`,
`.50`, `20%` and `off` still read; in setup, a daily budget typed with a comma
left as it was, a longer budget typed as `150 week` read, and a discount that
cannot be read changing nothing; `150 week` refused as a daily budget; a
discount of `0%` in setup ending a discount.

Added in 0.7.0, for questions nobody answers: a pause question left for 59
minutes and then 60, with the turn's last message, one toast and the ledger
line; the notice with `notify` on; the wait changed, turned off, and refused as
`2.5`; an answer given after half an hour, with the hour then passing; the
question before a task starts. These use a test clock that fires the mod's
timers.

Added in 0.7.0, for "Wrap up": the instruction sent into the running turn, two
more requests from the main chat and then a stop, with the cost of both in the
ledger line; a task that ends by itself after it; a subagent's request refused
meanwhile; the instruction refused; the same at the limit on requests; the
exported dashboard's wording. The options of every question at a task's own
limits are pinned. Also: "Wrap up", "Stop the task" and "Add $1" answered after
the task they were asked about has ended and another has started.

Added in 0.7.0, for keeping no prompt text: a ledger line with no word of the
prompt and no part of the folder's path; a sized task logged by size and kind,
and named so in the receipt; the reply that says rows already written are left,
with those rows unchanged; prompt text kept when the setting is left alone;
settings that cannot be read as a task finishes; setup left open while another
session changes a setting it does not ask about.

Added in 0.7.0, for spend by branch: the branch logged from `.git/HEAD`, and
from a worktree's git folder; none logged outside a repository, with a commit
checked out by its hash, or with prompts off; the week by branch in the text
report, the pane and the exported dashboard, for the session's own project
alone, with tasks that recorded none named beside the rest; the branch as the
last column of `tasks.csv`; settings that cannot be read as a task starts; a
`HEAD` too large to be one.

Added in 0.7.0, for a ledger a month and pruning: a task written to its month's
file and a new month starting a new one; an earlier release's ledger left where
it is and still counted; a prune that removes three old tasks from four files,
deleting the two it empties, rewriting the one that mixes old and new, and
leaving the fourth untouched down to a line that is no task; an answer of no,
and no answer; nothing old enough; days given as nothing, `0`, `1,000` and a
word; a task logged by another session between the prune's read and its write; a
number of days too large to count back to a date; a line with a day that is no
task; files that carry no version, left whole; a ledger that cannot be read,
with nothing asked.

Added in 0.7.0, for a weekly and a monthly budget together: both set, shown and
turned off singly; a pause at the weekly one with room in the month, and at the
monthly one with room in the week; carrying on past one and stopping at the
other; a longer budget stored the old way loaded and stored the new way; both
pace lines in the pane, with the lesser allowance for today; notices at chosen
shares, one where two are passed together, and none with `warn off`; shares
given out of order, with a percent sign, and wrongly; a budget lowered in
another session before the next request; spend that lands exactly on a share.

Added in 0.8.0, for the line about yesterday: said once on the next day's first
session, and not on a second session or a day after nothing was spent; a cheap
day, and tips off; a day whose tasks are no longer on record; a Monday that has
last week to tell.

Added in 0.8.0, for a lapsed cache: the question six minutes after a request on
the five-minute cache, with its cost worked in a comment, asked once and not
repeated by the note; stopping to compact; four minutes, inside the lifetime;
the hour-long cache at six minutes and at sixty-one, at its dearer price; a chat
too small to cost a dollar; the kind turned off; a lifetime never reported; a
chat cached half for five minutes and half for an hour; input that was never
cached.

Added in 0.8.0, for a correction from an invoice: a month counted at $100 beside
an invoice of $108, the question and its warning, and a task counted 8% higher
after it; declining, no answer, and `off`; an invoice three times what was
counted; no arguments, a month with nothing counted, a month not over, an amount
with a comma, an invoice that already matches, and a subscription; a correction
on top of a discount; a task that begins with the word. Also: a correction that
does not carry to a subscription; the same month reconciled twice; a later month
on top of the correction it was counted under; a month counted partly before a
change and partly after; a month partly dropped from the daily totals; `off`
with more words after it.

Added in 0.8.0, for subagent controls: a kind given Haiku and another kind left
alone, and the setting taken away; a setting that would raise a model, not
applied; the setting's wrong forms; a subagent refused with two running, one
that has finished not counted, and the limit turned off; two asking in the same
moment with room for one; a number that is not whole; a fork never refused; one
still starting, counted once; a model in the settings that is neither of the two
the setting takes.

Added in 0.8.0, for a project's budget: a pause at it in its project and none in
another, with the other's spend not counted toward it; the project's budget and
the one over everything, each asked about and shown by itself; a worktree
counted as its repository's project, with its own branch on the task's line; a
budget taken away by itself, and no folder recorded where none has a budget;
settings unreadable for one request, with the project's spend kept; a last
budget removed, with its spend and its notice mark; a second budget set a day
after the first. Also: a second subagent asking while the last request allowed
is in flight, now checked and counted in one step.

Added in 0.8.0, for standing rules: "Always" offered after three and not after
two, and making a rule; a routine task started on Sonnet by the rule with no
wait in the test, the band's note, and Undo; a chat too long for the switch to
pay; a task that is not routine; sizing off; an effort rule; the rules listed,
turned on and off, and other words after "rules" taken for a task. Also: a chat
moved to Haiku, and one moved to low effort, since the last request; a prompt
the small model sizes above the ask-first amount, with a rule on; the rule's
note and Undo after that question; a kind of tip turned off; the note gone when
the task ends; a rule settled while another question is open.

Added in 0.8.0, for a cache that lapses part-way: the question before a task's
second request after six idle minutes, and not again once it is sent; stopping
to compact, logged as that; a limit question that waits past the cache's
lifetime, followed by this one; a task that is wrapping up, not asked. And for
why a task stopped: a question closed without an answer said to be so, and a
chosen Stop not. Also: the minutes a cache question waits, counted against the
minutes a task may run. A wait in the count of requests that outlasts the cache
is handled by the same going-round and has no test: the harness cannot place
another request between the check and the count.

For profiles: Daily driver held to what there was before profiles; each
profile's limit reaching a task; a limit set by hand, in a command or in setup,
winning over the profile's, and a stored $5 not counting as one; the limit given
back to the profile, and reaching a running task as that task's own profile has
it; a project's own profile applying there, in a folder below it by the nearest
above, and not in a folder whose name only begins the same way; fifty projects
kept at most; a change waiting for the next task; which mid-sized tasks each
profile offers Sonnet for, the standing rule following it; effort offered before
Sonnet on Developer; the week's habits in the profile's order, and counted by
the profile a task ran under; the row's record of it; the band naming a
project's own profile and no other; a profile set for the top of a disk or a
drive reaching the folders below; a limit that keeps being raised named as the
task's own profile has it, and raises under one profile's limit not counted with
another's. For choosing one: the proposal kept on one press, with its reason
counted from the tasks found; nothing sent unless a proposal is asked for; the
200 most recent prompts sent, each cut to 400 characters, and none stored; a
reply naming no profile, or two, not used and nothing of it shown; a profile
worked out from the kinds of tasks, and none with fewer than twenty; another
picked at the proposal counted as by hand; staying on Daily driver not asked
about again, and a question closed asked again; a question left open not keeping
past chats from being read; no proposal offered with no prompts found; setup's
question, and its being closed; `/spend forget` and the two sorts of profile;
the notice given once, and not to someone new or someone who has chosen; the
question saying whose prompts go where; nothing past a prompt's first 400
characters sent, however it is spaced; `/spend forget` while either question is
open, with nothing sent and nothing kept; a profile that could not be put back
on `/spend forget` said to be so; a profile picked in setup kept whole over one
chosen elsewhere meanwhile; the 3-cent ceiling, with a prices file that makes
the small model dear, sending fewer prompts and then none. That no more than 200
openings are held while past chats are read has no test: it shows only in memory
used. Each of the first group was checked by breaking the rule it guards and
seeing the test fail.

After 0.8.1, for figures kept through a failure: a `/spend forget` while past
chats are being read leaving nothing learned from them, where the forget was in
this session, where it could not be put on record, where it was in another
session, and where that session's forget landed as the reading was being saved;
a reading that cannot check the permission when it ends keeping nothing, and not
calling that a forget; daily totals, settings and tracked samples not written
over when the store cannot be read; a session whose cost cannot be read not
counted twice; a ledger line that is an object and no task passed over by the
pane's report, the text report, `/spend why` and the exported dashboard, and
left in the file; and a line of a past chat that is no object not ending the
reading. Each was checked by breaking the rule it guards and seeing the test
fail.

For budgets that pause before they are passed: the daily, weekly, monthly and
project budgets each pausing before the request that would pass them, with the
question saying so; a request that would land exactly on a budget paused, and
paused too where a computer adds the sum up to a hair less; a task well inside
every budget asked nothing; a request dearer than the last passing a budget, and
the question then saying it is reached; "Add $5 to today" letting the request
through; a budget stored as zero pausing nothing, and a project left with none
having nothing kept of its spend; a weekly budget asked about again on the first
request after midnight; and another session's spend counted before the next
turn's first request. Each rule was broken in turn and a test seen to fail. Two
earlier tests, of the daily budget and of a project's, now expect the pause one
request sooner.

For a key beside a subscription: nothing said with a key and API prices, or with
a subscription and no key or a blank one; the notice given once across sessions
and days; given again when the key goes away and comes back; given in the reply
to `/spend set plan subscription`, and then not at the next session nor in a
second reply, and given again once the plan has been changed to pay by key and
back; nothing said where the shell's variables cannot be read; and the key's
value in no reply, toast, question, notice, sent prompt, store entry or ledger
line. Each rule was broken in turn and a test seen to fail. Whether the engine
lets a mod read that variable in a real session has not been seen.

For answers that hold in every session: "Ignore the budget today" kept in the
store; a budget ignored, added to or carried on past in another session not
asked about here, with the other longer budget still asking; an answer from
yesterday holding nothing; an answer kept beside one another session writes
between this one's read and its write; the same amount added in two sessions at
once added once, and an amount added after another session's added to it; an
answer that cannot be written, or other sessions' that cannot be read, holding
in this session, with the budget still asking; stored answers in an unknown form
taken as none; both questions saying the answer holds in every session; each
once-a-day note not given where another session gave it, and recorded where this
one did; an answer given after midnight to a question asked before it recorded
nowhere, with the new day's budget asking for itself; and an answer not
replacing a later day's already in the store. Another session is stood in for by
a write to the store: two real sessions have not been run side by side. Each
rule was broken in turn and a test seen to fail.

For the away limit: a typed turn spending past it; turns that start themselves
held before the request that would pass it, with nothing asked; a held session
sending nothing and logging nothing for a turn that starts itself; typing
releasing it, saying once what happened, and counting from nothing again; a
background task's notification and another plugin's prompt not a person, and
Remote Control one; a prompt typed over a running turn making the next turn the
person's; a subagent's requests after its turn ended counted and stopped; an
answer to a question a person and a closed question not; a `/spend` command a
person, and one a schedule ran not; the start button; no turn taken to have
started itself until a prompt is seen coming in; `/spend away` for the session
with an amount, `off` and nothing, and more words after it taken as a task;
`/spend set away`; $25 where the setting is not an amount; a cost that cannot be
read holding nothing and forgetting nothing; the ledger's `self` and `away`; the
subscription mark; one notice; the exported column and result; help; subagents
counted after a command with no turn running; a turn counted where the cost
could not be read as it began; the turn at which a session is held not sized by
the small model; and a prompt marked as not typed not a person, with an origin
or without.

For the fan-out allowance: ten subagents started and the eleventh asked about,
with the four answers offered, then asked again at twenty with forty offered;
"any number" asked once over thirty-five; "no more" refusing each later start
with a reason while the main chat carries on; "stop" stopping the task and
logging it as stopped for that, with later starts refused and nothing asked; a
closed question stopping the task; a typed number allowing that many more; each
task counting its own; nothing counted with no task running; a workflow's agents
and forks counted, and a resumed agent not, which can still be resumed after "no
more"; a start refused for another reason not counted; fifteen asked for in the
same moment raising one question; the setting changed, turned off, taken by a
running task, and ten where it is not a count; the count in the ledger and in
`/spend why`; one notice; help; an offer of twice what has started where the
count was lowered under a running task; "20%", "$0.50" and "2.5" typed under
Other stopping the task; and a start the number at once refuses raising no
question. That the count holds when a hook's read is as old as the hook cannot
be shown here: the test engine's reads are current. Fifteen of the eighteen were
seen to fail before the code was written; for the other three a rule was broken
and a test seen to fail. Nothing here has been run against a real subagent or
workflow.

For the share of the plan window: what a point costs from five tasks, with a
task of no points counted for its dollars, and nothing from four tasks, nine
points, tasks that recorded nothing or tasks older than fourteen days; the share
in the reply to `/spend <task>` and in the pane; no share off a subscription,
with too little on record or with no reading; the points a task used kept on its
row and its sample and said by `/spend why`; nothing kept where the limit reset,
was not read, or there is no subscription; a task too big for what is left asked
about once, and Cancel or a closed question starting nothing; a task that just
fits asked nothing; nothing asked off a subscription, with `fit` off, or of a
`/spend` task; one question where the cost is asked about too; help; a task
moved to a dearer model than it was estimated for still asked about; nothing
kept where the two readings are of different windows, with a reset time read a
few seconds apart taken as the same; and a task counted three times over for its
cost kept as one reading.

For a limit that is going fast: a day at the usual rate, and one at 1.4 times
it, said nothing of; one at 2.0 and at 1.5 times said so with both figures;
nothing said with two tasks or nine points today, four earlier days, a fifth day
of four points, days more than two weeks back, or tasks that recorded nothing;
the usual taken as the middle day; each of the four things that can differ
named, in order, and one named alone; nothing in the tasks explaining it said
so; the paragraph in `/spend why`, the report as text and the pane; and the
points in the last column of the exported tasks. Five of the eight were seen to
fail first; nine thresholds were then broken in turn and each made a test fail.
Four more followed a review, each seen to fail first: 1.47 times not rounded up
to 1.5; the usual shares taken over the days the usual rate is taken over; a
share exactly fifteen points above its usual named; and nothing said of a plan
limit off a subscription. Eight of the eleven were seen to fail first. The first
look before the question repeats tests the question then makes, so breaking it
alone changes only whether a request waits for the small model, which no test
here sees. No real subscription's readings have been used. The prompt's origin
is given by the test as the engine's type file describes it. No loop, schedule
or background agent has been run against it in a live session. The tests were
written before the code and first run after it, so each rule was then broken in
turn and a test seen to fail. One could not be made to fail by a single change:
a cost that cannot be read is kept out twice over.

For costs that follow how the session is billed: nothing asked about the cache
while Claude Code says it is warm, whatever Cost Guard's own count; a cold cache
asked about with Claude Code's count and lifetime; nothing asked with no count,
as after a compaction, or with a count under 60K tokens; the note after a lapse
and what a task's cache writes cost each at the hour-long rate where the write
was for an hour; a move to Sonnet priced at the hour-long write in the tip, in
`/spend <task>`, in the question before a task, when a tip is priced again and
when an offer is, beside the same chat at the five-minute rate; a lapse on Haiku
5.5 priced at its long-prompt rate; the lower-effort tip made on a long chat,
and kept as the chat grows, on a model that keeps its cache, and held back and
withdrawn on one that does not; a model with no price remarked on once, in a
later session not again, each model by itself, a subagent's too, and never one
in the table or in the person's own file, nor a reply that names no model or
that nothing was spent on; `/spend prices` with the date, each current model,
fast mode, the long-prompt price, the models priced by guess from this session
and from past chats, this chat's cache lifetime, the person's own file and one
that cannot be read, and a model dropped from the guesses, there and in the
report, once that file prices it; help; and a past chat's fast request at the
fast rate, with fast mode on a model that has no fast price named as a guess.
Six more call the price functions directly. Twenty-five of the thirty-three were
seen to fail before the code was written. Thirty-four rules were then broken in
turn, the other eight tests' among them, and each made a test fail; three did
not at first, and the tests were tightened until they did. Three more followed a
review, each seen to fail first: a price given under a model's full id shown by
`/spend prices`; fast mode with no fast price listed apart from the models
priced as Sonnet; and a fast price not given to a later version of its family,
or to a dated id that begins as a newer model's does. Two older tests had their
model changed to one that still loses its cache on a change of effort, so that
each still tests what its name says. Nothing here has been run against a real
session's reading of its cache.

For a limit met with nobody there: with no screen, a task at its limit asked to
wrap up with no question asked, allowed its two requests and then stopped, and
logged as wrapped up at that limit; the note, line for line, and with `prompts`
off; `stop` stopping at once with a note; `sonnet` moving a task on Opus to
Sonnet with half its limit again, leaving no note, and wrapping it up at the
next limit; the same choice applied when a question has waited its time out, and
not a minute before; a question closed by someone there still a stop, and an
answer from someone there leaving no note; surfaces that cannot be read taken as
someone being there; the limit on requests, the daily budget, a weekly budget
and the share of the plan limit each applying the choice, with each limit named
in the note; a task that has made no request not started; at the count of
subagents no more started and the task carrying on, and stopped with a note
under `stop`; the cache question not asked with no screen; a task that would be
asked about first not started, and saying why; the setting, its three values,
one that is none of them, a stored one that is none of them, and help; and a
summary that cannot be asked for ending in a stop and a note. Sixteen of the
twenty were seen to fail before the code was written, and twenty-five rules were
then broken in turn, each making a test fail. Four more followed a review, each
seen to fail first: a task that has made no request not moved to Sonnet and
started; the note naming no project where a budget is a project's and `prompts`
is off; and a stop chosen later not put down to a question nobody answered
earlier, after a move to Sonnet and after a task was shut to more subagents. Two
older tests of a question nobody answers were given `nobody stop`, under which
they still describe what happens; one of them also expects the settings line's
new wording. The test helper that stands for a disk with one ledger now ignores
writes to other files, as its comment always said. Nothing here has been run
with no screen: whether a summary can be asked for in `claude -p` is not known.

For budgets across sessions: what another session spends between this one's
requests seen before the next, at the daily budget and at a weekly one; no read
of the shared total before a request with no budget set, and one with; a failed
read leaving the budget held to the last totals; spend another session writes
between this one's read and its write kept, with both sessions' spend counted
once; a project's spend forgotten without losing what another wrote meanwhile;
today split by session and by branch in the text report and the pane, and by
session on the exported page; nothing said with one session and one branch; and
each part's share of the plan limit given on a subscription and not off one.
Four more call the split directly: two sessions with the dearest first and this
one named, rows of other days, of no cost and of no session left out; nothing
with one of each; branches within the session's project only; and points summed.
Twelve of the fourteen were seen to fail before the code was written, and
fifteen rules were then broken in turn, each making a test fail. Three more
followed a review, each seen to fail first: a project's spend forgotten even
where other sessions write at every try; one branch and a task with none
recorded not shown as two; and a row whose session is not a name left out
without breaking the report. Two live sessions have not been run against each
other: the test stands in for the second by writing to the store as it would.

## 4. Known gaps in automated coverage

These behaviours exist in the code and have no test. Each is a candidate for the
next change that touches its area.

- The monthly budget's notice, and its pace wording ("on pace for", "runs out").

- Muting by presses: three dismissals of the feedback question; three declines
  of a tip. That a kind already muted in the store stays quiet is tested.
- Failure paths: a sizing or rewrite call that times out or errors; a throwing
  `agent.spawn` hook. A failed store or file write, and a failed profile call,
  are tested.
- HTML escaping in the exported dashboard.
- Parallel subagents sharing one pause question.
- The plan-limit row in the band, and reset times in the pane.
- A session with no screen answers a pane's opening with "not placed", by the
  engine's own description of the call. Both that and a failure to open are
  handled and tested against the harness; the live run on 2026-12-29 showed the
  text reply and not which of the two led to it.
- `session.start` cannot be driven to its end in the harness: the prices test
  catches the error it ends in.
- A failed write during an export.
- Of the functions with no engine in them, `dashboardHtml`, `periodDays` on its
  own, the scorecard and the cache figures are still reached only through the
  hooks. The digest's habits about effort, subagents and vague prompts have no
  direct test.

## 5. Manual checks before a release

Run in a real Claude Code terminal session with the mod loaded from its folder.

1. A short prompt shows no band.
2. A prompt sized as large shows the band; the meter moves as the task runs.
3. With `/spend set task 0.50`, a task pauses; each of the four answers behaves
   as `UX_SPEC.md` section 4 says.
4. `/spend <vague task>` shows an estimate within about eight seconds, with a
   rewrite; "Edit it" fills the prompt box.
5. On Opus or Fable, a routine prompt shows the Sonnet tip; "Use Sonnet" changes
   the model on the next request.
6. The feedback question's hotkeys 1, 2 and 3 respond in the band.
7. The band reads well in a light theme and a dark theme, with emoji off and on.
8. `/spend export` opens a dashboard that renders in the browser's light and
   dark modes.
9. After a reload, a task in progress is still tracked.
10. A task started from the `/spend` pane pauses at the limit chosen there, and
    one started while another task runs waits and then does the same. This shows
    that a turn reports the prompt's words as they were sent.
11. With `/spend set unattended 1` and `/spend set task 0.01`, a task pauses and
    its question is left alone. After a minute the task stops and says so. Note
    whether the question is still on the screen, and what pressing it does.
    `docs/adr/ADR-011` rests on the answer.
12. With `/spend set task 0.50`, a task pauses; "Wrap up" is pressed. The task
    replies with a summary and stops within two requests. Note how the
    instruction reads in the transcript, and which request it reached.

13. `/spend learn`, with no profile chosen: the question about a profile appears
    once the reading is done. Note where it appears if the chat has moved on,
    and what "Propose one from my past prompts" comes back with.
14. With `/spend profile research here` and a task above the band's amount, the
    band's line ends with "Research profile". After `/spend profile clear here`
    the next task's line does not.
15. With `/spend set daily 0.30` and a task of several requests, the task pauses
    before today's spend passes $0.30 and the question says "the next step would
    pass it". "Add $5 to today" lets it carry on.
16. With `/spend set plan subscription` in a shell that has `ANTHROPIC_API_KEY`
    set, the reply ends with the note about the key, and the next session that
    starts says nothing. With the variable unset and set again, the next session
    says it once.
17. With two sessions open and `/spend set daily 0.30`, answer "Ignore the
    budget today" in the first. A task in the second that would pass the budget
    is not asked. The question in the first says the answer holds in every
    session.
18. With `/spend set away 0.05` and a `/loop` at a one-minute interval, the
    session is held within a few firings; later firings show the stop text and
    spend nothing; typing anything releases it with the line about what
    happened. Do the same typing in the desktop app or an editor, where one is
    used: typing there must release it too.
19. With background agents started from one typed prompt and the same setting,
    the turns they wake are counted and the session is held.
20. With `notify` on, a notice arrives when the hold begins.
21. With `/spend set fanout 2`, ask for a task that starts four subagents. The
    third waits on the question. "No more for this task" lets the task finish
    with two; note what the model does with the refusal. Do the same with a
    small workflow, and note what the workflow shows.
22. On a subscription, after a day's work: `/spend why` says what share of the
    5-hour limit the last task used, and the figure is believable beside
    `/usage`. Once five tasks are on record, `/spend <task>` gives a share and
    what is left, in its reply and in the pane. With the limit nearly full, an
    ordinary prompt is asked about before it starts.
23. `/spend prices` shows this chat's cache lifetime, and it agrees with what
    `claude -p "hello" --output-format json` reports under
    `usage.cache_creation`. On a long chat (60K tokens or more), wait past that
    lifetime and send a message: the question comes, and its count of tokens is
    believable beside `/context`. Inside the lifetime nothing is asked. After
    `/compact` and a wait, nothing is asked.
24. On Sonnet 5.6 or Opus 5.6 at high effort, in a long chat, a small task is
    offered medium effort. Take it, and check with `/usage` that the next
    request read the chat from the cache.

25. `claude -p "a task that will pass a one-cent limit"` after
    `/spend set task 0.01`: the run ends with a summary, not mid-task, and
    `~/.claude/cost-guard/handoff.md` names the limit and the session. If it
    ends mid-task, the summary could not be asked for in print mode: note that.
    Repeat with `/spend set nobody stop` (stops at once) and `sonnet` (the next
    request goes to Sonnet).
26. At a terminal with `/spend set unattended 1`, leave a limit question open
    for a minute: the task wraps up, the toast says nobody answered, and the
    question left on screen does nothing when pressed.

27. With `/spend set daily 1` and two sessions open, run a task in each. The
    second is asked before the request that would pass the budget, counting what
    the first has spent. `/spend report` in either shows "Today by session" once
    a task has finished in each, and "Today by branch" where the two are
    worktrees on different branches.

One has been recorded as passed in an interactive session: the pane's keys, on
macOS on 2026-12-16, for release 0.5.1. None of the numbered checks above has. A
headless run on 2026-11-25 (`claude -p`, mod installed from the repository)
confirmed the parts that need no screen: tracking and the ledger row, live
sizing, the gate stopping a task at a one-cent limit, and the subagent cap.
`RELEASE_NOTES.md` lists the rest as a release blocker.

## 6. Test data rules

- Tests use invented prompts and invented costs. No real transcript, key or user
  path belongs in a test.
- Costs in tests are chosen so the expected figure can be worked out by hand,
  and the working is in a comment beside the assertion.

## 7. Definition of done for a change

1. The behaviour has a hook test, or the pull request says why it cannot.
2. `npm run check` passes locally.
3. CI is green.
4. Documents that describe the behaviour are updated in the same pull request:
   `UX_SPEC.md` for anything seen, `ARCHITECTURE.md` for anything structural,
   `docs/USER_GUIDE.md` for anything a user does.
5. A decision that future changes must respect has an ADR.
6. Anything verified only by tests, not in a live session, is labelled so in the
   pull request.
