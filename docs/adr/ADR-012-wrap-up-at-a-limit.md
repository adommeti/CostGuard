# ADR-012: "Wrap up" takes the place of "Double the limit"

- Status: Accepted
- Date: 2026-12-29
- Phase: 0.6

## Context

ADR-002 decision 2 fixed the four answers to the question at a task's limit: Add
$1, Double the limit, Finish on Sonnet, Stop the task. Three of them spend more
and one stops.

Stopping throws away the thread of the work. The task ends mid-step, and what it
had found out, and what it was about to do, is left for the person to piece
together from the transcript. Often the most useful thing a task at its limit
can do is spend one more request saying where it got to.

The question dialog takes four options and no more, so a fifth answer means one
of the four gives way.

## Decisions

### 1. "Wrap up" replaces "Double the limit"

- The answers at a task's limit are: Add $1, Wrap up, Finish on Sonnet, Stop the
  task. On a cheap model, Add $5 stands in for Finish on Sonnet as before.
- This supersedes the list of options in ADR-002 decision 2. The rest of that
  decision stands.
- Doubling was the one to go because it is still to hand: an amount typed under
  Other adds that amount, and the limit is the amount to type.
- "Wrap up" is also offered at the limits that belong to one task and had room
  for it: the share of the plan's 5-hour limit, the requests a task may make,
  and the minutes it may run. It is not offered at a daily or longer budget,
  which are not about the task.

### 2. What wrapping up does

- An instruction is put into the turn that is running: make no more tool calls,
  and reply with a short summary of what is done, what is not, and the next
  step.
- The main chat may then make two more requests: the one that was being held,
  and one more. An instruction put into a running turn arrives at its next step,
  which may be either, so one request would not always carry it.
- Those two requests are let through whatever limit stands. A subagent's request
  is not: the summary is the main chat's to give.
- After them the task is stopped, as "Stop the task" stops it.

### 3. A wrapped-up task is a stopped task

- It is logged as stopped at the limit that raised the question, with `wrapped`
  set, and with the cost of wrapping up in its total. It is so logged even when
  the model ends the turn by itself after its summary.
- Like any stopped task it is not learned from (ADR-002).
- If the instruction cannot be sent, the task is stopped where it stood and the
  person is told why.

## Consequences

- A limit can now be passed by two requests on purpose, where before it could be
  passed by one by accident (ADR-001). The person chose it, and the alternative
  on offer cost nothing.
- Nothing makes the model keep to the instruction. If it goes on calling tools,
  it gets its two requests and is stopped without having summarised.
- Someone who doubled by habit will find the option gone. The typed amount is
  the way, and the question says amounts go under Other.
- Whether the instruction reaches the held request or the one after, and how it
  reads in the transcript, has not been seen in an interactive session. Verified
  by hook tests only.
