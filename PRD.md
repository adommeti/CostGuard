# Cost Guard — Product Requirements

## 1. Purpose

Cost Guard gives one person control over what they spend in Claude Code, without
adding a step to ordinary work. It answers three questions: what will this cost,
what did it cost, and how could it cost less.

## 2. Users

- **Primary:** an engineer who uses Claude Code daily, pays by API usage or a
  subscription plan, and wants to avoid surprise costs.
- **Secondary:** a colleague who installs the mod from this repository and
  expects it to work with no setup.

Team reporting is out of scope (section 8).

## 3. Principles

1. **Quiet by default.** Small tasks show nothing. Cost Guard speaks only when a
   task is expensive, a budget is near, or it has something to teach.
2. **No setup.** It works from the first prompt with defaults. Every setting is
   optional.
3. **Ask, do not block.** At a limit the task pauses and asks in place; the
   person decides.
4. **Honest figures.** Every dollar figure is labelled an estimate. Subscription
   dollars are marked ≈.
5. **Local.** State stays on the person's computer. The only model calls go to
   the provider the session already uses.
6. **Learns without nagging.** Feedback is one tap and only when it would teach
   something. Ignored prompts stop appearing.

## 4. Functional requirements

### 4.1 Tracking

- FR-1: Every main-chat turn is a task with an estimate, a limit and a measured
  actual cost, including its subagents.
- FR-2: Tasks estimated or grown to the band threshold ($1 by default) show a
  band above the prompt. Others show nothing.
- FR-3: `/spend <task>` shows an estimate before the task starts, with start
  options. `/spend $N <task>` sets the limit. A task started this way applies to
  the turn its own prompt starts and to no other; a task that is running keeps
  its tracking.

### 4.2 Budgets

- FR-4: Limits and budgets: a default task limit ($5, or the profile's), a
  per-task limit, and daily, weekly and monthly budgets, the last two also for
  one project (FR-49). The weekly and the monthly one can both be set, and a
  task pauses at each. Limits that are off until set are in FR-37 and FR-41. A
  budget pauses a task before the request that would bring spend to it or past
  it, as a task's limit does, taking that request to cost what the last one did.
  An answer at a budget (an amount added, the budget ignored, or carried on
  past) holds in every session until midnight.
- FR-5: Each weekly or monthly budget shows pace: the projected spend and the
  day the budget runs out. It also shows what is safe to spend today: what was
  left of the budget as the day began, over the days left, today among them.
- FR-6: Daily and longer budgets raise one notice at 80%.
  `/spend set warn 50,80` chooses other shares, with one notice at each and one
  where several are passed together; `off` gives none. With two longer budgets,
  what is safe to spend today is the lesser of what each leaves. A day that
  costs more than twice a usual one raises one notice, with or without a budget;
  a usual day is the middle of the days with any spend among the last fourteen,
  and nothing is said with fewer than five of them. It is off with `tips` off.

### 4.3 Limits

- FR-7: Before each model request, if the request would pass a limit, the task
  pauses and asks.
- FR-8: Task-limit choices: add $1, wrap up, finish on Sonnet, stop; a typed
  amount is accepted. On a chat already on Sonnet or Haiku, add $5 takes the
  place of finish on Sonnet. "Wrap up" asks the task to say where it got to,
  lets the main chat make two more requests for that, and then stops it as
  stopped at its limit (ADR-012). A typed answer that is not an amount stops the
  task: an answer is never read for a number or a word it happens to contain.
- FR-9: The task continues in place after an answer. Stop, or dismissing the
  question, ends the turn with a message. Where the question was closed without
  an answer, or went unanswered for its time, the message says so.
- FR-43: `/spend set prompts off` keeps no prompt text and no folder path: a
  task is logged by its kind and size, and its project by the folder's own name.
  Rows already written are not changed, and the reply says so. A project with a
  budget or a profile of its own keeps its path in the settings.
- FR-42: A question that holds a task waits 60 minutes for its answer by
  default. After that what was chosen for when nobody is there is done (FR-76),
  and the person is told. `/spend set unattended <minutes>` changes the wait and
  `off` waits without limit (ADR-011).
- FR-41: A task can be limited by how many model requests it makes
  (`/spend set steps 60`) and by how many minutes it runs
  (`/spend set minutes 30`), for work where dollars say little, as on a
  subscription. Both are off by default. Subagents' requests count. At either
  limit the task pauses and asks: allow as many again, wrap up, or stop. The
  ledger records which limit stopped a task.

### 4.4 Cost basis

- FR-10: Default basis is API list prices.
- FR-11: `/spend setup` switches to a percentage discount or a subscription
  plan. On a plan, plan-limit use is shown and dollars are marked ≈.
- FR-47: `/spend reconcile <month> <amount>` sets what was counted for a month
  that is over beside what its invoice came to, and offers to count every cost
  higher or lower by the difference from then on. It asks first, warns that
  spend on another computer makes it wrong, refuses a difference of more than
  double or less than half, and is removed with `/spend reconcile off`. Not on a
  subscription.

### 4.5 Learning

- FR-12: A small model names each prompt's kind, size and whether it is vague.
  It can be turned off.
- FR-13: Each finished task corrects estimates for its kind, size, model family
  and effort. An estimate counts what reading the chat again will cost in the
  chat it is made in, and takes past tasks without what they spent on that. It
  goes by the last 90 days' tasks when there are at least ten of them.
- FR-14: With consent, the last 30 days of local transcripts seed the estimates.
  The person can undo this. Where there are more than are read, the chats used
  most recently are the ones read.
- FR-15: When an estimate was far off or a task was stopped at its own limit,
  one question is asked. Three dismissals in a row turn the question off.
- FR-16: An accuracy scorecard shows the share of tasks within the 80% figure,
  overall, by kind, and recent against earlier.

### 4.6 Suggestions

- FR-17: A routine task on Opus or Fable gets an offer of Sonnet with the likely
  saving, accepted with one press. The figure counts what reading the chat again
  on Sonnet would cost, and no offer is made where that is more than the saving.
- FR-18: A small task above medium effort gets an offer of medium, and a
  mid-sized task above high gets an offer of high. A large task is left alone.
  No offer is made where the change could cost more in re-writing the chat to
  the prompt cache than a small part of the task. For an ordinary prompt, the
  Sonnet and effort offers need an estimate at the band threshold or above.
- FR-19: A note appears when 40% or more of a task's cost was re-reading a chat
  of 150K tokens or more, or when the prompt cache had lapsed. Each at most once
  a day, in whichever session comes to it first. The first is raised while the
  task is still running. The band's task row also says what re-reading the chat
  costs at each step, when that is a large part of a step.
- FR-20: A vague `/spend` request gets a rewritten prompt to use, edit or
  ignore.
- FR-21: A weekly digest shows spend by kind and up to three habits with rough
  savings; the exported page adds the costliest tasks. On a day's first session
  one line says what yesterday cost and over how many tasks, where that day
  passed the band threshold; it is off with `tips` off.
- FR-46: Before a request from the main chat, a task's first or one part-way
  through, where the chat's prompt cache has lapsed and writing the chat to it
  again would cost the band threshold or more, the person is asked: send it, or
  stop and compact first. It is asked only where the session's requests have
  said how long its cache lasts, on a chat of 60,000 tokens or more, with `tips`
  on (ADR-013).
- FR-22: A kind of tip declined three times and never accepted stops appearing.
  `/spend tips` lists each kind with what was done with it, turns one kind off,
  and brings one back.
- FR-50: A Sonnet or effort tip taken three times offers "Always", which makes
  its kind a standing rule. With a rule on, an ordinary prompt the tip fits,
  however small the task, starts on Sonnet, or at the lower effort, without a
  press; the band says so, and one press undoes it for that task. A task's first
  request waits for the small model's reading while a rule is on. `/spend rules`
  lists the rules and turns one on or off. A rule never raises a model or an
  effort (ADR-014).

### 4.7 Subagents

- FR-23: Subagents that would run on Opus, Fable or Mythos run on Sonnet,
  whether they ask for one by name, ask for none, or ask to inherit the chat's.
  A plugin setting turns this off. A fork of the chat is left on the chat's own
  model.
- FR-48: `/spend set agent <kind> haiku` gives one kind of subagent a cheaper
  model. It only ever moves a subagent to a cheaper model than it would have run
  on. `/spend set agents <number>` refuses a subagent while that many are
  already running; a workflow's agents, teammates and resumed agents are not
  held to it. Both are off until set.

### 4.8 Reporting

- FR-24: `/spend` shows today, budgets and a 7-day sparkline. `/spend report`
  shows 14 days, recent tasks, the digest and the scorecard. Where no pane can
  be drawn, both answer with the report as text, and `/spend report text` asks
  for that anywhere. The text holds no prompt text.
- FR-25: `/spend export` writes a self-contained HTML dashboard with no scripts
  and no network requests.

### 4.9 Reporting and reach (0.5.0)

- FR-26: Each task is logged with its project: the main folder of the repository
  the session is in, so that a worktree or a subfolder counts as the
  repository's project, or the session's own folder outside a repository.
  Reports show the last seven days by project.
- FR-49: `/spend set weekly <amount> here` and
  `/spend set monthly <amount> here` set a budget for the project the session is
  in. It is checked beside the budget over everything, pauses in that project
  only, and is shown with it in the pane. Spend is kept by project only for
  projects that have a budget.
- FR-45: Tasks are logged to one ledger file a month. `/spend prune <days>`
  removes tasks older than that from the ledger, after asking, and removes
  nothing else. Ledgers written by earlier releases are still read (ADR-010).
- FR-44: Each task is logged with the git branch checked out in that folder when
  it started. Reports show the last seven days by branch, for the project the
  session is in. No branch is logged with `prompts` off.
- FR-27: Reports show the share of input read from the prompt cache, what that
  saved and what writing the cache cost, as rough figures.
- FR-28: On a subscription basis, one notice when a plan window passes 80%, with
  its reset time.
- FR-29: `/spend export json` and `/spend export csv` write tasks and daily
  totals to local files.
- FR-30: A local `prices.json` overrides or adds prices. A model priced as a
  guess is named in the report.
- FR-31: With `notify` on, a notice is sent through Claude Code's own
  notifications when a question is waiting, a task is stopped for want of an
  answer, a budget passes a notice share, a plan limit passes 80% or a day runs
  far past usual. Off by default.

### 4.10 Limits that follow the estimate (0.6.0)

- FR-32: With `task` set to `auto`, a tracked task's limit is twice its 80%
  figure, rounded up to the next $0.50, in place of the default limit. Once a
  pause has shown the limit to the person it no longer moves on its own. Off by
  default.
- FR-33: `/spend limit <amount>` changes the limit of the task that is running,
  and `off` removes it. A change to the default task limit also applies to a
  tracked task that is running.
- FR-34: Reports show the last seven days by model family and by effort. Each
  task is logged with the id of its session.
- FR-35: On the first session of a week, one notice gives last week's total and
  names the habit that would have saved the most. Off with `tips`.

### 4.11 Plan limits, on a subscription (0.6.0)

- FR-36: The person says whether they are on a subscription, which has 5-hour
  and weekly usage limits, or on API or Enterprise use, which has none: in
  `/spend setup`, or with `/spend set plan subscription` or
  `/spend set plan api` at any time.
- FR-37: On a subscription, a task that has used a set share of the 5-hour limit
  pauses and asks: allow the share again, wrap up, finish on Sonnet, or stop.
  The share is set in setup or with `/spend set window <percent>`. Off by
  default. Without a subscription no plan limit pauses a task.
- FR-38: On a subscription, where a plan window will be full before it resets at
  the pace so far, the pane, the band's plan row and the 80% notice say when. A
  rough figure, and nothing in the first tenth of a window.

### 4.12 Asking before an expensive task (0.6.0)

- FR-39: With `ask` set to an amount, an ordinary prompt estimated at or above
  it is asked about before its first request: start with a limit, start on
  Sonnet where that applies, start with no limit, or cancel. A cancelled task
  spends nothing. Off by default.

### 4.13 Where a task's money went (0.6.0)

- FR-40: `/spend why` says, for the last finished task: its cost and estimate,
  the number of model requests and how many were a subagent's, the subagents'
  rough share of the cost and the costliest request's, how its input split
  between cache and new, and its largest context.

### 4.14 Profiles (0.8.0)

- FR-51: There are four profiles, fixed: Daily driver, Developer, Operations and
  Research. A profile sets the limit a task gets where the person has set none,
  which mid-sized tasks are routine enough to be offered Sonnet, and which
  advice is put first. A small task is routine on every profile. A profile never
  touches what was spent, a budget, the history or what estimates have learned
  (ADR-015).
- FR-52: Daily driver is the profile where none is chosen, and is what Cost
  Guard did before there were profiles.
- FR-53: Settings win in this order: a task limit the person set by hand; the
  profile of the project the session is in, or of the nearest folder above it
  that has one; the profile used everywhere else; Daily driver. A $5 limit
  stored before profiles is not taken as set by hand. `/spend set task profile`
  gives the limit back to the profile.
- FR-54: `/spend profile` shows the profile in force, how it was chosen and what
  it sets. `/spend profile <name>` changes the one used everywhere;
  `/spend profile <name> here` sets one for the project the session is in, and
  `/spend profile clear here` takes that away. At most 50 projects keep one of
  their own.
- FR-55: A change of profile takes effect on the next task, never part-way
  through one. Where a project's profile is not the one used everywhere else,
  the band names it. Each task's row records the profile it ran under, where
  that was not Daily driver, and the week's habits count a task as routine by
  it.

- FR-56: `/spend setup` ends by asking which profile, and a pick there is one
  chosen by hand. Closing that question keeps the profile and saves the answers
  before it.
- FR-57: After `/spend learn` has read past chats, and only where no profile has
  been chosen, Cost Guard asks how to choose one: have the small model propose
  it, pick by hand, or stay on Daily driver. A proposal is one call, made only
  when asked for, holding the first 400 characters of at most the 200 most
  recent past prompts, fewer where it would cost more than 3 cents, and nothing
  if `/spend forget` was run meanwhile. One word of the reply is used, and only
  if it names exactly one profile. Where it does not, a profile is worked out
  from the kinds of past tasks, given at least 20 of them. The proposal is shown
  with a reason counted locally, and the person keeps it or picks another. No
  prompt text is stored (ADR-016).
- FR-58: `/spend forget` puts a profile that was proposed or worked out from
  past chats back to Daily driver, and leaves one chosen by hand.
- FR-59: Someone who had Cost Guard before there were profiles is told of them
  once, at the start of a session. Someone new, or someone who has chosen a
  profile already, is not.

### 4.15 A session left running (after 0.9.0)

- FR-60: What a session spends with nobody there has a limit: $25 unless changed
  (`/spend set away <amount>` or `off`; `/spend away <amount>` or `off` for one
  session). It counts turns that started themselves and requests made outside
  any turn, since a person was last seen. A turn a person started is never
  counted (ADR-017).
- FR-61: A person is seen in a prompt typed or sent from Remote Control, a
  `/spend` command, an answer to one of Cost Guard's questions, and the button
  that starts a `/spend` task. A loop or a schedule firing, a background task
  reporting in, another session and another plugin are not a person.
- FR-62: At the limit the session is held and nothing is asked: the request that
  would pass it is answered with why and is not sent, and each later turn that
  starts itself is stopped before its first request, at no cost. The next sign
  of a person lets it go, counts from nothing again, and says once what
  happened.
- FR-63: A task whose turn started itself is logged as that, and one stopped by
  the hold as stopped while away.

### 4.16 A task that fans out (after 0.9.0)

- FR-64: Each task counts the subagents it starts: ordinary ones, a workflow's
  agents, teammates and forks, and not one being resumed. Once it has started
  ten (`/spend set fanout <count>`, or `off`), the next start waits and the
  person is asked: allow up to twice as many, any number for this task, no more
  for this task, or stop the task (ADR-018).
- FR-65: After "no more", each later start is refused with a reason the model
  reads and the task carries on. A question closed or left unanswered stops the
  task, as at every limit.
- FR-66: How many subagents a task started is logged with it, and `/spend why`
  says it.

### 4.17 Will it fit (after 0.9.0)

- FR-67: On a subscription, each task records how many points of the plan's
  5-hour limit were used while it ran, where the limit was read at both ends and
  did not reset between them.
- FR-68: From the person's tasks of the last fourteen days, with at least five
  tasks and ten points, Cost Guard works out what a point has cost, and
  `/spend <task>` gives its estimate as a share of the limit too, with what is
  left. `/spend why` says the share the last task used.
- FR-69: A task whose 80% figure is more than what is left of the limit is asked
  about before its first request: start it or cancel. A `/spend` task is not
  asked. `/spend set fit off` turns the question off (ADR-019).
- FR-70: On a day when each dollar of work has used half as much again of the
  5-hour limit as the middle of the last two weeks, or more, `/spend why` and
  the report say so, with the two figures, and name what differs in the day's
  tasks: input new to the prompt cache, subagents, re-reading long chats, the
  largest models. Where nothing differs they say that. Nothing is said without
  three tasks and ten points today and five earlier days of five points or more.

### 4.18 Prices that follow the session (after 0.9.0)

- FR-71: The question about a lapsed prompt cache (FR-46) goes by Claude Code's
  own reading of the main chat's cache where the session gives one: nothing is
  asked while it is warm or where no count of what would be written again is
  given, and the count is priced at the lifetime the reading names. Where the
  session gives none, Cost Guard goes by its own count (ADR-020).
- FR-72: A write to the prompt cache is priced at the lifetime it was written
  for, a quarter over the input price for five minutes and twice it for an hour:
  in the note after a lapse, in what a task's cache writes cost, and in what
  carrying a chat on under another model costs.
- FR-73: On Fable 5.1, Opus 5.5, Sonnet 5.5, Haiku 5.5 and later, a change of
  effort is taken to cost nothing of the cache, and the lower-effort tip and
  rule are not held back by the length of the chat.
- FR-74: A request a transcript marks as made in fast mode is priced at the
  model's fast-mode rate. Where that version of the model has none here, it is
  priced at its standard rate and named as a guess, apart from the models that
  have no price at all.
- FR-75: A model with no known price is remarked on once for each model, and
  `/spend prices` shows the day the list was checked, the prices in use, how
  long this chat's cache is kept, and the models priced by guess.

### 4.19 Nobody there to ask (after 0.9.0)

- FR-76: What is done at a limit when nobody can answer is chosen in advance:
  `/spend set nobody wrapup` (the default), `sonnet` or `stop`. It covers the
  task limit, a task's share of the plan limit, the requests and minutes a task
  may use, and every budget (ADR-021).
- FR-77: It applies where the session draws on no surface, at once and with no
  question asked, and where a question has waited `unattended` minutes. A
  question someone closes is a stop.
- FR-78: `wrapup` asks the task to say where it got to and then stops it.
  `sonnet` lets a task whose chat is on Opus or Fable carry on on Sonnet with
  the room the question would have offered, at the task limit and the plan
  share, and is `wrapup` otherwise. `stop` stops the task as it stands. A task
  that has made no request is not started. At the count of subagents, `wrapup`
  and `sonnet` start no more and let the task carry on.
- FR-79: Where the task goes no further, a note is written to
  `~/.claude/cost-guard/handoff.md`: the task, the limit, what was spent, what
  was done and how to carry on. With `prompts` off it holds no prompt text and
  no folder.
- FR-80: With no screen, the question about a lapsed cache is not asked and the
  request is sent; a task that would be asked about before it starts is not
  started, and says nobody could be asked.

### 4.20 Several sessions at once (after 0.9.0)

- FR-81: Where a daily, weekly, monthly or project budget is set, a session
  works its totals out again before every model request, from what every session
  on the machine has counted by then. Where that cannot be read, the budget is
  held to what was last known (ADR-022).
- FR-82: Spend is written to the store only if no other session has written
  since it was read, and is counted again on top of what another wrote where one
  has.
- FR-83: Once today's finished tasks are from two sessions or more, the report
  gives each session's part of today, and once they are on two branches or more
  of the session's project, each branch's; on a subscription with the points of
  the 5-hour plan limit each recorded.

## 5. Non-functional requirements

- NFR-1: A failure in Cost Guard never blocks a model request or a subagent: the
  engine skips a hook that fails, and the hook on subagent starts passes the
  start on itself. A question that is closed, cannot be shown or goes unanswered
  is not a failure, and stops the task.
- NFR-2: The small-model call has a time cap (8 seconds for sizing) and never
  delays an ordinary prompt: it runs after the turn has started. The exceptions
  are a person who has set `ask` and one with a standing rule on: their first
  request waits for it (ADR-008, ADR-014).
- NFR-3: No dependencies. No network access of its own.
- NFR-4: The look follows the user's theme through theme colour names; no fixed
  colours in the terminal.
- NFR-5: Emoji are off by default.

## 6. Defaults

| Setting                                                      | Default             |
| ------------------------------------------------------------ | ------------------- |
| Cost basis                                                   | API list prices     |
| Profile                                                      | Daily driver        |
| Task limit                                                   | $5 (Daily driver's) |
| Band threshold                                               | $1                  |
| Daily, weekly, monthly budgets                               | Off                 |
| Small-model sizing                                           | On                  |
| Feedback question                                            | On                  |
| Tips                                                         | On                  |
| Emoji                                                        | Off                 |
| Subagent cap                                                 | On                  |
| Notices outside the terminal                                 | Off                 |
| Asking before an expensive task                              | Off                 |
| A task's share of the 5-hour plan limit                      | Off                 |
| Limits from each task's estimate                             | Off                 |
| Notice shares of a budget                                    | 80%                 |
| Wait for an unanswered question                              | 60 minutes          |
| Requests, minutes and subagents at once                      | Off                 |
| Project budgets, subagent models, standing rules, correction | None                |
| Prompt text in the ledger                                    | On                  |

## 7. Success measures

- About 80% of finished tasks cost no more than their 80% figure.
- The person changes at least one habit named in a weekly digest.
- Fewer than one feedback question per ten tasks.

These are aims. None has been measured yet.

## 8. Out of scope

- Team or organization roll-ups, shared budgets, and central reporting.
- Billing or chargeback. The correction of FR-47 is the one thing Cost Guard
  does with an invoice: a factor the person sets from a figure they give, to
  bring estimates closer to what they pay. It keeps no invoices and bills
  nobody.
- Support for tools other than Claude Code.
- Enforcing a cap that cannot be overshot (see `ARCHITECTURE.md`, section 7).
