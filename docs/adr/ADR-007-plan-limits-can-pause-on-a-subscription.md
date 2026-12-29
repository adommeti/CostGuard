# ADR-007: Plan limits can pause a task, on a subscription only

- Status: Accepted
- Date: 2026-12-28
- Phase: 0.6

## Context

ADR-005 decision 5 said plan limits inform and never pause: Cost Guard cannot
raise a plan limit, so a pause question would have no useful answer.

That reasoning treats the plan limit like a budget the person might want to
raise. For someone on a subscription it is something else. Dollars are not what
they pay; the 5-hour and weekly usage limits are what stop their work. One task
that runs away can use up the afternoon's allowance, and the dollar limits Cost
Guard does enforce are, for them, in units they are not billed in.

A second fact shapes the decision. API and Enterprise use is paid by the token
and has no such limits. A plan-limit pause there would be a pause about nothing.

## Decisions

### 1. The person says which plan they are on

- Setup's first question names the two cases: a subscription, which has usage
  limits, and API or Enterprise use, which has none.
- `/spend set plan subscription` and `/spend set plan api` change it at any
  time. `api` covers Enterprise.
- It is stored in the cost basis the mod already had (`basis`). No second
  setting is kept that could disagree with it.
- Cost Guard does not work the plan out from what the session reports. Whether
  API use ever reports plan windows has not been checked, and a wrong guess
  would pause someone about a limit they do not have.

### 2. A task may be held to a share of the 5-hour limit

- On a subscription, with `windowShare` set, a task pauses once the 5-hour limit
  has risen by that many percentage points since the task started. This
  supersedes ADR-005 decision 5.
- The question has answers that are useful, which is what ADR-005 found missing:
  allow the share again, finish on Sonnet, or stop. None raises the plan limit;
  each decides how much more of it this task may take.
- It is off by default. Setup asks a subscriber for a share and accepts "no
  pause".
- The check asks whether there is a subscription each time it runs, so changing
  the plan in the middle of a task takes effect at once.

### 3. The share is measured from the session's own readings

- The task records where the limit stood when it started, and its last reading.
  A reading lower than the last one means the window has reset, and the task
  counts from there. Comparing with the last reading, not the first, catches a
  new window that opens above where the task started.
- The task also records the share it started with. Each "allow another" adds
  that share, whatever the setting has been changed to since.
- With no reading when the task started, the first reading is taken as the
  start.
- The weekly limit is not given a share. It moves too slowly for one task to be
  the cause, and the notice at 80% already covers it.

### 4. The notice at 80% stands

- ADR-005's notice when a window passes 80% is unchanged, and is still the only
  thing said about the weekly limit.

## Consequences

- Use on another device while a task runs is counted as that task's. The task
  can pause for something it did not do.
- Readings are whole percentage points, so a share of a few points is coarse.
- Like every limit here it is checked before a request, so the last request can
  take a task past its share, and parallel subagents can overshoot together.
- A ledger row can now say a task stopped at the plan limit. Tools reading
  `stoppedBy` meet a fourth value, `plan`. A new value in an existing field is
  not a change of meaning, so the export `schema` stays at 1.
- Nothing here has been run on a live subscription. What the session reports for
  the 5-hour limit, and how often it changes, is known only from the fields the
  mod already read for the 80% notice.
