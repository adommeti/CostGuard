# ADR-019: An estimate is also given as a share of the plan window

- Status: Accepted
- Date: 2026-12-31
- Phase: after 0.9

## Context

On a subscription the dollars Cost Guard shows are API-equivalent figures, and
nothing is billed by them. What runs out is the plan's 5-hour limit. An estimate
of "about $1.80" does not say whether a task will fit in what is left of it, and
the vendor gives a share of the limit only when a saved chat is resumed.

ADR-007 lets a task be held to a share of the limit while it runs. Nothing said
before a task starts how much of the limit it was likely to take.

The session reports the limit in whole percent. Nothing reports what a task cost
in percent, or what a dollar is worth in it: that depends on the plan, the
model, and offers that change.

The project's owner chose that a task which looks too big for what is left is
asked about before it starts, on by default.

## Decisions

### 1. Each task records how far the limit moved while it ran

- On a subscription, the 5-hour limit's percent is read as a task starts and as
  it ends. The difference, in points, is kept with the task: `win` on its ledger
  row and on the sample estimates learn from.
- Nothing is kept where either reading is missing, or where the two are of
  different windows: the limit stands lower at the end than at the start, or is
  no longer due to reset when it was. A limit that reset under a task can stand
  higher than it did and still be another one.
- A task counted three times over for its cost, after "Estimate was off", is
  still one reading of the limit: the copies do not carry it.

### 2. What a point costs is learned from the person's own recent tasks

- The rate is what their tasks of the last fourteen days cost, in their own
  dollars, over the points those tasks used.
- It is a sum over a sum, not an average of each task's own rate. A point is a
  whole percent, so one small task says almost nothing, and a task that used
  under half a point still counts for its dollars.
- With fewer than five such tasks, or fewer than ten points between them, there
  is no rate, and nothing below is shown or asked.

### 3. An estimate says its share, and what is left

- `/spend <task>` adds to its estimate, in its reply and in the pane: "some 4 to
  11% of your 5-hour plan limit; 31% is left". The two figures are the likely
  cost and the 80% one, each over the rate. A share is never given as nothing.
- `/spend why` says what share the last task used.

### 4. A task that will not fit is asked about before it starts

- Before a task's first request, where its 80% figure in points is more than the
  points left, the person is asked: start it, or cancel. Closing the question
  cancels, as at the question of ADR-008.
- A task started from `/spend <task>` is not asked: it was shown the share.
- Where the task is also asked about for its cost (ADR-008), there is one
  question, which says both.
- A first look is made from the estimate the task already holds, so that only a
  task near the edge waits for the small model's reading before its request.
  That estimate was made for the model of the chat's last request. Where the
  task's first request goes out on another family, the first look decides
  nothing and the question's own estimate, made for that model, does.
- `/spend set fit off` turns the question off. The share is still shown.

### 5. A day on which the limit goes faster than usual is said so

- Today's points of the limit for each dollar of work are set beside the middle
  of the same figure over the earlier days of the last fourteen. From 1.5 times,
  `/spend why` and the report say so, with both figures.
- They name what differs in today's tasks, in the order it most often explains
  it: input new to the prompt cache, subagents, re-reading long chats, the
  largest models. A share is named when it is 15 points above its usual.
- Where nothing differs they say that, and that work elsewhere or a change in
  what the plan counts would look the same. Neither can be seen from a session,
  and neither is claimed.
- Nothing is said without three tasks and ten points today and five earlier days
  of five points or more. A false alarm is worse than silence.
- What is usual, for the rate and for each share, is taken over those same
  earlier days and no others.
- It is said only on a subscription. Readings kept from one say nothing of a
  plan limit once the plan is paid for another way.

## Consequences

- A subscriber sees before starting whether a task is likely to reach the limit
  part-way, in the unit that runs out.
- The figure is rough, and says so with a range. Other sessions and devices move
  the limit while a task runs, and that movement is counted as the task's. An
  offer that halves what counts against the limit, or a change of model, changes
  the rate; fourteen days is how long it takes to forget.
- A new subscriber sees nothing of this until five tasks and ten points are on
  record.
- The limit is read only after the session's first request, so the first task of
  a session records nothing and is not asked about.
- An account whose session reports no 5-hour limit gets none of this. The weekly
  limit is not used in its place.
- A question asked of nobody waits `unattendedMin` and the task is then not
  started, as with ADR-008.
- Not seen in a live session: the readings a real subscription gives, the line
  in the pane, and the question.

## Alternatives considered

- **Show the share and ask nothing.** A task could then start and reach the
  limit part-way, which is what the share is there to prevent.
- **A fixed table of points per dollar by plan.** Plans, models and offers
  change faster than a table would be kept.
- **Each task's own rate, averaged.** Whole-percent readings make small tasks'
  rates wild; summing first is steadier.
