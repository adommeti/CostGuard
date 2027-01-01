# ADR-022: A budget is held to what every session has spent

- Status: Accepted
- Date: 2027-01-01
- Phase: after 0.9

## Context

Several sessions on one machine is an ordinary way to work: a terminal in each
worktree, a background agent, a script beside a chat. They share the budgets,
and each adds what it spends to one stored value, `spend`.

Two things stood between that and a budget that holds.

- **Each session judged a budget by totals it had worked out a while ago**: as
  its turn started, and after its own last request. A session that ran a long
  command did not see what the others spent meanwhile until its next request had
  already gone.
- **`spend` was written with no check.** A session read it, added its own spend
  and wrote it back. Where two did so at once, the second wrote over the first,
  and what the first had counted was gone until it next counted, or for good if
  that was its last request. Writes were put in order inside one session only.

The roadmap also proposed that a session reserve the cost of its next request in
the store before sending it, so that sessions sending at the same instant could
not pass a budget together. That needs a write before every request and a new
stored record that must expire when a session dies.

The project's owner chose the check before every request with safe writes, and
no reservation; and a report that says where today's spend came from, by session
and by branch.

## Decisions

### 1. Where a budget is set, the totals are worked out before every request

- Before each model request, from the main chat or a subagent, a session with a
  daily, weekly, monthly or project budget in force reads what every session has
  counted so far and works its totals out again. It also counts in anything of
  its own not yet counted.
- With no budget set nothing is read: there is nothing to hold to.
- Where the read fails, the budget is held to what was last known. A budget is
  not let go for want of a reading.

### 2. Spend is written only if nobody has written since it was read

- The value is read with its version, and the write is made only at that
  version. Where another session wrote first, this one reads again and counts
  its spend on top of theirs, three times at most.
- A session's own spend cannot be counted twice by this: what it has cost so far
  is kept beside the days, under its id, and a write that did not land leaves
  that as it was.
- After three tries the totals the session goes by still include its spend, and
  the store is brought up to date at its next count, as after any write that
  fails.
- Taking away what was kept for a project, when its last budget goes, is written
  the same way, with one difference. Nothing tries it again later, and a
  folder's path is not to be left behind. So where other sessions have written
  each time, a last write is made whatever they wrote. What one of them counted
  in that moment is counted again at its next request.

### 3. No cost is reserved

- Sessions that send at the very same instant can each pass a budget by one
  request. That is the bound, and it is the one a single session already has: a
  request dearer than the last can pass a limit (ADR-001).
- Nothing new is kept in the store.

### 4. The report says where today's spend came from

- Once today's finished tasks are from two sessions or more, the report gives
  each session's part: "Today by session: this session $3.20, 9f8e7d6c $1.10".
  Another session is named by the first eight characters of its id.
- Once they are on two branches or more in the project the session is in, it
  gives each branch's part. A worktree shows as its branch. A task with no
  branch recorded is a part of such a split, and is not a second branch by
  itself.
- On a subscription each part also says how many points of the 5-hour plan limit
  its tasks recorded (ADR-019).
- All of it is worked out from the ledger, in the pane, the text report and the
  exported page. A task still running, and spend outside any task, is in the
  day's total and not in these lines, so they can add up to less than "Today".

## Consequences

- A session with a budget reads the store once more for each request. On a
  subscription it also reads the plan's limits once more. Neither is a model
  request.
- What another session spent while this one was busy now stops this one before
  its next request, not after it.
- Spend counted by one session is no longer written over by another.
- `samples`, `calib`, `tally` and `tips` are still written with no check. A lost
  write there costs one task's worth of learning or one press, not money
  counted.
- With `prompts` off no branch is recorded, so there is no split by branch.
- Not seen with two live sessions: the question asked in one for what the other
  spent, and the two lines in the report.

## Alternatives considered

- **Reserve the next request's cost.** It closes the last gap, at a write before
  every request in every session and a record to expire. The gap left is one
  request for each session sending at once.
- **Keep today's spend for each session in the store**, to split by it. The
  ledger already holds the session and the branch of every finished task.
- **Only write safely.** The totals would still be a request old.
