# ADR-017: A session is held when it spends alone

- Status: Accepted
- Date: 2026-12-31
- Phase: after 0.9

## Context

Every limit Cost Guard had was a limit on one turn, or on a day, a week or a
month. A session left running can spend without ever meeting one: a `/loop`
fires every half hour, a scheduled task wakes the chat, a background agent
reports in and the chat carries on. Each of those turns may be small. With the
default $5 limit on a task and no budget set, none is ever stopped, and the bill
is found in the morning.

ADR-002 pauses a task and asks. ADR-011 gives up on a question after an hour.
Neither helps here: a question is the wrong tool for a person who is not there,
and a turn that stays under its own limit raises no question at all.

Two things had to be settled before this could be built.

**Whether a hook can tell who started a turn.** The engine's type file for
Claude Code 2.1.358 says it can. Every prompt raises `prompt.submit` with an
`origin` set by the engine, from a closed list: the person's own Enter
(`composer`), Remote Control (`bridge`), the host of a run with no screen
(`sdk`), a `/loop` or schedule (`scheduled-trigger`), a background task's
notification (`task-notification`), another session, another plugin, and so on.
`turn.start` carries no origin, so the two are joined by order: a prompt's hook
runs before the turn it starts. This was read from the types and tried against
the test engine. It has not been watched in a live session.

**What the default is.** The project's owner chose: on for everyone, at $25, and
a turn started by a background task reporting in counts as nobody's, the same as
a loop's.

## Decisions

### 1. What a session spends with nobody there has a limit of its own

- `awayLimit`, $25 unless changed. `/spend set away <amount>` changes it and
  `off` removes it. `/spend away <amount>` or `off` does the same for one
  session, for a job that is meant to run alone.
- What counts: the cost of turns that started themselves, and of requests made
  outside any turn (subagents still at work after their turn ended), since a
  person was last seen. A turn the person started is never counted, however long
  it runs.
- The check is made before each request, the main chat's and subagents', and
  takes the request to cost what the last one did, as every other limit does.

### 2. Who counts as a person

- A prompt whose origin is `composer`, `bridge`, `sdk`, `slack-ping` or
  `auto-continuation`. One marked as not typed (`isMeta`) is never a person,
  whatever its origin.
- A `/spend` command with such an origin.
- An answer to one of Cost Guard's questions, and a press of the button that
  starts a `/spend` task.
- A prompt the engine cannot place (`unclassified`) is taken for a person. A
  person who could not be told from nobody would be held with no way to say they
  were there, which is worse than missing one automated turn.
- A loop, a schedule, a background task's notification, another session and
  another plugin are not a person. Neither is a question that was closed or went
  unanswered.

### 3. A turn started itself if no person was seen since the turn before it began

- So a prompt typed over a running turn makes the queued turn the person's.
- A turn that belongs to a task started with `/spend` is the person's whenever
  it comes.
- Until one prompt has been seen coming in, nothing says who starts a turn, and
  no turn is taken to have started itself. Where an engine or a host raised no
  `prompt.submit`, the limit would then do nothing rather than hold someone who
  is typing.

### 4. At the limit the session is held, and nothing is asked

- The request is answered without being sent, with why and how to carry on. A
  turn that is running is stopped and logged as stopped for this.
- While held, every request is answered the same way and sent nowhere. A turn
  that starts itself is stopped before its first request, and the small model is
  not asked to size it, so it costs nothing. The same holds for the turn whose
  first request would pass the limit.
- The next sign of a person lets the session go and counts from nothing again,
  from that moment and not from the next turn, so that subagents still at work
  after a `/spend` command are counted, with one line saying what happened: when
  it was held, after how much, across how many turns, and how many more were
  stopped at no cost.
- With `notify` on, a notice is sent once, when the hold begins.
- This is the first limit that acts without asking. ADR-002 stands for every
  other one.

### 5. It is the session's, and kept nowhere else

- The count is in the session's state. Two sessions each have their own, and
  typing in one does not release the other.
- The ledger gains one optional field, `self`, on a task whose turn started
  itself, and one more stop cause, `away`. Exported tasks gain a last column.

### 6. A failure lets the request go

- Where the session's cost cannot be read, the request is sent and what was
  counted stays as it was. A cost that cannot be read is not a cost of nothing.
- An error in the check itself lets the request through. The engine skips a hook
  that fails, so a guard that threw would let everything through unseen.

## Consequences

- A session left on a loop overnight stops at about $25 of its own spending in
  place of running until morning.
- Someone who starts a long job with background agents and walks away may come
  back to a held session. That is the cost of counting those turns, and the
  owner chose it. `/spend away <amount>` before leaving is the remedy.
- A person who is typing never meets the limit: their turns are not counted.
- What is on the screen has not been seen. The text that ends a held turn, the
  line on return and the notice were tried against a test engine. Whether a
  typed prompt in the desktop app or an editor arrives as `composer` has not
  been seen either; if it arrived as something on the automated list, typing
  there would not release a hold, and `/spend away off` typed in a terminal
  would be the way out. This is a manual check in `TEST_STRATEGY.md`.
- The look-ahead is the last request's cost, so a dearer request can pass the
  limit by the difference, and subagents asking together can pass it together,
  as with every other limit.
- Pressing a button in the band or the pane, other than the one that starts a
  task, is not counted as a sign of a person. Nothing in the engine's interface
  raises one event for every press, and each handler would have had to be
  changed.

## Alternatives considered

- **Off unless set.** Leaves the hole in the defaults that this closes.
- **Ask a question and wait.** Nobody is there. ADR-011 would stop the turn
  after an hour, and the next turn would start and ask again.
- **Only loops and schedules.** Fewer holds on long agent jobs, but agents that
  keep waking the chat would not be bounded.
- **Detect loops as such.** A loop is one cause among several; the spend is what
  matters.
- **A count kept across sessions.** Each session's person is its own. R10 on the
  roadmap is the place for limits that span sessions.
