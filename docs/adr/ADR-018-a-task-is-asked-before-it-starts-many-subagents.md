# ADR-018: A task is asked before it starts many subagents

- Status: Accepted
- Date: 2026-12-31
- Phase: after 0.9

## Context

A subagent starts with nothing in the cache and builds a context of its own, so
a task that fans out can cost many times what the chat that started it would.
Reports from users are of plans that grew in the running: four reviews approved
and 27 agents launched, five planned agents that became more than 361. Claude
Code's own warning is advisory and stops nothing.

Cost Guard had two controls on subagents, both about something else: which model
a subagent runs on, and how many may run at once (`agentsAtOnce`, off unless
set, and not applied to a workflow's agents). Neither counts how many a task
starts. A dollar limit catches a fan-out late, after the agents are running, and
each of them finishes the request it is on.

The engine raises `agent.spawn` before an agent starts, for a subagent, a
teammate, a workflow's agent and a resumed run, and a hook may answer
`{ deny: reason }`, which the model reads.

The project's owner chose the two defaults: asked after ten, and a workflow's
agents counted.

## Decisions

### 1. Each task counts the subagents it starts

- Every new start while a task is running is counted for that task: a
  subagent's, a teammate's, a workflow's agents and forks alike, whichever loop
  asked for it.
- An agent being resumed is not counted. It was counted when it first started,
  and a refusal would leave it parked.
- A start that is then refused for another reason (the number at once, or the
  engine's own) is taken off the count.
- With no task running, nothing is counted or asked. Agents started outside a
  turn are bounded by the away limit (ADR-017), not by this.

### 2. At the count, the person is asked once, and the start waits

- `fanOut`, ten unless changed. `/spend set fanout <count>` changes it, `off`
  asks nothing, and a running task takes the new count.
- The question says how many the task has started and offers four answers: allow
  up to twice as many, any number for this task, no more for this task, or stop
  the task. Twice is twice what was allowed, or twice what has started where the
  count was set lower while the task ran, so the offer always lets the waiting
  start go.
- A whole number typed under Other allows that many more. An amount of money, a
  share or a fraction is not a count and stops the task, as any other typed
  answer does: "20%" must not start twenty subagents.
- The count comes last, after the number at once, so a start that could not go
  anyway raises no question.
- "Allow up to" asks again at the new count, so a task is asked at 10, 20, 40.
  "Any number" is the one press for a large run that was meant.
- Starts are looked at one after another, and each is looked at and counted in
  one update of the task, so several asked for in the same moment are counted
  one by one and raise one question. A hook's read gives the task as it stood
  when the hook began, which would let each of them see the same room.

### 3. A start that is not allowed is refused with a reason

- After "No more for this task", each later start is answered with a refusal the
  model reads: how many the task has started, that the person allowed no more,
  and to carry on with those it has or do the work in the main chat. Nothing
  more is asked and the task is not stopped.
- For a workflow's agent the refusal is the error its script's `agent()` call
  throws.

### 4. A question not answered stops the task, as at every limit

- "Stop the task", a sentence typed under Other, the question closed, and nobody
  answering within `unattendedMin` all stop the task, with a new stop cause,
  `agents`. This follows ADR-002 and ADR-011. Reading a closed question as "no
  more" was considered and would have made this the one question that does
  something else when dismissed.

### 5. What is kept

- The count is on the task, in the session's state. A finished task's ledger row
  gains an optional `agents`, where it started any, and `/spend why` says it.

## Consequences

- A fan-out is caught before the eleventh agent starts and not after the bill.
- Someone who asks for a large multi-agent run on purpose is asked once and
  answers "Any number for this task".
- A workflow written to launch twelve agents is paused at the eleventh until the
  question is answered. With nobody there it waits `unattendedMin` and the task
  is then stopped.
- An error in the gate lets the start through: the engine skips a hook that
  fails, and the hook's `.catch` passes the start on.
- Not seen in a live session: the question on a screen, what a model does with
  the refusal, and what a workflow shows when one of its agents is refused. The
  engine's documentation says `agent.spawn` is raised for "most" subagents; one
  it is not raised for is not counted.

## Alternatives considered

- **A hard cap with no question.** Simpler, and wrong for anyone who meant the
  run.
- **Leave workflows out**, as the number at once does. The reported cases were
  of this kind.
- **Count per session, not per task.** A long session of ordinary tasks would be
  asked about agents that had nothing to do with one another.
