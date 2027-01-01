# ADR-021: What is done at a limit with nobody there is chosen in advance

- Status: Accepted
- Date: 2027-01-01
- Phase: after 0.9

## Context

Every limit ends in a question, and a question needs someone to answer it.

- In a run with no screen (`claude -p`, a script, a job in CI) a question is
  refused the moment it is asked. Cost Guard read that as a question closed
  without an answer, which counts as stop. A headless run therefore ended
  part-way at the $5 default, with nothing to show for what it had spent and a
  message saying its question "was closed", which nobody had done.
- With a screen and nobody at it, the question waited `unattended` minutes, 60
  by default, and the task was then stopped (ADR-011).

A task stopped as it stands has paid for work it does not report. "Wrap up"
(ADR-012) exists for that, and only a person could choose it.

The engine says which surfaces a session draws on, and the list is empty in a
plain `-p` run. So "nobody can be asked" is known before a question is asked,
and need not be read from how the question fails.

The engine refuses an instruction submitted while a subagent's start is being
decided: the turn is waiting on that start. So a summary cannot be asked for at
the count of subagents (ADR-018), which is also why that question never offered
"Wrap up".

The project's owner chose: wrap up by default; the same choice when a question
waits its time out as when there is no screen; one setting for every limit; and
a note left behind.

## Decisions

### 1. One setting says what is done: `nobody`

- `/spend set nobody wrapup`, `sonnet` or `stop`. `wrapup` is the default.
- **wrapup**: the task is asked to say where it got to, as "Wrap up" asks, and
  may make the two requests that takes. It is then stopped at its limit.
- **sonnet**: at the task limit, and at a task's share of the plan limit, a task
  whose chat is not already on Sonnet or Haiku carries on on Sonnet with the
  room the question would have given: half the limit again, or half the share
  again. At any other limit, or once on Sonnet, it is asked to wrap up. So it
  happens once for a task.
- **stop**: the task is stopped as it stands, as before.
- A stored value that is none of the three is read as `wrapup`.

### 2. It applies in two cases, and a closed question is neither

- **No screen.** The session draws on no surface. The question is not asked,
  nothing waits, and the choice is applied at once.
- **No answer in time.** The question was asked and waited `unattended` minutes.
  The choice is applied then. With `unattended off` it waits as long as it
  takes, as before.
- A question that someone closes is still a stop. They were there.
- Where the surfaces cannot be read, someone is taken to be there and the
  question is asked.

### 3. It covers every limit on a running task

- The task limit, a task's share of the plan limit, the requests and the minutes
  one task may use, and the daily, weekly, monthly and project budgets.
- A task that has made no request, stopped by a budget already reached, has
  nowhere it got to. It is not started, whatever the choice.
- **At the count of subagents** the choice `wrapup` or `sonnet` takes the
  gentler answer that question has: no more are started, each further start is
  refused with a reason the model reads, and the task carries on with those it
  has. `stop` stops the task.
- Where the summary cannot be asked for, the task is stopped as it stood, as
  when a person picks "Wrap up" and it cannot be sent.

### 4. Two questions are not limits, and are left as they were

- **Before a task starts** (`ask`, and the question of whether it will fit):
  with nobody to ask, the task is not started, and the message says nobody could
  be asked. Nothing has run, so there is nothing to wrap up.
- **A lapsed cache** with a screen and no answer in time still stops the task.
  With no screen it is not asked and the request is sent: nobody there could
  compact the chat first, and stopping would end the run over a tip.

### 5. A note is left where the task goes no further

- `~/.claude/cost-guard/handoff.md`, one file, replaced each time: when, the
  task, the project, which limit, what had been spent, what was done, the
  session's id, and how to carry on.
- With `prompts` off it names the task by its kind and size and holds no folder,
  as the ledger then does.
- None is written where the task carries on: on Sonnet, or with no more
  subagents.
- One line says what was done, as a toast and, with `notify` on, outside the
  terminal. It names the note.

## Consequences

- A headless run that reaches a limit now ends with a summary of what is done
  and what is left, at the cost of up to two more requests. **This is a change
  for everyone who runs Claude Code from a script**: the run spends a little
  past its limit where before it stopped on it. `/spend set nobody stop` brings
  the old behaviour back.
- A session left at a question for an hour is wrapped up where before it was
  stopped. The question is still on the screen afterwards and still does
  nothing; the message says so, as before.
- Whether an instruction submitted in a `-p` run reaches the turn that is
  running has not been seen. If it does not, the wrap-up is not sent, and the
  task is stopped as it stood with a note: the old behaviour, plus the note.
- Claude Code's own `--max-budget-usd` can end the same run first, and then
  nothing here is reached.
- The settings line that said an unanswered question "stops a task" now says how
  long a question waits, and what is done with nobody to answer.
- Not seen in a live session: a run with no screen under each choice, and the
  note it leaves.

## Alternatives considered

- **A choice for each kind of limit**, as the roadmap sketched
  (`/spend set unattended task wrapup`). Seven settings to learn for a case most
  people meet rarely. One setting with a fixed fallback covers it.
- **Telling "nobody" from how the question is refused.** A refusal and a
  dismissal look alike to the caller. The list of surfaces says it outright.
- **Carry on without asking.** A limit that gives way when nobody is looking is
  not a limit.
- **Wrap up at the count of subagents by stopping the task.** It cannot say
  where it got to from there, and the question already has an answer that stops
  the fan-out without stopping the work.
