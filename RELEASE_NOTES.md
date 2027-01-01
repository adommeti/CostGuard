# Release Notes

## 0.10.0 — Pre-release

Cost Guard 0.10.0 is a **pre-1.0 release**, and the fifth version to be tagged,
after 0.7.0, 0.8.0, 0.8.1 and 0.9.0. It is feature-complete against `PRD.md` and
passes its 621 tests, validation and formatting checks. It has had very little
use in live sessions, and **nothing added in this version has been run in one**:
it was built and checked against the test engine alone. Try it on your own work
before recommending it to others.

This version changes what happens by default in four places. Read "Upgrade
notes" before updating a machine that runs Claude Code unattended.

---

## Release blockers

These must be closed before a `1.0.0` tag.

### Interactive surfaces not verified in live sessions

**Impact: high. Affects confidence in everything a person sees and presses.**

On 2026-11-25 the mod was installed from this repository and run in real
headless sessions (`claude -p`). That verified, against the real engine and real
models: the install, the `/spend` command, silent tracking and the ledger row,
the small-model sizing call (about six seconds for `/spend <task>`), the limit
gate stopping a task when nobody can answer the question, and the subagent cap.

A headless session draws nothing and cannot answer a question. Still unverified:
the band and its layout (including the plan-limit row added in 0.5.0), the pane
and its buttons and the report sections added in 0.5.0, the notice sent with
`notify` on, the pause question's four answers, the feedback question, the
Sonnet and effort tips, and "Edit it" on a rewrite. From 0.7.0 two more: what
the screen shows when a pause question goes unanswered for its hour, since a
question cannot be taken down once asked, and what "Wrap up" does in a real
turn. From 0.8.0 more again, none of them seen on a screen: the question about a
lapsed cache, before a task and part-way through one; "Always" and "Undo for
this task" in the band; the profile's name in the band; and the questions about
a profile, at the end of setup and after `/spend learn`. From 0.9.0 two more:
the question at a budget that is about to be passed, and the notice about an API
key beside a subscription, which also rests on the engine letting a mod see
whether that variable is set. Since 0.9.0 more: that a budget answered in one
session is not asked about in another; and the away limit against a real loop,
schedule or background agent, including that typing in each app releases a hold;
and the question about subagents, and what a model and a workflow do when a
start is refused; and the share of the plan limit, against a real subscription's
readings; Claude Code's own reading of the prompt cache, and the question asked
from it; the line about a model with no price, and `/spend prices`; a run with
no screen under each choice of `/spend set nobody`, above all whether a summary
can be asked for in `claude -p`, and the note it leaves; and two sessions
holding one budget, with the report's split of today between them. These are the
manual checks in `TEST_STRATEGY.md` section 5, numbered 17 to 27 for this
version.

On 2026-12-29 three things added in 0.7.0 were run in headless sessions, the mod
loaded from its folder: the report as text, the git branch on a task's line, and
the ledger for the month being created and read beside the earlier one.

---

## Known limitations

### Figures are estimates

Every dollar figure comes from Claude Code's client-side cost figure and can
differ from the invoice. Do not bill anyone from them.

### A limit can be overshot

The check runs before each model request, and takes the request to cost what the
last one did. A request that costs more than the one before can take a task
slightly over its limit, or spend over a budget, and requests already in flight
in parallel subagents all complete. Several sessions that send at the very same
instant can each pass a budget by one request. A task's first request is checked
against half a cent. Use your provider's spend limits where a hard cap is
required.

### A switch part-way is priced from the last request

A new model cannot reuse the prompt cache, so its first request reads the chat
again at full price. The Sonnet tip and the offer view count that, taking the
chat's length from the main chat's last request; "Finish on Sonnet" at a pause
does not. A change of effort is taken to cost the cache on models before Fable
5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5, and nothing on those and later ones, as
the vendor documents it. Two cases it names are not modelled: with experimental
betas turned off, or under a HIPAA configuration, a change of effort costs the
cache on every model, and the effort tip then understates what it costs.

### The guidance has a date

The tips and the price table were written for Opus 5.6, Sonnet 5.6, Haiku 5.5
and Fable 5.2, on 2026-12-28. They reach you only through an update.
`/spend help` gives the date in the version you have.

### Rewrites only for `/spend <task>`

An ordinary prompt has already started when it is judged vague. It is counted in
the weekly digest and nothing more.

### "Routine" is a rule of thumb

A routine task is any small task, and those mid-sized tasks the profile in force
names: on Daily driver, the ones that are not code or debugging. The Sonnet
offer follows that rule, not a judgement of difficulty.

### Digest savings are rough

They assume fixed ratios, for example that Sonnet costs half of Opus for the
same task.

### Price table gaps

A `prices.json` file can correct any of these. For past transcripts, cache
figures and receipt shares only: the table is as of 2027-01-01 and a model newer
than that is priced as the current Sonnet, which is said once and listed by
`/spend prices`; fast mode is priced for the models that had it on that day; the
two retired Opus 4 models are priced as later Opus models; a `prices.json` row
has one price whatever the prompt's length.

### Past chats carry no size

`/spend learn` records a model family for each past task, not a size.
Size-matched estimates build up only from tasks tracked after installation.

### How long a chat was is known only for tasks from 0.6.0

An estimate sets aside what a past task spent reading its own chat again. Tasks
tracked before 0.6.0, and tasks learned from past chats, did not record that, so
what they spent on it stays in their cost. Until newer tasks outnumber them, an
estimate in a long chat counts some re-reading twice and runs high. The number
of requests a task makes starts as a fixed guess by size.

### Cache dollars are rough

"Saved" compares cache reads with the uncached input price. "Extra" assumes
every cache write has the five-minute lifetime; one-hour writes cost more and
are not told apart. Both are shown only for models the price table knows.

### Projects are folders

A project is the repository a session is in, or the folder it was started in
outside one. Tasks logged before worktrees and subfolders were counted with
their repository keep the folder they were logged under, and tasks logged before
0.5.0 have no project.

### Plan limits are read after a request

A plan window that fills from another device shows up at the next request here,
not before.

### The plan forecast is a straight line

"Full about 13:40 at this pace" divides what has been used by the time since the
window began. It takes the window to have begun five hours, or seven days,
before its reset time, which has not been checked against a live subscription. A
burst early in a window makes the figure pessimistic.

A task's share of the 5-hour limit is counted from the session's own readings,
in whole percentage points. Use on another device during the task is counted as
the task's. The share is checked before each request, so the last request can
take a task past it.

What a percent of the limit costs is learned from the same readings and is as
rough: other sessions and devices, an offer that changes what counts, and a
change of model all move it. It is given as a range, from the last fourteen days
alone.

### Automatic limits are as good as the estimates

With `task auto`, a task's limit is twice its 80% figure. Where estimates run
low, as starter figures can, tasks pause more often than one flat limit would
make them. Look at the scorecard before turning it on.

### A correction does not restate what was learned

A correction set by `/spend reconcile`, like a change of discount, applies to
what is counted from then on. Days already counted stay as they were, and so do
the tasks estimates have learned from: for a while after a correction, an
estimate drawn from past tasks is in the old dollars while actual costs are in
the new. It comes right as new tasks replace old, and estimates prefer the last
ninety days.

### Personal and per machine

Totals do not include spend on another computer. There is no team view.

### Automated coverage has gaps

Listed in `TEST_STRATEGY.md` section 4.

---

## What changed in this release

### 0.10.0

Eight items from the roadmap in `docs/research/03-enhancement-roadmap.md`: R4 to
R8 and R10 to R12. R9, a budget for a job that spans turns, is left for a later
version, after this one has been used (issue #115).

- **Changed: a budget is held to what every session has spent, before each
  request.** With several sessions open, each one judged a budget by totals it
  had worked out at the start of its turn or after its own last request. Where a
  budget is set, a session now reads what all of them have counted just before
  it sends anything, so what another session spent while this one ran a long
  command pauses this one before its next request, not after it. Sessions that
  send at the very same instant can still each pass a budget by one request
  (ADR-022).

- Fixed: spend counted by one session could be written over by another that
  wrote at the same moment. It is now written only if nobody has written since
  it was read, and counted again on top of theirs if somebody has.

- **New: the report says where today's spend came from.** Once today's finished
  tasks are from more than one session, or on more than one branch of the
  project you are in, the report gives each one's part, and on a subscription
  its share of the 5-hour limit. It is worked out from the task log, so nothing
  new is kept.

- **New: what is done at a limit when nobody can answer is chosen in advance.**
  `/spend set nobody wrapup`, `sonnet` or `stop`. It applies in a run with no
  screen (`claude -p`, a script, CI), where it is applied at once, and when a
  question has waited its time out. **The default is `wrapup`, which is a change
  for both**: the task is asked to say where it got to, and makes up to two more
  requests doing so, where before it was stopped on the spot. A note is left in
  `~/.claude/cost-guard/handoff.md` with the limit, what was spent and how to
  carry on. `/spend set nobody stop` brings the old behaviour back. `sonnet`
  lets a task on Opus or Fable carry on on Sonnet, once, with half its limit
  again. At the count of subagents no more are started and the task carries on.
  A question someone closes is still a stop (ADR-021).

- Changed: with no screen the question about a lapsed cache is not asked, and
  the request is sent. Before, it stopped the run.

- Changed: a task stopped because nobody could be asked says so. Before, it said
  its question "was closed without an answer".

- **Changed: the question about a lapsed cache goes by Claude Code's own
  clock.** Claude Code now reports whether the chat's prompt cache is warm, how
  long it is kept and how much the next request would write to it again, and
  Cost Guard asks from that. **On a subscription, where the cache is kept an
  hour, the question now comes after an hour and not after five minutes**, and
  gives the dearer hour-long figure. A cache that something renewed while you
  were away is not asked about, and nor is a chat that was compacted meanwhile.
  Where Claude Code reports nothing, Cost Guard counts for itself as before
  (ADR-020).

- **Changed: the lower-effort tip is made on long chats on the current models.**
  From Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5 on, a change of effort
  keeps the prompt cache, so the tip and the standing rule for effort are no
  longer held back by the length of the chat. On earlier models they are held
  back as before.

- **New: `/spend prices`, and a model with no known price is said once.** The
  command shows the day the price list was last checked, the current models'
  prices with fast mode, what a write to the cache costs, how long this chat's
  cache is kept, and every model priced by guess. The first time a model with no
  price answers, one line says it is priced as Sonnet 5.6 and points there. It
  is said once for each model, not once a session.

- **Changed: fast mode is priced at its own rates in past chats.** Fable 5.2,
  Opus 5.6, Opus 5.5 and Opus 5 in fast mode cost twice their standard prices,
  and a request a transcript marks as fast is now priced so. `/spend learn`
  reads past chats again. Live spend was already right. Fast mode on another
  model is priced at the standard rate and listed as a guess.

- **Changed: a write to the cache is priced at the lifetime it was written
  for.** The note after a lapse, "writing it cost" in the report, and what a
  move to Sonnet is said to cost each assumed the five-minute rate, a quarter
  over the input price. A write kept an hour costs twice the input price and is
  now counted so. On a session that caches for an hour, Sonnet is therefore
  offered on shorter chats than before. Earlier tasks in the ledger keep the
  figure they were logged with.

- The price list was checked against the vendor's page on 2027-01-01 and is
  unchanged.

- **New, on a subscription: why the limit is going fast today.** When each
  dollar of work has used half as much again of the 5-hour limit as it usually
  does, `/spend why` and the report say so, and name what differs in today's
  tasks: more input new to the prompt cache, more done by subagents, longer
  chats, or larger models. Where nothing differs they say that, and that work
  elsewhere or a change in what the plan counts would look the same. It stays
  quiet without three tasks and ten points today and five earlier days to set
  them beside. Exported tasks gain a last column, `win`.

- **New, on a subscription: an estimate as a share of the 5-hour limit.** Each
  task records how far the plan's 5-hour limit moved while it ran. From your
  last fourteen days Cost Guard works out what a percent of it has cost you, and
  `/spend <task>` then says "some 4 to 11% of your 5-hour plan limit; 31% is
  left". **A task that looks too big for what is left is asked about before it
  starts**; `/spend set fit off` turns the question off. Nothing is shown or
  asked until five tasks and ten points are on record. `/spend why` says what
  share the last task used (ADR-019).

- **New: a task is asked before it starts many subagents.** Each task counts the
  subagents it starts, a workflow's agents, teammates and forks among them. Once
  it has started ten, the next waits and you are asked: allow up to twenty, any
  number for this task, no more, or stop. After "no more" the task carries on
  with the agents it has and each further start is refused with a reason the
  model reads. `/spend set fanout <count>` changes the ten and `off` asks
  nothing. **This is on for everyone after an update**: a workflow that launches
  more than ten agents now pauses at the eleventh until it is answered. The
  ledger records how many subagents a task started, and `/spend why` says it
  (ADR-018).

- **New: the away limit. A session that spends $25 by itself is now held.**
  Turns nobody typed (a `/loop` or a schedule firing, a background task or agent
  reporting in) and requests made after a turn has ended are counted, and at the
  limit the session sends nothing more until someone types. Nothing is asked. On
  return one line says what happened. A turn you typed is never counted.
  `/spend away <amount>` or `off` is for one session, `/spend set away` for
  every session. **This is on for everyone after an update**: a long job left
  with background agents can now be held, where before it ran on. A task whose
  turn started itself is marked in the ledger (`self`), and exported tasks gain
  a last column for it (ADR-017).

- An answer at a budget now holds in every session until midnight. "Ignore the
  budget today", an amount added to today, and "Carry on today" at a weekly,
  monthly or project budget were each kept by the session that was asked, so
  every other open session asked again. They are now kept in the plugin store,
  and a session about to ask looks there first. **An answer in one session now
  loosens that budget in all of them** for the rest of the day, and the
  questions say so. Two sessions asked about the same budget at the same moment
  that each add an amount do not add twice: the larger holds. A question already
  on screen stays until it is answered.
- The note about a lapsed cache and the one about re-reading a long chat are
  each given once a day, in whichever session comes to it first. Before, each
  session gave its own.
- Where the plugin store cannot be read or written, an answer holds in the
  session it was given in, as it did, and a budget still asks.
- Fixed: an answer given after midnight, to a question about a budget that was
  asked before it, was taken as an answer for the new day. It is now recorded
  for neither day, and the new day's budget asks for itself if it is reached.

### 0.9.0

Budgets pause sooner, figures are kept through failures that used to lose them,
and a key beside a subscription is remarked on.

**Budgets pause before they are passed.**

- A daily, weekly, monthly or project budget now pauses a task before the
  request that would bring spend to it or past it, as a task's limit always has.
  Before, a budget paused only once it had been passed, by the cost of one
  request or more. **A task is paused one request earlier than in 0.8.1**, and
  the question says "the next step would pass it". Where a request cost more
  than the one before and the budget was passed all the same, the question says
  the budget has been reached, as it did.
- Where a budget is set, what other sessions have spent is counted as each
  prompt starts, where before a session saw it only after its own next request.
- Fixed: the first request after midnight was held to no budget, the weekly and
  monthly ones included, since the totals it was checked against were
  yesterday's.
- A budget stored as zero or less, which no command writes, is read as no
  budget, and a project left with none is not one whose spend is kept. Before,
  it paused every request.

**A key beside a subscription.**

- Where the plan is set to subscription and the shell has `ANTHROPIC_API_KEY`
  set, Cost Guard says so once: Claude Code may bill the key and not the plan.
  It is said as a session starts, or in the reply to
  `/spend set plan subscription`, and again only if the key goes away and comes
  back, or the plan is changed and changed back. Only whether the variable is
  set is looked at, never what it holds. In a run with no screen the notice
  cannot be seen, and Cost Guard cannot tell which of the two a session is in
  fact billed to.

**Figures kept through a failure.**

- Fixed: `/spend forget` run while `/spend learn` was still reading past chats
  was undone when the reading finished and saved what it had found. A reading
  that finishes after a forget, in this session or another, now keeps nothing
  and says so.
- Fixed: a read of the store that failed was taken for an empty one, and the
  next write replaced what was kept. Daily totals, settings and what finished
  tasks have taught are no longer written while they cannot be read:
  `/spend set` answers "That could not be saved", and spend is counted at the
  next request that can read it. A session's cost that cannot be read is no
  longer taken for zero, which could count a session twice for totals kept since
  before 0.4.1.
- Fixed: a line in the ledger that was an object and not a task, such as a note
  another tool added, could stop `/spend report`, `/spend why` and the exported
  dashboard. Such a line is now passed over by every report, and stays in the
  file.
- Fixed: one line of a past chat that held `null` or a number ended the whole
  reading of past chats. It is now skipped.

**Removed.**

- Two things nothing read: a figure the report worked out and never showed, and
  one field in the description of a past chat's usage. Nothing a user sees or
  sets changes.

**Documents.**

- Every document was read against the code and corrected where it had fallen
  behind. The README now names what it left out: profiles, standing rules, the
  question before an expensive task, the cache question, budgets for a project,
  spend by branch, and that a small model reads the start of each prompt. The
  guide, the specification and the design say what the code does where they
  differed, among them: a run with no screen stops at its limit, an answer at a
  budget holds for one session, `/spend learn` reads without asking again, the
  feedback question follows a stop at a task's own limit only, and Cost Guard's
  folders are always under the home folder whatever `CLAUDE_CONFIG_DIR` says.
  The list of what has no test was brought up to date.

### 0.8.1

Nothing a user sees or sets changes in this version.

- Three pieces of code that nothing ran were removed: a function for the
  session's cost in the user's own dollars, a way to hear progress from the scan
  of past chats that no caller used, and a second export of one type.
- The copy of Claude Code that the checks run against moves from 2.1.353 to
  2.1.358. It is used for development only and is not part of what is installed.

### 0.8.0

- On a day's first session, one line says what yesterday cost and over how many
  tasks: "Cost Guard: yesterday cost $3.60 over 2 tasks." It is said the morning
  after, not as the day's last session ends, where a notice may never be seen.
  Nothing is said of a day under the band threshold, on a Monday that has last
  week to tell, or with `tips` off. Covered by hook tests; whether a notice at
  session start is seen has not been checked in an interactive session.
- **New question.** Coming back to a long chat after its prompt cache has
  lapsed, your next message pays to write the whole chat to the cache again.
  Where that is $1 or more, Cost Guard now asks before it is sent: "Send it", or
  "Stop, and compact first". It knows whether your session's cache lasts five
  minutes or an hour from what the last request reported, and asks nothing where
  that was never reported. `/spend tips off cache` turns it off. Before, a note
  said so once a day, after the cost was paid (ADR-013). Covered by hook tests;
  not checked in an interactive session.
- `/spend reconcile 2026-11 412.50` sets what Cost Guard counted for a month
  beside what its invoice came to, and offers to count every cost higher or
  lower by the difference from then on. It asks first, and says that spend on
  another computer would make the correction wrong. Doing it again for the same
  month changes nothing, and a later month is worked out on top of the
  correction it was counted under. `/spend reconcile off` removes it. This is a
  correction to estimates and not billing; `PRD.md` section 8 now says so. Not
  on a subscription.
- `/spend set agent Explore haiku` runs one kind of subagent on a cheaper model.
  It never moves a subagent to a dearer one. `/spend set agents 4` allows that
  many subagents at once and refuses the next, with a message saying why. Both
  are off until set, and the existing cap on Opus and Fable is unchanged.
  Covered by hook tests; what the model does when a subagent is refused has not
  been seen in a session.
- `/spend set weekly 50 here` and `/spend set monthly 200 here` set a budget for
  the project the session is in. It is checked beside the budget over
  everything, pauses work in that project only, and shows in the pane as "This
  week in billing". Each budget counts the project's spend from the day it was
  set, and removing a project's last budget removes what was kept for it.
- A project is now the repository: a worktree or a subfolder is logged under the
  repository's main folder, where before each folder was its own project.
- Fixed: a request was counted toward a task's limit on requests a moment after
  its room was checked, so subagents asking together could each pass. It is now
  checked and counted in one step.
- **Standing rules.** A Sonnet or effort tip you have taken three times offers
  "Always". With the rule on, a prompt the tip would have been offered for
  starts on Sonnet, or at the lower effort, without a press. The band says so,
  and "Undo for this task" puts that task back. `/spend rules` lists the rules
  and turns one on or off. A rule acts only where the tip would have, never
  raises a model or an effort, and leaves `/spend <task>` alone. While one is
  on, the first request of each prompt waits a moment for the small model's
  reading (ADR-014). Covered by hook tests; not checked in an interactive
  session.
- The question about a lapsed cache is asked part-way through a task as well as
  before one: after a command that ran a long time, or a question that waited
  longer than the cache lasts. In one real task on the hour-long cache this
  happened three times, at about $12 each, with nothing said. Stopping there is
  logged as "stopped to compact".
- When a task stops because its question was closed without an answer, the
  message says so. Before, it read the same as a stop that was chosen.
- **Profiles.** Four sets of starting points for different work: Daily driver,
  Developer, Operations and Research. A profile sets the limit a task gets where
  you have set none ($5, $5, $3, $8), which mid-sized tasks are offered Sonnet,
  and which advice is put first. `/spend profile` shows the one in force,
  `/spend profile research` changes it, and `/spend profile research here` sets
  one for the project you are in. You stay on Daily driver, which is what Cost
  Guard did before, until you pick another. A limit you set yourself still wins;
  `/spend set task profile` gives it back to the profile. The figures are first
  drafts (ADR-015). Not built from the plan: starter estimates that differ by
  profile, for which the plan gives no figures. Covered by hook tests; the
  profile's name in the band has not been seen in an interactive session.
- **Choosing a profile.** `/spend setup` ends by asking which profile. After
  `/spend learn`, if you have not chosen one, Cost Guard asks whether to have
  one proposed, to pick by hand, or to stay on Daily driver. A proposal sends
  the small model the openings of up to 200 of your most recent past prompts,
  once, from every project, to the provider this session uses, and keeps none of
  them; the question says so before anything is sent. If you have used more than
  one provider and that matters to you, pick by hand. The reply is read for a
  profile's name and nothing else. `/spend forget` puts a profile chosen this
  way back to Daily driver. If you had Cost Guard before, one notice at the
  start of a session says that profiles exist (ADR-016). Covered by hook tests;
  the questions have not been seen in an interactive session.
- If you had a task limit of exactly $5 stored, it is now read as not chosen by
  hand, since every setting was stored before. On Daily driver nothing changes.
  On another profile, say `/spend set task 5` to keep $5.

### 0.7.0

Everything since the 0.6.0 that was on `main` on 2026-12-29. Two defaults
change, both marked below: a pause question left unanswered for an hour now
stops its task, and "Wrap up" takes the place of "Double the limit".

- `/spend tips` lists each kind of tip with how often it was taken and declined,
  and whether it is shown. `/spend tips off <kind>` stops one kind, the two
  notes included; `/spend tips reset <kind>` brings one back, which is the way
  to get back a tip that muted itself after three declines. Before, the only
  switch was all tips or none.
- `/spend report text` gives the report as plain text, for a script or a log. In
  a session with no screen, `/spend` and `/spend report` now answer that way
  instead of saying a pane had opened. The text holds no prompt text. Covered by
  hook tests, and run once in a session with no screen (`claude -p`, the mod
  loaded from its folder) on 2026-12-29, where `/spend report` answered in text.
- With a weekly or monthly budget, the pane says what is safe to spend today:
  what was left of the budget as the day began, over the days left.
- One notice on a day that has cost more than twice a usual day for you, with or
  without a budget. A usual day is the middle of the days with any spend among
  the last fourteen; nothing is said with fewer than five. Off with `tips` off.
  Covered by hook tests; not checked in an interactive session.
- Fixed: with a monthly budget, in a month when the clocks go forward, today's
  spend was left out of the month's total from the day of the change until the
  month ended. The pane, the pace, the 80% notice and the pause at the budget
  all read low by a day's spend. Seen on a real clock set to March 2026.
- Fixed: the notice that today has reached 80% of the daily budget was given
  again in each new session that day. It is given once a day. Two sessions that
  reach a notice at the same moment now give it once between them, for every
  kind of notice.
- `/spend set steps 60` pauses a task after 60 model requests, its subagents'
  included, and `/spend set minutes 30` after 30 minutes. They are for work
  where a dollar limit says little, as on a subscription, and for catching a
  task stuck in a loop. At either the task pauses and asks: allow as many again,
  or stop. Both are off by default. The ledger and the exports record which
  limit stopped a task, as two new values of `stoppedBy`. Covered by hook tests;
  not checked in an interactive session.
- Fixed: an amount was read for the first number in it, so
  `/spend set daily 1,000` saved a daily budget of $1.00 and
  `/spend set task 2.5k` a limit of $2.50. An amount is now read only when it is
  one plain number (`25`, `$25`, `.50`, `20%`), in `/spend set` and in setup,
  and the reply says so otherwise. In setup, a discount that cannot be read now
  changes nothing; before, it switched to a discount of 0%.
- **Changed by default:** a pause question left unanswered for 60 minutes now
  stops the task, as closing the question does. Before, it waited without limit.
  `/spend set unattended <minutes>` changes the wait and
  `/spend set unattended off` brings back waiting without limit (ADR-011).
  Covered by hook tests. Not checked in an interactive session: a question
  cannot be taken off the screen once asked, so it may still be showing after
  the task has stopped, and the stop message says it no longer does anything.
- **Changed:** at a task's limit, "Wrap up" takes the place of "Double the
  limit". It tells the task to stop and say where it got to: what is done, what
  is not, and the next step. The main chat gets two more requests for that and
  is then stopped, and the task is logged as stopped at its limit, marked
  `wrapped`. To double a limit, type the amount under Other. "Wrap up" is also
  offered at a task's share of the plan limit and at its limits on requests and
  minutes (ADR-012). Covered by hook tests; not checked in an interactive
  session.
- Fixed: an answer to a pause question could land on the wrong task. When a
  subagent raised the question and its task ended before the answer came, the
  answer was applied to whatever task was running by then: a dollar added to its
  limit, or the task stopped. An answer now changes only the task its question
  was about.
- `/spend set prompts off` keeps no prompt text and no folder path. A task is
  logged by its kind and size, and its project by the folder's own name, so the
  ledger, the dashboard and the exports can be shared or backed up without
  reading them first. It does not reach back to rows already written, and the
  reply says how to clear those. On by default, as before. If the settings
  cannot be read when a task finishes, no prompt text is kept.
- Fixed: `/spend setup` wrote back every setting as it stood when setup began,
  so a setting changed in another session while setup was open was undone. Setup
  now changes only what it asks about.
- Each task is logged with the git branch checked out when it started, and the
  report shows the week by branch for the project the session is in, so you can
  say what a feature branch cost. `tasks.csv` gains a last column, `branch`.
  This reads one more file than before, the project's `.git/HEAD`, and nothing
  else of the repository; `SECURITY_AND_PRIVACY.md` section 2 says so. With
  `prompts` off no branch is logged. Covered by hook tests against a mocked
  folder, and run once against a real repository (`claude -p`, the mod loaded
  from its folder) on 2026-12-29, where the task's line carried its branch.
- Tasks are logged to one ledger file a month, `ledger-<year>-<month>.jsonl`, so
  each write is of a small file. The `ledger.jsonl` an earlier release wrote is
  left where it is and still read; nothing is moved or rewritten. Run once in a
  real session (`claude -p`, the mod loaded from its folder) on 2026-12-29: the
  month's file was created, and the report counted it with the earlier ledger.
- `/spend prune <days>` removes tasks older than that from the ledger. It says
  how many, asks first, and cannot be undone. It removes only those tasks: a
  task logged while it runs is kept, and so is any line that is not a task.
  Daily totals and what estimates have learned are not touched. If any ledger
  file cannot be read, nothing is asked and nothing removed; a file that cannot
  be changed safely is left whole and the reply says so. Covered by hook tests;
  not run against a real ledger.
- A weekly and a monthly budget can both be set: `/spend set weekly 100` and
  `/spend set monthly 400`. Before, they shared one setting and setting one
  replaced the other. A task pauses at whichever is reached, and carrying on
  past one for the day leaves the other in force. The pane shows the pace of
  each, and what is safe to spend today is the lesser of what they leave.
  Settings stored before this still load, and are stored the new way from the
  next change.
- `/spend set warn 50,80` chooses the shares of a daily or longer budget at
  which a notice is given, in place of the one at 80%. `off` gives none. Covered
  by hook tests; not checked in an interactive session.

### 0.6.0

- `/spend set task auto`: each task's limit comes from its own estimate, twice
  the 80% figure rounded up to the next $0.50, in place of one limit for every
  task. A small task is caught early and a large one is not interrupted at $5.
  Off by default. Covered by hook tests; not checked in an interactive session.
- `/spend limit <amount>` changes the limit of the task that is running, without
  waiting for the pause question; `off` removes it. `/spend set task <amount>`
  now applies to a tracked task that is running as well as to later ones.
  Covered by hook tests; not checked in an interactive session.
- The report and the dashboard show the week by model family and by effort, as
  well as by kind and by project. Each task is logged with its session's id, for
  other tools to group by.
- On the first session of each week, one notice says what last week cost and
  names the habit that would have saved the most. It is off when `tips` is off,
  and silent for a week with nothing spent. Covered by hook tests; whether a
  notice at session start is seen has not been checked in an interactive
  session.
- Plan type: `/spend set plan subscription` or `/spend set plan api` says
  whether you are on a subscription, which has usage limits, or on API or
  Enterprise use, which has none. Setup asks the same.
- On a subscription, `/spend set window 20` pauses a task once it has used 20%
  of the 5-hour limit, and asks: allow the same again, finish on Sonnet, or
  stop. Off by default, and never applied without a subscription. This reverses
  "plan limits never pause" (ADR-007). Covered by hook tests against a mocked
  plan reading; not checked on a live subscription.
- Fixed: when a subagent's request was the one to meet a limit, "Finish on
  Sonnet" was offered or withheld by the subagent's model. A chat on Haiku with
  a subagent on Opus could be moved up to Sonnet. The main chat's model now
  decides.
- Fixed: choosing list prices in setup left an earlier discount on record.
- On a subscription, the pane, the band's plan row and the 80% notice say when a
  plan limit will be full at the pace so far, where that is before it resets.
  Covered by hook tests; not checked on a live subscription.
- `/spend set ask <amount>`: an ordinary prompt estimated at or above the amount
  is asked about before its first request, with the choices `/spend <task>`
  gives. Cancelling spends nothing. Off by default. While it is on, the first
  request of every prompt waits for the small model's reading (ADR-008). Covered
  by hook tests; not checked in an interactive session.
- Fixed: an amount typed with a leading point, such as `.50`, was read as 50,
  and a negative amount as a positive one. This applied wherever an amount is
  typed: at a pause question, in setup and in `/spend set`.
- `/spend why` says where the last finished task's money went: how many
  requests, how many by subagents and their rough share of the cost, the
  costliest request's share, and how the input split between cache and new.
  Covered by hook tests; not checked in an interactive session.
- Fixed: the price table did not know Opus 5.6 or Sonnet 5.6 and priced them as
  older, dearer models; it read Fable 5.1's cache at four times its price; and
  it did not have Haiku 5.5's higher price for a prompt over 100,000 tokens.
  This affected estimates learned from past chats, cache figures and receipt
  shares. Live cost, which is Claude Code's own figure, was never affected.
- Tips follow the current models. A small task above medium effort is offered
  medium (before, only at xhigh or max), and a mid-sized task above high is
  offered high. The week's habits say the same, and name subagents when they
  were a large share of what tasks cost.
- A tip that would switch model or effort is priced first. The Sonnet figure
  counts what reading the chat again would cost, and the tip is not made where
  that outweighs the saving, as it does on a long chat.
- The user guide gains "What changes what a task costs", and `/spend help` says
  which models the tips and prices were written for.
- Fixed: with a discount set, an estimate made from starter figures was at list
  prices, so it ran high by the size of the discount until history took over.
- On a long chat the band says what re-reading the chat costs at each step, and
  the note suggesting `/compact` comes while the task is still running, when
  something can still be done about it. Covered by hook tests; not checked in an
  interactive session.
- Estimates know how long the chat is. The same task costs more in a long chat,
  because every request reads the chat again, and the estimate now adds that for
  the chat it is made in. Past tasks are taken without what they spent on it.
  Estimates also go by the last 90 days when those hold ten or more tasks, so a
  task from last year no longer counts the same as one from yesterday (ADR-009).
- Fixed: an offer priced again after "Yes, learn from my chats" lost the small
  model's reading, the Sonnet offer and the rewrite. It keeps them now.
- Fixed, seven smaller things:
  - The 80% notice for a weekly or monthly budget, and for a plan window, came
    again every day. It is now given once for the period or the window.
  - A setting that could not be saved made the command fail. The reply now says
    it could not be saved. `/spend learn` reads nothing if your permission could
    not be recorded, and `/spend forget` says so if it could not finish.
  - A line in the ledger that was not a task could stop `/spend report`.
  - `/spend learn` could refuse to run again until a reload, after a run that
    failed to open the pane.
  - A tip could appear for a task that had already ended.
  - The home pane lost its seven-day line once a `/spend` task started.
  - Around a change of clocks, the day lists could miss a day or count one
    twice.
- Fixed, five more:
  - A task started from the `/spend` pane was given to whatever prompt started
    next, with its limit and any "Start on Sonnet" choice, and starting one
    while another task ran took that task's tracking away. A started task now
    waits for the turn its own prompt starts, known by its words, and the task
    that is running is left alone. Several can wait at once. If the prompt
    cannot be sent, a notice says so and nothing is started. Covered by hook
    tests; whether a turn reports the prompt's words exactly as they were sent
    has not been checked in an interactive session.
  - At a pause, a typed answer that only mentioned a number ("stop after 2 more
    steps") added that many dollars, and one that began like a button
    ("Double-check first") was taken for the button. An answer is now a button
    only when it is that button, and a typed answer adds an amount only when it
    is an amount: `3`, `$2.50`, `add 3`. Anything else stops the task, as
    closing the question does. In setup, a typed answer to "how do you pay" that
    names no plan now leaves the plan as it was.
  - The first estimate of a session assumed Opus whatever the session ran on. It
    now goes by the model the session is set to.
  - A subagent asking to `inherit` the model of a chat on Opus, Fable or Mythos
    was not moved to Sonnet. It is now.
  - With more than 600 chat files in the last 30 days, `/spend learn` read
    whichever 600 the folder listed first. It now reads the chats used most
    recently, each with its subagents' files, and keeps what it finds oldest
    first.
- Fixed: the ledger could lose tasks in three ways.
  - Two sessions finishing tasks at the same moment could each write the ledger
    back without the other's line. A line is now written only if nobody else has
    written the file meanwhile, and tried again if somebody has. A line that
    loses every try is given up, so nothing already written is written over.
  - A ledger that could not be read at the moment a task finished was written
    back holding only that task. It is now left as it is, and that one task is
    not logged. A notice says so whenever a task could not be logged.
  - Past 3 MB the ledger was copied over `ledger.jsonl.old`, replacing what was
    there, so the oldest tasks were lost for good. It is now set aside as
    `ledger-<date and time>.jsonl` and nothing is replaced, including when two
    sessions set it aside at once. The report, the exports, the weekly notice
    and `/spend why` read the ledger and every file set aside, where before they
    read the ledger alone and said too little just after it had been set aside.

  The ledger is still read and written whole for each finished task: Claude Code
  offers a mod no way to add to the end of a file. Covered by hook tests; two
  live sessions writing together has not been tried. ADR-010 records the rules
  this rests on.

- Fixed: on a subscription the exported dashboard, and the habits in the week's
  digest, wrote dollars without the `≈` that marks them as approximate.
- The exported dashboard is titled "Cost Guard dashboard". It carried an earlier
  name.
- `/spend help` says the date of the price table as well as when the tips were
  last gone over.
- Documents brought into line with the mod: the band's bar is eight cells, the
  pause question's header names the limit in the way, the pane's plain-text view
  is used by `/spend learn` alone, `/spend dashboard` is another name for
  `/spend report`, and one manual check has been recorded as passed.

### 0.5.2

Fixes to estimates, to what is learned, and to settings. No new features. Each
fix has a hook test; none has been checked in an interactive session.

- An estimate for a kind of task with little history is a blend of starter
  figures and your own typical cost. It was then multiplied by the correction
  from recent tasks as well, and ran high. It is no longer multiplied (ADR-006).
- "Task ran away" no longer removes a sample. A paused task was never learned
  from, so the answer could only remove another task that cost the same that
  day. "Bigger than usual" and "Smaller than usual" now take back a task of the
  same kind only.
- "Estimate was off" repeats the task with its size, model and effort, so it
  counts in the closest matches and not only among all tasks of its kind.
- A task is learned under the model and effort it ran on. A task started on
  Sonnet used to be learned as one on the chat's own model. A task that changed
  model or effort part-way is learned under neither.
- `/spend set weekly off` no longer removes a monthly budget, nor the reverse.
- `emoji`, `sizing`, `feedback`, `tips` and `notify` take only `on` or `off`. A
  mistyped value used to turn the setting off.
- The welcome note names the cost basis in use, and says so when there is no
  task limit.

### 0.5.1

- Fixed: the pane's buttons could not be pressed in a terminal. The pane opened
  without the keyboard, its buttons had no keys, and a click reaches a terminal
  pane only in fullscreen rendering. The pane now asks for the keyboard when it
  opens, every button has a key named in its label, such as "14-day dashboard
  (d)", and Esc closes it. Found in the first interactive use of the mod. The
  fix is covered by a hook test and was confirmed in an interactive terminal
  session on macOS on 2026-12-16.

### 0.5.0

- Spend by project: each task is logged with its project folder; the report, the
  dashboard and the weekly digest show the week by project.
- Prompt cache: the report and dashboard show the share of input read from the
  cache, what that saved and what writing the cache cost.
- Plan limits: on a subscription basis, one notice when a plan window passes
  80%, a row in the band, and reset times in the pane.
- `/spend export json` and `/spend export csv`.
- `prices.json`: your own prices, and a note in the report when a model was
  priced as a guess.
- `/spend set notify on|off`: a notice through Claude Code's notifications when
  a task waits at a limit or a budget passes 80%. Off by default.
- The Sonnet offer and the digest's savings now take their ratios from the price
  table. Today's figures are unchanged.
- Fixed: the help text said `alert` accepts `off`; it does not.
- The plugin states the Claude Code version it needs (2.1.348 or later, the only
  version it has been run on) and ships an icon.
- Development: the Claude Code CLI used by the checks is now a pinned
  development dependency. The mod itself still has none.

### 0.4.1

Fixes to figures and to what is learned. No new features. Each fix has a hook
test; none has been checked in an interactive session.

- A hand-off to Sonnet, or to medium effort, now applies to the main chat only.
  It used to be applied to subagents too, and could move one from Haiku to
  Sonnet or from low effort to medium.
- Changing the cost basis in the middle of a session no longer adds the
  session's cost to today a second time.
- `/spend forget` deletes only what was learned from past chats, and
  `/spend learn` replaces only that. What tracked tasks have taught is kept.
- A task learned from past chats now includes what its subagents cost.
- When four answers at a pause still leave a limit in the way, the task pauses.
  It used to send the request.
- After a hand-off to Sonnet, a later pause offers "Add $5", not "Finish on
  Sonnet" again.
- A stop at the daily, weekly or monthly budget is recorded as that. It is no
  longer logged as a task-limit pause and no longer asks whether the task limit
  was too low.
- A turn that was cut short is logged, marked as such, and left out of estimates
  and the scorecard.

### 0.4.0

- Tips: Sonnet and medium-effort offers, context and cache notes, prompt
  rewrites for vague `/spend` requests.
- Weekly digest in the report and the dashboard.
- The ledger records context size, cache re-read cost, vagueness and model
  hand-offs.
- `/spend set tips on|off`.

### 0.3.0

- Small-model sizing of every prompt: kind and size.
- Estimates matched by kind, size, model family and effort; calibration from
  recent tasks.
- One-tap feedback when an estimate was far off or a task was paused.
- Accuracy scorecard.
- `/spend set sizing on|off`, `/spend set feedback on|off`.

### 0.2.0

- Every prompt tracked silently with a default limit; the band shows only for
  expensive tasks.
- Pause and ask in place, replacing the hard stop.
- Daily, weekly and monthly budgets with pace.
- Cost basis: list prices, a discount, or a subscription plan.
- Theme colours; emoji as an option.
- Command renamed to `/spend`.

### 0.1.0

- Estimate before a task, live cost with a hard stop, subagent cap, spend log,
  HTML dashboard, learning from past chats.

---

## Upgrade notes

Settings, totals and history carry over between versions. Session state from an
older version is discarded on reload where its shape changed; a task in progress
during an upgrade may stop being tracked until the next prompt.

From 0.9.0 to 0.10.0. **Four things are on for everyone after the update:**

- **A session that spends $25 by itself is held** until someone types: in turns
  nobody typed (a `/loop`, a schedule, a background agent reporting in) and in
  requests made after a turn has ended. A long job left running with background
  agents can now be held where before it ran on. `/spend away <amount>` raises
  it for one session, `/spend set away off` removes it.
- **A task is asked before it starts its eleventh subagent.** A workflow that
  launches more than ten agents pauses there until it is answered.
  `/spend set fanout <count>` changes the ten, and `off` asks nothing.
- **At a limit with nobody there, a task is asked to wrap up** where before it
  was stopped on the spot: in a run with no screen such as `claude -p`, and when
  a question has waited an hour. That takes up to two more requests, so a script
  can spend a little past its limit. `/spend set nobody stop` brings the old
  behaviour back.
- **On a subscription, a task that looks too big for what is left of the 5-hour
  limit is asked about before it starts**, once five tasks are on record.
  `/spend set fit off` turns the question off.

Also:

- An answer at a budget in one session now holds in every session until
  midnight.
- On a subscription the question about a lapsed cache comes after an hour, not
  after five minutes, since that is how long the cache is kept there.
- The lower-effort tip now appears on long chats on Fable 5.1, Opus 5.5, Sonnet
  5.5, Haiku 5.5 and later.
- `/spend learn` prices past chats again, now with fast mode at its own rates.
- A file is new in `~/.claude/cost-guard/`: `handoff.md`, written when a task
  meets a limit with nobody there. Exported tasks have two more columns at the
  end, `self` and `win`.
- Settings, totals, history and the ledger are read as before. Session state has
  a new shape, so a task in progress across the update is not tracked until the
  next prompt.

From 0.8.1 to 0.9.0:

- A task is paused at a daily, weekly, monthly or project budget one request
  earlier than before: ahead of the request that would pass the budget, not
  after it. Nothing needs to be set. A budget that used to be passed by a
  request or two before the question came is now held to.
- If your plan is set to subscription and `ANTHROPIC_API_KEY` is set in your
  shell, one notice says so the first time a session starts. Nothing is changed
  by it.
- Settings, totals and history are read as before. The pane's session state has
  a new shape, so a pane left open across the upgrade is closed.

From 0.8.0 to 0.8.1:

- Nothing to do. Settings, totals, history and session state are read as before.

From 0.7.0 to 0.8.0:

- Nothing changes in what a task is limited to or offered until a profile is
  picked. One notice at the start of a session says that profiles exist, and
  `/spend setup` asks one more question, at its end.
- A task limit of exactly $5 in the settings is read as not chosen by hand. On
  Daily driver that changes nothing. On another profile, `/spend set task 5`
  keeps $5.
- One new question can appear without being turned on: coming back to a long
  chat whose prompt cache has lapsed, where writing it again would cost $1 or
  more. `/spend tips off cache` turns it off.
- A project is now the repository's main folder. Tasks logged before this keep
  the folder they were logged under, so a worktree or a subfolder used before
  shows as a project of its own in older rows.
- The settings gain `profile`, `profileBy`, `profiles`, `isTaskLimitSet`,
  `rules`, `correction`, `correctionLog`, `projects`, `agentModels` and
  `agentsAtOnce`. A copy older than 0.8.0 reading them ignores what it does not
  know.
- Ledger rows gain an optional `profile`, and `stoppedBy` gains the value
  `cache`. Older rows are read as before.

From 0.6.0 to 0.7.0:

- Two defaults change. A pause question left unanswered for 60 minutes stops the
  task; `/spend set unattended off` brings back waiting without limit. At a
  task's limit "Wrap up" takes the place of "Double the limit"; to double, type
  the amount under Other.
- Tasks are logged to one file a month, `ledger-<year>-<month>.jsonl`. The
  `ledger.jsonl` already there is left where it is and still read. A copy of
  Cost Guard older than 0.7.0 does not read the monthly files.
- A weekly or monthly budget already set still loads, and is stored as one of
  two settings from the next change. A copy older than 0.7.0 reading settings
  written by this one sees no longer budget.
- An amount with a comma or a letter in it, such as `1,000`, is now refused
  where it was read as its first number.
- Ledger rows gain optional `branch` and `wrapped`, and `stoppedBy` gains the
  values `steps` and `minutes`. `tasks.csv` gains a last column, `branch`. Older
  rows are read as before.
- Cost Guard now reads one more file: the project's `.git/HEAD`, for the name of
  the branch. `/spend set prompts off` stops that, with prompt text and folder
  paths.

From 0.5.2 to 0.6.0: nothing to do. With a discount set, starter estimates now
count it; the correction learned from recent tasks had been making up for that,
so for the next twenty tasks or so those estimates can run low. Limits stay as
they were unless `task` is set to `auto`. Ledger rows gain optional `session`,
`effortTo`, `steps`, `subSteps`, `out`, `subShare` and `topShare`; older rows
are read as before.

From 0.5.1 to 0.5.2: nothing to do. Tasks already learned under the wrong model
stay as they are. A feedback question on screen during the upgrade is dropped.

From 0.4.1 to 0.5.0: nothing to do. Ledger rows gain optional fields (`project`,
`cacheRead`, `cacheWrite`, `fresh`, `saved`, `premium`); older rows are read as
before.

From 0.4.0 to 0.4.1:

- Samples are sorted once into those learned from past chats and those from
  tracked tasks. A sample with a size or an effort is taken as tracked; with no
  scan on record, all are. A tracked task that had neither, stored after a scan,
  is kept as learned and goes with `/spend forget`.
- Session costs are now remembered at list prices. Totals for past days stay as
  they were counted. A day that was double-counted by a change of cost basis
  under 0.4.0 is not corrected.
- Ledger rows gain `stoppedBy` and `isAborted`. Older rows have neither and are
  read as before.

## Reporting problems

Open an issue in this repository. Include the Cost Guard version, the Claude
Code version, what you did, what you expected and what happened. Do not paste
the ledger or the dashboard without reading them first: both hold the openings
of your prompts.
