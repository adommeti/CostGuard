# ADR-014: A tip the person always takes can become a standing rule

- Status: Accepted
- Date: 2026-12-29
- Phase: 0.8

## Context

ADR-004 decision 5 says a tip acts only when pressed: "A Sonnet or medium-effort
offer changes nothing until its button is pressed, and then only for the current
task."

That is right for a tip a person weighs each time. It is a tax on one they
always take. A week of one person's ledger held 26 routine tasks that ran on
Opus or Fable and cost $26; each was a tip that could have been pressed, and
each press is a moment taken from the work. Someone who has pressed "Use Sonnet"
three times has answered the question.

## Decisions

### 1. A rule is offered after three, and made by the person

- Beside a Sonnet or effort tip that has been taken three times, the band offers
  "Always". Pressing it takes that tip and makes its kind a standing rule.
- A rule can also be turned on, and is turned off, with `/spend rules`.
- Nothing becomes a rule by itself. This supersedes the first bullet of ADR-004
  decision 5, for a kind of tip the person has made a rule of. For every other
  tip it stands.

### 2. A rule acts exactly where the tip would have been offered

- It acts on an ordinary prompt, when the small model's reading arrives, on the
  same test the tip uses: a routine task on Opus or Fable, where Sonnet costs
  less even after reading the chat again; or a task at more effort than it
  needs, where changing it is a small part of the task.
- It does not act on a `/spend` task, where the person chooses how to start, nor
  on a task a model or effort has already been chosen for, nor for a kind of tip
  that is turned off or has muted itself.
- The test is made from the chat's last request, and the chat may have been
  moved since. So it is made again on the request itself: a rule, like anything
  else Cost Guard sets for a task, is not applied to a request that asks for a
  model no dearer, or an effort no higher, than what was set. The rule is then
  taken off that task.
- It is not held to the band's amount, as a tip is: a tip under it is not worth
  a line, and a rule asks for no attention.
- ADR-004's last bullet is untouched: Cost Guard never raises a model or an
  effort level, by a rule or otherwise.

### 3. The first request waits for the reading while a rule is on

- A rule changes the model or effort of a task from its first request, and that
  depends on the small model's reading. With any rule on, a task's first request
  waits for it, as it does when the person has asked to be asked first
  (ADR-008). With no rule on, nothing waits.
- With sizing off there is no reading, so a rule does nothing.

### 4. It is said, and one press undoes it for the task

- The band says the task is on Sonnet, or at the lower effort, by the person's
  standing rule, with what it is expected to cost.
- "Undo for this task" puts the task back on the chat's own model or effort from
  its next request. The rule stands for later tasks.
- A rule acting is not counted as a tip taken or declined.

## Consequences

- With a rule on, every prompt's first request is held for the small model,
  about as long as the reading takes. ADR-003 kept that wait out of the ordinary
  path; a rule brings it back for the person who chose one.
- A routine task that is harder than its size suggests starts on Sonnet without
  a question. The band says so, and undoing it after the first request costs a
  reading of the chat on the chat's own model.
- The rule's test is the tip's, so it is only as good as the reading and the
  price table. It is not applied where the chat is long enough that the switch
  costs more than it saves.
- `docs/PLAN-profiles-and-pairings.md` step 8 plans offers of a cheaper pairing
  from a person's own results. That is a different source of offers, and a rule
  there would be made the same way.
- Verified by hook tests only.
