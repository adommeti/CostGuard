# ADR-011: A question that holds a task waits an hour, not for ever

- Status: Accepted
- Date: 2026-12-29
- Phase: 0.6

## Context

ADR-002 holds a request at a limit and asks what to do. Among its consequences
it accepts that "a task can wait indefinitely on an unanswered question", on the
ground that nothing is spent while it waits.

Nothing is spent, but the session is held. A person who starts a long task and
walks away comes back to a turn that has sat on its question for hours, with
anything queued behind it not started. Someone running several sessions cannot
tell a task that is working from one that is waiting. The question was raised as
a request for a setting, off by default. The project's owner chose to make it
the default, with an hour as the wait.

One thing limits how well this can be done. A question, once asked, cannot be
taken back: the call that asks takes its options and a header and nothing else,
and nothing else in the engine's interface is documented to remove a question
from the screen.

## Decisions

### 1. A question that holds a task is given up after a set time

- Every question that holds a task waits `unattendedMin` minutes for its answer:
  the pause at each kind of limit, and the question before a task starts.
- When the time is up the task is stopped, exactly as if the question had been
  dismissed: paused at the limit that raised the question, or not started.
- The default is 60 minutes. `/spend set unattended <minutes>` changes it, and
  `/spend set unattended off` waits without limit, as before.
- This supersedes the consequence of ADR-002 quoted above. Everything else in
  ADR-002 stands: the task is still held and asked in place, and an answer given
  in time continues it in place.

### 2. The person is told, wherever they will look

- A toast says nobody answered and the task was stopped. With `notify` on, the
  same goes outside the terminal.
- The message that ends the turn says how long the question went unanswered, and
  that a question still on the screen no longer does anything.

### 3. Setup questions are not timed

- A question asked by `/spend setup` holds no task and waits as long as it
  takes.

## Consequences

- Someone who steps away for longer than the wait comes back to a stopped task
  and not to a question. They carry on by sending a message, which starts a new
  task with a fresh limit; the work so far is still in the chat. An hour was
  chosen so that a meal does not cost the answer in place.
- The question may still be on the screen after the task has stopped, and
  pressing it then does nothing. Whether it stays has not been seen: this was
  built against the engine's type file and a test clock, and not yet tried in an
  interactive session. If it does stay, the remedy is a question the mod can
  close itself, which would be a pane and not the dialog, and a change to
  ADR-002 decision 1.
- The wait is by the engine's timer from the moment the question is asked. What
  that timer does while the computer is asleep has not been checked.
- A stopped task is not learned from (ADR-002), so a task given up this way
  leaves no sample.
- Verified by hook tests only.
